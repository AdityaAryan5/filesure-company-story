import { z } from 'zod'
import { deduplicate } from './normalize'
import { financials } from './financials'
import { defaults, detect } from './anomalies'
import { summarize, timeline } from './story'
import type { Finding, Report } from './types'

const dataset = z.object({ company: z.string().trim().min(1), note: z.string().optional(), currency: z.unknown().optional(), filings: z.array(z.unknown()) })
export function processFilings(input: unknown, options: Partial<typeof defaults> = {}) {
  if (input && typeof input === 'object' && 'filings' in input && Array.isArray(input.filings) && input.filings.length > 100000)
    throw new RangeError('This report supports up to 100,000 rows. Split the input into smaller files.')
  const parsed = dataset.safeParse(input)
  if (!parsed.success) throw new TypeError('Expected a company name, optional text note and filings array.')
  const { company, note, filings: raw } = parsed.data
  const sources = raw.map((raw, index) => ({ key: 'record-' + index, index, raw }))
  const findings: Finding[] = []
  const report: Report = (rule, kind, message, refs) => {
    findings.push({ id: rule + '-' + findings.length, rule, kind, message, refs: [...refs] })
  }
  const filings = deduplicate(sources, report, parsed.data.currency)
  const accepted = new Set(filings.flatMap(f => f.refs))
  const years = financials(filings, report, sources.filter(s => !accepted.has(s.key)))
  const events = timeline(filings)
  detect(years, filings, report, options)
  const summary = summarize(years, events)
  const warnings = findings.filter(f => f.kind === 'verification')
  const sourceByKey = Object.fromEntries(sources.map(s => [s.key, s]))
  const placed = new Set(events.flatMap(e => e.refs))
  return {
    company, note, sources, sourceByKey, filings, years, events, ...summary, findings, warnings,
    unplaced: sources.filter(s => !placed.has(s.key))
  }
}

export type CompanyStory = ReturnType<typeof processFilings>
export function parseFilings(text: string, options: Partial<typeof defaults> = {}) {
  return processFilings(JSON.parse(text.replace(/^\uFEFF/, '')), options)
}
