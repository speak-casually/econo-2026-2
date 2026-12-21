import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { onToast, raiseToast } from './toast'

type Label = { 'aria-label': string } | { 'aria-labelledby': string }

// locked: nothing but the overlay's own buttons closes it (no Escape, no backdrop tap).
type OverlayProps = { children: ReactNode; locked?: boolean; onClose(): void } & Label

// keptRef: the overlay stays mounted, laid out unseen, and the caller opens it with keptRef.current.showModal(). Its fonts
// and text are then ready before the tap.
type KeptProps = { children: ReactNode; keptRef: RefObject<HTMLDialogElement | null>; locked?: undefined; onClose?: undefined } & Label

// Opens as a modal as soon as it mounts, unless kept. Escape, a backdrop tap and a <form method="dialog"> inside all
// close it and call onClose.
function Overlay({ kind, keptRef, children, locked = false, onClose, ...label }: ((OverlayProps & { keptRef?: undefined }) | KeptProps) & { kind: 'sheet' | 'modal' }) {
  const self = useRef<HTMLDialogElement | null>(null)
  const opener = useRef<Element | null>(null)
  // Closing with close() puts focus back on the opener, but a screen that unmounts the open dialog (a 닫기 button
  // that sets state) drops it on <body>. The cleanup runs after the dialog left the DOM; while it is still there (a
  // StrictMode rehearsal) it does nothing.
  useEffect(
    () => () => {
      const back = opener.current
      if (self.current?.isConnected || !(back instanceof HTMLElement || back instanceof SVGElement) || !back.isConnected) return
      if (document.activeElement === null || document.activeElement === document.body) back.focus()
    },
    [],
  )
  return (
    <dialog
      {...label}
      ref={(dialog) => {
        if (keptRef) {
          keptRef.current = dialog
          return
        }
        if (!dialog || dialog.open) return
        self.current = dialog
        opener.current = document.activeElement
        dialog.showModal()
      }}
      className={keptRef ? `${kind} kept` : kind}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return
        if (locked) e.preventDefault()
      }}
      // Chromium may skip cancel on a repeated Escape and close anyway; a locked overlay opens itself again.
      onClose={(e) => {
        if (e.target !== e.currentTarget) return
        if (locked) e.currentTarget.showModal()
        else onClose?.()
      }}
      onClick={(e) => {
        // A click on the backdrop lands on the dialog element itself, and so does one on the dialog's own padding.
        const box = e.currentTarget.getBoundingClientRect()
        const inside = e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom
        if (!locked && e.target === e.currentTarget && !inside) e.currentTarget.close()
      }}
    >
      {kind === 'sheet' && <div className="grab" />}
      {children}
    </dialog>
  )
}

export function Sheet(props: OverlayProps | KeptProps) {
  return <Overlay kind="sheet" {...props} />
}

export function Modal(props: OverlayProps) {
  return <Overlay kind="modal" {...props} />
}

const TOAST_MS = 2200

// Mounted once in the layout; toast() from design/toast.ts shows a message here.
export function Toaster() {
  const ref = useRef<HTMLDivElement>(null)
  const [message, setMessage] = useState('')
  const [on, setOn] = useState(false)

  useEffect(() => {
    let timer = 0
    onToast((next) => {
      if (ref.current) raiseToast(ref.current)
      setMessage(next)
      setOn(true)
      clearTimeout(timer)
      timer = window.setTimeout(() => setOn(false), TOAST_MS)
    })
    return () => {
      onToast(null)
      clearTimeout(timer)
    }
  }, [])

  return (
    <div ref={ref} popover="manual" className={`toast${on ? ' on' : ''}`} role="status" aria-live="polite">
      {message}
    </div>
  )
}
