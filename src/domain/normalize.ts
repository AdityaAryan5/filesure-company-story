import { z } from 'zod'
import { fy, type Filing, type Report, type Source } from './types'

const identity = z.object({ id: z.string().trim().min(1), form: z.string().trim().min(1) }).passthrough()
const units = new Map([['rupees', 1], ['lakhs', 100000], ['crores', 10000000]])
export function parseDate(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value :
    /^\d{2}\/\d{2}\/\d{4}$/.test(value) ? value.split('/').reverse().join('-') : ''
  if (!iso || iso.startsWith('0000')) return null
  const date = new Date(iso + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : null
}
export function parseYear(value: unknown) {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}$/.test(value)) return null
  const year = Number(value.slice(0, 4))
  return fy(year) === value ? year : null
}

// Preserve exact whole paise within the safe integer range. Never round a sub-paisa input.
export function money(value: unknown, scale = 1): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  const [mantissa, exponent] = String(value).split('e')
  const decimals = (mantissa.split('.')[1] ?? '').length - Number(exponent ?? 0)
  const power = 2 + Math.log10(scale) - decimals
  if (power < 0 || power > 16) return null
  const paise = Number(mantissa.replace('.', '')) * 10 ** power
  if (!Number.isSafeInteger(paise)) return null
  const inr = paise / 100
  return Math.round(inr * 100) === paise ? inr : null
}
export function normalize(source: Source, report: Report, datasetCurrency?: unknown): Filing | null {
  const refs = [source.key]
  const invalid = (field: string) => report('invalid-field', 'invalid', 'Missing or invalid ' + field, refs)
  const result = identity.safeParse(source.raw)
  if (!result.success) { invalid('filing identity'); return null }
  const raw = result.data
  const { id, form } = raw
  const date = parseDate(raw.filed)
  const year = parseYear(raw.financial_year)
  if (!date) invalid('filing date')
  if (!year && (form === 'Accounts' || form === 'Annual return' || raw.financial_year != null)) invalid('financial year')
  if (form === 'Accounts' && year && date && date < year + '-04-01') {
    report('early-accounts', 'verification',
      'Accounts for FY ' + fy(year) + ' were filed on ' + date +
      ', before the stated period began. Check the filing date and reporting year.', refs)
  }
  const currency = Object.hasOwn(raw, 'currency') ? raw.currency : datasetCurrency
  const supported = currency === undefined ||
    (typeof currency === 'string' && currency.trim().toUpperCase() === 'INR')
  if (!supported && ['Accounts', 'Incorporation', 'Share allotment', 'Loan registered', 'Loan repaid'].includes(form)) {
    report('currency', 'verification', 'Unsupported currency declaration. Amounts from this filing are excluded from INR comparisons.', refs)
  }
  const metric = (key: string, scale = 1) => {
    if (!supported) return null
    const value = money(raw[key], scale)
    if (value === null) { invalid(key); return null }
    const positive = key === 'amount_inr' || key === 'raised_inr'
    if (key !== 'profit' && (value < 0 || (positive && value === 0))) {
      report('amount-sign', 'verification', key + ' must be ' + (positive ? 'positive' : 'nonnegative') +
        ' for this report. The supplied figure is available in the source row.', refs)
      return null
    }
    return value
  }
  let revenue = null, profit = null, amount = null
  if (form === 'Accounts') {
    const scale = typeof raw.unit === 'string' ? units.get(raw.unit.trim().toLowerCase()) : undefined
    if (!scale) invalid('accounts unit')
    else { revenue = metric('revenue', scale); profit = metric('profit', scale) }
  }
  const loan = form === 'Loan registered' || form === 'Loan repaid'
  if (loan) amount = metric('amount_inr')
  if (form === 'Share allotment') amount = metric('raised_inr')
  if (form === 'Incorporation') amount = metric('capital_inr')
  const name = z.string().trim().min(1)
  if (loan && !name.safeParse(raw.lender).success) invalid('lender')
  if (form === 'Director joined' || form === 'Director left') {
    if (!name.safeParse(raw.name).success) invalid('director name')
  }
  if (form === 'Incorporation' && !z.array(name).safeParse(raw.directors).success) invalid('directors')
  let shares = null
  if (form === 'Share allotment') {
    const count = z.number().int().safe().positive().safeParse(raw.shares)
    if (count.success) shares = count.data
    else invalid('shares (expected a positive whole number)')
  }
  if (form === 'Annual return' && !z.number().int().safe().nonnegative().safeParse(raw.shareholders).success) invalid('shareholders')
  const revised = typeof raw.note === 'string' && raw.note.trim().toLowerCase() === 'revised'
  return { id, form, raw, refs, date, year, revenue, profit, amount, revised, shares, conflict: false }
}

// Only normalize a valid filing date for duplicate comparison. Keep all other fields.

function fingerprint(value: unknown): string {
  return JSON.stringify(value, (_, v) => {
    if (typeof v === 'number' && !Number.isFinite(v)) throw Error('Non-finite')
    if (v && typeof v === 'object' && !Array.isArray(v))
      return Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]]))
    return v
  })
}
export function deduplicate(sources: Source[], report: Report, datasetCurrency?: unknown) {
  const unique = new Map<string, Filing>()
  const groups = new Map<string, Filing[]>()
  const rejected = new Map<string, string[]>()
  for (const source of sources) {
    const filing = normalize(source, report, datasetCurrency)
    if (!filing) {
      const id = (source.raw as { id?: unknown } | null)?.id
      if (typeof id === 'string' && id.trim()) {
        if (!rejected.has(id.trim())) rejected.set(id.trim(), [])
        rejected.get(id.trim())!.push(source.key)
      }
      continue
    }
    let key = source.key
    try {
      key = fingerprint(filing.date ? { ...source.raw as object, filed: filing.date } : source.raw)
    } catch { /* Keep non-JSON or deeply nested records separate. */ }
    const previous = unique.get(key)
    if (previous) { previous.refs.push(source.key); continue }
    unique.set(key, filing)
    if (!groups.has(filing.id)) groups.set(filing.id, [])
    groups.get(filing.id)!.push(filing)
  }
  for (const [id, group] of groups) {
    const skipped = rejected.get(id) ?? []
    if (group.length > 1 || skipped.length) {
      for (const f of group) f.conflict = true
      report('id-conflict', 'verification', 'Different records share filing ID ' + id +
        '. These records are excluded from financial results and the summary.', group.flatMap(f => f.refs).concat(skipped))
    }
    for (const f of group) if (f.refs.length > 1)
      report('duplicate', 'processing', 'Equivalent copies counted once.', f.refs)
  }
  return [...unique.values()]
}
