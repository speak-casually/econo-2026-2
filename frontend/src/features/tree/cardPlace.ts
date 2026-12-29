import { useLocation, useNavigate } from 'react-router'

// A card opened in a house shows there, in the place of the card list. The house's address carries it, so Back closes it
// and a reload opens it again. From anywhere else a card has its own page.
export const cardHref = (id: string, inHouse: boolean) => (inHouse ? `?card=${id}` : `/cards/${id}`)

// The visit to a house (the router's location key). A card opened in it has an entry of its own but belongs to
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
