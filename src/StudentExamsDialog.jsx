import { t, usePreferences } from './preferences'
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { studentExams } from './studentExams'

export default function StudentExamsDialog({ student, busy, mutate, onClose, focusField }) {
  usePreferences()

  const dialog = useRef(null), id = useId()
  const [error, setError] = useState('')
  useEffect(() => {
    const element = dialog.current, previous = document.activeElement
    element.showModal()
    if (focusField) element.querySelector('[name=' + focusField + ']')?.focus()
    return () => { element.close(); previous?.focus() }
  }, [focusField])
  async function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const changes = Object.fromEntries(studentExams.filter(([field]) => form.has(field) !== Boolean(student[field])).map(([field]) => [field, form.has(field)]))
    if (!Object.keys(changes).length) return onClose()
    setError('')
    if (await mutate('/students/' + student.id + '/exams', changes, t("Statusy egzaminów zostały zapisane."), 'PATCH', setError)) onClose()
  }
  return createPortal(<dialog ref={dialog} className="p-resource-dialog" aria-labelledby={id} onCancel={event => { event.preventDefault(); if (!busy) onClose() }}>
    <div className="p-dialog-heading"><div><span className="p-kicker">{student.user.name}</span><h2 id={id}>{t("Status egzaminów")}</h2></div><button type="button" className="p-icon" aria-label={t("Zamknij egzaminy")} disabled={busy} onClick={onClose}><X size={18} /></button></div>
    <form className="p-form" onSubmit={submit}>
      {studentExams.map(([field, short, label]) => <label key={field} className="p-checkbox"><input type="checkbox" name={field} defaultChecked={Boolean(student[field])} disabled={busy} />{short} — {t(label)}</label>)}
      <p className="p-form-help">{t("Zaznaczenie oznacza zdany egzamin. Zmiany są zapisywane w historii.")}</p>
      {error && <div className="p-alert error" role="alert">{t(error)}</div>}
      <div className="p-resource-actions"><button type="button" className="p-secondary" disabled={busy} onClick={onClose}>{t("Anuluj")}</button><button className="p-primary" disabled={busy}>{busy ? t("Zapisywanie…") : t("Zapisz zmiany")}</button></div>
    </form>
  </dialog>, document.body)
}
