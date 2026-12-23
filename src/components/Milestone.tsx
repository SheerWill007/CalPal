import { HUE } from '../lib/palette'
import { mix } from '../drawing/iso'
import type { Hatch } from '../lib/types'

/** x, y, z, width, depth, height, floors */
type Box = [number, number, number, number, number, number, number]
const tower = (x: number, y: number, r: number, h: number, n: number, z = 0): Box => [x - r, y - r, z, r * 2, r * 2, h, n]
/** Every milestone is a building of its own, each a little bolder than the one before. */
const FORMS: Record<string, [Hatch, Box[]]> = {
  f10: ['diag', [tower(0, 0, 1, 0.55, 1)]],
  d3: ['cross', [tower(-0.85, 0.85, 0.42, 0.7, 1), tower(0, 0, 0.42, 1.4, 2), tower(0.85, -0.85, 0.42, 2.1, 3)]],
  h5: ['vert', [tower(0, 0, 1.05, 0.35, 1), tower(0, 0, 0.62, 1.2, 3, 0.35)]],
  d7: ['dots', [tower(0, 0, 0.8, 2.1, 7)]],
  f50: ['horiz', [tower(0, 0, 1.05, 0.5, 1), tower(0, 0, 0.75, 1.9, 5, 0.5)]],
  h20: ['grid', [tower(-0.55, 0.3, 0.55, 1.4, 4), tower(0.6, -0.3, 0.55, 2.4, 7)]],
  d21: ['back', [tower(0, 0, 0.95, 0.9, 3), tower(0, 0, 0.7, 0.9, 3, 0.9), tower(0, 0, 0.45, 0.9, 3, 1.8)]],
  f150: ['diag', [tower(0, 0, 0.85, 3.3, 11)]],
  h50: ['cross', [tower(-0.75, 0.75, 0.5, 2.8, 9), [-0.3, -0.2, 1.5, 0.6, 0.4, 0.35, 1], tower(0.75, -0.75, 0.5, 2.8, 9)]],
  d60: ['vert', [tower(0, 0, 1.2, 0.6, 2), tower(0, 0, 0.95, 0.6, 2, 0.6), tower(0, 0, 0.7, 0.6, 2, 1.2), tower(0, 0, 0.45, 1.2, 4, 1.8)]],
  f500: ['horiz', [tower(-0.35, -0.35, 0.36, 3.3, 11), tower(0.75, -0.95, 0.34, 1.5, 5), tower(-0.95, 0.75, 0.34, 2.1, 7), tower(1.15, -0.15, 0.32, 2.2, 7), tower(-0.1, 0.95, 0.34, 1.2, 4), tower(0.55, 0.45, 0.32, 0.8, 2)]],
  d100: ['dots', [tower(0, 0, 0.9, 1.1, 4), tower(0, 0, 0.68, 1.2, 4, 1.1), tower(0, 0, 0.44, 1, 3, 2.3), tower(0, 0, 0.1, 0.9, 1, 3.3)]],
}
const at = (x: number, y: number, z: number) => `${(32 + (x - y) * 11.3).toFixed(1)} ${(53 + (x + y) * 5.650 - z * 11.2).toFixed(1)}`
const path = (...p: [number, number, number][]) => `M${p.map((q) => at(...q)).join('L')}Z`

export function MilestoneArt({ id, done }: { id: string; done: boolean }) {
  const [key, boxes] = FORMS[id] ?? FORMS.f10
  const hue = HUE[key]
  return (
    <svg viewBox="0 0 64 68" className="art" data-done={done || undefined} aria-hidden>
      {boxes.map(([x, y, z, w, d, h, n], i) => {
        const [x1, y1, z1] = [x + w, y + d, z + h]
        const floors = Array.from({ length: n - 1 }, (_, k) => z + (h * (k + 1)) / n)
        return (
          <g key={i} strokeLinejoin="round">
            <path d={path([x, y1, z], [x1, y1, z], [x1, y1, z1], [x, y1, z1])} fill={done ? hue : 'none'} />
            <path d={path([x1, y1, z], [x1, y, z], [x1, y, z1], [x1, y1, z1])} fill={done ? mix(hue, '#0b1436', 0.26) : 'none'} />
            <path d={path([x, y, z1], [x1, y, z1], [x1, y1, z1], [x, y1, z1])} fill={done ? mix(hue, '#ffffff', 0.5) : 'none'} />
            <path className="floor" fill="none" d={floors.map((q) => `M${at(x, y1, q)}L${at(x1, y1, q)}L${at(x1, y, q)}`).join('')} />
          </g>
        )
      })}
    </svg>
  )
}
