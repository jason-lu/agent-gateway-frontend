import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../api/client'
import type { UsageGranularity, UsageStatsResponse, UsageUserSummary } from '../api/types'
import { useIsAdmin } from '../auth/AuthContext'
import { UsageChart } from './UsageChart'

/** Preset windows per granularity; `hours` is the rolling window length. */
const RANGES: Record<UsageGranularity, Array<{ key: string; label: string; hours: number }>> = {
  hour: [
    { key: '24h', label: '近24小时', hours: 24 },
    { key: '72h', label: '近72小时', hours: 72 },
    { key: '7d', label: '近7天', hours: 24 * 7 },
  ],
  day: [
    { key: '7d', label: '近7天', hours: 24 * 7 },
    { key: '30d', label: '近30天', hours: 24 * 30 },
    { key: '90d', label: '近90天', hours: 24 * 90 },
  ],
}

function rangeHours(granularity: UsageGranularity, rangeKey: string): number {
  return RANGES[granularity].find((r) => r.key === rangeKey)?.hours ?? RANGES[granularity][0].hours
}

function formatTokens(n: number): string {
  return n.toLocaleString()
}

/**
 * Token-consumption page: every user reads their own usage; admins can switch
 * the scope to all users or one account, and get the per-user summary table.
 * Buckets follow Asia/Shanghai wall time (server-side).
 */
export function UsagePage() {
  const isAdmin = useIsAdmin()
  const [granularity, setGranularity] = useState<UsageGranularity>('day')
  const [rangeKey, setRangeKey] = useState('30d')
  /** null = my own usage; '' = all users (admin); other = one account (admin). */
  const [scope, setScope] = useState<string | null>(null)
  const [stats, setStats] = useState<UsageStatsResponse | null>(null)
  const [summaries, setSummaries] = useState<UsageUserSummary[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const timeWindow = useMemo(() => {
    const to = new Date()
    const from = new Date(to.getTime() - rangeHours(granularity, rangeKey) * 3600_000)
    return { from: from.toISOString(), to: to.toISOString() }
  }, [granularity, rangeKey])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const query = { granularity, from: timeWindow.from, to: timeWindow.to }
      const statsPromise =
        scope === null
          ? api.usage(query)
          : api.adminUsage(scope === '' ? query : { ...query, user: scope })
      const summariesPromise = isAdmin
        ? api.adminUsageUsers({ from: timeWindow.from, to: timeWindow.to })
        : Promise.resolve(null)
      const [nextStats, nextSummaries] = await Promise.all([statsPromise, summariesPromise])
      setStats(nextStats)
      setSummaries(nextSummaries)
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [granularity, timeWindow, scope, isAdmin])

  useEffect(() => {
    void load()
  }, [load])

  const switchGranularity = (g: UsageGranularity) => {
    setGranularity(g)
    setRangeKey(RANGES[g][0].key)
  }

  const scopeLabel =
    scope === null ? '我的用量' : scope === '' ? '所有用户' : scope

  return (
    <div className="admin">
      <div className="admin-inner">
        <h1>用量统计</h1>
        <p className="admin-sub">
          token 消耗按{granularity === 'day' ? '天' : '小时'}汇总（北京时间），含对话与后台记忆压缩的消耗。
        </p>

        <div className="usage-controls">
          <div className="usage-seg">
            <button
              className={granularity === 'day' ? 'active' : ''}
              onClick={() => switchGranularity('day')}
            >
              按天
            </button>
            <button
              className={granularity === 'hour' ? 'active' : ''}
              onClick={() => switchGranularity('hour')}
            >
              按小时
            </button>
          </div>
          <div className="usage-seg">
            {RANGES[granularity].map((r) => (
              <button
                key={r.key}
                className={rangeKey === r.key ? 'active' : ''}
                onClick={() => setRangeKey(r.key)}
              >
                {r.label}
              </button>
            ))}
          </div>
          {isAdmin ? (
            <div className="usage-seg">
              <button className={scope === null ? 'active' : ''} onClick={() => setScope(null)}>
                我的
              </button>
              <button className={scope === '' ? 'active' : ''} onClick={() => setScope('')}>
                所有用户
              </button>
            </div>
          ) : null}
        </div>

        {error ? (
          <div className="error-banner">{error}</div>
        ) : null}

        {stats ? (
          <>
            <div className="usage-cards">
              <div className="usage-card">
                <div className="usage-card-label">{scopeLabel} · 总消耗</div>
                <div className="usage-card-value">{formatTokens(stats.totals.totalTokens)}</div>
              </div>
              <div className="usage-card">
                <div className="usage-card-label">输入 tokens</div>
                <div className="usage-card-value">{formatTokens(stats.totals.promptTokens)}</div>
              </div>
              <div className="usage-card">
                <div className="usage-card-label">输出 tokens</div>
                <div className="usage-card-value">{formatTokens(stats.totals.completionTokens)}</div>
              </div>
              <div className="usage-card">
                <div className="usage-card-label">推理 tokens</div>
                <div className="usage-card-value">{formatTokens(stats.totals.reasoningTokens)}</div>
              </div>
              <div className="usage-card">
                <div className="usage-card-label">缓存命中</div>
                <div className="usage-card-value">{formatTokens(stats.totals.cachedTokens)}</div>
              </div>
            </div>

            <div className="usage-chart-wrap">
              {loading ? (
                <div className="center-fill" style={{ minHeight: 220 }}>
                  <span className="spinner" /> 加载中…
                </div>
              ) : stats.buckets.length === 0 ? (
                <div className="center-fill usage-empty">该时间范围内没有消耗记录。</div>
              ) : (
                <UsageChart buckets={stats.buckets} />
              )}
            </div>
          </>
        ) : loading ? (
          <div className="center-fill" style={{ minHeight: 220 }}>
            <span className="spinner" /> 加载用量…
          </div>
        ) : null}

        {isAdmin && summaries !== null ? (
          <section className="admin-users">
            <h2>各用户消耗</h2>
            <p className="admin-sub">点击行查看该用户的消耗曲线。</p>
            {summaries.length === 0 ? (
              <div className="error-banner">该时间范围内没有消耗记录。</div>
            ) : (
              <table className="table usage-table">
                <thead>
                  <tr>
                    <th>用户名</th>
                    <th>总消耗</th>
                    <th>输入</th>
                    <th>输出</th>
                    <th>最近使用</th>
                  </tr>
                </thead>
                <tbody>
                  {summaries.map((u) => (
                    <tr
                      key={u.username}
                      className={scope === u.username ? 'usage-row-active' : 'usage-row'}
                      onClick={() => setScope(u.username)}
                    >
                      <td>
                        <span className="mono">{u.username}</span>
                      </td>
                      <td>{formatTokens(u.totalTokens)}</td>
                      <td>{formatTokens(u.promptTokens)}</td>
                      <td>{formatTokens(u.completionTokens)}</td>
                      <td className="usage-dim">
                        {u.lastUsedAt ? new Date(u.lastUsedAt).toLocaleString() : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        ) : null}
      </div>
    </div>
  )
}
