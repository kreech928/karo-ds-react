import { t } from './preferences'

export default function ReasonDetails({ text, label = 'Uzasadnienie' }) {
  const reason = text?.trim()
  if (!reason) return null

  return <details className="p-booking-reason">
    <summary>{t(label)}</summary>
    <p>{reason}</p>
  </details>
}
