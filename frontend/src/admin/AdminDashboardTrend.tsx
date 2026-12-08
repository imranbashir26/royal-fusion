import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { AdminReport } from '../services/adminReportsApi'

type TrendRows = AdminReport['selected']['trend']
const orderLabel = (count: number) => count === 1 ? 'order' : 'orders'
const periodLabel = (count: number) => count === 1 ? 'period' : 'periods'
const currency = (value: number) => new Intl.NumberFormat('en-PK', { style: 'currency', currency: 'PKR', maximumFractionDigits: 2 }).format(value)
const tickLabel = (value: number) => `PKR ${new Intl.NumberFormat('en-PK', {
  notation: value >= 10_000 ? 'compact' : 'standard', maximumFractionDigits: value < 1 ? 2 : 1,
}).format(value)}`

/** Responsive presentation of the existing report buckets; no aggregation or resampling. */
export function AdminDashboardTrend({ rows }: { rows: TrendRows }) {
  const plot = useRef<HTMLDivElement>(null)
  const points = useRef<(HTMLButtonElement | null)[]>([])
  const [width, setWidth] = useState(0)
  const [activeIndex, setActiveIndex] = useState(0)
  const [tooltipVisible, setTooltipVisible] = useState(true)
  const helpId = useId()
  const tooltipId = useId()

  useEffect(() => {
    const element = plot.current
    if (!element) return
    const measure = () => setWidth(element.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  useEffect(() => { setActiveIndex(0); setTooltipVisible(true) }, [rows])

  const highestValue = Math.max(0, ...rows.map(row => row.orderValue))
  // Only the visual axis is rounded; each bar retains its exact reported value.
  const magnitude = highestValue > 0 ? 10 ** Math.floor(Math.log10(highestValue)) : 1
  const tickStep = highestValue > 0 ? Math.ceil(highestValue / magnitude / 4) * magnitude : 1
  const axisMaximum = highestValue > 0 ? tickStep * 4 : 1
  const ticks = Array.from({ length: 5 }, (_, index) => axisMaximum * (1 - index / 4))
  const labelSlots = Math.max(2, Math.floor((width || 240) / 76))
  const labelStep = Math.max(1, Math.ceil((rows.length - 1) / (labelSlots - 1)))
  const selected = rows[Math.min(activeIndex, rows.length - 1)]
  const moveFocus = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index
    if (event.key === 'ArrowRight') next = Math.min(rows.length - 1, index + 1)
    else if (event.key === 'ArrowLeft') next = Math.max(0, index - 1)
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = rows.length - 1
    else if (event.key === 'Escape') { setTooltipVisible(false); return }
    else return
    event.preventDefault()
    setActiveIndex(next)
    setTooltipVisible(true)
    points.current[next]?.focus()
  }

  if (!rows.length) return <p className="admin-dashboard__empty">No trend periods are available.</p>

  return <div className="dashboard-trend">
    <p id={helpId} className="dashboard-trend__help">Order value (PKR). Focus the chart and use the left/right arrow keys to explore every period.</p>
    <div className="dashboard-trend__chart" role="group" aria-label={`Order value trend for ${rows.length} calendar ${periodLabel(rows.length)}`} aria-describedby={helpId}>
      <div className="dashboard-trend__y-axis" aria-hidden="true">{ticks.map((value, index) => <span key={index} style={{ top: `${index * 25}%` }}>{tickLabel(value)}</span>)}</div>
      <div ref={plot} className="dashboard-trend__plot">
        <div className="dashboard-trend__grid" aria-hidden="true">{ticks.map((_, index) => <span key={index} style={{ top: `${index * 25}%` }} />)}</div>
        <div className="dashboard-trend__bars">{rows.map((row, index) => <button key={row.from} type="button"
          ref={element => { points.current[index] = element }} className="dashboard-trend__point"
          tabIndex={index === activeIndex ? 0 : -1} aria-label={`${row.from} to ${row.to}: ${currency(row.orderValue)}, ${row.orders} ${orderLabel(row.orders)}`}
          aria-describedby={index === activeIndex && tooltipVisible ? tooltipId : undefined}
          title={`${row.from}: ${currency(row.orderValue)}, ${row.orders} ${orderLabel(row.orders)}`}
          onFocus={() => { setActiveIndex(index); setTooltipVisible(true) }}
          onMouseEnter={() => { setActiveIndex(index); setTooltipVisible(true) }}
          onClick={() => { setActiveIndex(index); setTooltipVisible(true) }}
          onKeyDown={event => moveFocus(event, index)}>
          <span className="dashboard-trend__bar" style={{ height: `${row.orderValue / axisMaximum * 100}%` }} />
          {row.orderValue === 0 && <span className="dashboard-trend__zero" aria-hidden="true" />}
        </button>)}</div>
        <div className="dashboard-trend__x-axis" aria-hidden="true">{rows.map((row, index) => {
          const last = index === rows.length - 1
          if (index !== 0 && !last && (index % labelStep !== 0 || rows.length - 1 - index < labelStep * .7)) return null
          return <span key={row.from} className={index === 0 ? 'dashboard-trend__label-first' : last ? 'dashboard-trend__label-last' : ''}
            style={{ left: `${(index + .5) / rows.length * 100}%` }}>{row.label}</span>
        })}</div>
      </div>
    </div>
    <div className="dashboard-trend__tooltip-space">
      {selected && tooltipVisible && <div id={tooltipId} role="tooltip" className="dashboard-trend__tooltip">
        <span>{selected.from === selected.to ? selected.from : `${selected.from} – ${selected.to}`}</span>
        <strong>{currency(selected.orderValue)}</strong><span>{selected.orders} {orderLabel(selected.orders)}</span>
      </div>}
    </div>
    {highestValue === 0 && <p className="dashboard-trend__help">Order value is PKR 0 across all displayed periods.</p>}
    <details className="dashboard-trend__data"><summary>View trend data · {rows.length} {periodLabel(rows.length)}</summary>
      <div className="admin-dashboard__table-scroll" role="region" aria-label="Sales trend data" tabIndex={0}>
        <table><caption className="sr-only">Sales trend data in Asia/Karachi</caption><thead><tr><th scope="col">Period</th><th scope="col" className="admin-dashboard__numeric">Orders</th><th scope="col" className="admin-dashboard__numeric">Order value (PKR)</th></tr></thead>
          <tbody>{rows.map(row => <tr key={row.from}><td>{row.from}{row.from !== row.to && ` – ${row.to}`}</td><td className="admin-dashboard__numeric">{row.orders}</td><td className="admin-dashboard__numeric">{currency(row.orderValue)}</td></tr>)}</tbody>
        </table>
      </div>
    </details>
  </div>
}
