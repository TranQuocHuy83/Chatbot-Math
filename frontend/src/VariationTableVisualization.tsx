import ReactMarkdown from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import remarkMath from 'remark-math'
import type { VariationTableVisualization } from './visualizations'

function MathCell({ value }: { value: string }) {
  return (
    <span className="variation-table-math">
      <ReactMarkdown
        remarkPlugins={[remarkMath]}
        rehypePlugins={[rehypeKatex]}
      >
        {`$${value}$`}
      </ReactMarkdown>
    </span>
  )
}

function VariationTableVisualization({
  spec,
}: {
  spec: VariationTableVisualization
}) {
  const columnCount = spec.xValues.length * 2 - 1
  const gridStyle = {
    gridTemplateColumns: `72px repeat(${columnCount}, minmax(72px, 1fr))`,
  }
  const xCells = Array.from({ length: columnCount }, (_, index) =>
    index % 2 === 0 ? spec.xValues[index / 2] : undefined,
  )
  const functionCells = Array.from(
    { length: columnCount },
    (_, index) =>
      index % 2 === 0 ? spec.functionCells[index / 2] : undefined,
  )

  return (
    <figure className="variation-table-shell">
      <figcaption>Bảng biến thiên</figcaption>
      <div className="variation-table-scroll" role="region" aria-label="Bảng biến thiên">
        <div
          className="variation-table-grid"
          style={gridStyle}
          role="table"
          aria-label="Bảng biến thiên của hàm số"
        >
          <div className="variation-table-label" role="rowheader">
            <MathCell value="x" />
          </div>
          {xCells.map((value, index) => (
            <div className="variation-table-cell" role="cell" key={`x-${index}`}>
              {value && <MathCell value={value} />}
            </div>
          ))}

          <div className="variation-table-label" role="rowheader">
            <MathCell value="y'" />
          </div>
          {spec.derivativeSigns.map((value, index) => (
            <div className="variation-table-cell" role="cell" key={`dy-${index}`}>
              {value && <MathCell value={value} />}
            </div>
          ))}

          <div className="variation-table-label" role="rowheader">
            <MathCell value="y" />
          </div>
          {functionCells.map((cell, index) => {
            if (index % 2 === 0) {
              return (
                <div
                  className="variation-table-cell variation-table-function"
                  role="cell"
                  key={`y-${index}`}
                >
                  {cell && <MathCell value={cell.value} />}
                </div>
              )
            }
            const directionCell = spec.functionCells[(index - 1) / 2]
            return (
              <div
                className="variation-table-cell variation-table-arrow-cell"
                role="cell"
                key={`arrow-${index}`}
              >
                {directionCell?.direction === 'up' && (
                  <span className="variation-table-arrow" aria-label="đồng biến">
                    ↗
                  </span>
                )}
                {directionCell?.direction === 'down' && (
                  <span className="variation-table-arrow" aria-label="nghịch biến">
                    ↘
                  </span>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </figure>
  )
}

export default VariationTableVisualization
