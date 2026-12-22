import { expect,test } from 'vitest'
import { processFilings,parseFilings } from '../src/domain/processFilings'
import { parseDate,money } from '../src/domain/normalize'
import { timeline } from '../src/domain/story'

const account = (year=2010,revenue:unknown=100,profit:unknown=5)=>({
  id:'a'+year, form:'Accounts', filed:year+'-12-01', financial_year:year+'-'+String(year+1).slice(-2),
  revenue,profit,unit:'rupees'
})
const run = (...filings:unknown[])=>processFilings({company:'Example',filings})

test('empty and invalid document states',()=>{
  expect(run().highlights.revenue).toBeNull()
  expect(()=>parseFilings('{')).toThrow(SyntaxError)
  expect(()=>processFilings({filings:1})).toThrow(TypeError)
})
test('skipped records and unplaced accounts remain accessible',()=>{
  const s=run(null,42,{bad:true},{...account(),filed:'2023-02-29'})
  expect(s.unplaced.map(x=>x.raw)).toEqual(s.sources.map(x=>x.raw))
  expect(s.events).toEqual([])
  expect(s.years[0].profit).toBe(5)
})
test('validates dates and leap years',()=>{
  expect(parseDate('29/02/2024')).toBe('2024-02-29')
  for(const d of ['31/02/2020','01-01-2021','2020-13-01','2024/01/02',null]) expect(parseDate(d)).toBeNull()
})
test('partial years retain individual highlight periods and never blend margins',()=>{
  const s=run(account(),account(2011,200,null),account(2012,null,30))
  expect(s.highlights.revenue).toMatchObject({year:2011,value:200})
  expect(s.highlights.profit).toMatchObject({year:2012,value:30})
  expect(s.highlights.margin).toMatchObject({year:2010,value:5})
  expect(s.years[2].margin).toBeNull()
})
test('zero and negative results survive, unsafe amounts are rejected',()=>{
  expect(run(account(2010,0,-3)).years[0]).toMatchObject({margin:null,revenue:0,profit:-3})
  for(const n of [NaN,Infinity,-Infinity,1e20,0.001,'0']) expect(money(n)).toBeNull()
  expect(money(0.29)).toBe(0.29)
  expect(money(1e10,1e7)).toBeNull()
  expect(run(account(2010,Infinity,1)).years[0].profit).toBe(1)
})
test('unsupported unit is unavailable, not an absent year',()=>{
  expect(run({...account(),unit:'unknown'}).years[0].status).toBe('unavailable')
  expect(run({...account(),financial_year:'2010-14'}).years).toEqual([])
})
test('different values with identical IDs are preserved as conflicts',()=>{
  const s=run(account(),account(2010,200))
  expect(s.filings).toHaveLength(2)
  expect(s.years[0]).toMatchObject({status:'conflicted',revenue:null,profit:null})
  expect(s.findings.some(f=>f.rule==='id-conflict')).toBe(true)
})
test('unmarked, tied and undated competing accounts cannot supersede',()=>{
  const second={...account(2010,200),id:'b',filed:'2012-02-01'}
  for(const v of [second,{...second,note:'Revised',filed:account().filed},{...second,note:'Revised',filed:'x'}])
    expect(run(account(),v).years[0].status).toBe('conflicted')
  expect(run({...second,note:'Revised',profit:null},account()).years[0]).toMatchObject({revenue:200,profit:null})
})
test('scale warning is inclusive, adjustable, two-sided and never corrects the input',()=>{
  const filings=[account(),account(2011,10),account(2012,500)]
  expect(run(...filings).warnings[0].rule).toBe('scale')
  expect(processFilings({company:'X',filings},{jump:11}).warnings).toHaveLength(0)
  expect(run(account(),account(2011,1000),account(2012)).warnings).toHaveLength(1)
  expect(run(account(),account(2011,1),account(2012,501)).warnings).toHaveLength(0)
  expect(run(account(),account(2011,0),account(2012)).warnings).toHaveLength(0)
  expect(run(account(),account(2012,1),account(2013)).warnings).toHaveLength(0)
  expect(()=>processFilings({company:'X',filings},{jump:NaN})).toThrow()
})
test('loan matching uses normalized lender and exact amount and considers prior registrations',()=>{
  const paid={id:'p',form:'Loan repaid',filed:'2010-02-01',amount_inr:100,lender:' A  Bank '}
  const reg={...paid,id:'r',form:'Loan registered',filed:'2011-02-01',lender:'a bank'}
  expect(run(reg,paid).warnings).toHaveLength(1)
  for(const v of [{...reg,lender:'B'},{...reg,amount_inr:99},{...reg,filed:paid.filed}])
    expect(run(paid,v).warnings).toHaveLength(0)
  expect(run(reg,paid,{...reg,id:'early',filed:'2009-01-01'}).warnings).toHaveLength(0)
})
test('large event lists support both directions without mutating source order',()=>{
  const items=Array.from({length:10000},(_,i)=>({id:String(i),form:'Other',filed:i?'2002-01-01':'2001-01-01'}))
  const s=run(...items)
  expect(s.events).toHaveLength(10000)
  expect(timeline(s.filings,true)[0].date).toBe('2002-01-01')
  expect(s.events[0].date).toBe('2001-01-01')
})
test('rejected accounts with readable periods do not become false gaps',()=>{
  const malformed = {...account(2011),id:null}
  const s = run(account(),malformed,account(2012))
  expect(s.years[1]).toMatchObject({status:'unavailable',refs:['record-1']})
  expect(run(malformed,account(2011)).years[0].status).toBe('conflicted')
})
