import {test,expect} from 'vitest'
import {renderToStaticMarkup} from 'react-dom/server'
import {readFileSync} from 'node:fs'
import {Report} from '../src/main'
import {Context} from '../src/shared'
import {processFilings} from '../src/domain/processFilings'

function render(input:unknown){
 return renderToStaticMarkup(<Context.Provider value={processFilings(input)}><Report/></Context.Provider>)
}
test('sample renders year controls, disclosures, selected figures and both warnings',()=>{
 const html=render(JSON.parse(readFileSync('public/filings.json','utf8')))
 for(const phrase of ['Two issues','₹11.25 Cr','₹1.02 Cr','9.1%','No accounts supplied','Verify unit','Revised','Oldest','S1266','₹45 L']) expect(html).toContain(phrase)
 expect(html.match(/aria-pressed=/g)).toHaveLength(18)
})
test('empty and malformed rows produce usable reports',()=>{
 expect(render({company:'Empty',filings:[]})).toContain('No filings supplied')
 expect(render({company:'Partial',filings:[null]})).toContain('Partial data')
})
test('partial financial metrics retain zero, escape text and omit missing values',()=>{
 const html=render({company:'<script>',filings:[{id:'abc',form:'Accounts',financial_year:'2021-22',filed:'2022-06-01',unit:'rupees',revenue:0}]})
 expect(html).toContain('₹0')
 expect(html).toContain('Unavailable')
 expect(html).toContain('&lt;script&gt;')
})
test('long timeline starts with twelve visible events',()=>{
 const html=render({company:'X',filings:Array.from({length:500},(_,i)=>({id:String(i),form:'Other',filed:'2023-01-01'}))})
 expect(html.match(/class="event"/g)).toHaveLength(12)
 expect(html).toContain('488')
})
