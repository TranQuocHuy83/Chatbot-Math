import { useEffect, useRef } from 'react'
import functionPlotImport from 'function-plot'
import type { PlotVisualization } from './visualizations'

type FunctionPlotFactory = typeof functionPlotImport

function isFunctionPlotFactory(value: unknown): value is FunctionPlotFactory {
  return typeof value === 'function'
}

function getFunctionPlotFactory(): FunctionPlotFactory {
  const imported: unknown = functionPlotImport
  if (isFunctionPlotFactory(imported)) return imported

  if (
    typeof imported === 'object' &&
    imported !== null &&
    'default' in imported &&
    isFunctionPlotFactory(imported.default)
  ) {
    return imported.default
  }

  throw new Error('Không tải được thư viện vẽ đồ thị.')
}

const functionPlot = getFunctionPlotFactory()
const PLOT_COLORS = ['#6658c4', '#d47b42', '#348b79', '#bd5d78']
const PLOT_HEIGHT = 340

function getErrorMessage(caught: unknown): string {
  return caught instanceof Error
    ? `Không thể dựng hình tương tác: ${caught.message}`
    : 'Không thể dựng hình tương tác từ dữ liệu này.'
}

function FunctionPlotVisualization({ spec }: { spec: PlotVisualization }) {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const render = () => {
      const width = container.clientWidth
      if (width <= 0) return

      container.replaceChildren()
      try {
        functionPlot({
          target: container,
          width,
          height: PLOT_HEIGHT,
          grid: true,
          disableZoom: false,
          xAxis: { domain: spec.xRange, label: 'x' },
          yAxis: { domain: spec.yRange, label: 'y' },
          data: spec.functions.map((fn, index) => ({
            fn,
            color: PLOT_COLORS[index],
          })),
        })
      } catch (caught) {
        const errorMessage = document.createElement('div')
        errorMessage.className = 'visualization-error'
        errorMessage.setAttribute('role', 'alert')
        errorMessage.textContent = getErrorMessage(caught)
        container.replaceChildren(errorMessage)
      }
    }

    render()
    const observer = new ResizeObserver(render)
    observer.observe(container)
    return () => {
      observer.disconnect()
      container.replaceChildren()
    }
  }, [spec])

  return (
    <div className="visualization-shell">
      <div
        ref={containerRef}
        className="function-plot"
        role="img"
        aria-label={`Đồ thị ${spec.functions.join(', ')}`}
      />
      <div className="visualization-legend">
        {spec.functions.map((fn, index) => (
          <span key={`${fn}-${index}`}>
            <i style={{ backgroundColor: PLOT_COLORS[index] }} />
            <code>y = {fn}</code>
          </span>
        ))}
        <small>Kéo để di chuyển · cuộn để phóng to hoặc thu nhỏ</small>
      </div>
    </div>
  )
}

export default FunctionPlotVisualization
