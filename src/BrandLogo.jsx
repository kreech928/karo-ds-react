import { t, usePreferences } from './preferences'
import { useId } from 'react'
export default function BrandLogo({ className = '', lightWordmark = false }) {
  const { theme } = usePreferences()
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const filter = `logo-text-light-${id}`, clip = `logo-text-area-${id}`

  if (lightWordmark || theme === 'dark') return <svg className={'karo-brand-logo ' + className} viewBox="0 0 1881 836" width="1881" height="836" role="img" aria-label={t('KARO — szkoła jazdy')}>
    <defs>
      {/* Limit recoloring to the two wordmarks; keep the cards and checkers intact. */}
      <clipPath id={clip}>
        <polygon points="198,640 280,390 560,352 800,320 1000,282 1122,282 1180,330 1180,450 1150,510 370,653" />
        <polygon points="365,635 1168,505 1210,510 1170,625 372,715" />
      </clipPath>
      <filter id={filter} colorInterpolationFilters="sRGB">
        {/* Lift neutral black to white while preserving saturated pink and alpha. */}
        <feColorMatrix type="matrix" values="0 0 0 0 1 -1 1 0 0 1 -1 0 1 0 1 0 0 0 1 0" />
      </filter>
    </defs>
    <image href="/branding/karo-logo-630.png" width="1881" height="836" />
    <image href="/branding/karo-logo-630.png" width="1881" height="836" clipPath={`url(#${clip})`} filter={`url(#${filter})`} />
  </svg>
  return <img className={'karo-brand-logo ' + className} src="/branding/karo-logo-630.png" alt={t("KARO — szkoła jazdy")} width="630" height="280" decoding="async" />
}
