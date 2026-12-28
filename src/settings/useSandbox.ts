import { useCallback, useEffect, useState } from 'react'
import { api } from '../api/client'
import type { SandboxStatus } from '../api/types'

const POLL_MS = 1500

/** The caller's sandbox, followed while a change is in progress. */
export function useSandbox() {
  const [status, setStatus] = useState<SandboxStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const run = useCallback(async (call: () => Promise<SandboxStatus>) => {
    setBusy(true)
    try {
      setStatus(await call())
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败')
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    void run(api.sandbox)
  }, [run])

  const pending = status?.state === 'pending'
  useEffect(() => {
    if (!pending) return
    const timer = window.setInterval(() => {
      // A missed poll doesn't matter, the next one follows.
      api.sandbox().then(setStatus).catch(() => {})
    }, POLL_MS)
    return () => window.clearInterval(timer)
  }, [pending])

  return {
    status,
    /** What to tell the user: a failed request, or why the server could not do it. */
    problem: error ?? (status ? failure(status) : null),
    busy: busy || pending,
    turnOn: () => run(() => api.setSandbox(true)),
    turnOff: () => run(() => api.setSandbox(false)),
    deleteFiles: () => run(api.deleteSandbox),
  }
}

function failure(status: SandboxStatus): string | null {
  switch (status.error) {
    case 'disk':
      return '服务器磁盘空间不足，暂时无法开启，请联系管理员。'
    case 'failed':
      return '上次操作没有成功，可以重试；如果仍然失败，请联系管理员。'
    case 'timeout':
      return '服务器没有响应上次操作，请联系管理员。'
    default:
      // "full" is told from the current state: a place may be free again.
      return null
  }
}
