import { Fragment, Suspense, lazy } from 'react'
import type { ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import 'katex/dist/katex.min.css'
import { normalizeMath } from './mathNormalization'
import { splitMessage } from './messageParts'

type MarkdownMessageProps = {
  content: string
  inline?: boolean
}

const InteractiveVisualization = lazy(() => import('./InteractiveVisualization'))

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
