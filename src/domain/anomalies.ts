import { fy, type Filing, type Observation, type Report } from './types'

export const defaults = { jump: 10, neighborRatio: 5 }
export function detect(years: Observation[], filings: Filing[], report: Report, options: Partial<typeof defaults>) {
  const { jump, neighborRatio } = { ...defaults, ...options }
  if (![jump, neighborRatio].every(Number.isFinite) || jump <= 1 || neighborRatio < 1)
    throw new RangeError('Expected jump > 1 and neighborRatio >= 1')
  for (let i = 1; i < years.length - 1; i++) {
    const window = years.slice(i - 1, i + 2)
    const [a, b, c] = window.map(y => y.revenue)
    if (a === null || b === null || c === null || Math.min(a, b, c) <= 0) continue
    const low = Math.min(a, c), high = Math.max(a, c)
    if (high / low <= neighborRatio && (low / b >= jump || b / high >= jump))
      report('scale', 'verification', 'FY ' + fy(years[i].year) +
        ' revenue differs sharply from both adjacent years. Verify the reported unit. Figures are unchanged.',
        window.flatMap(y => y.selected!.refs))
  }

  // Earliest observed registration suffices to check whether any prior registration exists.
  const groups = new Map<string, Filing[]>()
  for (const f of filings) {
    if (f.conflict || !['Loan registered', 'Loan repaid'].includes(f.form) || !f.date || !f.amount || f.amount < 0) continue
    if (typeof f.raw.lender !== 'string' || !f.raw.lender.trim()) continue
    const lender = f.raw.lender.trim().toLowerCase().replace(/\s+/g, ' ')
    const key = JSON.stringify([lender, f.amount])
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(f)
  }
  for (const group of groups.values()) {
    const registration = group.filter(f => f.form === 'Loan registered')
      .sort((a, b) => a.date!.localeCompare(b.date!))[0]
    if (!registration) continue
    const early = group.filter(f => f.form === 'Loan repaid' && f.date! < registration.date!)
    if (early.length) report('loan-order', 'verification',
      'A repayment was filed before a registration with the same lender and amount. The records may describe different loans.',
      [...early, registration].flatMap(f => f.refs))
  }
}
