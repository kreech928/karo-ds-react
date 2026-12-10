import { t, usePreferences } from './preferences'
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { dayKey } from './slots'

export default function StudentDialog({ busy, mutate, canCredit, onClose, student, onArchive }) {
  usePreferences()

  const editing = Boolean(student)
  const dialog = useRef(null)
  const id = useId()
  const [courseType, setCourseType] = useState(student?.courseType || 'FULL')
  const [hours, setHours] = useState(canCredit ? 30 : 0)
  const [error, setError] = useState('')
  useEffect(() => {
    const element = dialog.current, previous = document.activeElement
    element.showModal()
    return () => { element.close(); previous?.focus() }
  }, [])
  async function submit(event) {
    event.preventDefault()
    setError('')
    const form = new FormData(event.currentTarget)
    const pkk = form.get('pkk')?.trim()
    const pesel = form.get('pesel').trim()
    const body = { name: form.get('name').trim(), email: form.get('email').trim().toLowerCase(), phone: form.get('phone').trim(), correspondenceAddress: form.get('correspondenceAddress').trim(), ...(pesel ? { pesel } : {}), birthDate: form.get('birthDate'), courseType, ...(!editing ? { hours: Number(hours), bookingActive: form.has('bookingActive') } : {}), ...(pkk ? { pkk } : {}) }
    if (await mutate(editing ? '/students/' + student.id : '/students', body, editing ? t("Dane kursanta zostały zapisane.") : t("Kursant został dodany. Zaproszenie e-mail nie zostało wysłane."), editing ? 'PATCH' : 'POST', setError)) onClose()
  }
  return createPortal(<dialog ref={dialog} className="p-resource-dialog p-instructor-dialog" aria-labelledby={id} onCancel={event => { event.preventDefault(); if (!busy) onClose() }}>
    <div className="p-dialog-heading"><h2 id={id}>{editing ? t("Edytuj kursanta") : t("Dodaj kursanta")}</h2><button type="button" className="p-icon" aria-label={t("Zamknij formularz kursanta")} disabled={busy} onClick={onClose}><X size={18} /></button></div>
    <form className="p-form" onSubmit={submit}>
      <fieldset className="p-instructor-section"><legend>{t("Dane osobowe")}</legend><div className="p-instructor-fields">
        <label>{t("Imię i nazwisko")}<input name="name" defaultValue={student?.user.name || ''} required minLength={2} maxLength={100} autoComplete="name" autoFocus /></label>
        <label>{t("Data urodzenia")}<input name="birthDate" defaultValue={student?.birthDate || ''} type="date" required max={dayKey()} autoComplete="bday" /></label>
        <label>PESEL<input name="pesel" required={!editing} inputMode="numeric" pattern="[0-9]{11}" minLength={11} maxLength={11} autoComplete="off" />{editing && <small>{t("Pozostaw puste, aby zachować zapisany numer. Jeśli profil nie ma PESEL-u, uzupełnij go.")}</small>}</label>
      </div></fieldset>
      <fieldset className="p-instructor-section"><legend>{t("Dane kontaktowe")}</legend><div className="p-instructor-fields">
        <label>{t("Numer telefonu")}<input name="phone" defaultValue={student?.phone || ''} type="tel" required pattern="[+0-9 ()-]{7,25}" maxLength={25} autoComplete="tel" /></label>
        <label>{t("E-mail")}<input name="email" defaultValue={student?.user.email || ''} type="email" required maxLength={254} autoComplete="email" /></label>
      </div><label>{t("Adres korespondencyjny (opcjonalnie)")}<textarea name="correspondenceAddress" defaultValue={student?.correspondenceAddress || ''} maxLength={500} rows={3} autoComplete="street-address" /></label></fieldset>
      <fieldset className="p-instructor-section"><legend>{t("Szkolenie")}</legend><div className="p-instructor-fields">
      <label>{t("Rodzaj szkolenia")}<select value={courseType} onChange={event => { setCourseType(event.target.value); setHours(canCredit && event.target.value === 'FULL' ? 30 : 0) }}><option value="FULL">{t("Pełny kurs kat. B")}</option><option value="SUPPLEMENTARY">{t("Jazdy doszkalające")}</option></select></label>
      {courseType === 'FULL' && <label>{t("Numer PKK")}<input name="pkk" defaultValue={student?.pkk || ''} required inputMode="numeric" pattern="[0-9]{20}" minLength={20} maxLength={20} /></label>}
      </div></fieldset>
      {!editing && <><label>{t("Początkowa pula godzin")}<input name="hours" type="number" min={0} max={500} step={1} required value={hours} disabled={!canCredit} onChange={event => setHours(event.target.value)} /><small>{canCredit ? t("Dodanie godzin potwierdza ich przyznanie. Możesz ustawić 0 i przyznać je później.") : t("Przyznanie godzin wymaga uprawnienia do potwierdzania płatności.")}</small></label>
      <div><label className="p-checkbox"><input type="checkbox" name="bookingActive" aria-describedby={id + '-booking-help'} />{t("Zezwól na rezerwowanie jazd")}</label><p className="p-form-help" id={id + '-booking-help'}>{t("Po uzyskaniu dostępu do konta kursant będzie mógł rezerwować jazdy w ramach dostępnej puli godzin. Zgodę możesz zmienić później na liście kursantów.")}</p></div>
      <p className="p-form-help">{t("Tworzysz profil i konto użytkownika z rolą „Kursant”. Zaproszenia e-mail i ustawianie hasła są w przygotowaniu — kursant nie będzie jeszcze mógł się zalogować.")}</p></>}
      {editing && <p className="p-form-help">{t("Zmiana rodzaju szkolenia nie zmienia salda godzin. Zmiana e-maila wyloguje kursanta i wymaga ponownej weryfikacji adresu; obsługa wiadomości weryfikacyjnych jest w przygotowaniu.")}</p>}
      {error && <div className="p-alert error" role="alert">{t(error)}</div>}
      <div className="p-resource-actions">{editing && onArchive && <button className="p-secondary p-archive-button" type="button" disabled={busy} onClick={() => onArchive(student)}>{t("Archiwizuj")}</button>}<button className="p-secondary" type="button" disabled={busy} onClick={onClose}>{t("Anuluj")}</button><button className="p-primary" disabled={busy}>{busy ? t("Zapisywanie…") : editing ? t("Zapisz zmiany") : t("Dodaj kursanta")}</button></div>
    </form>
  </dialog>, document.body)
}
