import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { useAuth } from '../../auth/auth'
import { TOSS } from '../../lib/toss'
import { ContactSheet } from './ContactSheet'
import { NotifySheetContext, type NotifySheetRequest } from './notify'

// Mounted in the layout, above the routes, so a sheet opened just before a navigate stays up on the next screen.
export function NotifySheetProvider({ children }: { children: ReactNode }) {
  const { session, profile } = useAuth()
  const { pathname } = useLocation()
  const signedIn = !!session
  const [sheet, setSheet] = useState<NotifySheetRequest | null>(null)
  const [closes, setCloses] = useState(0)
  // Everyone waiting on the sheet that is up. An open() while one is up waits on that sheet instead of replacing it.
  const waiting = useRef<((goOn: boolean) => void)[]>([])

  const open = useCallback(
    (request: NotifySheetRequest = {}) =>
      new Promise<boolean>((resolve) => {
        // Signed out there is no one to ask, and Toss has no texts or mails to ask for.
        if (TOSS || !signedIn) return resolve(true)
        if (!waiting.current.length) setSheet(request)
        waiting.current.push(resolve)
      }),
    [signedIn],
  )
  const [checkedFor, setCheckedFor] = useState<string | null>(null)
  const value = useMemo(() => ({ open, closes, checkedFor }), [open, closes, checkedFor])

  // FE-18: someone with a profile and no contact (they left sign-up at /contact/setup) gets the locked sheet over any
  // screen. The sheet itself
  // closes at once for someone registered or after open time. Once per user per visit, so a skipped load-error
  // sheet does not come back.
  const asked = useRef<string | null>(null)
  const userId = profile?.id
  useEffect(() => {
    if (!userId || asked.current === userId || /^\/(auth|profile|contact)/.test(pathname)) return
    asked.current = userId
    void open().then(() => setCheckedFor(userId))
  }, [userId, pathname, open])

  return (
    <NotifySheetContext value={value}>
      {children}
      {!TOSS && sheet && session && (
        <ContactSheet
          userId={session.user.id}
          change={sheet.change ?? false}
          channel={sheet.channel}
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
