import { Fragment, Suspense, lazy, useEffect, useRef } from 'react'
import ReactMarkdown from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import 'katex/dist/katex.min.css'
import { parseVisualizationJson } from './visualizations'

type MarkdownMessageProps = {
  content: string
}

const InteractiveVisualization = lazy(() => import('./InteractiveVisualization'))

function CopyableMarkdown({ content }: MarkdownMessageProps) {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const controls: HTMLButtonElement[] = []
    const formulas = container.querySelectorAll<HTMLElement>('.katex')
    for (const formula of formulas) {
      const source = formula.querySelector(
        'annotation[encoding="application/x-tex"]',
      )?.textContent
      if (!source) continue

      const displayFormula = formula.closest<HTMLElement>('.katex-display')
      const anchor = displayFormula ?? formula
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'math-copy-button'
      button.textContent = 'Chép'
      button.setAttribute('aria-label', 'Sao chép công thức LaTeX')
      button.title = 'Sao chép công thức LaTeX'
      button.addEventListener('click', () => {
        void (async () => {
          try {
            if (navigator.clipboard?.writeText) {
              await navigator.clipboard.writeText(source)
            } else {
              const textarea = document.createElement('textarea')
              textarea.value = source
              textarea.setAttribute('readonly', '')
              textarea.style.position = 'fixed'
              textarea.style.opacity = '0'
              document.body.append(textarea)
              try {
                textarea.select()
                const copied = document.execCommand('copy')
                if (!copied) throw new Error('Clipboard copy was rejected.')
              } finally {
                textarea.remove()
              }
            }
            button.textContent = 'Đã chép'
            window.setTimeout(() => {
              button.textContent = 'Chép'
            }, 1500)
          } catch {
            button.textContent = 'Lỗi chép'
            window.setTimeout(() => {
              button.textContent = 'Chép'
            }, 2000)
          }
        })()
      })
      anchor.insertAdjacentElement('afterend', button)
      controls.push(button)
    }

    return () => controls.forEach((button) => button.remove())
  }, [content])

  return (
    <div ref={containerRef} className="markdown-copy-container">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}

type MessagePart =
  | { type: 'markdown'; content: string }
  | { type: 'visualization'; spec: NonNullable<ReturnType<typeof parseVisualizationJson>> }

function splitMessage(content: string): MessagePart[] | null {
  const jsonFence = /```json[ \t]*\r?\n([\s\S]*?)\r?\n```/gi
  const parts: MessagePart[] = []
  let cursor = 0
  let match: RegExpExecArray | null

  while ((match = jsonFence.exec(content)) !== null) {
    const spec = parseVisualizationJson(match[1])
    if (!spec) continue

    if (match.index > cursor) {
      parts.push({
        type: 'markdown',
        content: content.slice(cursor, match.index),
      })
    }
    parts.push({ type: 'visualization', spec })
    cursor = match.index + match[0].length
  }

  if (cursor === 0) return null
  if (cursor < content.length) {
    parts.push({ type: 'markdown', content: content.slice(cursor) })
  }
  return parts
}

function normalizeVectorLatex(content: string): string {
  return content
    .replace(/\\vec\s*\{\s*([A-Za-z])\s*([A-Za-z])\s*\}/g, '\\overrightarrow{$1$2}')
    .replace(/\\vec\s*\{\s*([A-Za-z])\s*\}/g, '\\overrightarrow{$1}')
}

function normalizeCalculationLayout(content: string): string {
  return content
    .split(/\r?\n/)
    .map((line) => {
      const formulas = Array.from(line.matchAll(/\$([^$\n]+)\$/g), (match) => match[1])
      const outsideFormula = line.replace(/\$[^$\n]+\$/g, '')
      if (
        formulas.length >= 2 &&
        /^[\s;,.，、:：-]*$/.test(outsideFormula)
      ) {
        return formulas
          .map((formula) => `$$\n${formula.trim()}\n$$`)
          .join('\n\n')
      }
      return line
    })
    .join('\n\n')
}

function MarkdownMessage({ content }: MarkdownMessageProps) {
  const normalizedContent = normalizeCalculationLayout(normalizeVectorLatex(content))
  const parts = splitMessage(normalizedContent)
  if (!parts) {
    return <CopyableMarkdown content={normalizedContent} />
  }

  return (
    <>
      {parts.map((part, index) => (
        <Fragment key={index}>
          {part.type === 'markdown' ? (
            <CopyableMarkdown content={part.content} />
          ) : (
            <Suspense
              fallback={
                <p className="visualization-loading" role="status">
                  Đang dựng hình tương tác...
                </p>
              }
            >
              <InteractiveVisualization spec={part.spec} />
            </Suspense>
          )}
        </Fragment>
      ))}
    </>
  )
}

export default MarkdownMessage
