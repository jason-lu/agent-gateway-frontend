import { useEffect, useState } from 'react'

/**
 * Syntax-highlights one fenced code block via highlight.js (common language
 * set, ~35 languages). Loaded lazily on first use like KaTeX/mermaid, so the
 * chat bundle stays light; once loaded, highlighting is synchronous so a
 * streaming block never flashes back to plain text between deltas. Blocks with
 * no language tag, an unknown one, or very large bodies stay plain text —
 * auto-detection guesses wrong too often on short snippets.
 */
export function CodeHighlight({ lang, code }: { lang: string; code: string }) {
  const [html, setHtml] = useState<string | null>(() => highlightIfLoaded(lang, code))

  useEffect(() => {
    if (hljsModule) {
      setHtml(highlightIfLoaded(lang, code))
      return
    }
    if (!lang) return
    let alive = true
    loadHljs().then(() => {
      if (alive) setHtml(highlightIfLoaded(lang, code))
    })
    return () => {
      alive = false
    }
  }, [lang, code])

  // highlight.js escapes the source and only adds <span class="hljs-*">
  // wrappers, so injecting its output is safe for untrusted LLM text.
  if (html === null) return <code>{code}</code>
  return <code className="hljs" dangerouslySetInnerHTML={{ __html: html }} />
}

type Hljs = typeof import('highlight.js/lib/common').default

const MAX_CHARS = 100_000

let hljsModule: Hljs | null = null
let hljsLoading: Promise<Hljs> | null = null

function loadHljs(): Promise<Hljs> {
  if (!hljsLoading) {
    hljsLoading = import('highlight.js/lib/common').then((m) => {
      hljsModule = m.default
      return m.default
    })
  }
  return hljsLoading
}

function highlightIfLoaded(lang: string, code: string): string | null {
  if (!hljsModule || !lang || code.length > MAX_CHARS) return null
  const language = hljsModule.getLanguage(lang.toLowerCase()) ? lang.toLowerCase() : null
  if (!language) return null
  return hljsModule.highlight(code, { language, ignoreIllegals: true }).value
}
