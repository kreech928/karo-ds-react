import { t, locale, usePreferences } from './preferences'
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import ReasonDetails from './ReasonDetails'
import { X } from 'lucide-react'
import { dateLabel } from './slots'

export const archiveReasons = { COMPLETED: 'Kurs zakończony', WITHDRAWN: 'Rezygnacja', NON_PAYMENT: 'Brak płatności', OTHER: 'Inny powód' }
export const refundLabel = cents => cents == null ? t("Nie określono") : new Intl.NumberFormat(locale(), { style: 'currency', currency: 'PLN' }).format(cents / 100)

export default function StudentArchiveDialog({ student, completed = false, canCredit, busy, mutate, onClose }) {
  usePreferences()

  const dialog = useRef(null), id = useId()
  const [error, setError] = useState('')
  const archived = Boolean(student.archivedAt)
  useEffect(() => { const element = dialog.current, previous = document.activeElement; element.showModal(); return () => { element.close(); previous?.focus() } }, [])
  async function submit(event) {
    event.preventDefault(); setError('')
    const form = new FormData(event.currentTarget)
    const amount = form.get('refund')?.trim().replace(',', '.')
    if (amount && !/^\d{1,7}(\.\d{1,2})?$/.test(amount)) return setError(t("Podaj kwotę w złotych, maksymalnie dwa miejsca po przecinku."))
    const refundAmountCents = amount ? Math.round(Number(amount) * 100) : undefined
    if (refundAmountCents > 100000000) return setError(t("Kwota do zwrotu nie może przekroczyć 1 000 000 zł."))
    const body = { reason: completed ? 'COMPLETED' : form.get('reason'), comment: form.get('comment').trim(), ...(refundAmountCents !== undefined ? { refundAmountCents } : {}) }
    if (await mutate('/students/' + student.id + '/archive', body, completed ? t("Kurs zakończony. Kursant został przeniesiony do archiwum.") : t("Kursant został przeniesiony do archiwum."), 'POST', setError)) onClose()
  }
  return createPortal(<dialog ref={dialog} className="p-resource-dialog" aria-labelledby={id} onCancel={event => { event.preventDefault(); if (!busy) onClose() }}>
    <div className="p-dialog-heading"><div><span className="p-kicker">{student.user.name}</span><h2 id={id}>{archived ? t("Dane archiwizacji") : completed ? t("Zakończ kurs") : t("Archiwizuj kursanta")}</h2></div><button type="button" className="p-icon" aria-label={t("Zamknij archiwizację")} disabled={busy} onClick={onClose}><X size={18} /></button></div>
    {archived ? <><dl className="p-archive-details"><dt>{t("Status")}</dt><dd>{t(archiveReasons[student.archiveReason])}</dd><dt>{t("Data archiwizacji")}</dt><dd>{dateLabel(student.archivedAt)}</dd><dt>{t("Kwota do zwrotu")}</dt><dd>{refundLabel(student.refundAmountCents)}</dd></dl><ReasonDetails text={student.archiveComment} label="Komentarz" /><p className="p-form-help">{t("Kwota do zwrotu jest informacją do rozliczenia i nie potwierdza wykonania płatności.")}</p><button type="button" className="p-secondary" onClick={onClose}>{t("Zamknij")}</button></> : <form className="p-form" onSubmit={submit}>
      {!completed && <label>{t("Oznaczenie")}<select name="reason" defaultValue="WITHDRAWN"><option value="WITHDRAWN">{t("Rezygnacja")}</option><option value="NON_PAYMENT">{t("Brak płatności")}</option><option value="OTHER">{t("Inny powód")}</option></select></label>}
      <label>{t("Komentarz (opcjonalny)")}<textarea name="comment" maxLength={2000} rows={4} /></label>
      {canCredit && <label>{t("Kwota do zwrotu (PLN, opcjonalnie)")}<input name="refund" inputMode="decimal" placeholder={t("np. 250,00")} /><small>{t("To informacja do rozliczenia, bez wykonania przelewu.")}</small></label>}
      <p className="p-form-help">{t("Kursant trafi do archiwum, jego konto zostanie dezaktywowane, a sesje logowania unieważnione. Rezerwacje zostaną wstrzymane, a przyszłe terminy anulowane. Historia jazd i godzin pozostanie zachowana. Trwające i nierozliczone jazdy trzeba najpierw rozliczyć.")}</p>
      {completed && <p className="p-form-help">{t("Zakończenie pełnego kursu wymaga czterech zdanych egzaminów oraz 30 faktycznie odbytych godzin.")}</p>}
      {error && <div className="p-alert error" role="alert">{t(error)}</div>}
      <div className="p-resource-actions"><button type="button" className="p-secondary" disabled={busy} onClick={onClose}>{t("Anuluj")}</button><button className="p-primary" disabled={busy}>{busy ? t("Zapisywanie…") : completed ? t("Zakończ kurs") : t("Archiwizuj")}</button></div>
    </form>}
  </dialog>, document.body)
}
