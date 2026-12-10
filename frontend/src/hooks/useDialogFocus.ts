import {useEffect, useRef, type RefObject} from 'react'

/** Keep keyboard focus and scrolling inside an open storefront/Admin drawer. */
export function useDialogFocus(
  open: boolean,
  ref: RefObject<HTMLElement | null>,
  onClose: () => void,
  initialFocus?: RefObject<HTMLElement | null>,
  desktopQuery?: string,
) {
  const close = useRef(onClose)
  const pointerTrigger = useRef<HTMLElement | null>(null)
  close.current = onClose
  useEffect(() => {
    if (open) return
    // WebKit deliberately does not focus every button on pointer activation.
    const remember = (event: PointerEvent) => {
      if (event.target instanceof Element) pointerTrigger.current = event.target.closest<HTMLElement>('button, a[href], [role="button"]')
    }
    document.addEventListener('pointerdown', remember, true)
    return () => document.removeEventListener('pointerdown', remember, true)
  }, [open])
  useEffect(() => {
    if (!open) return
    const active = document.activeElement as HTMLElement | null
    const trigger = active && active !== document.body ? active : pointerTrigger.current
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const controls = () => [...(ref.current?.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]',
    ) ?? [])].filter(el => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden')
    const frame = requestAnimationFrame(() => (initialFocus?.current ?? controls()[0] ?? ref.current)?.focus())
    const keyboard = (event: KeyboardEvent) => {
      const dialogs = [...document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]')]
        .filter(el => el.getClientRects().length > 0)
      if (dialogs.at(-1) !== ref.current) return
      if (event.key === 'Escape') { event.preventDefault(); close.current(); return }
      if (event.key !== 'Tab') return
      const items = controls(), first = items[0], last = items.at(-1)
      if (!first) { event.preventDefault(); ref.current?.focus(); return }
      if (event.shiftKey && (document.activeElement === first || !ref.current?.contains(document.activeElement))) {
        event.preventDefault(); last?.focus()
      } else if (!event.shiftKey && (document.activeElement === last || !ref.current?.contains(document.activeElement))) {
        event.preventDefault(); first.focus()
      }
    }
    const media = desktopQuery ? window.matchMedia(desktopQuery) : null
    const breakpoint = () => { if (media?.matches) close.current() }
    breakpoint()
    media?.addEventListener('change', breakpoint)
    document.addEventListener('keydown', keyboard)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('keydown', keyboard)
      media?.removeEventListener('change', breakpoint)
      document.body.style.overflow = previousOverflow
      if (trigger?.isConnected) trigger.focus({preventScroll:true})
    }
  }, [open, ref, initialFocus, desktopQuery])
}
