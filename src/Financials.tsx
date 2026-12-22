import { useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import { AlertTriangle, ChevronLeft, ChevronRight, History } from 'lucide-react'
import { amount, date, Evidence, number, Pages, period, useStory } from './shared'
import type { Observation } from './domain/types'

const subscribe = (fn: () => void) => { window.addEventListener('resize', fn); return () => window.removeEventListener('resize', fn) }
const capacity = () => Math.max(4, Math.min(11, Math.floor((window.innerWidth - 100) / 44)))
type Metric = 'revenue' | 'profit'

function stepFor(max: number) {
  const base = 10 ** Math.floor(Math.log10(max / 3))
  return [1, 1.5, 2, 2.5, 3, 4, 5, 10].map(k => k * base).find(n => n >= max / 3) ?? max
}
// Compute one axis per metric from the entire series, independent of pagination.
export function axisFor(values: number[]) {
  const max = Math.max(0, ...values.map(Math.abs))
  const [scale, unit] = max >= 1e13 ? [1e12, '₹ lakh crore'] :
    max >= 1e10 ? [1e10, '₹ thousand crore'] :
      max >= 1e9 ? [1e7, '₹ crore'] : max >= 1e5 ? [1e5, '₹ lakh'] :
        max >= 1e4 ? [1000, '₹ thousand'] : [1, '₹']
  const step = stepFor(max / scale || 1)
  const top = Math.max(1, Math.ceil(Math.max(...values) / scale / step))
  const bottom = Math.max(0, Math.ceil(-Math.min(...values) / scale / step))
  const span = top + bottom
  const labels = Array.from({ length: span + 1 }, (_, i) => String(Number(((i - bottom) * step).toPrecision(5))).replace('-', '−'))
  return { scale, unit, step, bottom, span, labels }
}

function Plot({ rows, metric, selected, pick, flags }: { rows: Observation[], metric: Metric, selected: number, pick: (n: number) => void, flags: Set<number> }) {
  const { years } = useStory()
  const values = years.flatMap(r => r[metric] === null ? [] : [r[metric]])
  const { scale, unit, step, bottom, span, labels } = axisFor(values)
  const title = metric === 'profit' ? 'Profit / loss' : 'Revenue'
  const zero = 100 * bottom / span
  return <div className={'plot ' + metric}>
    <h3><i />{title} <small>{unit}</small></h3>
    <div className="graph" role="group" aria-label={title + ' by financial year'} aria-describedby="chart-help">
      {labels.map((label, i) => <div key={i} className={'tick ' + (i === bottom ? 'zero' : '')} style={{ bottom: i * 100 / span + '%' }}>
        <span>{label}</span>
      </div>)}
      {rows.map((r, i) => {
        const value = r[metric], height = Math.abs(value ?? 0) / scale / step / span * 100
        const flag = flags.has(r.year)
        const magnitude = Math.abs(value ?? 0) / scale
        const tinyLabel = magnitude < 0.01 ? ((value ?? 0) < 0 ? '↓ <0.01' : '↑ <0.01') : number(Number(((value ?? 0) / scale).toPrecision(3))).replace('-', '−')
        const name = period(r.year) + (r.selected?.revised ? ', revised' : '') + ' ' + title + ' ' + (value === null ? r.status === 'missing' ? 'no data' : 'unavailable' : amount(value))

        function navigate(event: KeyboardEvent<HTMLButtonElement>) {
          const target = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: rows.length - 1 }[event.key]
          if (target === undefined) return
          event.preventDefault()
          if (!rows[target]) return
          pick(rows[target].year)
          event.currentTarget.parentElement?.querySelectorAll('button')[target]?.focus()
        }
        return <button
          key={r.year}
          aria-label={name + (flag ? ', verify unit' : '')}
          aria-pressed={selected === r.year}
          tabIndex={selected === r.year ? 0 : -1}
          aria-controls="evidence"
          onKeyDown={navigate}
          className={'column ' + (flag ? 'flag' : '')}
          onClick={() => pick(r.year)}>
          {value === null ? <span className="noValue">{r.status === 'missing' ? 'Gap' : 'N/A'}</span> :
            value === 0 ? <span className="zeroLabel" style={{ bottom: zero + '%' }}>0</span> :
              <span
                className={'bar ' + (value < 0 ? 'loss' : '')}
                style={{ height: height + '%', bottom: (value < 0 ? zero - height : zero) + '%' }}>
                {(height < 4 || flag) && <b />}
                {height < 4 && <span className="tiny">{tinyLabel}</span>}
              </span>}
          <span className="axis">{period(r.year).slice(5)}{r.selected?.revised ? '*' : ''}</span>
        </button>
      })}
    </div>
  </div>
}

function Year({ row: r, flag }: { row: Observation, flag: boolean }) {
  const selected = r.selected
  return <>
    <small>Filing evidence</small>
    <h2 id="period-title">{period(r.year)}</h2>
    {selected ? <p>{selected.revised ? 'Revised accounts' : 'Accounts'} · {selected.date ? date(selected.date) : 'Date unavailable'}</p> :
      <p>
        {r.status === 'missing' ? 'No accounts supplied for this year.' : r.status === 'conflicted' ? 'Competing accounts remain unresolved.' : 'No usable figures.'}
      </p>}
    {flag && <p className="caution"><AlertTriangle /> Verify the reported unit. Values shown as filed.</p>}
    {r.revisionNote && <p className="caution">{r.revisionNote}</p>}
    {selected && <dl>
      {[['Revenue', amount(r.revenue)], ['Profit', amount(r.profit)], ['Margin (calculated)', r.margin === null ? 'Unavailable' : number(r.margin) + '%']].map(([k, v]) =>
        <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
    </dl>}
    {r.versions.length > 1 && <>
      <h3><History size={16} /> Compare accounts</h3>
      {r.versions.slice(0, 10).map(f => <p key={f.refs[0]}><strong>{f.revised ? 'Revised' : f === selected ? 'Selected' : selected?.revised && r.versions.length === 2 ? 'Original' : 'Alternate'} · {f.id}</strong><br />
        {f.date && date(f.date)}<br />Revenue {amount(f.revenue)}<br />Profit {amount(f.profit)}</p>)}
      {r.versions.length > 10 && <p>First 10 versions shown. All rows below.</p>}
    </>}
    {!!r.refs.length && <><h4>Parsed filings</h4><Evidence refs={r.refs} /></>}
  </>
}
export default function Financials({ windows }: { windows: Map<string, Observation[]> }) {
  const { years } = useStory()
  const limit = useSyncExternalStore(subscribe, capacity, () => 11)
  const [offset, move] = useState(0)
  const [selected, pick] = useState(years.at(-1)?.year)
  if (!selected) return <section>
    <h2>Financial performance</h2>
    <p>No accounts with a usable financial year.</p>
  </section>
  const index = selected - years[0].year
  const maxStart = Math.max(0, years.length - limit)
  const start = Math.min(maxStart, Math.max(0, Math.min(index, Math.max(index - limit + 1, maxStart - offset))))
  const shift = (by: number) => {
    const next = Math.max(0, Math.min(maxStart, start + by))
    move(maxStart - next)
    pick(years[by < 0 ? next : next + limit - 1].year)
  }
  const rows = years.slice(start, start + limit)
  // Scale findings cite previous, affected and following periods, including duplicates.
  const flags = new Set([...windows.values()].map(group => group[1]?.year))
  const inspect = (year: number) => {
    pick(year)
    requestAnimationFrame(() => document.getElementById('evidence')?.focus())
  }
  const props = { rows, selected, pick, flags }
  const current = years[index]
  const feedback = current.status === 'reported'
    ? 'Revenue ' + amount(current.revenue, true) + ' · Profit ' + amount(current.profit, true)
    : current.status === 'missing' ? 'No accounts supplied' : current.status === 'conflicted' ? 'Unresolved accounts' : 'Figures unavailable'
  return <section id="financials">
    <div className="between">
      <h2>Financial performance</h2>
      <div className="range">
        {years.length > limit && <button aria-label="Earlier years" disabled={!start} onClick={() => shift(-limit)}>
          <ChevronLeft />
        </button>}
        <span aria-live="polite">
          {period(rows[0].year)}
          {rows.length > 1 ? ' to ' + period(rows.at(-1)!.year) : ''}
          <small>Showing {rows.length} of {years.length} financial {years.length === 1 ? 'year' : 'years'}</small>
        </span>
        {years.length > limit && <button aria-label="Later years" disabled={start + limit >= years.length} onClick={() => shift(limit)}>
          <ChevronRight />
        </button>}
      </div>
    </div>
    <a className="skip" href="#evidence">Skip to filing evidence</a>
    <div className="selection">
      <span role="status" aria-live="polite" aria-atomic="true">
        {period(selected)}{current.selected?.revised ? ' · Revised' : ''} · {feedback}{flags.has(selected) ? ' · Verify unit' : ''}
      </span>
      <button onClick={() => inspect(selected)}>View evidence</button>
    </div>
    <div className="chartLayout">
      <div>
        <Plot {...props} metric="revenue" />
        <Plot {...props} metric="profit" />
        <p className="hint" id="chart-help">Select a year or use the left and right arrow keys. Dots mark small amounts. A gap means no accounts were supplied.</p>
        <div className="notes">
          <Pages
            items={years.filter(r => r.status !== 'reported' || r.selected?.revised || flags.has(r.year))}
            render={r =>
              <button
                key={r.year}
                aria-controls="evidence"
                onClick={() => inspect(r.year)}
                className={flags.has(r.year) ? 'caution' : ''}>{period(r.year)} · {r.status === 'missing' ? 'No accounts supplied' : r.status !== 'reported' ? r.status : flags.has(r.year) ? 'Verify unit' : 'Revised · compare filings'}</button>} />
        </div>
      </div>
      <aside id="evidence" tabIndex={-1} aria-labelledby="period-title">
        <Year key={selected} row={current} flag={flags.has(selected)} />
      </aside>
    </div>
  </section>
}
