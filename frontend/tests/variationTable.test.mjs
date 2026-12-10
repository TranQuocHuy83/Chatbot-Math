import assert from 'node:assert/strict'
import test from 'node:test'
import { splitMessage } from '../src/messageParts.ts'
import { parseVisualizationJson } from '../src/visualizations.ts'

test('parses a structured variation table', () => {
  const spec = parseVisualizationJson(
    JSON.stringify({
      type: 'variationTable',
      xValues: ['-\\infty', '0', '2', '+\\infty'],
      derivativeSigns: ['', '+', '0', '-', '0', '+', ''],
      functionCells: [
        { index: 0, value: '-\\infty', direction: 'up' },
        { index: 1, value: '1', direction: 'down' },
        { index: 2, value: '-3', direction: 'up' },
        { index: 3, value: '+\\infty' },
      ],
    }),
  )

  assert.equal(spec?.type, 'variationTable')
  assert.equal(spec?.derivativeSigns.length, 7)
  assert.equal(spec?.derivativeSigns[0], '')
  assert.equal(spec?.derivativeSigns.at(-1), '')
  assert.equal(spec?.functionCells.length, 4)
})

test('rejects malformed variation table dimensions and indices', () => {
  const base = {
    type: 'variationTable',
    xValues: ['-\\infty', '0', '+\\infty'],
    derivativeSigns: ['', '+', '0', '-', '0', '+', ''],
    functionCells: [
      { index: 0, value: '-\\infty' },
      { index: 2, value: '1' },
      { index: 2, value: '+\\infty' },
    ],
  }

  assert.equal(parseVisualizationJson(JSON.stringify(base)), null)
  assert.equal(
    parseVisualizationJson(
      JSON.stringify({ ...base, derivativeSigns: ['', '+', '0'] }),
    ),
    null,
  )
})

test('renders a variation table from a plain JSON fence', () => {
  const source = [
    'Bảng biến thiên:',
    '',
    '```',
    JSON.stringify({
      type: 'variationTable',
      xValues: ['-\\infty', '0', '2', '+\\infty'],
      derivativeSigns: ['+', '0', '-', '0', '+'],
      functionCells: [
        { index: 0, value: '-\\infty', direction: 'up' },
        { index: 1, value: '1', direction: 'down' },
        { index: 2, value: '-3', direction: 'up' },
        { index: 3, value: '+\\infty' },
      ],
    }),
    '```',
  ].join('\n')

  const parts = splitMessage(source)
  assert.equal(parts?.length, 2)
  assert.equal(parts?.[1]?.type, 'visualization')
  if (parts?.[1]?.type !== 'visualization') return
  assert.equal(parts[1].spec.type, 'variationTable')
  assert.deepEqual(parts[1].spec.derivativeSigns, ['', '+', '0', '-', '0', '+', ''])
})
