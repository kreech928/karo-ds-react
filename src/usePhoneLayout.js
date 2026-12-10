import { useSyncExternalStore } from 'react'

const query = '(max-width: 760px)'
function subscribe(onChange) {
  const media = window.matchMedia?.(query)
  media?.addEventListener?.('change', onChange)
  return () => media?.removeEventListener?.('change', onChange)
}
const matches = () => window.matchMedia?.(query).matches ?? false
export default function usePhoneLayout() {
  return useSyncExternalStore(subscribe, matches, () => false)
}
