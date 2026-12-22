import fs from 'node:fs'
const assets = fs.readdirSync('dist/assets')
const get = ext => fs.readFileSync('dist/assets/' + assets.find(f => f.endsWith(ext)), 'utf8')
const page = fs.readFileSync('dist/index.html', 'utf8').replace(/<script.*<\/script>/, '').replace(/<link.*>/, () => '<style>' + get('.css') + '</style>').replace('</body>', () => '<script type="module">' + get('.js').replaceAll('</script', '<\\/script') + '</script></body>')
fs.mkdirSync('outputs', { recursive: true })
fs.writeFileSync('outputs/CompanyStory-final.html', page)
// Run in the actual preview frame. Page overflow alone misses wrapped tick labels.

function checkLayout() {

  function measure() {
    let count = 0, problems = 0, left
    for (const graph of document.querySelectorAll('.graph')) {
      const bounds = graph.getBoundingClientRect()
      if (left !== undefined && Math.abs(bounds.left - left) > 1) problems++
      left = bounds.left
      let lastTop = Infinity
      for (const label of graph.querySelectorAll('.tick span')) {
        count++
        const box = label.getBoundingClientRect()
        const line = label.parentElement.getBoundingClientRect()
        const lineHeight = parseFloat(getComputedStyle(label).lineHeight)
        if (box.height > lineHeight + 1 || label.scrollWidth > label.clientWidth ||
          box.bottom > lastTop || Math.abs((box.top + box.bottom) / 2 - line.top) > 1.5 ||
          box.left < 0 || box.right > bounds.left + 1) problems++
        lastTop = box.top
      }
    }
    parent.postMessage({ overflow: document.documentElement.scrollWidth - innerWidth, count, problems }, '*')
  }
  new ResizeObserver(measure).observe(document.documentElement)
  new MutationObserver(() => requestAnimationFrame(measure)).observe(document.body, { childList: true, subtree: true })
  window.addEventListener('resize', () => requestAnimationFrame(measure))
  document.fonts.ready.then(measure)
}
const embedded = page.replace('</body>', () => '<script>(' + checkLayout.toString() + ')()</script></body>')
fs.writeFileSync('outputs/ResponsivePreview-final.html', `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Company story · Layout review</title>
<style>body{margin:0;background:#dae3e9;font:14px system-ui}nav{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;padding:10px}button{border:0;border-radius:8px;padding:12px;background:#fff;cursor:pointer}button[aria-pressed=true]{background:#125f5c;color:white}iframe{display:block;border:0;background:white;transform-origin:top left}main{margin:auto;overflow:hidden}</style>
<nav><button value="1440">Desktop · 1440</button><button value="390">Mobile · 390</button><button value="320">Mobile · 320</button><output></output></nav>
<main><iframe title="Company story"></iframe></main>
<script>
const box=document.querySelector('main'),frame=document.querySelector('iframe'),statusText=document.querySelector('output')
let width=innerWidth<700?390:1440
function size(){
 const scale=Math.min(1,innerWidth/width),height=Math.max(420,innerHeight-document.querySelector('nav').offsetHeight)
 box.style.width=width*scale+'px';box.style.height=height+'px'
 frame.width=width;frame.height=Math.floor(height/scale);frame.style.transform='scale('+scale+')'
 for(const b of document.querySelectorAll('button'))b.setAttribute('aria-pressed',String(+b.value===width))
}
onmessage=e=>{if(e.source===frame.contentWindow&&typeof e.data?.overflow==='number'){
 const {count,problems,overflow}=e.data
 statusText.textContent='Horizontal overflow: '+overflow+' px · '+(count?count+' tick labels · '+problems+' layout issues':'No chart labels')
 statusText.style.color=problems||overflow?'#933500':'#125f5c'
}}
for(const b of document.querySelectorAll('button'))b.onclick=()=>{width=+b.value;size()}
onresize=size;size();frame.srcdoc=new TextDecoder().decode(Uint8Array.from(atob('${Buffer.from(embedded).toString('base64')}'),c=>c.charCodeAt(0)))
</script>`)
