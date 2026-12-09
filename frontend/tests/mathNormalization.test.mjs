import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { normalizeMath } from '../src/mathNormalization.ts'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ReactMarkdown from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import katex from 'katex'

function renderInlineMath(content) {
  return [...content.matchAll(/\$([^$\n]+)\$/g)].map((match) =>
    katex.renderToString(match[1], { throwOnError: true }),
  )
}

function renderChatMarkdown(content) {
  return renderToStaticMarkup(
    createElement(
      ReactMarkdown,
      {
        remarkPlugins: [remarkGfm, remarkMath],
        rehypePlugins: [rehypeKatex],
      },
      content,
    ),
  )
}

test('normalizes and KaTeX-renders the requested notation', () => {
  const cases = [
    ['x^2', 'msupsub'],
    ['x^{10}', 'msupsub'],
    ['(x+1)^2', 'msupsub'],
    ['a /= b', '≠'],
    ['a != b', '≠'],
    ['a =/= b', '≠'],
    ['a <= b', '≤'],
    ['a >= b', '≥'],
    ['a ≤ b', '≤'],
    ['a ≥ b', '≥'],
    ['a <=> b', '⇔'],
    ['x²', 'msupsub'],
    [String.raw`\frac{a}{b}`, 'mfrac'],
    [String.raw`\sqrt{x}`, 'sqrt'],
    [String.raw`\overrightarrow{AB}`, 'mover'],
  ]

  for (const [input, expectedHtml] of cases) {
    const normalized = normalizeMath(input)
    assert.match(normalized, /^\$.*\$$/, `Expected math delimiters for ${input}`)
    assert.ok(
      renderInlineMath(normalized).some((html) => html.includes(expectedHtml)),
      `Expected KaTeX output ${expectedHtml} for ${input}`,
    )
  }
})

test('normalizes quiz text and converts alternate math delimiters', () => {
  const quiz =
    'Câu hỏi: So sánh x^2, x^{10}, (x+1)^2, a /= b, a != b, a <= b, a >= b, x², ' +
    String.raw`\frac{a}{b}, \sqrt{x}, \overrightarrow{AB}.`
  const normalized = normalizeMath(quiz)

  assert.equal(renderInlineMath(normalized).length, 11)
  assert.equal(normalizeMath(String.raw`\(x^2\)`), '$x^2$')
  assert.equal(normalizeMath(String.raw`\[x^2\]`), '$$x^2$$')
})

test('repairs malformed notation inside an existing LaTeX formula', () => {
  const screenshotEquation = String.raw`$2x² - 3x - 5 /= 0$`
  const normalized = normalizeMath(screenshotEquation)

  assert.equal(normalized, '$2x^{2} - 3x - 5 ≠ 0$')
  assert.ok(renderInlineMath(normalized)[0].includes('≠'))
  assert.ok(renderInlineMath(normalized)[0].includes('msupsub'))

  const unwrappedEquation = normalizeMath('2x² - 3x - 5 /= 0')
  assert.ok(unwrappedEquation.includes('≠'))
  assert.ok(!unwrappedEquation.includes('/='))
  assert.ok(!unwrappedEquation.includes(String.raw`\neq`))
  assert.ok(renderChatMarkdown(unwrappedEquation).includes('≠'))

  const malformedRelations = String.raw`$a =/= b, a <=> b, a ≤ b, a ≥ b$`
  const normalizedRelations = normalizeMath(malformedRelations)
  assert.equal(
    normalizedRelations,
    '$a ≠ b, a ⇔ b, a ≤ b, a ≥ b$',
  )
  const relationHtml = renderInlineMath(normalizedRelations)[0]
  assert.ok(relationHtml.includes('≠'))
  assert.ok(relationHtml.includes('⇔'))
  assert.ok(relationHtml.includes('≤'))
  assert.ok(relationHtml.includes('≥'))

  const setNotation = String.raw`$x \in \mathbb{R} \setminus \left\{ -1, \frac{5}{2} \right\}$`
  assert.equal(normalizeMath(setNotation), setNotation)
  const plainSetNotation = normalizeMath(
    String.raw`x \in \mathbb{R} \setminus \left\{ -1, \frac{5}{2} \right\}`,
  )
  assert.ok(plainSetNotation.includes(String.raw`\left\{`))
  assert.ok(!plainSetNotation.includes('≤ft'))
})

test('renders the screenshot equation through the chat Markdown pipeline', () => {
  const content = normalizeMath(String.raw`$2x² - 3x - 5 /= 0$`)
  const html = renderChatMarkdown(content)

  assert.equal(content, '$2x^{2} - 3x - 5 ≠ 0$')
  assert.match(html, /class="katex"/)
  assert.match(html, /<mo mathvariant="normal">≠<\/mo>/)
  assert.match(html, /class="msupsub"/)
  assert.match(html, /class="sizing reset-size6 size3/)
})

test('KaTeX CSS includes the exponent size rule used by its renderer', () => {
  const css = readFileSync(
    new URL('../node_modules/katex/dist/katex.min.css', import.meta.url),
    'utf8',
  )

  assert.match(css, /\.katex \.sizing\.reset-size6\.size3\{font-size:\.7em\}/)
})

test('leaves existing formulas and inline or fenced code unchanged', () => {
  const content = [
    String.raw`Already correct: $x^2$ and $\overrightarrow{AB}$.`,
    '`x^2 /=`',
    '```text',
    'x^2 /=',
    '```',
  ].join('\n')

  assert.equal(normalizeMath(content), content)
})
