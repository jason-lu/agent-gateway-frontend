import { useState } from 'react'

/** One live tool call as the stream reported it (not persisted to history). */
export interface UiToolCall {
  id: string
  name: string
  status: 'running' | 'ok' | 'error'
  arguments?: string
  result?: string
}

/**
 * Live tool-call rows for one assistant turn: name + status at a glance, with
 * the arguments and result on an expandable panel. Rendered only from stream
 * events — reload the page and they are gone by design.
 */
export function ToolCallList({ tools }: { tools: UiToolCall[] }) {
  if (tools.length === 0) return null
  return (
    <div className="tool-list">
      {tools.map((tool) => (
        <ToolRow key={tool.id} tool={tool} />
      ))}
    </div>
  )
}

function ToolRow({ tool }: { tool: UiToolCall }) {
  // Controlled so a collapsed row stays collapsed when the end event patches
  // in the result while the user is reading something else.
  const [open, setOpen] = useState(false)
  const hasDetail = Boolean(tool.arguments) || tool.result != null
  return (
    <details
      className={`tool-row tool-row-${tool.status}`}
      open={open}
      onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}
    >
      <summary>
        <span className={`tool-dot tool-dot-${tool.status}`} aria-hidden="true" />
        <span className="tool-name">{tool.name}</span>
        <span className={`tool-status tool-status-${tool.status}`}>
          {tool.status === 'running' ? '调用中' : tool.status === 'ok' ? '已完成' : '失败'}
        </span>
        {hasDetail ? <span className="tool-hint">{open ? '收起' : '参数与结果'}</span> : null}
      </summary>
      {hasDetail ? (
        <div className="tool-detail">
          {tool.arguments ? (
            <>
              <div className="tool-detail-label">参数</div>
              <pre className="tool-detail-pre">{prettyJson(tool.arguments)}</pre>
            </>
          ) : null}
          {tool.result != null ? (
            <>
              <div className="tool-detail-label">结果</div>
              <pre className="tool-detail-pre">{tool.result}</pre>
            </>
          ) : null}
        </div>
      ) : null}
    </details>
  )
}

function prettyJson(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2)
  } catch {
    return raw
  }
}
