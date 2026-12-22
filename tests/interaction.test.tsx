// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { TextDecoder, TextEncoder } from 'node:util'
import { App, Recovery } from '../src/main'
import { Pages } from '../src/shared'

let container: HTMLDivElement
let root: Root
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('TextDecoder', TextDecoder)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
async function importText(text: string) {
  const input = container.querySelector('input')!
  const bytes = new TextEncoder().encode(text)
  const file = { name: 'source.json', size: bytes.length, arrayBuffer: async () => bytes.buffer }
  Object.defineProperty(input, 'files', { value: [file], configurable: true })
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })) })
}

function open(details: HTMLDetailsElement) {
  act(() => {
    details.open = true
    details.dispatchEvent(new Event('toggle'))
  })
}

test('closed evidence is lazy, deep evidence opens safely and exact imported text survives parsing', async () => {
  let downloaded = ''
  class CaptureBlob {
    constructor(parts: string[]) { downloaded = parts.join('') }
  }
  vi.stubGlobal('Blob', CaptureBlob)
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:test', revokeObjectURL: () => { } })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => { })
  act(() => root.render(<App />))
  const deep = '['.repeat(10000) + '1' + ']'.repeat(10000)
  const text = '\uFEFF{"company":"Demo","filings":[{"id":"x","form":"Accounts","unit":"rupees",' +
    '"filed":"2021-04-01","financial_year":"2020-21","profit":1e400,"revenue":3.00,"deep":' + deep + '}]}\n'
  await importText(text)
  expect(container.querySelector('pre')).toBeNull()
  open(container.querySelector<HTMLDetailsElement>('#evidence details')!)
  const preview = container.querySelector('pre')!.textContent
  expect(preview).toContain('depth limit')
  expect(preview).toContain('non-finite')
  expect(container.textContent).toContain('Parsed preview')
  const download = () => container.querySelector<HTMLButtonElement>('.original button')!.click()
  download()
  expect(downloaded === text).toBe(true)
  await importText('{bad')
  expect(container.querySelector('[role="alert"]')?.textContent).toContain('Invalid JSON')
  download()
  expect(downloaded).toBe('{bad')
  act(() => container.querySelector<HTMLButtonElement>('header button')!.click())
  expect(container.querySelector('#financials')).toBeTruthy()
})

test('recovery boundary offers a working route back after a descendant fails', () => {
  vi.spyOn(console, 'error').mockImplementation(() => { })

  function Broken(): never { throw new Error('render failed') }
  const restore = () => root.render(<Recovery key="sample" restore={restore}>Restored</Recovery>)
  act(() => root.render(<Recovery key="broken" restore={restore}><Broken /></Recovery>))
  act(() => container.querySelector<HTMLButtonElement>('[role="alert"] button')!.click())
  expect(container.textContent).toBe('Restored')
})

test('keyboard navigation preserves the status node, updates both plots and focuses evidence', () => {
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => callback(0))
  act(() => root.render(<App />))
  const status = container.querySelector('.selection [role="status"]')!
  const evidence = container.querySelector('#evidence')!
  const selected = () => container.querySelector<HTMLButtonElement>('.revenue .column[tabindex="0"]')!
  selected().focus()
  const key = (key: string) => act(() => {
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
  })
  key('ArrowLeft')
  expect(document.activeElement).toBe(selected())
  expect(container.querySelectorAll('.column[tabindex="0"]')).toHaveLength(2)
  expect(container.querySelector('.selection [role="status"]')).toBe(status)
  expect(status.textContent).toContain('Verify unit')
  expect(status.textContent).toContain('₹8.91 L')
  expect(evidence.querySelector('h2')!.textContent).toBe('FY 2023–24')
  key('Home')
  expect(status.textContent).toContain('FY 2016–17')
  key('End')
  expect(status.textContent).toContain('FY 2024–25')
  act(() => container.querySelector<HTMLButtonElement>('.selection button')!.click())
  expect(document.activeElement).toBe(evidence)
})

test('next and previous pages replace the current window', () => {
  const items = Array.from({ length: 21 }, (_, i) => i)
  act(() => root.render(<Pages items={items} render={i => <p key={i}>{i}</p>} />))
  const [previous, next] = container.querySelectorAll('button')
  act(() => next.click())
  expect(container.querySelector('p')!.textContent).toBe('10')
  act(() => next.click())
  expect(container.querySelectorAll('p')).toHaveLength(1)
  expect(next.disabled).toBe(true)
  act(() => previous.click())
  expect(container.querySelectorAll('p')).toHaveLength(10)
})

test('timeline replaces events, resets on filtering and reveals grouped rows in pages', async () => {
  act(() => root.render(<App />))
  const filings = Array.from({ length: 26 }, (_, i) => ({
    id: String(i), filed: '2024-03-01', form: i < 13 ? 'Director joined' : 'Other', name: 'Person ' + i
  }))
  await importText(JSON.stringify({ company: 'X', filings }))
  const timeline = container.querySelector('#timeline')!
  expect(timeline.querySelectorAll('.event')).toHaveLength(12)
  open(timeline.querySelector<HTMLDetailsElement>('.event details')!)
  expect(timeline.querySelectorAll('.event .source')).toHaveLength(10)
  act(() => timeline.querySelector<HTMLButtonElement>('.event .pager button:last-child')!.click())
  expect(timeline.querySelectorAll('.event .source')).toHaveLength(3)
  act(() => timeline.querySelector<HTMLButtonElement>(':scope > .pager button:last-child')!.click())
  expect(timeline.querySelectorAll('.event')).toHaveLength(2)
  expect(document.activeElement).toBe(timeline.querySelector('h2'))
  const select = timeline.querySelector('select')!
  select.value = 'Directors'
  act(() => { select.dispatchEvent(new Event('change', { bubbles: true })) })
  expect(timeline.querySelectorAll('.event')).toHaveLength(1)
  expect(timeline.textContent).toContain('Person 0')
})
