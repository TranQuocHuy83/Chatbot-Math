import { useEffect, useId, useRef } from 'react'
import JXG from 'jsxgraph'
import type { GeometryVisualization } from './visualizations'

const VECTOR_COLORS = ['#6658c4', '#d47b42', '#348b79', '#bd5d78']
const BOARD_HEIGHT = 340

function getErrorMessage(caught: unknown): string {
  return caught instanceof Error
    ? `Không thể dựng hình tương tác: ${caught.message}`
    : 'Không thể dựng hình tương tác từ dữ liệu này.'
}

function getGeometryBounds(
  spec: GeometryVisualization,
): [number, number, number, number] {
  const coordinates: Array<[number, number]> = [
    ...spec.points.map(({ x, y }) => [x, y] as [number, number]),
    ...spec.vectors.flatMap(({ from, to }) => [from, to]),
  ]
  if (spec.operation) coordinates.push([0, 0])

  const xValues = coordinates.map(([x]) => x)
  const yValues = coordinates.map(([, y]) => y)
  const width = Math.max(...xValues) - Math.min(...xValues)
  const height = Math.max(...yValues) - Math.min(...yValues)
  const padding = Math.max(width, height, 2) * 0.2
  const xMin = Math.min(...xValues)
  const xMax = Math.max(...xValues)
  const yMin = Math.min(...yValues)
  const yMax = Math.max(...yValues)

  return [xMin - padding, yMax + padding, xMax + padding, yMin - padding]
}

function GeometryVisualizationBoard({
  spec,
}: {
  spec: GeometryVisualization
}) {
  const reactId = useId()
  const boardId = `geometry-board-${reactId.replace(/[^A-Za-z0-9_-]/g, '')}`
  const boardRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = boardRef.current
    if (!element) return

    let board: ReturnType<typeof JXG.JSXGraph.initBoard> | null = null
    let observer: ResizeObserver | null = null

    try {
      element.replaceChildren()
      board = JXG.JSXGraph.initBoard(boardId, {
        axis: true,
        boundingbox: getGeometryBounds(spec),
        keepaspectratio: false,
        pan: { enabled: true },
        showCopyright: false,
        showNavigation: true,
        zoom: { wheel: true, needShift: false },
      })

      const points = new Map<string, JXG.Point>()
      spec.points.forEach((point) => {
        points.set(
          point.name,
          board!.create('point', [point.x, point.y], {
            name: point.name,
            size: 3,
            strokeColor: '#6658c4',
            fillColor: '#ffffff',
          }),
        )
      })

      spec.segments.forEach((segment) => {
        const from = points.get(segment.from)
        const to = points.get(segment.to)
        if (from && to) {
          board!.create('segment', [from, to], {
            strokeColor: '#8b8798',
            strokeWidth: 2,
          })
        }
      })

      const vectors = spec.vectors.map((vector, index) => {
        const color = VECTOR_COLORS[index % VECTOR_COLORS.length]
        const from = board!.create('point', vector.from, {
          name: '',
          withLabel: false,
          size: 3,
          strokeColor: color,
          fillColor: color,
        })
        const to = board!.create('point', vector.to, {
          name: '',
          withLabel: false,
          size: 3,
          strokeColor: color,
          fillColor: color,
        })
        board!.create('arrow', [from, to], {
          strokeColor: color,
          strokeWidth: 3,
        })
        return { name: vector.name, from, to, color }
      })

      if (spec.operation && vectors.length === 2) {
        const [first, second] = vectors
        const direction = spec.operation === 'sum' ? 1 : -1
        const origin = board.create('point', [0, 0], {
          name: '',
          withLabel: false,
          fixed: true,
          visible: false,
        })
        const result = board.create(
          'point',
          [
            () =>
              first.to.X() -
              first.from.X() +
              direction * (second.to.X() - second.from.X()),
            () =>
              first.to.Y() -
              first.from.Y() +
              direction * (second.to.Y() - second.from.Y()),
          ],
          {
            name: '',
            withLabel: false,
            fixed: true,
            size: 4,
            strokeColor: '#292643',
            fillColor: '#292643',
          },
        )
        board.create('arrow', [origin, result], {
          strokeColor: '#292643',
          strokeWidth: 3,
          dash: 2,
        })
      }

      observer = new ResizeObserver(() => {
        if (board && element.clientWidth > 0) {
          board.resizeContainer(element.clientWidth, BOARD_HEIGHT, false, true)
        }
      })
      observer.observe(element)
    } catch (caught) {
      if (board) {
        JXG.JSXGraph.freeBoard(board)
        board = null
      }
      const errorMessage = document.createElement('div')
      errorMessage.className = 'visualization-error'
      errorMessage.setAttribute('role', 'alert')
      errorMessage.textContent = getErrorMessage(caught)
      element.replaceChildren(errorMessage)
    }

    return () => {
      observer?.disconnect()
      if (board) {
        const currentBoard = board
        board = null
        JXG.JSXGraph.freeBoard(currentBoard)
      }
    }
  }, [boardId, spec])

  return (
    <div className="visualization-shell">
      <div
        id={boardId}
        ref={boardRef}
        className="geometry-board"
        role="img"
        aria-label="Hình học tương tác"
      />
      <div className="visualization-legend">
        {spec.vectors.map((vector, index) => (
          <span key={vector.name}>
            <i
              style={{
                backgroundColor:
                  VECTOR_COLORS[index % VECTOR_COLORS.length],
              }}
            />
            <code>{vector.name}</code>
          </span>
        ))}
        {spec.operation && (
          <span>
            <i className="result-vector-mark" />
            <code>
              {spec.vectors[0].name} {spec.operation === 'sum' ? '+' : '−'}{' '}
              {spec.vectors[1].name}
            </code>
          </span>
        )}
        <small>
          Kéo các điểm để thay đổi hình · dùng con lăn hoặc nút bên phải để phóng to
        </small>
      </div>
    </div>
  )
}

export default GeometryVisualizationBoard
