export type RawFiling = Record<string, unknown> & { id: string; form: string }
export type Source = { key: string; index: number; raw: unknown }
export type Filing = {
  id: string; form: string; date: string | null; year: number | null
  refs: string[]; raw: RawFiling; revised: boolean
  conflict: boolean
  shares: number | null
  revenue: number | null; profit: number | null; amount: number | null
}
export type Finding = {
  id: string; rule: string; kind: 'verification' | 'coverage' | 'processing' | 'invalid'
  message: string; refs: string[]
}
export type Report = (rule: string, kind: Finding['kind'], message: string, refs: string[]) => void
export type Observation = {
  year: number; status: 'reported' | 'missing' | 'unavailable' | 'conflicted'
  revenue: number | null; profit: number | null; margin: number | null
  selected: Filing | null; versions: Filing[]; refs: string[]
  revisionNote?: string
}
export type Statement = { text: string; refs: string[] }
export type TimelineEvent = { date: string; form: string; id: string; refs: string[]; filing: Filing }
export type Highlight = { year: number; value: number; refs: string[] } | null
export const fy = (year: number) => year + '-' + String((year + 1) % 100).padStart(2, '0')
