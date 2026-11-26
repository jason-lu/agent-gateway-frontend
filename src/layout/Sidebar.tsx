import { useState } from 'react'
import type { HealthResponse, SessionResponse } from '../api/types'

interface SessionGroup {
  label: string
  items: SessionResponse[]
}

function groupSessions(sessions: SessionResponse[]): SessionGroup[] {
  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000
  const startOfWeek = startOfToday - 7 * 24 * 60 * 60 * 1000

  const buckets: SessionGroup[] = [
    { label: '今天', items: [] },
    { label: '昨天', items: [] },
    { label: '七天内', items: [] },
    { label: '更早', items: [] },
  ]

  const sorted = [...sessions].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  )

  for (const s of sorted) {
    const t = new Date(s.createdAt).getTime()
    if (t >= startOfToday) buckets[0].items.push(s)
    else if (t >= startOfYesterday) buckets[1].items.push(s)
    else if (t >= startOfWeek) buckets[2].items.push(s)
    else buckets[3].items.push(s)
  }

  return buckets.filter((b) => b.items.length > 0)
}

interface SidebarProps {
  sessions: SessionResponse[]
  selectedId: string | null
  titles: Record<string, string>
  health: HealthResponse | null
  busy: boolean
  onSelect: (id: string) => void
  onCreate: (systemPrompt?: string) => Promise<void>
  onDelete: (id: string) => Promise<void>
}

export function Sidebar({
  sessions,
  selectedId,
  titles,
  health,
  busy,
  onSelect,
  onCreate,
  onDelete,
}: SidebarProps) {
  const [composing, setComposing] = useState(false)
  const [systemPrompt, setSystemPrompt] = useState('')
  const [creating, setCreating] = useState(false)

  const groups = groupSessions(sessions)

  async function confirmCreate() {
    setCreating(true)
    try {
      await onCreate(systemPrompt.trim() || undefined)
      setSystemPrompt('')
      setComposing(false)
    } finally {
      setCreating(false)
    }
  }

  return (
    <aside className="sidebar">
      <div className="sidebar-head">
        <div className="brand">
          <div className="brand-badge">a</div>
          <div className="brand-name">
            agent <span>/ gateway</span>
          </div>
        </div>

        <button className="btn btn-primary" style={{ width: '100%' }} onClick={() => setComposing((v) => !v)}>
          + 新建会话
        </button>

        {composing ? (
          <div className="new-session">
            <label className="field-label" htmlFor="system-prompt">
              系统提示词（可选）
            </label>
            <textarea
              id="system-prompt"
              className="textarea"
              rows={3}
              placeholder="例如：回答尽量简短。"
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
            />
            <div className="new-session-actions">
              <button className="btn" onClick={() => setComposing(false)} disabled={creating}>
                取消
              </button>
              <button className="btn btn-primary" onClick={() => void confirmCreate()} disabled={creating}>
                {creating ? <span className="spinner" /> : null}
                创建
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="sidebar-section-title">
        <span>会话</span>
        <span>{sessions.length}</span>
      </div>

      <div className="session-list">
        {busy ? (
          <div className="session-empty">
            <span className="spinner" /> 正在加载…
          </div>
        ) : sessions.length === 0 ? (
          <div className="session-empty">
            还没有会话。
            <br />
            点击上方「新建会话」开始。
          </div>
        ) : (
          groups.map((group) => (
            <div key={group.label} className="session-group">
              <div className="session-group-title">{group.label}</div>
              {group.items.map((s) => (
                <button
                  key={s.id}
                  className={`session-row${s.id === selectedId ? ' active' : ''}`}
                  onClick={() => onSelect(s.id)}
                >
                  <span className="session-row-main">
                    <span className="session-row-title">{s.title || titles[s.id] || formatDate(s.createdAt)}</span>
                    <span className="session-row-meta">
                      <span className="chip">{String(s.messageCount).padStart(2, '0')} msg</span>
                      <span>{formatTime(s.createdAt)}</span>
                    </span>
                  </span>
                  <span
                    className="session-row-delete"
                    role="button"
                    tabIndex={0}
                    aria-label="删除会话"
                    onClick={(e) => {
                      e.stopPropagation()
                      void onDelete(s.id)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.stopPropagation()
                        void onDelete(s.id)
                      }
                    }}
                  >
                    ✕
                  </span>
                </button>
              ))}
            </div>
          ))
        )}
      </div>

      <div className="sidebar-foot">
        <div className="status-row">
          <span
            className={`status-dot ${
              !health ? '' : health.status === 'UP' && health.llmConfigured ? 'up' : 'down'
            }`}
          />
          <span>
            {!health
              ? 'checking…'
              : health.status === 'UP' && health.llmConfigured
                ? 'llm ready'
                : health.llmConfigured
                  ? 'gateway degraded'
                  : 'llm not configured'}
          </span>
        </div>
      </div>
    </aside>
  )
}

function formatDate(value: string): string {
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '会话'
  return `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}:${String(
    d.getMinutes(),
  ).padStart(2, '0')}`
}

function formatTime(value: string): string {
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
