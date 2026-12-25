import { useId } from 'react'
import type { Bit, Size } from './expression.ts'
import { variable } from './expression.ts'
import type { Form, Grid, Group } from './logic.ts'
import { bitString, groupCells, splitSpan, targetFor, termTex } from './logic.ts'
import { MathText, plainMath } from './Math.tsx'

export const lineStyles = ['', '8 4', '2 3.5', '9 3 2 3', '5 3', '11 3 3 3']

type Props = { size: Size; form: Form; values: Bit[]; grid: Grid; groups: Group[] }

function MapImage({ size, form, values, grid, groups, compact }: Props & { compact: boolean }) {
  const id = useId()
  const side = compact ? 46 : 64
  const columns = grid.columnCodes.length
  const rows = grid.rowCodes.length
  const header = compact ? 66 : 83
  const boxX = compact ? 8 : 26
  const boxY = 12
  const x = boxX + header
  const y = boxY + (compact ? 43 : 48)
  const right = x + columns * side
  const bottom = y + rows * side
  const labelX = right + (compact ? 28 : 64)
  const labelStep = compact ? 26 : 40
  const labelTop = Math.max(y + 17, y + (rows * side - Math.max(0, groups.length - 1) * labelStep) / 2)
  const width = labelX + (compact ? 180 : 206)
  const height = Math.max(bottom + 10, labelTop + Math.max(0, groups.length - 1) * labelStep + 25)
  const rowSize = size - grid.columnBits
  const rowVars = Array.from({ length: rowSize }, (_, i) => variable(i + 1)).join('')
  const colVars = Array.from({ length: grid.columnBits }, (_, i) => variable(i + 1 + rowSize)).join('')
  const texFor = (group: Group, index: number) => 'S_{' + (index + 1) + '} = ' + termTex(group.cube, size, form)
  const copy = [
    'Карта Карно (' + plainMath(rowVars) + ' ↓, ' + plainMath(colVars) + ' →)',
    '\t' + grid.columnCodes.map(code => bitString(code, grid.columnBits)).join('\t'),
    ...grid.indices.map((line, i) => bitString(grid.rowCodes[i], rowSize) + '\t' + line.map(row => values[row]).join('\t')),
    ...groups.map((group, i) => plainMath(texFor(group, i)) + '  {' + [...groupCells(grid, group)].sort((a, b) => a - b).join(', ') + '}'),
  ].join('\n')
  const shapes = groups.map((group, index) => {
    const rowParts = splitSpan(group.row, group.height, rows)
    const columnParts = splitSpan(group.column, group.width, columns)
    const inset = (compact ? 2.8 : 4) + Math.min(index, 12) * (compact ? 0.75 : 0.95)
    const rects = rowParts.flatMap(rowPart => columnParts.map(columnPart => ({
      x: x + columnPart.start * side + inset,
      y: y + rowPart.start * side + inset,
      w: columnPart.count * side - 2 * inset,
      h: rowPart.count * side - 2 * inset,
    })))
    return { rects, rowParts, columnParts }
  })

  return <svg className={'map-svg ' + (compact ? 'map-compact' : 'map-wide')} viewBox={'0 0 ' + width + ' ' + height}
    role="img" aria-labelledby={id + '-title'} data-copy={compact ? undefined : copy}>
    <title id={id + '-title'}>{copy}</title>
    <defs>
      {groups.map((_, i) => <marker key={i} id={id + '-arrow-' + i} markerWidth="7" markerHeight="7"
        refX="6" refY="3.5" orient="auto" markerUnits="userSpaceOnUse" className={'ink-' + (i % 6)}>
        <path d="M0 0 L7 3.5 L0 7 L1.5 3.5 Z" fill="currentColor" />
      </marker>)}
    </defs>
    <rect x={boxX} y={boxY} width={right - boxX} height={bottom - boxY} rx="7" className="map-paper" />
    <path d={'M' + (boxX + 7) + ',' + boxY + 'H' + (right - 7) + 'Q' + right + ',' + boxY + ' ' + right + ',' + (boxY + 7)
      + 'V' + y + 'H' + boxX + 'V' + (boxY + 7) + 'Q' + boxX + ',' + boxY + ' ' + (boxX + 7) + ',' + boxY} className="map-tint" />
    <rect x={boxX + 0.6} y={y} width={header - 0.6} height={bottom - y - 0.6} className="map-tint" />
    <rect x={boxX} y={boxY} width={right - boxX} height={bottom - boxY} rx="7" className="map-border" />
    <path d={'M' + boxX + ',' + y + 'H' + right + 'M' + x + ',' + boxY + 'V' + bottom + 'M' + boxX + ',' + boxY + 'L' + x + ',' + y} className="map-grid" />
    {grid.rowCodes.slice(1).map((_, i) => <line key={i} x1={boxX} x2={right} y1={y + (i + 1) * side} y2={y + (i + 1) * side} className="map-grid" />)}
    {grid.columnCodes.slice(1).map((_, i) => <line key={i} x1={x + (i + 1) * side} x2={x + (i + 1) * side} y1={boxY} y2={bottom} className="map-grid" />)}
    {shapes.map(({ rects, rowParts, columnParts }, i) => <g key={i} className={'ink-' + (i % 6)}
      data-group={i + 1} data-pieces={rects.length} data-wrap-rows={rowParts.length > 1} data-wrap-columns={columnParts.length > 1}>
      {rects.map(({ x, y, w, h }, part) => <rect key={part} x={x} y={y} width={w} height={h}
        rx={Math.min(w, h) * 0.39} strokeDasharray={lineStyles[i % 6]} className="map-contour" />)}
      {rects.map((rect, part) => {
        const acrossRows = rowParts.length > 1
        const acrossColumns = columnParts.length > 1
        return <g key={part} className="map-crossing" strokeDasharray={lineStyles[i % 6]}>
          {acrossRows && <line x1={rect.x + rect.w / 2} x2={rect.x + rect.w / 2}
            y1={rect.y < y + side ? rect.y : rect.y + rect.h} y2={rect.y < y + side ? y - 3 : bottom + 3} />}
          {acrossColumns && <line y1={rect.y + rect.h / 2} y2={rect.y + rect.h / 2}
            x1={rect.x < x + side ? rect.x : rect.x + rect.w} x2={rect.x < x + side ? x - 3 : right + 3} />}
        </g>
      })}
    </g>)}
    {shapes.map(({ rects }, i) => {
      const endY = labelTop + i * labelStep
      const start = [...rects].sort((a, b) => (b.x + b.w) - (a.x + a.w)
        || Math.abs(a.y + a.h / 2 - endY) - Math.abs(b.y + b.h / 2 - endY))[0]
      const startX = start.x + start.w
      const startY = start.y + start.h / 2
      return <path key={i} className={'map-leader ink-' + (i % 6)}
        d={'M' + startX + ' ' + startY + ' C' + (startX + 20) + ' ' + startY
          + ', ' + (labelX - 18) + ' ' + endY + ', ' + (labelX - 6) + ' ' + endY}
        strokeDasharray={lineStyles[i % 6]} markerEnd={'url(#' + id + '-arrow-' + i + ')'} />
    })}
    <foreignObject x={boxX + (compact ? 35 : 50)} y={boxY + 4} width="34" height="23">
      <div className="map-axis"><MathText tex={colVars} /></div>
    </foreignObject>
    <foreignObject x={boxX + 7} y={boxY + (compact ? 22 : 26)} width="42" height="22">
      <div className="map-axis"><MathText tex={rowVars} /></div>
    </foreignObject>
    {grid.columnCodes.map((code, i) => <text key={i} x={x + (i + 0.5) * side} y={(boxY + y) / 2}
      className="map-code">{bitString(code, grid.columnBits)}</text>)}
    {grid.rowCodes.map((code, i) => <text key={i} x={boxX + header / 2} y={y + (i + 0.5) * side}
      className="map-code">{bitString(code, rowSize)}</text>)}
    {grid.indices.map((line, i) => line.map((row, j) => <text key={row}
      x={x + (j + 0.5) * side} y={y + (i + 0.5) * side}
      data-row={row} className={'map-value' + (values[row] === targetFor(form) ? ' map-hit' : '')}>{values[row]}</text>))}
    {groups.map((group, i) => <foreignObject key={i} x={labelX} y={labelTop + i * labelStep - 13} width={width - labelX} height="28">
      <div className={'map-equation ink-' + (i % 6)}><MathText tex={texFor(group, i)} /></div>
    </foreignObject>)}
  </svg>
}

export function KarnaughMap(props: Props) {
  return <div className="map-canvas">
    <MapImage {...props} compact={false} />
    <MapImage {...props} compact />
  </div>
}
