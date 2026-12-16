import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { downloadAuthedFile, fetchArtifactPreview } from '../lib/export'

/**
 * Modal preview of a tool-generated file. The server converts Office files to
 * PDF (first open can take several seconds) and the browser's built-in PDF
 * viewer renders it from a blob URL, so the JWT never ends up in a URL. On any
 * failure the modal says why and keeps the download button.
 */
export function FilePreview({ href, label, onClose }: { href: string; label: string; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const abort = new AbortController()
    let objectUrl: string | null = null
    fetchArtifactPreview(href, abort.signal)
      .then((blob) => {
        objectUrl = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }))
        setUrl(objectUrl)
      })
      .catch((err) => {
        if (abort.signal.aborted) return
        setError(err instanceof Error ? err.message : String(err))
      })
    return () => {
      abort.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [href])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const download = () => {
    void downloadAuthedFile(href).catch((err) => {
      const reason = err instanceof Error ? err.message : String(err)
      alert(`文件下载失败：${reason}`)
    })
  }

  return createPortal(
    <div className="overlay" onClick={onClose}>
      <div
        className="file-preview"
        role="dialog"
        aria-modal="true"
        aria-label={`预览 ${label}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="file-preview-head">
          <span className="file-preview-name" title={label}>
            {label}
          </span>
          <button type="button" className="btn btn-ghost" onClick={download}>
            下载
          </button>
          <button type="button" className="btn btn-ghost" onClick={onClose} aria-label="关闭预览">
            关闭
          </button>
        </div>
        <div className="file-preview-body">
          {url ? (
            <iframe className="file-preview-frame" src={url} title={label} />
          ) : error ? (
            <div className="file-preview-status">
              <p>{error}</p>
              <button type="button" className="btn btn-primary" onClick={download}>
                下载文件
              </button>
            </div>
          ) : (
            <div className="file-preview-status">正在生成预览…</div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
