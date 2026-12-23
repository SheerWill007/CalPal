import { useEffect, useRef, type CanvasHTMLAttributes, type RefObject } from 'react'
import type { Sheet } from '../drawing/sheet'

interface Props<P, S extends Sheet<P>> extends CanvasHTMLAttributes<HTMLCanvasElement> {
  of: new (cv: HTMLCanvasElement, p: P) => S
  /** keep the same object while nothing changed, or the drawing never comes to rest */
  props: P
  label: string
  sheet?: RefObject<S | null>
}
/** A drawing on the page. The label says in words what it shows. */
export function Drawing<P, S extends Sheet<P>>({ of: Kind, props, label, sheet, ...rest }: Props<P, S>) {
  const cv = useRef<HTMLCanvasElement>(null)
  const own = useRef<S | null>(null)
  useEffect(() => {
    const s = new Kind(cv.current!, props)
    own.current = s
    if (sheet) sheet.current = s
    return () => { s.dispose(); own.current = null; if (sheet) sheet.current = null }
  }, [Kind]) // eslint-disable-line
  useEffect(() => { own.current?.set(props) }, [props])
  return <canvas ref={cv} role="img" aria-label={label} {...rest} />
}
