import type { Hatch } from './types'

/**
 * Project colours, shared by the page (styles.css repeats them) and the drawings.
 * The order in HATCHES was searched for: neighbours stay apart for colour-blind readers too.
 */
export const HUE: Record<Hatch | 'none', string> = {
  diag: '#2B87FF', dots: '#FA5448', horiz: '#8457F0', grid: '#1FA65A',
  solid: '#4A58CF', vert: '#00A0B0', cross: '#F9A000', back: '#EE4497', none: '#8391AB',
}
export const HUE_NAME: Record<Hatch, string> = {
  diag: 'Blue', dots: 'Coral', horiz: 'Violet', grid: 'Green', solid: 'Indigo', vert: 'Teal', cross: 'Amber', back: 'Pink',
}
