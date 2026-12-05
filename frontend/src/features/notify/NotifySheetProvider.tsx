import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '../../auth/auth'
import { NotifyChannelSheet } from './NotifyChannelSheet'
import { NotifySheetContext, type NotifySheetRequest } from './notify'

// Mounted in the layout, above the routes, so a sheet opened just before a navigate stays up on the next screen.
export function NotifySheetProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const signedIn = !!session
  const [sheet, setSheet] = useState<NotifySheetRequest | null>(null)
  const [closes, setCloses] = useState(0)
  // Everyone waiting on the sheet that is up. An open() while one is up waits on that sheet instead of replacing it.
  const waiting = useRef<((goOn: boolean) => void)[]>([])

  const open = useCallback(
    (request: NotifySheetRequest = {}) =>
      new Promise<boolean>((resolve) => {
        // Signed out there is no one to ask.
        if (!signedIn) return resolve(true)
        if (!waiting.current.length) setSheet(request)
        waiting.current.push(resolve)
      }),
    [signedIn],
  )
  const value = useMemo(() => ({ open, closes }), [open, closes])

  return (
    <NotifySheetContext value={value}>
      {children}
      {sheet && session && (
        <NotifyChannelSheet
          userId={session.user.id}
          accountEmail={session.user.email ?? ''}
          consent={sheet.consent}
          returnState={sheet.returnState}
          change={sheet.change ?? false}
          onDone={(goOn) => {
            setSheet(null)
            setCloses((n) => n + 1)
            const done = waiting.current
            waiting.current = []
            for (const resolve of done) resolve(goOn)
          }}
        />
      )}
    </NotifySheetContext>
  )
}
