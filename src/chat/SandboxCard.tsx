import { useEffect, useRef } from 'react'
import { useSandbox } from '../settings/useSandbox'
import type { UiToolCall } from './ToolCallList'

/** The assistant calls this tool when a task needs a shell the user hasn't turned on. */
const OFFER_TOOL = 'offer_shell_sandbox'

export function offersSandbox(tools: UiToolCall[] | undefined): boolean {
  return Boolean(tools?.some((t) => t.name === OFFER_TOOL && !t.agentId && t.status === 'ok'))
}

/**
 * Lets the user turn the sandbox on right where the assistant needs it. The shell is there from
 * the next message on, so the card then offers to continue.
 *
 * @param onContinue sends the next message; absent while that isn't possible
 */
export function SandboxCard({ onContinue }: { onContinue?: () => void }) {
  const { status, problem, busy, turnOn } = useSandbox()
  const available = status?.available ?? false
  const ref = useRef<HTMLElement>(null)

  // It shows up after the answer, when the chat has already scrolled to the end.
  useEffect(() => {
    if (available) ref.current?.scrollIntoView({ block: 'nearest' })
  }, [available])

  if (!status || !available) return null

  return (
    <section className="permission" aria-label="Shell 沙箱" ref={ref}>
      <div className="permission-head">
        <strong>{status.state === 'on' ? 'Shell 沙箱已开启' : '这个任务需要 Shell 沙箱'}</strong>
      </div>
      <p className="sandbox-text" role="status">
        {status.state === 'on'
          ? '助手从你的下一条消息起就能运行命令，执行前会先征求你的同意。'
          : status.state === 'pending'
            ? '正在准备，通常只需几秒…'
            : status.full
              ? '沙箱名额已满，暂时无法开启，请稍后再试或联系管理员。'
              : '开启后，助手可以在你专属的隔离环境里运行命令和代码，文件会保留。可随时在 设置 → Shell 沙箱 中关闭。'}
      </p>
      {status.state === 'on' ? (
        onContinue ? (
          <button className="btn btn-primary" onClick={onContinue}>
            继续任务
          </button>
        ) : null
      ) : status.full ? null : (
        <button className="btn btn-primary" disabled={busy} onClick={() => void turnOn()}>
          {status.state === 'pending' ? <span className="spinner" aria-label="处理中" /> : '开启沙箱'}
        </button>
      )}
      {problem ? (
        <div className="permission-error" role="alert">
          {problem}
        </div>
      ) : null}
    </section>
  )
}
