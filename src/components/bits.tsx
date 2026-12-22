import { useEffect, useRef, type ReactNode } from 'react'
import { Check, X } from 'lucide-react'
import { play } from '../lib/extras'
import { useStore } from '../lib/store'
import type { Hatch, Occ } from '../lib/types'

export const Swatch = ({ hatch }: { hatch?: Hatch }) => <i className={`swatch h-${hatch ?? 'none'}`} aria-hidden />

export function useHatch(id: string | null) {
  return useStore((s) => s.projects.find((p) => p.id === id)?.hatch)
}
export function useProjectName(id: string | null) {
  return useStore((s) => s.projects.find((p) => p.id === id)?.name)
}

export function Tick({ occ }: { occ: Occ }) {
  const toggle = useStore((s) => s.toggle)
  return (
    <button
      className="tick"
      role="checkbox"
      aria-checked={occ.done}
      aria-label={occ.task.title}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation()
        if (!occ.done && useStore.getState().settings.sound) play('tick')
        toggle(occ)
      }}
    >
      {occ.done && <Check size={12} strokeWidth={3} aria-hidden />}
    </button>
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
      ref={ref}
      className={className}
      aria-label={label}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose() }}
    >
      {children}
    </dialog>
  )
}

export const CloseButton = ({ onClick }: { onClick: () => void }) => (
  <button className="icon" aria-label="Close" onClick={onClick}><X size={18} /></button>
)

export function Seg<T extends string | number | boolean>({ label, value, options, onChange }: {
  label: string; value: T; options: [T, string][]; onChange: (v: T) => void
}) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={String(v)} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  )
}

export const Logo = () => (
  <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden className="logo">
    <g strokeWidth="1.4" strokeLinejoin="round" stroke="var(--ink)">
      <path d="M4 21.5 16 28l12-6.5v-4L16 24 4 17.500z" fill="var(--shade)" />
      <path d="M4 17.500 16 11l12 6.500L16 24z" fill="var(--raised)" />
      <path d="M7 14.200 16 19l9-4.800v-4L16 15 7 10.200z" fill="var(--accent-side)" />
      <path d="M7 10.200 16 5.400l9 4.800L16 15z" fill="var(--accent)" />
    </g>
  </svg>
)
