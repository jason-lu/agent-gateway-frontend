import { useEffect, useState } from 'react'
import { AuthImage } from './AuthImage'

/**
 * Fullscreen preview for a chat image. Fits the original into the viewport;
 * clicking it toggles 1:1 actual size (scrollable when larger than the screen).
 * Esc, the × button or a backdrop click closes.
 */
export function ImageLightbox({ src, onClose }: { src: string; onClose: () => void }) {
  const [zoomed, setZoomed] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [onClose])

  return (
    <div
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label="图片预览"
      onClick={onClose}
    >
      <button type="button" className="lightbox-close" onClick={onClose} aria-label="关闭">
        ×
      </button>
      <div
        className={`lightbox-stage${zoomed ? ' zoomed' : ''}`}
        title={zoomed ? '点击适应窗口' : '点击查看原图大小'}
        onClick={(e) => {
          e.stopPropagation()
          setZoomed((z) => !z)
        }}
      >
        <AuthImage className="lightbox-image" src={src} />
      </div>
    </div>
  )
}
