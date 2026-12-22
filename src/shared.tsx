import { createContext, useContext, useState, type ReactNode } from 'react'
import { FileText, ChevronDown } from 'lucide-react'
import type { CompanyStory } from './domain/processFilings'
import { previewEvidence } from './evidence'
export { amount, date, number, period } from './domain/format'

export const Context = createContext<CompanyStory | null>(null)
export const useStory = () => useContext(Context)!
export function More({ children, label }: { children: ReactNode, label: string }) {
  const [open, toggle] = useState(false)
  return <details onToggle={e => toggle(e.currentTarget.open)}>
    <summary>{label}<ChevronDown size={16} /></summary>
    {open && children}
  </details>
}

function ParsedRow({ raw }: { raw: unknown }) {
  return <>
    <p className="hint">Parsed preview. Numbers and formatting may differ from the original JSON.</p>
    <pre>{previewEvidence(raw)}</pre>
  </>
}
export function Evidence({ refs }: { refs: string[] }) {
  const { sourceByKey } = useStory()
  return <Pages
    items={refs}
    render={key => {
      const source = sourceByKey[key]
      const id = (source.raw as { id?: unknown } | null)?.id
      return <div className="source" key={key}>
        <FileText size={15} />
        <More label={(typeof id === 'string' ? id : 'Source') + ' · row ' + (source.index + 1)}>
          <ParsedRow raw={source.raw} />
        </More>
      </div>
    }} />
}
export function Pages<T>({ items, render, size = 10 }: { items: readonly T[], render: (item: T) => ReactNode, size?: number }) {
  const [start, set] = useState(0)
  const end = Math.min(start + size, items.length)
  return <>
    {items.slice(start, end).map(render)}
    {items.length > size && <div className="buttons pager">
      <button disabled={!start} onClick={() => set(start - size)}>Previous</button>
      <span role="status">{start + 1}–{end} of {items.length}</span>
      <button disabled={end === items.length} onClick={() => set(start + size)}>Next</button>
    </div>}
  </>
}
