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

export type VisualizationSpec = PlotVisualization | GeometryVisualization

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
  return null
}
