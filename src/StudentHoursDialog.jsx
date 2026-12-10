import { t, usePreferences } from './preferences'
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { api } from './api'

export default function StudentHoursDialog({ student, busy, mutate, onClose }) {
  usePreferences()

  const dialog = useRef(null), id = useId()
  const [snapshot, setSnapshot] = useState(null)
  const [error, setError] = useState('')
  const [total, setTotal] = useState(false)
  const [value, setValue] = useState('')
  useEffect(() => {
    const element = dialog.current, previous = document.activeElement
    element.showModal()
    let live = true
    api('/students/' + student.id + '/hours').then(data => { if (live) setSnapshot(data) }).catch(error => { if (live) setError(error.message) })
    return () => { live = false; element.close(); previous?.focus() }
  }, [student.id])
  async function submit(event) {
    event.preventDefault()
    if (!snapshot) return
    const form = new FormData(event.currentTarget)
    setError('')
    const body = { hours: Number(value), reason: form.get('reason').trim() || undefined, ...(total ? { expectedBalance: snapshot.balance } : {}) }
    if (await mutate('/students/' + student.id + '/hours' + (total ? '/total' : ''), body, total ? t("Saldo godzin zostało zmienione.") : t("Godziny zostały dodane do puli."), 'POST', setError)) onClose()
  }
  return createPortal(<dialog ref={dialog} className="p-resource-dialog" aria-labelledby={id} onCancel={event => { event.preventDefault(); if (!busy) onClose() }}>
    <div className="p-dialog-heading"><div><span className="p-kicker">{student.user.name}</span><h2 id={id}>{total ? t("Zmień całkowitą wartość godzin") : t("Dodaj godziny")}</h2></div><button className="p-icon" aria-label={t("Zamknij godziny kursanta")} disabled={busy} onClick={onClose}><X size={18} /></button></div>
    {snapshot ? <><dl className="p-hours-summary"><div><dt>{t("Pozostałe")}</dt><dd>{snapshot.balance} h</dd></div><div><dt>{t("W tym zarezerwowane")}</dt><dd>{snapshot.reserved} h</dd></div></dl>
      <form className="p-form" onSubmit={submit}>
        <label>{total ? t("Nowe saldo godzin") : t("Liczba godzin do dodania")}<input name="hours" type="number" min={total ? snapshot.reserved : 1} max={total ? 10000 : 500} step={1} required value={value} onChange={event => setValue(event.target.value)} /></label>
        {total && <p className="p-form-help">{t("Ustawiasz liczbę godzin pozostałych do wykorzystania, łącznie z rezerwacjami. Historia odbytych jazd pozostaje zachowana.")}</p>}
        <label>{t("Uzasadnienie (opcjonalne)")}<input name="reason" maxLength={500} /></label>
        <button type="button" className="p-secondary" disabled={busy} onClick={() => { setTotal(!total); setValue(''); setError('') }}>{total ? t("Wróć do dodawania godzin") : t("Zmień całkowitą wartość godzin")}</button>
        {error && <div className="p-alert error" role="alert">{t(error)}</div>}
        <div className="p-resource-actions"><button type="button" className="p-secondary" disabled={busy} onClick={onClose}>{t("Anuluj")}</button><button className="p-primary" disabled={busy}>{busy ? t("Zapisywanie…") : total ? t("Zapisz saldo") : t("Dodaj godziny")}</button></div>
      </form></> : <p className="p-form-help" role={error ? 'alert' : 'status'}>{error || t("Wczytywanie salda…")}</p>}
  </dialog>, document.body)
}
