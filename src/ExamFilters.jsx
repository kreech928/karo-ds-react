import { t, usePreferences } from './preferences'
import { useEffect, useId, useRef } from 'react'
import { ChevronDown } from 'lucide-react'
import { studentExams } from './studentExams'

const options = [['', 'Wszystkie', 'Wszystkie'], ['true', '✓', 'Zdany'], ['false', '✕', 'Brak potwierdzenia zdania'], ['na', '—', 'Nie dotyczy']]

export default function ExamFilters({ filters, onChange }) {
  usePreferences()

  const dropdown = useRef(null)
  const labelId = useId()
  const count = Object.values(filters).filter(Boolean).length
  useEffect(() => {
    function outside(event) { if (!dropdown.current?.contains(event.target)) dropdown.current.open = false }
    function escape(event) {
      if (event.key === 'Escape' && dropdown.current?.open) { dropdown.current.open = false; dropdown.current.querySelector('summary').focus() }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape) }
  }, [])
  return <div className="p-exam-filter-field"><span id={labelId}>{t("Egzaminy")}</span><details className="p-exam-filter-dropdown" ref={dropdown}>
    <summary aria-labelledby={labelId}>{count ? t("Wybrane: ") + count : t("Wszystkie")}<ChevronDown size={15} aria-hidden="true" /></summary>
    <div className="p-exam-filter-panel" role="group" aria-label={t("Filtry egzaminów")}>
      <p>{t("✓ Zdany · ✕ Brak potwierdzenia · — Nie dotyczy")}</p>
      {studentExams.map(([field, short, label]) => <fieldset key={field}><legend title={t(label)}>{short}<span className="p-visually-hidden"> — {t(label)}</span></legend><div className="p-exam-filter-options">{options.map(([value, symbol, description]) => <label key={value} title={t(description)}><input type="radio" name={field + 'Filter'} value={value} checked={(filters[field] || '') === value} onChange={() => onChange({ ...filters, [field]: value })} /><span>{t(symbol)}</span><span className="p-visually-hidden">{t(symbol) === t(description) ? '' : t(description)}</span></label>)}</div></fieldset>)}
      <button type="button" className="p-link" disabled={!count} onClick={() => onChange({})}>{t("Wyczyść egzaminy")}</button>
    </div>
  </details></div>
}
