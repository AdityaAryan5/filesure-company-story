import type { Filing, Finding, Observation } from './domain/types'
import type { CompanyStory } from './domain/processFilings'
import { amount, date, number, period } from './domain/format'

// Link evidence by source row. Filing IDs may repeat, including for distinct versions.
export function evidenceIndex(story: CompanyStory) {
  const filingByRef = new Map(story.filings.flatMap(f => f.refs.map(k => [k, f] as const)))
  const yearByRef = new Map(story.years.flatMap(y => y.refs.map(k => [k, y] as const)))
  const flagged = new Set<string>()
  const windows = new Map<string, Observation[]>()
  for (const warning of story.warnings) {
    if (warning.rule === 'scale') {
      const rows = [...new Set(warning.refs.map(k => yearByRef.get(k)).filter((y): y is Observation => !!y))]
      windows.set(warning.id, rows)
      rows[1]?.selected?.refs.forEach(k => flagged.add(k))
    } else warning.refs.forEach(k => flagged.add(k))
  }
  return {
    filingByRef, yearByRef, flagged, windows,
    firstProfit: story.firstProfitableFiling
  }
}
type Index = ReturnType<typeof evidenceIndex>
export function warningCopy(f: Finding, index: Index) {
  const [before, current, after] = index.windows.get(f.id) ?? []
  if (before && current && after) {
    return {
      title: period(current.year) + ' · Check the reported unit',
      detail: 'Revenue was ' + amount(current.revenue, true) + ' in ' + period(current.year) +
        ', compared with ' + amount(before.revenue, true) + ' in ' + period(before.year) + ' and ' +
        amount(after.revenue, true) + ' in ' + period(after.year) + '. ' +
        (current.profit !== null ? 'Reported profit was ' + amount(current.profit, true) + '. ' : '') +
        'The filing may use the wrong unit. We kept the figures as supplied.'
    }
  }
  if (f.rule === 'loan-order') {
    const records = f.refs.map(k => index.filingByRef.get(k))
    const paid = records.find(r => r?.form === 'Loan repaid')
    const registered = records.find(r => r?.form === 'Loan registered')
    if (paid?.date && registered?.date) return {
      title: 'Repayment filed before a similar loan registration',
      detail: 'A ' + amount(paid.amount, true) + ' repayment to ' + paid.raw.lender + ' was filed on ' + date(paid.date) +
        '. A registration for the same lender and amount was filed on ' + date(registered.date) +
        '. The filings could refer to different loans.'
    }
  }
  return { title: 'Review the supplied filings', detail: f.message }
}

function count(value: unknown) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? number(value) : null
}
export function milestone(f: Filing, index: Index) {
  const observation = index.yearByRef.get(f.refs[0])
  const flagged = index.flagged.has(f.refs[0])
  const { form, profit, revenue, raw } = f
  let title = form, detail = ''
  const metadata = [form, f.year && period(f.year), f.date && date(f.date)].filter(Boolean).join(' · ')
  if (f.conflict) return { title: 'Conflicting filing ID', detail: 'Review the source rows for ' + f.id + '.', metadata }
  if (form === 'Accounts') {
    if (observation?.status === 'conflicted') title = 'Competing accounts require review'
    else if (flagged) title = 'Reported figures need verification'
    else if (f === index.firstProfit) title = 'First reported profitable year'
    else if (f.revised) title = 'Financial results revised'
    else if (observation?.selected?.revised && observation.selected !== f) title = 'Accounts later revised'
    else if (profit !== null && profit < 0) title = 'Loss reported'
    else title = 'Annual results reported'
    detail = [revenue !== null && 'Revenue ' + amount(revenue, true),
    profit !== null && (profit < 0 ? 'Loss ' : 'Profit ') + amount(Math.abs(profit), true)].filter(Boolean).join(' · ')
  } else if (form === 'Incorporation') {
    title = 'Company incorporated'
    const directors = Array.isArray(raw.directors) ? raw.directors.filter(d => typeof d === 'string' && d.trim()) : []
    detail = [f.amount !== null && 'Recorded capital ' + amount(f.amount, true), directors.length > 0 && 'Directors: ' + directors.join(', ')].filter(Boolean).join(' · ')
  } else if (form === 'Share allotment') {
    if (f.amount !== null && f.shares !== null) title = 'Capital raised through share allotment'
    detail = [f.amount !== null && amount(f.amount, true), f.shares !== null && number(f.shares) + ' shares allotted'].filter(Boolean).join(' · ')
  } else if (form === 'Annual return') {
    const holders = count(raw.shareholders)
    title = holders ? holders + ' shareholder' + (holders === '1' ? '' : 's') + ' reported' : 'Annual return filed'
  } else if (form === 'Loan repaid' || form === 'Loan registered') {
    title = form === 'Loan repaid' ? 'Loan repayment recorded' : 'Loan registration recorded'
    detail = [f.amount !== null && amount(f.amount, true), typeof raw.lender === 'string' && raw.lender].filter(Boolean).join(' · ')
  } else if (form === 'Director joined' || form === 'Director left') {
    title = 'Director change'
    if (typeof raw.name === 'string' && raw.name.trim()) detail = raw.name + (form === 'Director joined' ? ' joined' : ' left') + ' the board.'
  }
  return { title, detail, metadata }
}
