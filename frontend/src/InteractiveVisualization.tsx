import { lazy } from 'react'
import type { VisualizationSpec } from './visualizations'

const FunctionPlotVisualization = lazy(
  () => import('./FunctionPlotVisualization'),
)
const GeometryVisualizationBoard = lazy(
  () => import('./GeometryVisualizationBoard'),
)
const Geometry3DVisualization = lazy(
  () => import('./Geometry3DVisualization'),
)
const VariationTableVisualization = lazy(
  () => import('./VariationTableVisualization'),
)

function InteractiveVisualization({ spec }: { spec: VisualizationSpec }) {
  if (spec.type === 'variationTable') {
    return <VariationTableVisualization spec={spec} />
  }
  if (spec.type === 'geometry3d') {
    return <Geometry3DVisualization spec={spec} />
  }
  return spec.type === 'plot' ? (
    <FunctionPlotVisualization spec={spec} />
  ) : (
    <GeometryVisualizationBoard spec={spec} />
  )
}

export default InteractiveVisualization
