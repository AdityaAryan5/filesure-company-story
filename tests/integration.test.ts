import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { processFilings } from '../src/domain/processFilings'

const text = readFileSync(new URL('../public/filings.json',import.meta.url),'utf8')
const input = JSON.parse(text)
const story = processFilings(input)
const ids = (keys:string[]) => keys.map(k=>input.filings[Number(k.slice(7))].id)

test('keeps all original evidence and counts equivalent S1081 copies once',()=>{
  expect(input).toEqual(JSON.parse(text))
  expect(story.sources.map(s=>s.raw)).toEqual(input.filings)
  expect(story.sources).toHaveLength(19)
  expect(story.filings).toHaveLength(18)
  expect(story.events).toHaveLength(18)
  expect(story.events.filter(e=>e.id==='S1081')).toMatchObject([
    {date:'2019-10-29',refs:['record-6','record-7']}
  ])
  expect(story.events.map(e=>e.date)).toEqual(story.events.map(e=>e.date).sort())
  expect(story.events[0].id).toBe('S1001')
  expect(story.unplaced).toEqual([])
})

test('resolves all years in INR, including supplied scale, losses, missing year and revision',()=>{
  expect(story.years.map(y=>[y.year,y.selected?.id,y.revenue,y.profit])).toEqual([
    [2016,'S1014',1840000,-310000],
    [2017,'S1042',9640000,410000],
    [2018,'S1081',21470000,1820000],
    [2019,'S1129',19830000,-2260000],
    [2020,undefined,null,null],
    [2021,'S1171',41290000,2980000],
    [2022,'S1204',63800000,5400000],
    [2023,'S1239',891000,77000],
    [2024,'S1266',112460000,10230000]
  ])
  expect(story.years.filter(y=>y.status==='reported')).toHaveLength(8)
  expect(story.years[4]).toMatchObject({status:'missing',margin:null})
  expect(story.years[5].versions.map(v=>v.id)).toEqual(['S1171','S1166'])
  expect(story.highlights.revenue).toMatchObject({year:2024,value:112460000})
  expect(story.highlights.profit).toMatchObject({year:2024,value:10230000})
  expect(story.highlights.margin?.value).toBeCloseTo(9.10,2)
})

test('flags exactly two verification issues and traces both to evidence',()=>{
  expect(story.warnings.map(f=>[f.rule,ids(f.refs)])).toEqual([
    ['scale',['S1204','S1239','S1266']],['loan-order',['S1190','S1102']]
  ])
  expect(story.findings.map(f=>f.rule).sort()).toEqual(['duplicate','loan-order','missing-year','revision','scale'])
  expect(story.narrative.every(s=>s.refs.length && ids(s.refs).every(Boolean))).toBe(true)
  expect(story.filings.filter(f=>f.amount!==null).map(f=>f.amount)).toEqual([100000,4500000,12000000,12000000])
})
