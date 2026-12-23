import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Plus, X } from 'lucide-react'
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
  return (
    <button
      className="tick" role="checkbox" aria-checked={occ.done} aria-label={occ.task.title}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation()
        if (!occ.done && useStore.getState().settings.sound) play('tick')
        toggle(occ)
      }}
    >
      {occ.done && <Check size={13} strokeWidth={3} aria-hidden />}
    </button>
  )
}

/** One line to add a task. "3pm", "friday" and "#work" are understood. */
export function AddLine({ day, label = 'Add a task' }: { day: Key | null; label?: string }) {
  const [text, setText] = useState('')
  if (sharedToken) return null
  return (
    <form className="add-line" onSubmit={(e) => { e.preventDefault(); if (addLine(text, day)) setText('') }}>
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

export const Logo = () => (
  <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden>
    <path d="M4 18.500 16 25l12-6.500v3.500L16 28.500 4 22z" fill="var(--mark-side)" /><path d="M4 18.500 16 12l12 6.500L16 25z" fill="var(--mark)" />
    <path d="M7 11 16 15.800 25 11v3.500l-9 4.800-9-4.800z" fill="var(--accent-side)" /><path d="M7 11l9-4.800L25 11l-9 4.800z" fill="var(--accent)" />
  </svg>
)
