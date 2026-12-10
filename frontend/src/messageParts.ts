import { parseVisualizationJson } from './visualizations.ts'

export type MessagePart =
  | { type: 'markdown'; content: string }
  | {
      type: 'visualization'
      spec: NonNullable<ReturnType<typeof parseVisualizationJson>>
    }

export function splitMessage(content: string): MessagePart[] | null {
  const jsonFence =
    /```(?:json[ \t]*\r?\n|[ \t]*\r?\n)([\s\S]*?)\r?\n```/gi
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
