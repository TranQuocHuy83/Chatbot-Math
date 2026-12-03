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

function MarkdownMessage({ content }: MarkdownMessageProps) {
  const parts = splitMessage(content)
  if (!parts) {
    return (
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
      >
        {content}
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
