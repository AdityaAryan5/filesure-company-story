import type { Filing, Highlight, Observation, Statement, TimelineEvent } from './types'
import { amount, date, period } from './format'
export function timeline(filings: Filing[], newestFirst = false): TimelineEvent[] {
  return filings.flatMap(f => f.date ? [{
    date: f.date, form: f.form, id: f.id, refs: f.refs, filing: f
  }] : []).sort((a, b) => a.date.localeCompare(b.date) * (newestFirst ? -1 : 1))
}
export function summarize(years: Observation[], events: TimelineEvent[]) {

  function latest(metric: 'revenue' | 'profit' | 'margin'): Highlight {
    for (let i = years.length - 1; i >= 0; i--) {
      const y = years[i], value = y[metric]
      if (value !== null) return { year: y.year, value, refs: y.selected!.refs }
    }
    return null
  }
  const highlights = { revenue: latest('revenue'), profit: latest('profit'), margin: latest('margin') }
  const narrative: Statement[] = []
  const eligible = events.filter(e => !e.filing.conflict)
  const incorporation = eligible.find(e => e.form === 'Incorporation')
  const first = years.find(y => y.revenue !== null)
  const last = highlights.revenue
  if (first && last && first.year !== last.year) narrative.push({
    text: 'Reported revenue was ' + amount(first.revenue, true) + ' in ' + period(first.year) +
      ' and ' + amount(last.value, true) + ' in ' + period(last.year) + '.',
    refs: [...first.selected!.refs, ...last.refs]
  })
  const firstProfit = years.find(y => y.profit !== null && y.profit > 0)
  if (firstProfit) narrative.push({
    text: 'The first reported profit came in ' + period(firstProfit.year) + '.',
    refs: firstProfit.selected!.refs
  })
  const raise = eligible.find(e => e.form === 'Share allotment' && e.filing.amount !== null && e.filing.shares !== null)
  if (raise) narrative.push({
    text: 'A share allotment filed on ' + date(raise.date) + ' raised ' + amount(raise.filing.amount, true) + '.',
    refs: raise.refs
  })
  const board = eligible.filter(e => e.form === 'Director left' || e.form === 'Director joined')
  if (board.length) narrative.push({
    text: 'The filings record a board change on ' + date(board[0].date) + '.',
    refs: board.filter(e => e.date === board[0].date).flatMap(e => e.refs)
  })
  return { highlights, narrative, incorporation, firstProfitableFiling: firstProfit?.selected }
}
