import { useLocation, useNavigate } from 'react-router'

// A card shows on its own page, or in the card sheet of its house on a phone. There the house's address carries the
// card, so Back closes it and a reload opens it again.
export const cardHref = (id: string, inSheet: boolean) => (inSheet ? `?card=${id}` : `/cards/${id}`)

// The visit to a house (the router's location key). A card opened in the sheet has an entry of its own but belongs to
// the visit it was opened from, so the tree and the list behind it stay as they were.
export function useVisit(): string {
  const { key, state } = useLocation()
  return (state as { visit?: string } | null)?.visit ?? key
}

// To the screen the card was opened from, scrolled as it was. A card that came first, from a link, leads to fallback.
// idx is the router's place in this visit's history; ‹ › replace the card, so they keep it.
export function useLeaveCard() {
  const navigate = useNavigate()
  return (fallback: string) => (window.history.state?.idx > 0 ? navigate(-1) : navigate(fallback, { replace: true }))
}
