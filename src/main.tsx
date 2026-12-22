import { Component, useState, useRef, useEffect, useMemo, type ReactNode } from 'react'
import { Building2, FileCheck2, Upload, RotateCcw, TriangleAlert, CalendarDays, ArrowDownUp, ChartNoAxesCombined, Wallet, Percent } from 'lucide-react'
import { parseFilings, type CompanyStory } from './domain/processFilings'
import { defaults } from './domain/anomalies'
import { Context, amount, date, Evidence, More, number, Pages, period, useStory } from './shared'
import Financials from './Financials'
import { evidenceIndex, milestone, warningCopy } from './filingCopy'
import './style.css'
import sample from '../public/filings.json?raw'
import type { TimelineEvent } from './domain/types'

type Indexed = { index: ReturnType<typeof evidenceIndex> }

function Overview({ index }: Indexed) {
  const { company, note, highlights, narrative, warnings, findings, incorporation: first } = useStory()
  const problems = new Set(findings.filter(f => f.kind === 'invalid').flatMap(f => f.refs)).size
  return <>
    <div className="identity">
      <div className="building"><Building2 size={32} /></div>
      <div>
        <h1>{company}</h1>
        <div className="meta">
          {first && <span><CalendarDays size={15} /> Incorporated {date(first.date)}</span>}
          {note && <span>{note}</span>}
        </div>
      </div>
    </div>
    {problems > 0 && <a href="#method" className="partial">Partial data · {problems} source rows have missing or invalid fields. Review details ↓</a>}
    <div className="stats">
      {(['revenue', 'profit', 'margin'] as const).map((key, i) => {
        const h = highlights[key], Icon = [ChartNoAxesCombined, Wallet, Percent][i]
        return <div key={key}>
          <h3><Icon size={17} />{['Reported revenue', 'Reported profit', 'Profit margin'][i]}</h3>
          <strong className={h && h.value < 0 ? 'negative' : ''}>
            {h ? key === 'margin' ? number(h.value) + '%' : amount(h.value, true) : '—'}
          </strong>
          <span>{h ? period(h.year) : 'Unavailable'}</span>
        </div>
      })}
    </div>
    {!!narrative.length && <div className="story">
      <h2>The story so far</h2>
      <p>{narrative.map(s => s.text).join(' ')}</p>
      <More label="Story sources">
        <Evidence
          refs={[...new Set([...narrative.flatMap(s => s.refs), ...Object.values(highlights).flatMap(h => h?.refs ?? [])])]} />
      </More>
    </div>}
    {!!warnings.length && <div className="notice">
      <TriangleAlert />
      <div>
        <h3>{warnings.length === 2 ? 'Two issues' : warnings.length === 1 ? 'One issue' : warnings.length + ' issues'} requiring verification</h3>
        <Pages
          items={warnings}
          render={f => {
            const copy = warningCopy(f, index)
            return <article key={f.id}>
              <strong>{copy.title}</strong>
              <p>{copy.detail}</p>
              <More label="Supporting filings"><Evidence refs={f.refs} /></More>
            </article>
          }} />
      </div>
    </div>}
  </>
}

function isDirector(form: string) {
  return form === 'Director joined' || form === 'Director left'
}

function GroupRows({ group, index }: Indexed & { group: TimelineEvent[] }) {
  return <Pages
    items={group}
    render={item => {
      const copy = milestone(item.filing, index)
      return <div key={item.refs[0]}>
        {group.length > 1 && <p>{copy.metadata} · {copy.detail}</p>}
        <Evidence refs={item.refs} />
      </div>
    }} />
}

function Timeline({ index }: Indexed) {
  const { events } = useStory()
  const [newest, sort] = useState(false), [filter, change] = useState('All categories')
  const [start, setStart] = useState(0)
  const pageSize = 12
  const heading = useRef<HTMLHeadingElement>(null)

  function goToPage(next: number) {
    setStart(next)
    heading.current?.focus()
  }
  const category = (form: string) => isDirector(form) ? 'Directors' : ['Loan registered', 'Loan repaid'].includes(form) ? 'Loans' : form
  const visible = events.filter(e => filter === 'All categories' || category(e.form) === filter)
  if (newest) visible.sort((a, b) => b.date.localeCompare(a.date))
  const groups: (typeof events)[] = []
  const directors = new Map<string, typeof events>()
  for (const event of visible) {
    if (isDirector(event.form)) {
      const sameDay = directors.get(event.date)
      if (sameDay) { sameDay.push(event); continue }
      directors.set(event.date, [event])
      groups.push(directors.get(event.date)!)
    } else groups.push([event])
  }
  return <section id="timeline">
    <div className="between">
      <h2 ref={heading} tabIndex={-1}>Filing timeline</h2>
      <div className="buttons">
        <select aria-label="Filing category" value={filter} onChange={e => { change(e.target.value); setStart(0) }}>
          {['All categories', ...new Set(events.map(e => category(e.form)))].map(c => <option key={c}>{c}</option>)}
        </select>
        <button onClick={() => { sort(!newest); setStart(0) }}><ArrowDownUp size={15} />{newest ? 'Newest' : 'Oldest'} first</button>
      </div>
    </div>
    <p className="hint">Grouped by filing date · {visible.length} filings</p>
    {!visible.length && <p>No dated events to show.</p>}
    {groups.slice(start, start + pageSize).map((group, i) => {
      const e = group[0], year = e.date.slice(0, 4)
      const entries = group.slice(0, 3).map(item => milestone(item.filing, index))
      const text = entries.map(m => m.detail).filter(Boolean).join(' ')
      return <div className="event" key={e.refs[0]}>
        <strong>{i === 0 || year !== groups[start + i - 1]?.[0].date.slice(0, 4) ? year : ''}</strong>
        <div>
          <h3>{group.length > 3 ? number(group.length) + ' director filings' : entries[0].title}</h3>
          {text && <p>{text}</p>}
          {group.length > 3 && <small>Showing first 3. Expand to review all filings.</small>}
          {group.some(item => item.refs.some(k => index.flagged.has(k))) && <span className="caution">Requires verification · see overview</span>}
          <div className="record">
            <More label={group.length === 1 ? entries[0].metadata : date(e.date) + ' · ' + group.length + ' director filings'}>
              <GroupRows group={group} index={index} />
            </More>
          </div>
        </div>
      </div>
    })}
    {groups.length > pageSize && <div className="buttons pager">
      <button disabled={!start} onClick={() => goToPage(start - pageSize)}>Previous events</button>
      <span role="status">{start + 1}–{Math.min(start + pageSize, groups.length)} of {groups.length} events</span>
      <button disabled={start + pageSize >= groups.length} onClick={() => goToPage(start + pageSize)}>
        Next events ({Math.max(0, groups.length - start - pageSize)} left)
      </button>
    </div>}
  </section>
}

function Method() {
  const { sources, findings, filings, unplaced } = useStory()
  return <section id="method">
    <h2>Data quality & methodology</h2>
    <p>{sources.length} source rows · {filings.length} logical filings · {unplaced.length} unplaced rows</p>
    <More label="How the figures were prepared">
      <p>Dates accept YYYY-MM-DD and DD/MM/YYYY. Events follow filing dates. Accounts follow their stated financial year. Only rows identical after date normalization and key ordering count once.</p>
      <p>We assume INR if currency is absent. A filing’s currency overrides the dataset default. Explicit non-INR amounts are excluded. A lakh is 100,000 rupees and a crore is 10 million. Highlights use each metric’s latest usable period. A zero denominator or missing metric leaves margin unavailable.</p>
      <p>We exclude conflicting filing IDs, negative revenue or capital, and nonpositive loan and fundraising amounts from comparisons. Losses remain valid. A capital raise needs a positive whole share count. We flag accounts dated before the financial year starts on 1 April.</p>
      <p>We use a clear later revision for the same year and keep earlier versions. If a revised figure is missing, we leave it blank. Unresolved conflicts stay blank. Gaps mean no accounts supplied between observed years. They say nothing about compliance.</p>
      <p>We flag positive revenue at least {defaults.jump} times higher or lower than both adjacent years when those neighbors differ by at most {defaults.neighborRatio} times. A real business change could also cause this. We keep the reported scale.</p>
      <p>Loan checks compare filing dates for the same normalized lender name and exact amount. A repayment before the earliest matching registration may involve another facility. No debt balance is inferred.</p>
      <p>Evidence comes from supplied JSON rows. No original documents were independently verified.</p>
    </More>
    <More label={'Processing notes and exceptions (' + findings.length + ')'}>
      <Pages items={findings} render={f => <div key={f.id}><p>{f.message}</p><Evidence refs={f.refs} /></div>} />
    </More>
    {!!unplaced.length && <More label="Undated or skipped records"><Evidence refs={unplaced.map(s => s.key)} /></More>}
    <More label="All parsed rows"><Evidence refs={sources.map(s => s.key)} /></More>
  </section>
}
export function Report() {
  const story = useStory()
  const index = useMemo(() => evidenceIndex(story), [story])
  return <>
    <Overview index={index} />
    {!story.sources.length ? <p>No filings supplied. Load another file or restore the sample.</p> : <><Financials windows={index.windows} /><Timeline index={index} /></>}
    <Method />
  </>
}

export class Recovery extends Component<{ children: ReactNode, restore: () => void }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return <div role="alert">
      <h2>This report couldn’t be displayed</h2>
      <p>Try another JSON file or restore the sample.</p>
      <button onClick={this.props.restore}>Restore sample</button>
    </div>
  }
}

function OriginalText({ text }: { text: string }) {

  function download() {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'original-filings.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 10000)
  }

  return <div className="original">
    <p className="hint">Parsed rows can shorten long values or change numeric formatting. The original JSON keeps the imported text as read.</p>
    <button onClick={download}>Download original JSON</button>
  </div>
}
export function App() {
  const [story, setStory] = useState<CompanyStory>()
  const [original, setOriginal] = useState<string>()
  const [error, setError] = useState('')
  const [name, setName] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const request = useRef(0)
  async function load(local?: File) {
    const id = ++request.current
    setError('')
    setStory(undefined)
    setOriginal(undefined)
    setName(local?.name ?? '')
    try {
      if (local && local.size > 10000000) throw Error('Choose a JSON file up to 10 MB.')
      const text = local
        ? new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await local.arrayBuffer())
        : sample
      if (id !== request.current) return
      setOriginal(text)
      setStory(parseFilings(text))
    } catch (e) {
      if (id !== request.current) return
      setError(e instanceof SyntaxError ? 'Invalid JSON. Check commas, quotation marks and brackets.'
        : e instanceof Error ? e.message : 'Could not read this file.')
    }
  }

  useEffect(() => { void load() }, [])
  const restore = () => void load()

  return <>
    <header>
      <div className="wrap between">
        <div className="brand"><FileCheck2 />FileSure<span>Company story</span></div>
        <div className="buttons">
          {(name || error) && <button onClick={restore}><RotateCcw size={16} />Sample</button>}
          <input
            ref={file}
            hidden
            type="file"
            accept=".json,application/json"
            onChange={e => {
              const selected = e.target.files?.[0]
              if (selected) void load(selected)
              e.target.value = ''
            }} />
          <button aria-describedby="file-limit" onClick={() => file.current?.click()}><Upload size={16} />Load JSON</button>
          <small id="file-limit">10 MB · 100,000 rows max</small>
        </div>
      </div>
    </header>
    <main className="wrap">
      {name && <p className="hint">Local file · {name} · Processed on this device</p>}
      <Recovery key={request.current} restore={restore}>
        {error ? <div role="alert"><h2>Unable to read filings</h2><p>{error}</p></div>
          : story ? <Context.Provider value={story}><Report /></Context.Provider>
            : <p role="status">Reading filings…</p>}
      </Recovery>
      {original !== undefined && <OriginalText text={original} />}
    </main>
  </>
}
