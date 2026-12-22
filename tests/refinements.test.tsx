import {expect, test} from 'vitest'
import {renderToStaticMarkup} from 'react-dom/server'
import {readFileSync} from 'node:fs'
import {processFilings} from '../src/domain/processFilings'
import {Report} from '../src/main'
import {Context} from '../src/shared'
import {axisFor} from '../src/Financials'

function markup(filings:unknown[]){
  const value=processFilings({company:'Test',filings})
  return renderToStaticMarkup(<Context.Provider value={value}><Report/></Context.Provider>)
}
const sample=JSON.parse(readFileSync('public/filings.json','utf8')).filings

test('reported context and separate loan caveat are readable with all evidence closed',()=>{
  const html=markup(sample)
  const notices=html.slice(html.indexOf('class="notice"'),html.indexOf('id="financials"'))
  expect(notices.match(/<article>/g)).toHaveLength(2)
  expect(notices).not.toContain('<pre>')
  expect(notices).not.toContain('<details open')
  for(const value of ['₹8.91 L','₹77,000','₹6.38 Cr','₹11.25 Cr','₹1.2 Cr','30 Jun 2019','20 Jan 2020','different loans'])
    expect(notices).toContain(value)
})
test('timeline milestones and same-day grouping survive replacement IDs',()=>{
  const html=markup(sample.map((f:{id:string})=>({...f,id:'new-'+f.id})))
  const timeline=html.slice(html.indexOf('id="timeline"'))
  for(const title of ['First reported profitable year','Capital raised through share allotment','Director change','2 director filings','Farah Khan joined','Arvind Rao left'])
    expect(timeline).toContain(title)
  expect(timeline.match(/Director change/g)).toHaveLength(1)
})
test('missing results and a zero raise cannot trigger positive milestones',()=>{
 const html=markup([{id:'one',form:'Accounts',filed:'2025-07-01',financial_year:'2024-25',unit:'rupees',profit:0},
 {id:'two',form:'Share allotment',filed:'2025-02-01',raised_inr:0,shares:1}])
 expect(html).not.toContain('First reported profitable year')
 expect(html).not.toContain('Capital raised through share allotment')
})
test('large signed axes cover the data with distinct compact labels and include zero',()=>{
 for(const peak of [0.01,0.29,100,9999,100000,112460000,999999999,1e12,9e13]){
   const {labels,step,scale,bottom,span}=axisFor([-peak,peak])
   expect(new Set(labels).size).toBe(labels.length)
   expect(labels[0]).toMatch(/^−/)
   expect(labels[bottom]).toBe('0')
   expect(labels.every(l=>l.length<=7)).toBe(true)
   expect(bottom*step*scale).toBeGreaterThanOrEqual(peak)
   expect((span-bottom)*step*scale).toBeGreaterThanOrEqual(peak)
 }
})
test('tiny amounts, gaps, revisions and range count are visible',()=>{
 const html=markup(sample)
 for(const phrase of ['class="tiny">8.91','class="tiny">0.77','class="noValue">Gap','Revised · compare filings','Showing 9 of 9 financial years','−40','1200'])
   expect(html).toContain(phrase)
})
test('a peak outside the displayed range still determines the axis',()=>{
 const rows=Array.from({length:15},(_,i)=>({id:String(i),form:'Accounts',filed:(2010+i)+'-09-30',
 financial_year:(2010+i)+'-'+(11+i),unit:'lakhs',profit:1,revenue:i===0?1124.6:10}))
 const html=markup(rows)
 expect(html).toContain('Showing 11 of 15 financial years')
 expect(html).toContain('<span>1200</span>')
})
