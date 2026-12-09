const protectedContent =
  /(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`|\$\$[\s\S]*?\$\$|\$[^$\n]*\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\))/g

const relationPattern =
  /(^|[^A-Za-z0-9_$])((?:\([^()\n]*\)|[A-Za-z0-9]+)(?:\^\{[^{}\n]+\}|\^-?\d+|\^[A-Za-z])?)\s*(<=>|=\/=|\/=|!=|<=|>=|≠|≤|≥|\\Leftrightarrow|\\neq|\\ne|\\leq|\\le|\\geq|\\ge)(?![A-Za-z])\s*((?:\([^()\n]*\)|[A-Za-z0-9]+)(?:\^\{[^{}\n]+\}|\^-?\d+|\^[A-Za-z])?)(?![A-Za-z0-9])/g

const powersPattern =
  /(^|[^A-Za-z0-9_$])(\([^()\n]+\)|[A-Za-z0-9]+)(\^\{[^{}\n]+\}|\^-?\d+|\^[A-Za-z])(?![A-Za-z0-9])/g

const unicodePowers: Record<string, string> = {
  '⁰': '0',
  '¹': '1',
  '²': '2',
  '³': '3',
  '⁴': '4',
  '⁵': '5',
  '⁶': '6',
  '⁷': '7',
  '⁸': '8',
  '⁹': '9',
  '⁺': '+',
  '⁻': '-',
}

function protectMatches(
  input: string,
  pattern: RegExp,
  replace: (match: string, ...groups: string[]) => string,
): string {
  const protectedMatches: string[] = []
  const protectedInput = input.replace(
    pattern,
    (...matches: (string | number)[]) => {
      const token = `\uE000MATH${protectedMatches.length}\uE001`
      protectedMatches.push(
        replace(
          matches[0] as string,
          ...(matches.slice(1, -2) as string[]),
        ),
      )
      return token
    },
  )

  return protectedInput.replace(/\uE000MATH(\d+)\uE001/g, (_, index: string) =>
    protectedMatches[Number(index)],
  )
}

function readBracedGroup(input: string, start: number): number | null {
  if (input[start] !== '{') return null
  let depth = 0
  for (let index = start; index < input.length; index += 1) {
    if (input[index] === '{') depth += 1
    if (input[index] === '}') {
      depth -= 1
      if (depth === 0) return index + 1
    }
  }
  return null
}

function wrapLatexCommands(input: string): string {
  const commandPattern = /\\(frac|sqrt|overrightarrow)\b/g
  let output = ''
  let cursor = 0
  let match: RegExpExecArray | null

  while ((match = commandPattern.exec(input)) !== null) {
    const argumentCount = match[1] === 'frac' ? 2 : 1
    let end = match.index + match[0].length
    let valid = true
    for (let argument = 0; argument < argumentCount; argument += 1) {
      const groupEnd = readBracedGroup(input, end)
      if (groupEnd === null) {
        valid = false
        break
      }
      end = groupEnd
    }
    if (!valid) continue

    output += input.slice(cursor, match.index)
    output += `$${input.slice(match.index, end)}$`
    cursor = end
    commandPattern.lastIndex = end
  }

  return output + input.slice(cursor)
}

function normalizePlainText(input: string): string {
  let normalized = input.replace(
    /\\vec\s*\{\s*([A-Za-z])\s*([A-Za-z])\s*\}/g,
    String.raw`\overrightarrow{$1$2}`,
  )
  normalized = normalized.replace(
    /\\vec\s*\{\s*([A-Za-z])\s*\}/g,
    String.raw`\overrightarrow{$1}`,
  )
  normalized = protectMatches(
    normalized,
    relationPattern,
    (_match, prefix, left, operator, right) => {
      const relationSymbol =
        operator === '<=>' ||
        operator === String.raw`\Leftrightarrow`
          ? '⇔'
          : operator === '/=' ||
            operator === '=/=' ||
            operator === '!=' ||
            operator === '≠' ||
            operator === String.raw`\neq` ||
            operator === String.raw`\ne`
            ? '≠'
            : operator === '<=' ||
                operator === '≤' ||
                operator === String.raw`\le` ||
                operator === String.raw`\leq`
              ? '≤'
              : '≥'
      return `${prefix}$${left} ${relationSymbol} ${right}$`
    },
  )
  normalized = normalized.replace(
    /=\/=|\/=|!=|<=|>=|<=>|≠|≤|≥|\\(?:Leftrightarrow|neq|ne|leq|le|geq|ge)(?![A-Za-z])/g,
    (operator) => {
      if (operator === '<=>' || operator === String.raw`\Leftrightarrow`) return '⇔'
      if (operator === '<=' || operator === '≤' || operator.startsWith(String.raw`\le`)) {
        return '≤'
      }
      if (operator === '>=' || operator === '≥' || operator.startsWith(String.raw`\ge`)) {
        return '≥'
      }
      return '≠'
    },
  )
  normalized = wrapLatexCommands(normalized)
  normalized = protectMatches(normalized, /\$[^$\n]*\$/g, (formula) => formula)
  normalized = protectMatches(
    normalized,
    powersPattern,
    (_match, prefix, base, exponent) => `${prefix}$${base}${exponent}$`,
  )
  normalized = normalized.replace(
    /(^|[^A-Za-z0-9_$])([A-Za-z0-9)])([⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+)(?![A-Za-z0-9])/g,
    (_, prefix: string, base: string, exponent: string) =>
      `${prefix}$${base}^{${[...exponent].map((digit) => unicodePowers[digit]).join('')}}$`,
  )
  return normalized
}

function normalizeFormula(content: string): string {
  return content
    .replace(/\s*(?:<=>|\\Leftrightarrow(?![A-Za-z])|⇔)\s*/g, ' ⇔ ')
    .replace(/\s*(?:=\/=|\/=|!=|\\neq(?![A-Za-z])|\\ne(?![A-Za-z])|≠)\s*/g, ' ≠ ')
    .replace(/\s*(?:<=|\\leq(?![A-Za-z])|\\le(?![A-Za-z])|≤)\s*/g, ' ≤ ')
    .replace(/\s*(?:>=|\\geq(?![A-Za-z])|\\ge(?![A-Za-z])|≥)\s*/g, ' ≥ ')
    .replace(
      /([A-Za-z0-9)])([⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+)/g,
      (_, base: string, exponent: string) =>
        `${base}^{${[...exponent]
          .map((digit) => unicodePowers[digit])
          .join('')}}`,
    )
}

export function normalizeMath(content: string): string {
  let normalized = ''
  let cursor = 0
  let match: RegExpExecArray | null
  protectedContent.lastIndex = 0

  while ((match = protectedContent.exec(content)) !== null) {
    normalized += normalizePlainText(content.slice(cursor, match.index))
    const part = match[0]
    if (part.startsWith('\\(') && part.endsWith('\\)')) {
      normalized += `$${normalizeFormula(part.slice(2, -2))}$`
    } else if (part.startsWith('\\[') && part.endsWith('\\]')) {
      normalized += `$$${normalizeFormula(part.slice(2, -2))}$$`
    } else if (part.startsWith('$$')) {
      normalized += `$$${normalizeFormula(part.slice(2, -2))}$$`
    } else if (part.startsWith('$')) {
      normalized += `$${normalizeFormula(part.slice(1, -1))}$`
    } else {
      normalized += part
    }
    cursor = match.index + part.length
  }
  normalized += normalizePlainText(content.slice(cursor))
  return normalized
}
