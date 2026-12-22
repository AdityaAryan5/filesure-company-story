import { fy } from './types'

export const period = (year: number) => 'FY ' + fy(year).replace('-', '–')
export const date = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
export const number = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 })
export function amount(n: number | null, compact = false) {
  if (n === null) return 'Unavailable'
  const v = Math.abs(n)
  const unit = compact && v >= 1e7 ? 1e7 : compact && v >= 1e5 ? 1e5 : 1
  return (n < 0 ? '−' : '') + '₹' + number(v / unit) + (unit === 1 ? '' : unit === 1e7 ? ' Cr' : ' L')
}
