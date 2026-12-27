import { useEffect, useState } from 'react'
import type { PermissionCall, PermissionChoice } from '../api/types'
import { DELEGATE_PREFIX, prettyJson } from './ToolCallList'

/** The tool calls a running turn waits on. */
export interface UiPermission {
  sessionId: string
  requestId: string
  calls: PermissionCall[]
  /** After this moment the server treats the calls as denied. */
  expiresAt: number
}

interface PermissionPromptProps {
  permission: UiPermission
  onAnswer: (permission: UiPermission, choices: Record<string, PermissionChoice>) => Promise<void>
}

/**
 * Asks before the assistant runs tools. A single call is answered with one click;
 * several are decided one by one and sent together, because the turn goes on only
 * once every call has an answer.
 */
export function PermissionPrompt({ permission, onAnswer }: PermissionPromptProps) {
  const { calls } = permission
  const [choices, setChoices] = useState<Record<string, PermissionChoice>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const left = useSecondsLeft(permission.expiresAt)

  async function submit(next: Record<string, PermissionChoice>) {
    setBusy(true)
    setError(null)
    try {
      await onAnswer(permission, next)
    } catch (err) {
      setError(err instanceof Error ? err.message : '提交失败')
      setBusy(false)
    }
  }

  function choose(callId: string, choice: PermissionChoice) {
    const next = { ...choices, [callId]: choice }
    setChoices(next)
    if (calls.every((c) => next[c.id])) void submit(next)
  }

  const open = calls.filter((c) => !choices[c.id])
  return (
    <section className="permission" aria-label="工具调用确认">
      <div className="permission-head">
        <strong>{calls.length > 1 ? `助手想执行 ${calls.length} 个操作` : '助手想执行这个操作'}</strong>
        <span className="permission-time">
          {left > 0 ? `${formatLeft(left)} 内未确认将视为拒绝` : '已超时，视为拒绝'}
        </span>
      </div>
      {calls.map((call) => (
        <div className="permission-call" key={call.id}>
          <div className="permission-what">{describe(call)}</div>
          <pre className="permission-args" tabIndex={0}>
            {visible(prettyJson(call.arguments))}
          </pre>
          {choices[call.id] ? (
            <div className="permission-chosen">{LABELS[choices[call.id]]}</div>
          ) : (
            <div className="permission-actions">
              <button className="btn btn-primary" disabled={busy} onClick={() => choose(call.id, 'once')}>
                允许一次
              </button>
              {call.alwaysOffered ? (
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() => choose(call.id, 'always')}
                  title="以后不再询问这个工具，可在 设置 → 工具授权 中撤销"
                >
                  始终允许此工具
                </button>
              ) : null}
              <button className="btn btn-ghost" disabled={busy} onClick={() => choose(call.id, 'deny')}>
                拒绝
              </button>
            </div>
          )}
        </div>
      ))}
      {open.length > 1 ? (
        <button
          className="btn btn-ghost permission-deny-all"
          disabled={busy}
          onClick={() => {
            const next = { ...choices, ...Object.fromEntries(open.map((c) => [c.id, 'deny' as const])) }
            setChoices(next)
            void submit(next)
          }}
        >
          其余全部拒绝
        </button>
      ) : null}
      {error ? (
        <div className="permission-error" role="alert">
          {error}
          {open.length === 0 ? (
            <button className="btn btn-ghost" disabled={busy} onClick={() => void submit(choices)}>
              重试
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

const LABELS: Record<PermissionChoice, string> = {
  once: '已允许一次',
  always: '已始终允许',
  deny: '已拒绝',
}

function describe(call: PermissionCall) {
  if (call.server && call.tool) {
    return (
      <>
        使用 <code>{call.server}</code> 的工具 <code>{call.tool}</code>
      </>
    )
  }
  if (call.name.startsWith(DELEGATE_PREFIX)) {
    return (
      <>
        把任务交给子助手 <code>{call.name.slice(DELEGATE_PREFIX.length)}</code>
        ，它执行过程中不会再逐次询问
      </>
    )
  }
  return (
    <>
      使用工具 <code>{call.name}</code>
    </>
  )
}

/** Shows invisible and direction-changing characters, which could disguise a command. */
function visible(text: string): string {
  return text.replace(/[^\P{C}\n\t]/gu, (c) => `\\u{${c.codePointAt(0)!.toString(16)}}`)
}

function useSecondsLeft(expiresAt: number): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  return Math.max(0, Math.ceil((expiresAt - now) / 1000))
}

function formatLeft(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
