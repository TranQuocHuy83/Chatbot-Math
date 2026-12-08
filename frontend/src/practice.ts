type Rational = {
  numerator: bigint
  denominator: bigint
}

type Polynomial = Map<string, Rational>
type Token = { type: 'number' | 'identifier' | 'operator'; value: string }

const MAX_EXPRESSION_LENGTH = 300
const MAX_NUMBER_LENGTH = 24
const MAX_TOKENS = 160
const MAX_TERMS = 256
const MAX_POWER = 8

function gcd(left: bigint, right: bigint): bigint {
  let a = left < 0n ? -left : left
  let b = right < 0n ? -right : right
  while (b !== 0n) {
    const remainder = a % b
    a = b
    b = remainder
  }
  return a
}

function rational(numerator: bigint, denominator = 1n): Rational {
  if (denominator === 0n) throw new Error('Division by zero')
  const sign = denominator < 0n ? -1n : 1n
  const divisor = gcd(numerator, denominator)
  return {
    numerator: (numerator / divisor) * sign,
    denominator: (denominator / divisor) * sign,
  }
}

function addRational(left: Rational, right: Rational): Rational {
  return rational(
    left.numerator * right.denominator +
      right.numerator * left.denominator,
    left.denominator * right.denominator,
  )
}

function multiplyRational(left: Rational, right: Rational): Rational {
  return rational(
    left.numerator * right.numerator,
    left.denominator * right.denominator,
  )
}

function divideRational(left: Rational, right: Rational): Rational {
  return rational(
    left.numerator * right.denominator,
    left.denominator * right.numerator,
  )
}

function monomialKey(powers: Map<string, number>): string {
  return [...powers.entries()]
    .filter(([, power]) => power > 0)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([name, power]) => `${name}^${power}`)
    .join('*')
}

function parseMonomial(key: string): Map<string, number> {
  const powers = new Map<string, number>()
  if (!key) return powers
  for (const part of key.split('*')) {
    const [name, exponent] = part.split('^')
    powers.set(name, Number(exponent))
  }
  return powers
}

function addPolynomials(left: Polynomial, right: Polynomial): Polynomial {
  const result = new Map(left)
  for (const [key, coefficient] of right) {
    const sum = addRational(result.get(key) ?? rational(0n), coefficient)
    if (sum.numerator === 0n) result.delete(key)
    else result.set(key, sum)
  }
  if (result.size > MAX_TERMS) throw new Error('Expression is too large')
  return result
}

function multiplyPolynomials(left: Polynomial, right: Polynomial): Polynomial {
  const result: Polynomial = new Map()
  for (const [leftKey, leftCoefficient] of left) {
    for (const [rightKey, rightCoefficient] of right) {
      const powers = parseMonomial(leftKey)
      for (const [name, power] of parseMonomial(rightKey)) {
        const sum = (powers.get(name) ?? 0) + power
        if (sum > MAX_POWER) throw new Error('Exponent is too large')
        powers.set(name, sum)
      }
      const key = monomialKey(powers)
      const product = multiplyRational(leftCoefficient, rightCoefficient)
      const sum = addRational(result.get(key) ?? rational(0n), product)
      if (sum.numerator === 0n) result.delete(key)
      else result.set(key, sum)
      if (result.size > MAX_TERMS) throw new Error('Expression is too large')
    }
  }
  return result
}

function divideByConstant(
  numerator: Polynomial,
  denominator: Polynomial,
): Polynomial {
  if (denominator.size !== 1 || !denominator.has('')) {
    throw new Error('Only division by constants is supported')
  }
  const divisor = denominator.get('')!
  if (divisor.numerator === 0n) throw new Error('Division by zero')
  return new Map(
    [...numerator.entries()].map(([key, coefficient]) => [
      key,
      divideRational(coefficient, divisor),
    ]),
  )
}

function powerPolynomial(value: Polynomial, exponent: Polynomial): Polynomial {
  if (exponent.size !== 1 || !exponent.has('')) {
    throw new Error('Exponent must be a constant')
  }
  const power = exponent.get('')!
  if (
    power.denominator !== 1n ||
    power.numerator < 0n ||
    power.numerator > BigInt(MAX_POWER)
  ) {
    throw new Error('Exponent is out of range')
  }
  let result: Polynomial = new Map([['', rational(1n)]])
  for (let index = 0; index < Number(power.numerator); index += 1) {
    result = multiplyPolynomials(result, value)
  }
  return result
}

function tokenize(source: string): Token[] {
  const tokens: Token[] = []
  let remaining = source
  while (remaining.length > 0) {
    if (/^\s+$/.test(remaining)) break
    const match =
      /^\s*(?:(\d+(?:\.\d+)?)|([a-zA-Z][a-zA-Z0-9]*)|(\*\*|[+\-*/^()]))/.exec(
        remaining,
      )
    if (!match) throw new Error('Unsupported character')
    const value = match[1] ?? match[2] ?? match[3]
    if (match[1] && value.length > MAX_NUMBER_LENGTH) {
      throw new Error('Number is too large')
    }
    tokens.push({
      type: match[1] ? 'number' : match[2] ? 'identifier' : 'operator',
      value: value === '**' ? '^' : value,
    })
    remaining = remaining.slice(match[0].length)
    if (tokens.length > MAX_TOKENS) throw new Error('Too many tokens')
  }
  return tokens
}

function parsePolynomial(source: string): Polynomial {
  if (!source.trim() || source.length > MAX_EXPRESSION_LENGTH) {
    throw new Error('Expression is empty or too long')
  }
  const normalized = source
    .replace(/[−–]/g, '-')
    .replace(/[×·]/g, '*')
    .replace(/÷/g, '/')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
  const tokens = tokenize(normalized)
  let position = 0
  const peek = () => tokens[position]
  const consume = () => tokens[position++]
  const constant = (value: bigint): Polynomial =>
    value === 0n ? new Map() : new Map([['', rational(value)]])

  const parsePrimary = (): Polynomial => {
    const token = consume()
    if (!token) throw new Error('Expected a value')
    if (token.type === 'number') {
      const [whole, decimal = ''] = token.value.split('.')
      const coefficient = rational(
        BigInt(`${whole}${decimal}`),
        10n ** BigInt(decimal.length),
      )
      return coefficient.numerator === 0n
        ? new Map()
        : new Map([['', coefficient]])
    }
    if (token.type === 'identifier') {
      return new Map([[`${token.value}^1`, rational(1n)]])
    }
    if (token.value === '(') {
      const value = parseSum()
      if (consume()?.value !== ')') throw new Error('Unclosed parenthesis')
      return value
    }
    throw new Error('Expected a value')
  }

  const parsePower = (): Polynomial => {
    const value = parsePrimary()
    if (peek()?.value !== '^') return value
    consume()
    return powerPolynomial(value, parseUnary())
  }

  const parseUnary = (): Polynomial => {
    if (peek()?.value === '+') {
      consume()
      return parseUnary()
    }
    if (peek()?.value === '-') {
      consume()
      return multiplyPolynomials(constant(-1n), parseUnary())
    }
    return parsePower()
  }

  const startsValue = (token: Token | undefined) =>
    token?.type === 'number' ||
    token?.type === 'identifier' ||
    token?.value === '('

  const parseProduct = (): Polynomial => {
    let value = parseUnary()
    while (true) {
      const operator = peek()?.value
      if (operator === '*' || operator === '/') {
        consume()
        const right = parseUnary()
        value =
          operator === '*'
            ? multiplyPolynomials(value, right)
            : divideByConstant(value, right)
      } else if (startsValue(peek())) {
        value = multiplyPolynomials(value, parseUnary())
      } else {
        return value
      }
    }
  }

  const parseSum = (): Polynomial => {
    let value = parseProduct()
    while (peek()?.value === '+' || peek()?.value === '-') {
      const operator = consume().value
      const right = parseProduct()
      value = addPolynomials(
        value,
        operator === '-'
          ? multiplyPolynomials(constant(-1n), right)
          : right,
      )
    }
    return value
  }

  const result = parseSum()
  if (position !== tokens.length) throw new Error('Unexpected token')
  return result
}

function samePolynomial(left: Polynomial, right: Polynomial): boolean {
  if (left.size !== right.size) return false
  for (const [key, value] of left) {
    const other = right.get(key)
    if (
      !other ||
      value.numerator !== other.numerator ||
      value.denominator !== other.denominator
    ) {
      return false
    }
  }
  return true
}

export function answersEquivalent(submitted: string, expected: string): boolean {
  const left = submitted.trim()
  const right = expected.trim()
  if (!left || !right) return false
  try {
    return samePolynomial(parsePolynomial(left), parsePolynomial(right))
  } catch {
    return left.replace(/\s+/g, '') === right.replace(/\s+/g, '')
  }
}
