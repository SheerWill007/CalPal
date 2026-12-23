import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Minus, Plus, X } from 'lucide-react'
import type { Key } from '../lib/date'
import { play } from '../lib/extras'
import { addLine } from '../lib/quick'
import { sharedToken, useStore } from '../lib/store'
import type { Occ } from '../lib/types'

export function useProject(id: string | null) {
  return useStore((s) => s.projects.find((p) => p.id === id))
}
export const Dot = ({ id }: { id: string | null }) => {
  const p = useProject(id)
  return <i className={`dot c-${p?.hatch ?? 'none'}`} aria-hidden />
}

export function Tick({ occ }: { occ: Occ }) {
  const toggle = useStore((s) => s.toggle)
  const project = useProject(occ.task.project)
  const [just, setJust] = useState(false) // only a click earns the little burst, not opening the page
  return (
    <button
      className={`tick c-${project?.hatch ?? 'none'}`} data-just={(just && occ.done) || undefined} role="checkbox" aria-checked={occ.done} aria-label={occ.task.title}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation()
        if (!occ.done && useStore.getState().settings.sound) play('tick')
        setJust(!occ.done)
        toggle(occ)
      }}
    >
      {occ.done && <Check size={13} strokeWidth={3} aria-hidden />}
    </button>
  )
}

/** One line to add a task. "3pm", "friday" and "#work" are understood. */
export function AddLine({ day, label = 'Add a task', said }: { day: Key | null; label?: string; said?: string }) {
  const [text, setText] = useState('')
  if (sharedToken) return null
  return (
    <form className="add-line" onSubmit={(e) => { e.preventDefault(); if (addLine(text, day, said)) setText('') }}>
      <Plus size={18} aria-hidden />
      <input value={text} placeholder={label} aria-label={label} enterKeyHint="done" onChange={(e) => setText(e.target.value)} />
    </form>
  )
}

/** Native dialog: focus trap, Escape and backdrop come from the browser. */
export function Dialog({ onClose, className, label, children }: { onClose: () => void; className: string; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref} className={className} aria-label={label}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose() }}
    >
      {children}
    </dialog>
  )
}
export const CloseButton = ({ onClick }: { onClick: () => void }) => (
  <button type="button" className="round" aria-label="Close" onClick={onClick}><X size={17} /></button>
)

export function Seg<T extends string | number | boolean>({ label, value, options, onChange }: {
  label: string; value: T; options: [T, string][]; onChange: (v: T) => void
}) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([v, text]) => <button key={String(v)} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>)}
    </div>
  )
}
export const Switch = ({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) => (
  <button type="button" className="switch" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />
)

export const Stepper = ({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) => (
  <span className="stepper" role="group" aria-label={label}>
    <button type="button" aria-label="Less" disabled={value <= min} onClick={() => onChange(value - 1)}><Minus size={16} aria-hidden /></button>
    <output aria-live="polite">{value}</output>
    <button type="button" aria-label="More" disabled={value >= max} onClick={() => onChange(value + 1)}><Plus size={16} aria-hidden /></button>
  </span>
)

/** A tower with its next storey on the way down. */
export const Logo = () => (
  <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden>
    <path d="M6 17.800 16 23.500V31L6 25.300z" fill="#2f49f5" /><path d="M26 17.800 16 23.500V31l10-5.700z" fill="#1d31b8" /><path d="M6 17.800 16 12l10 5.800-10 5.700z" fill="#8c9dff" />
    <path d="M6 21.500l10 5.800 10-5.800" fill="none" stroke="#fff" strokeOpacity=".65" />
    <path d="M6 7.600l10 5.800v3.700L6 11.300z" fill="#ffb31a" /><path d="M26 7.600l-10 5.800v3.700l10-5.800z" fill="#d98a00" /><path d="M6 7.600 16 1.800l10 5.800-10 5.800z" fill="#ffd884" />
  </svg>
)
