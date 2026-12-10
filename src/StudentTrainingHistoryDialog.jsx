import { t, usePreferences } from './preferences'
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import ReasonDetails from './ReasonDetails'
import { X } from 'lucide-react'
import { api } from './api'
import { dateLabel } from './slots'
import { archiveReasons, refundLabel } from './StudentArchiveDialog'
import { studentExams } from './studentExams'

export default function StudentTrainingHistoryDialog({ student, onClose }) {
  usePreferences()

  const dialog = useRef(null), id = useId()
  const [events, setEvents] = useState(null), [error, setError] = useState('')
  useEffect(() => {
    const element = dialog.current, previous = document.activeElement
    element.showModal(); let live = true
    api('/students/' + student.id + '/training-history').then(data => { if (live) setEvents(data) }).catch(error => { if (live) setError(error.message) })
    return () => { live = false; element.close(); previous?.focus() }
  }, [student.id])
  return createPortal(<dialog ref={dialog} className="p-resource-dialog p-instructor-dialog" aria-labelledby={id} onCancel={event => { event.preventDefault(); onClose() }}>
    <div className="p-dialog-heading"><div><span className="p-kicker">{student.user.name}</span><h2 id={id}>{t("Historia szkoleń")}</h2></div><button type="button" className="p-icon" aria-label={t("Zamknij historię szkoleń")} onClick={onClose}><X size={18} /></button></div>
    {error && <div className="p-alert error" role="alert">{t(error)}</div>}
    {!events && !error && <p className="p-form-help">{t("Wczytywanie historii…")}</p>}
    {events?.length === 0 && <p className="p-form-help">{t("Brak archiwizacji i przywróceń.")}</p>}
    {events?.map(event => <article className="p-training-event" key={event.id}><strong>{event.action === 'student.restored' ? t("Przywrócenie — nowy etap") : t("Archiwizacja")}</strong><small>{dateLabel(event.createdAt)}</small><ReasonDetails text={event.data.comment} label="Komentarz" />{event.action === 'student.restored' ? <>
      <p>{t("Poprzednie szkolenie:") + " "}{event.data.previous.courseType === 'FULL' ? t("Pełny kurs kat. B") : t("Doszkalanie")} · {t(archiveReasons[event.data.previous.archiveReason])}</p>
      <p>{t("Odbyte:") + " "}{event.data.previous.attended}{" " + t("h · Saldo na koniec:") + " "}{event.data.previous.balance}{" " + t("h · Do zwrotu:") + " "}{refundLabel(event.data.previous.refundAmountCents)}</p>
      <p>{studentExams.map(([field, short]) => short + ': ' + (event.data.previous.exams[field] ? '✓' : '—')).join(' · ')}</p>
      <p className="p-form-help">{event.data.previous.archiveComment}</p><p>{t("Nowe szkolenie:") + " "}{event.data.next.courseType === 'FULL' ? t("Pełny kurs kat. B") : t("Doszkalanie")}{" " + t("· Pula:") + " "}{event.data.next.hours} h</p>
    </> : <p>{t(archiveReasons[event.data.reason])}{" " + t("· Do zwrotu:") + " "}{refundLabel(event.data.refundAmountCents)}</p>}</article>)}
    <button type="button" className="p-secondary" onClick={onClose}>{t("Zamknij")}</button>
  </dialog>, document.body)
}
