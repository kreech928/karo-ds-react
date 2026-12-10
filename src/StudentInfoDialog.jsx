import { t, usePreferences } from './preferences'
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import ReasonDetails from './ReasonDetails'
import { X } from 'lucide-react'
import { api } from './api'
import { dateLabel } from './slots'
import { archiveReasons, refundLabel } from './StudentArchiveDialog'
import { studentExams } from './studentExams'

function Field({ label, value }) {
  usePreferences()
 return <div><dt>{t(label)}</dt><dd>{value ?? t("Brak danych")}</dd></div> }
const date = value => value ? dateLabel(value.length === 10 ? value + 'T12:00:00Z' : value) : null

export default function StudentInfoDialog({ student, onClose }) {
  usePreferences()

  const dialog = useRef(null), id = useId()
  const [details, setDetails] = useState(null), [error, setError] = useState('')
  useEffect(() => {
    const element = dialog.current, previous = document.activeElement
    element.showModal(); let live = true
    api('/students/' + student.id + '/details').then(data => { if (live) setDetails(data) }).catch(error => { if (live) setError(error.message) })
    return () => { live = false; element.close(); previous?.focus() }
  }, [student.id])
  return createPortal(<dialog ref={dialog} className="p-resource-dialog p-instructor-dialog p-student-profile" aria-labelledby={id} onCancel={event => { event.preventDefault(); onClose() }}>
    <div className="p-dialog-heading"><div><span className="p-kicker">{student.user.name}</span><h2 id={id}>{t("Informacje o kursancie")}</h2></div><button type="button" className="p-icon" aria-label={t("Zamknij informacje o kursancie")} onClick={onClose}><X size={18} /></button></div>
    {error && <div className="p-alert error" role="alert">{t(error)}</div>}
    {!details && !error && <p className="p-form-help">{t("Wczytywanie danych…")}</p>}
    {details && <>
      <h3 className="p-student-info-heading">{t("Dane osobowe i kontaktowe")}</h3><dl className="p-instructor-info">
        <Field label={t("Imię i nazwisko")} value={details.user.name} /><Field label={t("Data urodzenia")} value={date(details.birthDate)} />
        <Field label="PESEL" value={details.pesel} /><Field label={t("Telefon")} value={details.phone} /><Field label={t("E-mail")} value={details.user.email} /><Field label={t("Adres korespondencyjny")} value={details.correspondenceAddress} />
      </dl>
      <h3 className="p-student-info-heading">{t("Konto")}</h3><dl className="p-instructor-info">
        <Field label={t("Konto aktywne")} value={details.user.active ? t("Tak") : t("Nie")} /><Field label={t("E-mail potwierdzony")} value={details.user.verifiedAt ? t("Tak — ") + date(details.user.verifiedAt) : t("Nie")} />
        <Field label={t("Utworzenie konta")} value={date(details.user.createdAt)} /><Field label={t("Role")} value={details.user.roles.map(entry => entry.role.name).join(', ') || t("Brak przypisanych ról")} />
      </dl>
      <h3 className="p-student-info-heading">{t("Szkolenie i godziny")}</h3><dl className="p-instructor-info">
        <Field label={t("Typ kursu")} value={details.courseType === 'FULL' ? t("Pełny kurs kat. B") : t("Doszkalanie")} /><Field label={t("Numer PKK")} value={details.courseType === 'FULL' ? details.pkk : t("Nie dotyczy")} />
        <Field label={t("Początek obecnego etapu")} value={date(details.trainingStartedAt) || t("Pierwsze szkolenie")} /><Field label={t("Odbyte w obecnym etapie")} value={details.summary.attended + ' h'} />
        <Field label={t("Pozostałe godziny")} value={details.summary.balance + ' h'} /><Field label={t("Zarezerwowane")} value={details.summary.reserved + ' h'} />
        <Field label={t("Rezerwacje")} value={details.bookingActive ? t("Aktywne") : t("Wstrzymane")} /><Field label={t("Limit nagłych okoliczności")} value={details.emergencyLimit} />
        {studentExams.map(([field, short, label]) => <Field key={field} label={short + ' — ' + t(label)} value={details.courseType !== 'FULL' ? t("Nie dotyczy") : details[field] ? t("Zdany") : t("Brak potwierdzenia zdania")} />)}
      </dl>
      <ReasonDetails text={details.blockReason} label="Powód blokady" />
      {details.archivedAt && <><h3 className="p-student-info-heading">{t("Archiwizacja")}</h3><dl className="p-instructor-info">
        <Field label={t("Oznaczenie")} value={t(archiveReasons[details.archiveReason])} /><Field label={t("Data archiwizacji")} value={date(details.archivedAt)} /><Field label={t("Zarchiwizował")} value={details.archivedByName || details.archivedBy} />
        <Field label={t("Kwota do zwrotu")} value={refundLabel(details.refundAmountCents)} />
      </dl><ReasonDetails text={details.archiveComment} label="Komentarz" /><p className="p-form-help">{t("Kwota do zwrotu nie oznacza wykonanej płatności.")}</p></>}
    </>}
    <button type="button" className="p-secondary" onClick={onClose}>{t("Zamknij")}</button>
  </dialog>, document.body)
}
