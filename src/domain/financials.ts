import { fy, type Filing, type Observation, type Report, type Source } from './types'
import { parseYear } from './normalize'

function choose(versions: Filing[]) {
  if (versions.some(v => v.conflict)) return null
  if (versions.length === 1) return versions[0]
  const [latest, previous] = versions
  const equivalent = versions.every(v => v.revenue === latest.revenue && v.profit === latest.profit)
  if (equivalent) return latest
  if (versions.some(v => !v.date) || !latest.revised || latest.date === previous.date) return null
  return latest
}
export function financials(filings: Filing[], report: Report, rejected: Source[] = []): Observation[] {
  // A rejected Accounts row still establishes coverage when its year is readable.
  const blocked = new Map<number, string[]>()
  for (const { raw, key } of rejected) {
    if (!raw || typeof raw !== 'object' || !('form' in raw) || raw.form !== 'Accounts' || !('financial_year' in raw)) continue
    const year = parseYear(raw.financial_year)
    if (!year) continue
    if (!blocked.has(year)) blocked.set(year, [])
    blocked.get(year)!.push(key)
  }
  const groups = new Map<number, Filing[]>()
  for (const filing of filings) {
    if (filing.form !== 'Accounts' || !filing.year) continue
    if (!groups.has(filing.year)) groups.set(filing.year, [])
    groups.get(filing.year)!.push(filing)
  }
  const years = [...groups.keys(), ...blocked.keys()]
  const observations: Observation[] = []
  const last = Math.max(...years)
  for (let year = Math.min(...years); year <= last; year++) {
    const versions = groups.get(year) ?? []
    versions.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
    const rejectedRefs = blocked.get(year) ?? []
    const selected = versions.length && !rejectedRefs.length ? choose(versions) : null
    const refs = [...versions.flatMap(v => v.refs), ...rejectedRefs]
    const revenue = selected?.revenue ?? null
    const profit = selected?.profit ?? null
    const margin = revenue !== null && revenue !== 0 && profit !== null ? profit / revenue * 100 : null
    const status = !versions.length ? (rejectedRefs.length ? 'unavailable' : 'missing') : !selected ? 'conflicted' :
      revenue === null && profit === null ? 'unavailable' : 'reported'
    if (status === 'missing') report('missing-year', 'coverage', 'No accounts supplied for FY ' + fy(year), [])
    if (status === 'conflicted' && !versions.some(v => v.conflict)) report('accounts-conflict', 'verification', 'Unresolved accounts for FY ' + fy(year), refs)
    if (selected?.revised) report('revision', 'processing', 'Showing revised accounts for FY ' + fy(year), refs)
    let revisionNote: string | undefined
    if (selected?.revised && (revenue === null || profit === null)) {
      const missing = (['revenue', 'profit'] as const).filter(key => selected[key] === null)
      revisionNote = 'The revision has no usable ' + missing.join(' or ') +
        '. No amounts were carried over from earlier filings.'
      report('partial-revision', 'processing', 'FY ' + fy(year) + ' · ' + revisionNote, refs)
    }
    observations.push({ year, status, revenue, profit, margin, selected, versions, refs, revisionNote })
  }
  return observations
}
