import { t, usePreferences } from './preferences'
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { api } from './api'

export default function StudentRestoreDialog({ student, canCredit, busy, mutate, onClose, onRestored }) {
  usePreferences()

  const dialog = useRef(null), id = useId()
  const [courseType, setCourseType] = useState('SUPPLEMENTARY')
  const [hours, setHours] = useState(0)
  const [snapshot, setSnapshot] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const element = dialog.current, previous = document.activeElement
    element.showModal()
    let live = true
    api('/students/' + student.id + '/restore').then(data => { if (live) setSnapshot(data) }).catch(error => { if (live) setError(error.message) })
    return () => { live = false; element.close(); previous?.focus() }
  }, [student.id])
  async function submit(event) {
    event.preventDefault(); setError('')
    if (!snapshot) return
    const form = new FormData(event.currentTarget)
    const body = { courseType, hours: Number(hours), expectedBalance: snapshot.balance, bookingActive: form.has('bookingActive'), comment: form.get('comment').trim(), ...(courseType === 'FULL' ? { pkk: form.get('pkk').trim() } : {}) }
    if (await mutate('/students/' + student.id + '/restore', body, t("Kursant został przywrócony. Rozpoczęto nowy etap szkolenia."), 'POST', setError)) { onRestored?.(); onClose() }
  }
  const blocked = !canCredit && snapshot?.balance !== 0
  return createPortal(<dialog ref={dialog} className="p-resource-dialog" aria-labelledby={id} onCancel={event => { event.preventDefault(); if (!busy) onClose() }}>
    <div className="p-dialog-heading"><div><span className="p-kicker">{student.user.name}</span><h2 id={id}>{t("Przywróć kursanta")}</h2></div><button type="button" className="p-icon" aria-label={t("Zamknij przywracanie")} disabled={busy} onClick={onClose}><X size={18} /></button></div>
    <form className="p-form" onSubmit={submit}>
      <label>{t("Nowe szkolenie")}<select name="courseType" value={courseType} onChange={event => { setCourseType(event.target.value); setHours(canCredit && event.target.value === 'FULL' ? 30 : 0) }}><option value="SUPPLEMENTARY">{t("Jazdy doszkalające")}</option><option value="FULL">{t("Nowy pełny kurs kat. B")}</option></select></label>
      {courseType === 'FULL' && <label>{t("Numer PKK")}<input name="pkk" defaultValue={student.pkk || ''} required inputMode="numeric" pattern="[0-9]{20}" minLength={20} maxLength={20} /></label>}
      <p className="p-form-help">{t("Poprzednie saldo:") + " "}<strong>{snapshot ? snapshot.balance + ' h' : t("Wczytywanie…")}</strong>{t(". Nowa pula zastąpi dotychczasowe saldo. Aby przenieść niewykorzystane godziny, uwzględnij je w nowej puli.")}</p>
      <label>{t("Nowa pula godzin")}<input name="hours" type="number" min={0} max={500} step={1} required value={hours} disabled={!canCredit} onChange={event => setHours(event.target.value)} /></label>
      {(!canCredit || blocked) && <p className="p-form-help">{t("Przyznanie godzin lub zamknięcie poprzedniego salda wymaga uprawnienia do potwierdzania płatności.")}</p>}
      <label className="p-checkbox"><input name="bookingActive" type="checkbox" />{t("Zezwól na rezerwowanie jazd")}</label>
      <label>{t("Komentarz (opcjonalny)")}<textarea name="comment" maxLength={2000} rows={3} placeholder={t("Powód powrotu i ustalenia dotyczące godzin")} /></label>
      <p className="p-form-help">{t("Konto zostanie aktywowane. Postęp jazd i cztery statusy egzaminów nowego etapu zaczną się od zera. Poprzednie dane, archiwizacja i kwota do zwrotu pozostaną w historii szkoleń. Anulowane rezerwacje nie zostaną przywrócone. Przywrócenie nie ustawia hasła ani nie potwierdza e-maila.")}</p>
      {error && <div className="p-alert error" role="alert">{t(error)}</div>}
      <div className="p-resource-actions"><button className="p-secondary" type="button" disabled={busy} onClick={onClose}>{t("Anuluj")}</button><button className="p-primary" disabled={busy || !snapshot || blocked}>{busy ? t("Zapisywanie…") : t("Przywróć kursanta")}</button></div>
    </form>
  </dialog>, document.body)
}
