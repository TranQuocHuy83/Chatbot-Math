import { lazy } from 'react'
import type { VisualizationSpec } from './visualizations'

const FunctionPlotVisualization = lazy(
  () => import('./FunctionPlotVisualization'),
)
const GeometryVisualizationBoard = lazy(
  () => import('./GeometryVisualizationBoard'),
)

function InteractiveVisualization({ spec }: { spec: VisualizationSpec }) {
  return spec.type === 'plot' ? (
    <FunctionPlotVisualization spec={spec} />
  ) : (
    <GeometryVisualizationBoard spec={spec} />
  )
}

export default InteractiveVisualization
