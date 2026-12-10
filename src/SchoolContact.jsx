import { t, usePreferences } from './preferences'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Pencil, X } from 'lucide-react'
import { api } from './api'

const fields = [
  ['companyName', 'Nazwa firmy / szkoły', 'text', 200],
  ['phone', 'Numer telefonu', 'tel', 25],
  ['email', 'Adres e-mail', 'email', 254],
  ['address', 'Adres fizyczny / korespondencyjny', 'textarea', 500],
  ['taxId', 'NIP', 'text', 10],
  ['regon', 'REGON', 'text', 14],
  ['website', 'Strona WWW', 'url', 500],
  ['contactHours', 'Godziny kontaktu', 'textarea', 500],
  ['additionalInfo', 'Dodatkowe informacje kontaktowe', 'textarea', 2000],
]

export function SchoolContactDialog({ contact, busy, mutate, onClose }) {
  usePreferences()

  const dialog = useRef(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const element = dialog.current, previous = document.activeElement
    element.showModal()
    return () => { element.close(); previous?.focus() }
  }, [])
  async function submit(e) {
    e.preventDefault(); setError('')
    const body = Object.fromEntries([...new FormData(e.currentTarget)].map(([name, value]) => [name, value.trim() || null]))
    if (await mutate('/school-contact', body, t("Dane kontaktowe szkoły zostały zapisane."), 'PATCH', setError)) { window.dispatchEvent(new Event('karo:school-contact-updated')); onClose() }
    else setError(current => current || t("Nie udało się zapisać danych."))
  }
  return createPortal(<dialog ref={dialog} className="p-resource-dialog p-instructor-dialog" aria-labelledby="school-contact-title" onCancel={e => { e.preventDefault(); if (!busy) onClose() }}>
    <div className="p-dialog-heading"><div><span className="p-kicker">{t("ZASOBY SZKOŁY")}</span><h2 id="school-contact-title">{t("Dane kontaktowe szkoły")}</h2></div><button className="p-icon" aria-label={t("Zamknij dane szkoły")} disabled={busy} onClick={onClose}><X size={18} /></button></div>
    <form className="p-form" onSubmit={submit}><div className="p-instructor-fields">{fields.map(([name, label, type, maxLength], index) => <label key={name} className={type === 'textarea' ? 'p-contact-wide' : ''}>{t(label)}{type === 'textarea' ? <textarea name={name} defaultValue={contact[name] || ''} maxLength={maxLength} rows={3} /> : <input name={name} type={type} defaultValue={contact[name] || ''} maxLength={maxLength} autoFocus={index === 0} {...(name === 'taxId' ? { pattern: '[0-9]{10}', inputMode: 'numeric' } : name === 'regon' ? { pattern: '([0-9]{9}|[0-9]{14})', inputMode: 'numeric' } : {})} />}</label>)}</div>
      <p className="p-form-help">{t("Pola są opcjonalne. Dane będą widoczne w sekcji kontaktowej strony szkoły. Stronę WWW wpisz z https://.")}</p>
      {error && <div className="p-alert error" role="alert">{t(error)}</div>}<div className="p-resource-actions"><button className="p-secondary" type="button" disabled={busy} onClick={onClose}>{t("Anuluj")}</button><button className="p-primary" disabled={busy}>{busy ? t("Zapisywanie…") : t("Zapisz dane")}</button></div>
    </form>
  </dialog>, document.body)
}

export default function SchoolContact({ busy, mutate, refreshKey }) {
  usePreferences()

  const [contact, setContact] = useState(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  useEffect(() => {
    let live = true
    api('/school-contact').then(data => { if (live) { setContact(data); setError('') } }).catch(e => { if (live) setError(e.message) })
    return () => { live = false }
  }, [refreshKey])
  return <section className="p-card p-school-contact"><div className="p-section-title"><h2>{t("Dane kontaktowe szkoły")}</h2><button className="p-icon" title={t("Edytuj dane szkoły")} aria-label={t("Edytuj dane szkoły")} disabled={busy || !contact} onClick={() => setEditing(true)}><Pencil size={17} /></button></div>
    {error && <div className="p-alert error" role="alert">{t(error)}</div>}{contact ? <dl className="p-school-contact-data">{fields.map(([name, label]) => <div key={name}><dt>{t(label)}</dt><dd>{contact[name] || t("Nie ustawiono")}</dd></div>)}</dl> : !error && <p className="p-form-help">{t("Wczytywanie danych kontaktowych…")}</p>}
    {editing && <SchoolContactDialog contact={contact} busy={busy} mutate={mutate} onClose={() => setEditing(false)} />}
  </section>
}
