import { Fragment, Suspense, lazy } from 'react'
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
    return (
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
      >
        {normalizedContent}
      </ReactMarkdown>
    )
  }

  return (
    <>
      {parts.map((part, index) => (
        <Fragment key={index}>
          {part.type === 'markdown' ? (
            <ReactMarkdown
              remarkPlugins={[remarkGfm, remarkMath]}
              rehypePlugins={[rehypeKatex]}
            >
              {part.content}
            </ReactMarkdown>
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
