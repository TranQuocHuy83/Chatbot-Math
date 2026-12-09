import { Fragment, Suspense, lazy } from 'react'
import type { ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import 'katex/dist/katex.min.css'
import { normalizeMath } from './mathNormalization'
import { parseVisualizationJson } from './visualizations'

type MarkdownMessageProps = {
  content: string
  inline?: boolean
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

function normalizeCalculationLayout(content: string): string {
  let fenceMarker: string | null = null
  const normalizedLines: Array<{ text: string; inCode: boolean }> = []
  for (const line of content.split(/\r?\n/)) {
    const fence = /^\s*(```+|~~~+)/.exec(line)?.[1]
    if (fenceMarker) {
      normalizedLines.push({ text: line, inCode: true })
      if (
        fence &&
        fence[0] === fenceMarker[0] &&
        fence.length >= fenceMarker.length
      ) {
        fenceMarker = null
      }
      continue
    }
    if (fence) {
      fenceMarker = fence
      normalizedLines.push({ text: line, inCode: true })
      continue
    }
    const formulas = Array.from(line.matchAll(/\$([^$\n]+)\$/g), (match) => match[1])
    const outsideFormula = line.replace(/\$[^$\n]+\$/g, '')
    const text =
      formulas.length >= 2 && /^[\s;,.，、:：-]*$/.test(outsideFormula)
        ? formulas.map((formula) => `$$\n${formula.trim()}\n$$`).join('\n\n')
        : line
    normalizedLines.push({ text, inCode: false })
  }
  return normalizedLines
    .map((line, index) => {
      if (index === 0) return line.text
      const previous = normalizedLines[index - 1]
      return `${previous.inCode && line.inCode ? '\n' : '\n\n'}${line.text}`
    })
    .join('')
}

function MarkdownMessage({ content, inline = false }: MarkdownMessageProps) {
  const normalizedContent = normalizeCalculationLayout(normalizeMath(content))
  const components = inline
    ? { p: ({ children }: { children?: ReactNode }) => <>{children}</> }
    : undefined
  const parts = splitMessage(normalizedContent)
  if (!parts) {
    return (
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={components}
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
              components={components}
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
