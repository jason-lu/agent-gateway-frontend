import { useState } from 'react'

/** One live tool call as the stream reported it (not persisted to history). */
export interface UiToolCall {
  id: string
  name: string
  status: 'running' | 'ok' | 'error'
  arguments?: string
  result?: string
  /** Set when a sub-agent made the call; absent for the main chat's own tools. */
  agentId?: string
  runId?: string
}

/** One sub-agent delegation as the stream reported it (`agent` events). */
export interface UiAgentRun {
  runId: string
  agentId: string
  status: 'running' | 'ok' | 'error'
  task: string
  resultPreview?: string
  error?: string
}

/** Orchestrator tools named `delegate_<agentId>` start a sub-agent run. */
export const DELEGATE_PREFIX = 'delegate_'

/**
 * Live tool-call rows for one assistant turn: name + status at a glance, with
 * the arguments and result on an expandable panel. Rendered only from stream
 * events — reload the page and they are gone by design.
 *
 * A sub-agent's activity is nested under the `delegate_<id>` row that started it.
 * The chat runs tools one at a time, so the n-th `delegate_coder` row pairs with
 * the n-th `coder` run; the run's own tool calls carry its `runId`.
 */
export function ToolCallList({ tools, agents = [] }: { tools: UiToolCall[]; agents?: UiAgentRun[] }) {
  const own = tools.filter((t) => !t.agentId)
  if (own.length === 0 && agents.length === 0) return null

  const seen = new Map<string, number>()
  const runFor = (tool: UiToolCall): UiAgentRun | undefined => {
    if (!tool.name.startsWith(DELEGATE_PREFIX)) return undefined
    const agentId = tool.name.slice(DELEGATE_PREFIX.length)
    const n = seen.get(agentId) ?? 0
    seen.set(agentId, n + 1)
    return agents.filter((a) => a.agentId === agentId)[n]
  }

  return (
    <div className="tool-list">
      {own.map((tool) => {
        const run = runFor(tool)
        return (
          <div key={tool.id}>
            <ToolRow tool={tool} />
            {run ? <AgentRun run={run} tools={tools.filter((t) => t.runId === run.runId)} /> : null}
          </div>
        )
      })}
    </div>
  )
}

function AgentRun({ run, tools }: { run: UiAgentRun; tools: UiToolCall[] }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="agent-run">
      <div className="agent-run-head">
        <span className={`tool-dot tool-dot-${run.status}`} aria-hidden="true" />
        <span className="agent-run-name">{run.agentId}</span>
        <span className={`tool-status tool-status-${run.status}`}>
          {run.status === 'running'
            ? `子任务进行中${tools.length ? ` · ${tools.length} 次工具调用` : ''}`
            : run.status === 'ok'
              ? `子任务完成 · ${tools.length} 次工具调用`
              : '子任务失败'}
        </span>
      </div>
      <details className="agent-run-task" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
        <summary>{open ? '收起任务' : `任务：${oneLine(run.task)}`}</summary>
        <pre className="tool-detail-pre">{run.task}</pre>
      </details>
      {tools.length ? (
        <div className="tool-list agent-run-tools">
          {tools.map((tool) => (
            <ToolRow key={tool.id} tool={tool} />
          ))}
        </div>
      ) : null}
      {run.error ? <div className="agent-run-error">{run.error}</div> : null}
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

function oneLine(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > 60 ? `${flat.slice(0, 60)}…` : flat
}

export function prettyJson(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2)
  } catch {
    return raw
  }
}
