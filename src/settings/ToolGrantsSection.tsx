import { useCallback, useEffect, useState } from 'react'
import { api } from '../api/client'
import type { ToolGrant } from '../api/types'

const keyOf = (grant: ToolGrant) => JSON.stringify([grant.scope, grant.server, grant.tool])

/** The tools this account said "always allow" to, with a way to take it back. */
export function ToolGrantsSection() {
  const [grants, setGrants] = useState<ToolGrant[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const reload = useCallback(async () => {
    try {
      setGrants(await api.listToolGrants())
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败')
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  async function revoke(grant: ToolGrant) {
    setBusy(keyOf(grant))
    try {
      await api.revokeToolGrant(grant)
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : '撤销失败')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="settings-pane">
      <p className="dialog-sub">
        助手调用 MCP 工具前会先征求你的同意。选过「始终允许此工具」的工具列在这里，撤销后立即恢复询问。
        修改或删除你自己的 MCP 服务器，会同时清除对它的授权。
      </p>

      {error ? <div className="error-banner">{error}</div> : null}

      <div className="mcp-list">
        {grants === null ? (
          error ? null : <div className="mcp-empty">加载中…</div>
        ) : grants.length === 0 ? (
          <div className="mcp-empty">还没有始终允许的工具。</div>
        ) : (
          grants.map((grant) => (
            <div className="mcp-row" key={keyOf(grant)}>
              <div className="mcp-row-main">
                <div className="mcp-row-name">{grant.tool}</div>
                <div className="mcp-row-detail">
                  {grant.server} · {grant.scope === 'own' ? '我的服务器' : '共享服务器'} ·{' '}
                  {new Date(grant.createdAt).toLocaleDateString('zh-CN')}
                </div>
              </div>
              <div className="mcp-row-actions">
                <button
                  className="btn btn-ghost"
                  disabled={busy === keyOf(grant)}
                  onClick={() => void revoke(grant)}
                >
                  撤销
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
