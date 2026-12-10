export type PlotVisualization = {
  type: 'plot'
  functions: string[]
  xRange: [number, number]
  yRange?: [number, number]
}

export type GeometryVisualization = {
  type: 'geometry'
  points: Array<{ name: string; x: number; y: number }>
  segments: Array<{ from: string; to: string }>
  vectors: Array<{ name: string; from: [number, number]; to: [number, number] }>
  operation?: 'sum' | 'difference'
}

export type Geometry3DVisualization = {
  type: 'geometry3d'
  shape:
    | 'cube'
    | 'cuboid'
    | 'box'
    | 'pyramid'
    | 'prism'
    | 'cone'
    | 'cylinder'
    | 'sphere'
  width?: number
  height?: number
  depth?: number
  radius?: number
  title?: string
}

export type VariationTableVisualization = {
  type: 'variationTable'
  xValues: string[]
  derivativeSigns: string[]
  functionCells: Array<{
    index: number
    value: string
    direction?: 'up' | 'down'
  }>
}

export type VisualizationSpec =
  | PlotVisualization
  | GeometryVisualization
  | Geometry3DVisualization
  | VariationTableVisualization

const ALLOWED_FUNCTIONS = new Set([
  'x',
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'sinh',
  'cosh',
  'tanh',
  'sqrt',
  'abs',
  'ln',
  'log',
  'exp',
  'pi',
  'e',
])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isRange(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every(
      (item) =>
        typeof item === 'number' && Number.isFinite(item) && Math.abs(item) <= 10000,
    ) &&
    value[0] < value[1]
  )
}

function isCoordinatePair(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every(
      (item) =>
        typeof item === 'number' && Number.isFinite(item) && Math.abs(item) <= 10000,
    )
  )
}

function isName(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z][A-Za-z0-9_]{0,7}$/.test(value)
}

function isSafeFunction(value: unknown): value is string {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value.length > 160 ||
    !/^[0-9A-Za-z+\-*/^().,\s]+$/.test(value)
  ) {
    return false
  }

  return [...value.matchAll(/[A-Za-z]+/g)].every(([name]) =>
    ALLOWED_FUNCTIONS.has(name.toLowerCase()),
  )
}

function parsePlot(value: Record<string, unknown>): PlotVisualization | null {
  if (
    !Array.isArray(value.functions) ||
    value.functions.length === 0 ||
    value.functions.length > 4 ||
    !value.functions.every(isSafeFunction) ||
    !isRange(value.xRange) ||
    (value.yRange !== undefined && !isRange(value.yRange))
  ) {
    return null
  }

  return {
    type: 'plot',
    functions: value.functions,
    xRange: value.xRange,
    ...(value.yRange ? { yRange: value.yRange } : {}),
  }
}

function parseGeometry(
  value: Record<string, unknown>,
): GeometryVisualization | null {
  const rawPoints = value.points ?? []
  const rawSegments = value.segments ?? []
  const rawVectors = value.vectors ?? []

  if (
    !Array.isArray(rawPoints) ||
    rawPoints.length > 20 ||
    !Array.isArray(rawSegments) ||
    rawSegments.length > 30 ||
    !Array.isArray(rawVectors) ||
    rawVectors.length > 10
  ) {
    return null
  }

  const points: GeometryVisualization['points'] = []
  const pointNames = new Set<string>()
  for (const point of rawPoints) {
    if (
      !isRecord(point) ||
      !isName(point.name) ||
      pointNames.has(point.name) ||
      typeof point.x !== 'number' ||
      !Number.isFinite(point.x) ||
      Math.abs(point.x) > 10000 ||
      typeof point.y !== 'number' ||
      !Number.isFinite(point.y) ||
      Math.abs(point.y) > 10000
    ) {
      return null
    }

    pointNames.add(point.name)
    points.push({ name: point.name, x: point.x, y: point.y })
  }

  const segments: GeometryVisualization['segments'] = []
  for (const segment of rawSegments) {
    if (
      !isRecord(segment) ||
      typeof segment.from !== 'string' ||
      typeof segment.to !== 'string' ||
      !pointNames.has(segment.from) ||
      !pointNames.has(segment.to) ||
      segment.from === segment.to
    ) {
      return null
    }
    segments.push({ from: segment.from, to: segment.to })
  }

  const vectors: GeometryVisualization['vectors'] = []
  const vectorNames = new Set<string>()
  for (const vector of rawVectors) {
    if (
      !isRecord(vector) ||
      !isName(vector.name) ||
      vectorNames.has(vector.name) ||
      !isCoordinatePair(vector.from) ||
      !isCoordinatePair(vector.to)
    ) {
      return null
    }

    vectorNames.add(vector.name)
    vectors.push({ name: vector.name, from: vector.from, to: vector.to })
  }

  const operation = value.operation
  if (
    (operation !== undefined &&
      operation !== 'sum' &&
      operation !== 'difference') ||
    (operation !== undefined && vectors.length !== 2) ||
    (points.length === 0 && vectors.length === 0)
  ) {
    return null
  }

  return {
    type: 'geometry',
    points,
    segments,
    vectors,
    ...(operation ? { operation } : {}),
  }
}

const SHAPES_3D = new Set([
  'cube',
  'cuboid',
  'box',
  'pyramid',
  'prism',
  'cone',
  'cylinder',
  'sphere',
])

function isShape3D(value: unknown): value is Geometry3DVisualization['shape'] {
  return typeof value === 'string' && SHAPES_3D.has(value)
}

function isPositiveDimension(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value > 0 &&
    value <= 10000
  )
}

function parseGeometry3D(
  value: Record<string, unknown>,
): Geometry3DVisualization | null {
  if (!isShape3D(value.shape)) {
    return null
  }

  const dimensions = ['width', 'height', 'depth', 'radius'] as const
  for (const dimension of dimensions) {
    if (
      value[dimension] !== undefined &&
      !isPositiveDimension(value[dimension])
    ) {
      return null
    }
  }

  if (
    value.title !== undefined &&
    (typeof value.title !== 'string' ||
      value.title.length > 80)
  ) {
    return null
  }

  return {
    type: 'geometry3d',
    shape: value.shape,
    ...(typeof value.width === 'number' ? { width: value.width } : {}),
    ...(typeof value.height === 'number' ? { height: value.height } : {}),
    ...(typeof value.depth === 'number' ? { depth: value.depth } : {}),
    ...(typeof value.radius === 'number' ? { radius: value.radius } : {}),
    ...(typeof value.title === 'string' ? { title: value.title } : {}),
  }
}

function isTableMath(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= 80 &&
    !/[<>&]/.test(value)
  )
}

function isDerivativeSign(value: unknown): value is string {
  return value === '' || isTableMath(value)
}

function parseVariationTable(
  value: Record<string, unknown>,
): VariationTableVisualization | null {
  const derivativeSigns = value.derivativeSigns
  const xValueCount = Array.isArray(value.xValues) ? value.xValues.length : 0
  let normalizedDerivativeSigns = derivativeSigns
  if (Array.isArray(derivativeSigns) && xValueCount >= 2) {
    if (derivativeSigns.length === xValueCount) {
      normalizedDerivativeSigns = ['', ...derivativeSigns, '']
    } else if (
      derivativeSigns.length === xValueCount + 1 &&
      derivativeSigns[0] !== '' &&
      derivativeSigns.at(-1) !== ''
    ) {
      normalizedDerivativeSigns = ['', ...derivativeSigns, '']
    }
  }

  if (
    !Array.isArray(value.xValues) ||
    value.xValues.length < 2 ||
    value.xValues.length > 8 ||
    !value.xValues.every(isTableMath) ||
    !Array.isArray(normalizedDerivativeSigns) ||
    normalizedDerivativeSigns.length !== value.xValues.length * 2 - 1 ||
    !normalizedDerivativeSigns.every(isDerivativeSign) ||
    !Array.isArray(value.functionCells) ||
    value.functionCells.length !== value.xValues.length
  ) {
    return null
  }

  const functionCells: VariationTableVisualization['functionCells'] = []
  for (const [index, cell] of value.functionCells.entries()) {
    if (
      !isRecord(cell) ||
      cell.index !== index ||
      !isTableMath(cell.value) ||
      (cell.direction !== undefined &&
        cell.direction !== 'up' &&
        cell.direction !== 'down')
    ) {
      return null
    }
    functionCells.push({
      index,
      value: cell.value,
      ...(cell.direction ? { direction: cell.direction } : {}),
    })
  }

  return {
    type: 'variationTable',
    xValues: value.xValues,
    derivativeSigns: normalizedDerivativeSigns,
    functionCells,
  }
}

export function parseVisualizationJson(source: string): VisualizationSpec | null {
  if (source.length > 16000) return null

  let value: unknown
  try {
    value = JSON.parse(source)
  } catch {
    return null
  }

  if (!isRecord(value)) return null
  if (value.type === 'plot') return parsePlot(value)
  if (value.type === 'geometry') return parseGeometry(value)
  if (value.type === 'geometry3d') return parseGeometry3D(value)
  if (value.type === 'variationTable') return parseVariationTable(value)
  return null
}
