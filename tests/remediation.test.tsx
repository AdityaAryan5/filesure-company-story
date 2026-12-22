import { expect, test } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { processFilings } from '../src/domain/processFilings'
import { maxPreview, previewEvidence } from '../src/evidence'
import { Context, Pages } from '../src/shared'
import { Report } from '../src/main'

const base = {
  id: 'a', filed: '2024-06-01', form: 'Accounts', financial_year: '2023-24',
  revenue: 123, profit: 10, unit: 'rupees'
}
const raise = { id: 'b', filed: base.filed, form: 'Share allotment', shares: 3, raised_inr: 300 }
const loan = { id: 'c', filed: base.filed, form: 'Loan registered', lender: 'Bank', amount_inr: 150 }
const run = (...filings: unknown[]) => processFilings({ company: 'Example', filings })
const render = (story: ReturnType<typeof run>) => renderToStaticMarkup(
  <Context.Provider value={story}><Report /></Context.Provider>
)

test('unsupported currencies block comparisons and fundraising, preserving explicit INR overrides', () => {
  const story = processFilings({
    company: 'X', currency: 'USD', filings: [
      base, raise, loan, { ...loan, form: 'Loan repaid', id: 'd', filed: '2023-01-01', currency: ' inr ' }
    ]
  })
  expect(story.warnings.map(w => w.rule)).toEqual(['currency', 'currency', 'currency'])
  expect(story.years[0]).toMatchObject({ status: 'unavailable', revenue: null, profit: null, margin: null })
  expect(story.filings.map(f => f.amount)).toEqual([null, null, null, 150])
  expect(story.narrative).toEqual([])
  expect(run({ ...base, currency: 'EUR' }).highlights.revenue).toBeNull()
  expect(story.sourceByKey['record-0'].raw).toBe(base)
})

test('one conflicting ID cannot establish results across years or leak into milestones', () => {
  const story = run(base, { ...base, financial_year: '2022-23' }, raise, { ...raise, raised_inr: 10 })
  expect(story.years.map(y => y.status)).toEqual(['conflicted', 'conflicted'])
  expect(story.highlights).toEqual({ revenue: null, profit: null, margin: null })
  expect(story.narrative).toEqual([])
  expect(story.warnings.flatMap(w => w.refs)).toHaveLength(4)
  expect(render(story)).not.toMatch(/Capital raised|First reported profitable/)
  expect(run(base, { id: base.id }).years[0].selected).toBeNull()
})

test('conflicts exclude loan matches, board changes and incorporation dates', () => {
  const story = run(loan, { ...loan, form: 'Loan repaid', filed: '2022-06-01' },
    { ...raise, form: 'Director joined', name: 'X' }, { ...raise, form: 'Incorporation', directors: [], capital_inr: 10 })
  expect(story.incorporation).toBeUndefined()
  expect(story.narrative).toEqual([])
  expect(story.warnings.map(w => w.rule)).toEqual(['id-conflict', 'id-conflict'])
})

test('invalid monetary signs are local to the affected metric and losses survive', () => {
  const story = run({ ...base, revenue: -1, profit: -5 }, { ...loan, amount_inr: 0 },
    { ...raise, raised_inr: -200 }, { id: 'd', form: 'Incorporation', filed: base.filed, capital_inr: -3, directors: [] })
  expect(story.years[0]).toMatchObject({ revenue: null, profit: -5, margin: null })
  expect(story.filings.every(f => f.amount === null)).toBe(true)
  expect(story.warnings.filter(w => w.rule === 'amount-sign')).toHaveLength(4)
  expect(story.narrative).toEqual([])
  expect(story.sources[2].raw).toMatchObject({ raised_inr: -200 })
})

test('share counts must be positive safe integers to describe a raise', () => {
  for (const shares of [0, -1, 1.1, '2', Number.MAX_SAFE_INTEGER + 1, null]) {
    const story = run({ ...raise, shares })
    expect(story.filings[0].shares).toBeNull()
    expect(story.findings[0].message).toContain('shares')
    expect(story.narrative).toEqual([])
    expect(render(story)).not.toContain('Capital raised')
  }
})

test('dates before the FY starts are flagged for review without changing figures', () => {
  const story = run({ ...base, filed: '31/03/2023' })
  expect(story.warnings[0]).toMatchObject({ rule: 'early-accounts', refs: ['record-0'] })
  expect(story.years[0].revenue).toBe(123)
  expect(run({ ...base, filed: '2023-04-01' }).warnings).toEqual([])
})

test('partial revisions explain blank metrics, retain both versions and never backfill', () => {
  for (const metric of ['profit', 'revenue']) {
    const story = run(base, { ...base, id: 'r', filed: '2024-08-01', note: 'Revised', [metric]: null })
    expect(story.years[0]).toMatchObject({ [metric]: null, margin: null, selected: { id: 'r' } })
    expect(story.findings.find(f => f.rule === 'partial-revision')?.refs).toHaveLength(2)
    expect(render(story)).toContain('no usable ' + metric + '. No amounts were carried over')
  }
})

test('evidence serialization has bounded depth and output and distinguishes overflow from null', () => {
  const deep = JSON.parse('['.repeat(10000) + '0' + ']'.repeat(10000))
  expect(render(run({ ...base, deep }))).not.toContain('<pre>')
  expect(previewEvidence(deep)).toContain('[depth limit]')
  const large = previewEvidence(Array(10000).fill('a'.repeat(1000)))
  expect(large.length).toBeLessThanOrEqual(maxPreview)
  expect(large).toContain('Preview shortened')
  expect(previewEvidence(JSON.parse('1e400'))).toContain('non-finite')
  expect(() => processFilings({ company: 'X', filings: Array(100001).fill(null) })).toThrow(RangeError)
})

test('same-day groups are bounded and unrelated Director-prefixed forms remain separate', () => {
  const filings = Array.from({ length: 30000 }, (_, i) => ({
    id: String(i), form: 'Director joined', name: 'Member' + i, filed: base.filed
  }))
  const html = render(processFilings({ company: 'X', filings: [...filings, { ...raise, form: 'Director report' }] }))
  expect(html).toContain('Member2 joined')
  expect(html).not.toContain('Member3 joined')
  expect(html).toContain('Director report')
  expect(html.match(/class="event"/g)).toHaveLength(2)
  expect(html.length).toBeLessThan(20000)
}, 15000)

test('only visible items invoke the React renderer', () => {
  let calls = 0
  renderToStaticMarkup(<Pages items={Array(30000).fill(0)} render={() => ++calls} />)
  expect(calls).toBe(10)
})
