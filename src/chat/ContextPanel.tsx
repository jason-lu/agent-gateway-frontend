import { useCallback, useEffect, useState } from 'react'
import { api } from '../api/client'
import type { ContextStats } from '../api/types'

/** One row of the breakdown: which bucket and how it is labelled/coloured. */
interface Bucket {
  key: keyof Omit<ContextStats, 'totalTokens'>
  label: string
  hint: string
  color: string
}

const BUCKETS: Bucket[] = [
  { key: 'toolCallTokens', label: '工具调用', hint: '历史里的工具结果与调用参数', color: '#b06a12' },
  { key: 'promptTokens', label: '提示词', hint: '系统提示、工具策略与记忆前导块', color: '#3d4ee8' },
  { key: 'skillTokens', label: 'skill', hint: '内置工具（exec、web_search、memory 等）的定义', color: '#7c3aed' },
  { key: 'mcpTokens', label: 'mcp', hint: 'MCP 工具的定义', color: '#0d9488' },
  { key: 'historyTokens', label: '会话历史', hint: '用户/助手对话轮与折叠摘要', color: '#2e7d4f' },
]

interface ContextPanelProps {
  sessionId: string
  /** Bumped by the parent after each turn so the panel refetches. */
  refreshKey: number
}

/**
 * Collapsible breakdown of what fills the session's context: the five content
 * buckets' estimated tokens, their share of the total, and the total itself.
 */
export function ContextPanel({ sessionId, refreshKey }: ContextPanelProps) {
  const [open, setOpen] = useState(false)
  const [stats, setStats] = useState<ContextStats | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    let cancelled = false
    api
      .contextStats(sessionId)
      .then((data) => {
        if (!cancelled) {
          setStats(data)
          setError(null)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : '统计加载失败')
      })
    return () => {
      cancelled = true
    }
  }, [sessionId])

  // Refetch on session change and after every turn.
  useEffect(() => {
    if (!open) return
    return load()
  }, [open, load, refreshKey])

  const total = stats?.totalTokens ?? 0

  return (
    <div className="context-panel">
      <button
        type="button"
        className="context-panel-toggle"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        title="上下文构成（token 估算）"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M3 3v18h18" />
          <path d="M7 15v3M12 9v9M17 5v13" />
        </svg>
        <span>上下文构成</span>
        <span className="context-panel-total">{open || stats ? `≈ ${formatTokens(total)} tokens` : ''}</span>
        <svg
          className={`context-panel-caret${open ? ' open' : ''}`}
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open ? (
        <div className="context-panel-body">
          {error ? (
            <div className="error-banner" style={{ margin: 0 }}>
              {error}
            </div>
          ) : !stats ? (
            <div className="context-panel-empty">
              <span className="spinner" /> 统计加载中…
            </div>
          ) : (
            <>
              <div className="context-bar" role="img" aria-label={`上下文总量约 ${formatTokens(total)} tokens`}>
                {BUCKETS.map((bucket) => {
                  const share = total > 0 ? (stats[bucket.key] / total) * 100 : 0
                  return share > 0 ? (
                    <div
                      key={bucket.key}
                      className="context-bar-seg"
                      style={{ width: `${share}%`, background: bucket.color }}
                      title={`${bucket.label} ${formatTokens(stats[bucket.key])} tokens（${share.toFixed(1)}%）`}
                    />
                  ) : null
                })}
              </div>
              <ul className="context-rows">
                {BUCKETS.map((bucket) => {
                  const tokens = stats[bucket.key]
                  const share = total > 0 ? (tokens / total) * 100 : 0
                  return (
                    <li className="context-row" key={bucket.key} title={bucket.hint}>
                      <span className="context-swatch" style={{ background: bucket.color }} />
                      <span className="context-label">{bucket.label}</span>
                      <span className="context-tokens">{formatTokens(tokens)}</span>
                      <span className="context-share">{share.toFixed(1)}%</span>
                    </li>
                  )
                })}
              </ul>
              <div className="context-total-row">
                <span>总量（估算）</span>
                <span className="context-tokens">{total.toLocaleString()} tokens</span>
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  )
}

/** Compact token count: 1234 → "1,234", 12345 → "12.3k". */
function formatTokens(n: number): string {
  if (n >= 10_000) {
    return `${(n / 1000).toFixed(1)}k`
  }
  return n.toLocaleString()
}
