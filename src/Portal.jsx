import { t, locale, usePreferences } from './preferences'
import { Fragment, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Archive, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpDown, CalendarDays, CarFront, Check, ChevronRight, Clock3, GraduationCap, Info, LayoutDashboard, LogOut, MapPin, Menu, Pencil, Plus, RefreshCw, ShieldCheck, SlidersHorizontal, Users, Wrench, X } from 'lucide-react'
import { api } from './api'
import { availableSlots, availableVehicleIds, dateLabel, dayKey, openStatuses, timeLabel } from './slots'
import './portal.css'
import usePhoneLayout from './usePhoneLayout'
import StartingLocationPicker from './StartingLocationPicker'
import StaffBookingDialog from './StaffBookingDialog'
import Resources from './SchoolResources'
import ResourceActions from './ResourceActions'
export { ResourceRow, ResourceCreateDialog, VehicleFaultForm } from './SchoolResources'
import StudentDialog from './StudentDialog'
import StudentHoursDialog from './StudentHoursDialog'
import { studentExams } from './studentExams'
import StudentExamsDialog from './StudentExamsDialog'
import ExamFilters from './ExamFilters'
import StudentArchiveDialog from './StudentArchiveDialog'
import StudentRestoreDialog from './StudentRestoreDialog'
import StudentTrainingHistoryDialog from './StudentTrainingHistoryDialog'
import StudentInfoDialog from './StudentInfoDialog'
import { Phone } from 'lucide-react'
import BrandLogo from './BrandLogo'
import PreferencesControls from './PreferencesControls'
import BookingStaffActions from './BookingStaffActions'
import StudentWeekCalendar from './StudentWeekCalendar'
import ReasonDetails from './ReasonDetails'
import NotificationBell from './NotificationBell'
import AccountForms from './AccountForms'

const statusNames = { PENDING: 'Oczekuje na potwierdzenie', CONFIRMED: 'Potwierdzona', SETTLED: 'Rozliczona', CANCELLED: 'Anulowana', REJECTED: 'Odrzucona', EXPIRED: 'Wygasła', APPROVED: 'Zatwierdzona' }
function Brand() {
  usePreferences()
 return <span className="p-brand"><BrandLogo /></span> }
function Empty({ title, text }) {
  usePreferences()
 return <div className="p-empty"><CalendarDays size={28} /><h3>{title}</h3><p>{text}</p></div> }

export function Login({ onClose, onLogin }) {
  usePreferences()

  const [mode, setMode] = useState('login')
  const [mfaRequired, setMfaRequired] = useState(false)
  const [loginEmail, setLoginEmail] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const email = useRef(null)
  const code = useRef(null)
  const accountStart = useRef(null)
  const dialog = useRef(null)
  useEffect(() => {
    const previous = document.activeElement
    function key(e) {
      if (e.key === 'Escape') onClose()
      if (e.key === 'Tab') {
        const nodes = [...dialog.current.querySelectorAll('button:not(:disabled),input:not(:disabled)')]
        const first = nodes[0], last = nodes.at(-1)
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    window.addEventListener('keydown', key)
    return () => { window.removeEventListener('keydown', key); previous?.focus() }
  }, [onClose])
  useEffect(() => {
    const field = mode === 'login' ? (mfaRequired ? code : email) : accountStart
    field.current?.focus({ preventScroll: true })
    dialog.current.scrollTop = 0
  }, [mfaRequired, mode])
  function navigate(next) {
    setError('')
    setMode(next)
  }
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('')
    const f = new FormData(e.currentTarget)
    try {
      const result = await api(mfaRequired ? '/auth/mfa' : '/auth/login', { method: 'POST', body: mfaRequired ? { code: f.get('code').trim() } : { email: f.get('email').trim(), password: f.get('password') } })
      if (result.mfaRequired) { setLoginEmail(f.get('email').trim()); e.target.reset(); setMfaRequired(true) }
      else onLogin(result)
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  return <div className="modal-backdrop"><section ref={dialog} className={'p-login' + (mode === 'register' ? ' p-login-register' : '')} role="dialog" aria-modal="true" aria-labelledby="login-title">
    <button className="p-icon close" onClick={onClose} aria-label={t(mode === 'login' ? "Zamknij logowanie" : "Zamknij okno")}><X /></button><Brand />
    {mode !== 'login' ? <AccountForms key={mode} mode={mode} inputRef={accountStart} onNavigate={navigate} /> : <>
    <div className="p-login-symbol"><ShieldCheck /></div><span className="p-kicker">{mfaRequired ? t("KROK 2 Z 2") : t("DOBRZE CIĘ WIDZIEĆ")}</span><h2 id="login-title">{mfaRequired ? t("Potwierdź logowanie") : <>{t("Twoja droga.")}<br />{t("Twój panel.")}</>}</h2><p>{mfaRequired ? t("Wpisz sześciocyfrowy kod z aplikacji uwierzytelniającej. Kod jest wymagany dla Twojego konta.") : t("Zaloguj się na swoje konto w szkole Karo.")}</p>
    <form key={mfaRequired ? 'mfa' : 'credentials'} onSubmit={submit} className="p-form">
      {!mfaRequired ? <><label>{t("E-mail")}<input ref={email} name="email" type="email" defaultValue={loginEmail} autoComplete="username" required placeholder={t("twoj@email.pl")} /></label>
      <label>{t("Hasło")}<input name="password" type="password" autoComplete="current-password" required maxLength={200} placeholder={t("Wpisz hasło")} /></label>
      </> : <label>{t("Kod uwierzytelniający")}<input ref={code} name="code" inputMode="numeric" pattern="[0-9]{6}" minLength={6} maxLength={6} required autoComplete="one-time-code" placeholder="000000" /></label>}
      {error && <div role="alert" className="p-alert error">{t(error)}</div>}
      <button className="p-primary" disabled={busy}>{busy ? t("Logowanie…") : mfaRequired ? t("Potwierdź kod") : t("Zaloguj się")}<ArrowRight size={18} /></button>
      {mfaRequired && <button className="p-link" type="button" disabled={busy} onClick={() => { setMfaRequired(false); setError('') }}>{t("Wróć do logowania")}</button>}
    </form>
    {!mfaRequired && <div className="p-login-links">
      <button className="p-link" type="button" disabled={busy} onClick={() => navigate('register')}>{t('Załóż konto')}</button>
      <button className="p-link" type="button" disabled={busy} onClick={() => navigate('recovery')}>{t('Nie pamiętasz hasła?')}</button>
    </div>}
    </>}
  </section></div>
}

export default function Portal({ onClose, onLogout, logoutError }) {
  usePreferences()

  const [data, setData] = useState(null)
  const [tab, setTab] = useState('overview')
  const [overviewFilter, setOverviewFilter] = useState('upcoming')
  const [showCompleted, setShowCompleted] = useState(false)
  const [addingLesson, setAddingLesson] = useState(false)
  function openCalendar(completed = false) {
    setShowCompleted(completed)
    setTab('calendar')
  }
  const overviewTableId = useId()
  const phone = usePhoneLayout()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [expired, setExpired] = useState(false)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let current = true
    setLoading(true)
    api('/portal').then(d => { if (current) { setData(d); setError(''); setExpired(false) } }).catch(e => { if (current) { setError(e.message); if (e.status === 401) { setExpired(true); setData(null) } } }).finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [revision])
  async function mutate(path, body, message, method = 'POST', onFailure) {
    if (busy) return false
    setBusy(true); setError(''); setNotice('')
    try { await api(path, { method, ...(body ? { body } : {}) }); setNotice(message); setRevision(n => n + 1); return true }
    catch (e) { setError(e.message); onFailure?.(e.message, e); if (e.status === 401) { setExpired(true); setData(null) } return false }
    finally { setBusy(false) }
  }
  const user = data?.user
  const can = permission => user?.permissions.includes(permission)
  const staff = can('calendar.all') || can('calendar.own') || can('availability.approve')
  const adminView = can('users.manage') || can('resources.manage') || can('calendar.all')
  const links = [
    ['overview', LayoutDashboard, t("Pulpit")], ['calendar', CalendarDays, t("Terminarz")], ['history', Clock3, t("Historia jazd")],
    ...(user?.student ? [['hours', GraduationCap, t("Moje godziny")]] : []),
    ...(can('users.manage') ? [['students', Users, t("Kursanci")]] : []),
    ...(can('resources.manage') ? [['resources', CarFront, t("Zasoby szkoły")]] : []),
  ]
  const active = data?.bookings.filter(b => openStatuses.includes(b.status)).sort((a,b) => Date.parse(a.start) - Date.parse(b.start)) || []
  const upcoming = active.filter(b => Date.parse(b.start) > Date.now())
  const unsettled = active.filter(b => b.status === 'CONFIRMED' && Date.parse(b.end) <= Date.now())
  const overviewFilters = {
    pending: { icon: Clock3, label: t("Do potwierdzenia"), detail: t("rezerwacje oczekujące"), bookings: active.filter(b => b.status === 'PENDING') },
    upcoming: { icon: CalendarDays, label: t("Nadchodzące jazdy"), detail: t("w dostępnym grafiku"), bookings: upcoming.filter(b => b.status === 'CONFIRMED') },
    completed: { icon: Check, label: t('Zakończone dzisiaj'), detail: t('odbyte jazdy'), bookings: data?.completedToday ?? [] },
  }
  const selectedOverview = overviewFilters[overviewFilter]
  const faultConflicts = active.filter(b => (data?.faultWindows || []).some(f => f.vehicleId === b.vehicleId && Date.parse(b.start) < Date.parse(f.end) && Date.parse(b.end) > Date.parse(f.start)))
  return <div className={'p-app' + (adminView ? ' p-app-admin' : '')}>
    {!phone && <aside className="p-sidebar"><Brand /><span className="p-nav-caption">{adminView ? t("PANEL ADMINISTRATORA") : t("TWOJA PRZESTRZEŃ")}</span>
      <nav aria-label={t("Panel szkoły")}>{links.map(([id, Icon, name]) => <button key={id} onClick={() => id === 'calendar' ? openCalendar() : setTab(id)} aria-current={tab === id ? 'page' : undefined} className={tab === id ? 'active' : ''}><Icon size={19} />{name}{tab === id && <ChevronRight size={15} />}</button>)}</nav>
      <div className="p-sidebar-bottom"><div className="p-account"><span>{user?.name?.[0] || 'K'}</span><div><strong>{user?.name || t("Panel Karo")}</strong><small>{user?.roles.join(', ') || (user?.student ? t("Kursant") : t("Konto szkoły"))}</small></div></div><button onClick={onLogout}><LogOut size={17} />{" " + t("Wyloguj się")}</button><button onClick={onClose}><ArrowLeft size={17} />{" " + t("Strona szkoły")}</button></div>
    </aside>}
    <main className="p-main">
      {!phone && <header className="p-topbar">
        <span className="p-topbar-context"><span className="p-topbar-school">{t("Szkoła jazdy Karo")}</span><ChevronRight className="p-topbar-chevron" size={14} /><strong>{links.find(l => l[0] === tab)?.[2]}</strong></span>
        <div className="p-topbar-actions">
          <span className="p-live"><i />{loading ? t("Odświeżanie…") : error ? t("Sprawdź połączenie") : t("Dane aktualne")}</span>
          <NotificationBell userId={user?.id} revision={revision} onNavigate={next => { if (next === 'calendar') openCalendar(); else setTab(next); setRevision(value => value + 1) }} />
          <div className="p-topbar-utilities">
            <button className="p-icon" onClick={() => setRevision(n => n + 1)} disabled={loading || busy} aria-label={t("Odśwież dane")} title={t("Odśwież dane")}><RefreshCw size={18} /></button>
            <button className="p-icon" onClick={onClose} aria-label={t("Zamknij panel")} title={t("Zamknij panel")}><X size={18} /></button>
          </div>
          <PreferencesControls />
        </div>
      </header>}
      <div className="p-content">
        {logoutError && <div className="p-alert error" role="alert">{t(logoutError)}</div>}
        {error && <div className="p-alert error" role="alert">{t(error)}{expired && <button onClick={onLogout}>{t("Przejdź do logowania")}</button>}</div>}
        {notice && <div className="p-alert success" role="status"><Check size={17} />{t(notice)}</div>}
        {faultConflicts.length > 0 && <div className="p-alert warning" role="status"><Wrench size={20} /><div><strong>{t("Awaria pojazdu —") + " "}{faultConflicts.length}{" " + t("jazd w konflikcie")}</strong><p>{t("Skontaktuj się ze szkołą w sprawie zmiany pojazdu lub terminu. Rezerwacje nie zostały automatycznie anulowane.")}</p><ul>{faultConflicts.slice(0, 10).map(b => <li key={b.id}>{dateLabel(b.start)}, {timeLabel(b.start)} · {b.vehicle.name}</li>)}</ul></div></div>}
        {!data ? <Empty title={loading ? t("Wczytywanie panelu…") : t("Panel jest niedostępny")} text={loading ? t("Pobieramy Twój aktualny plan jazd.") : t("Uruchom backend lub zaloguj się ponownie, a następnie odśwież dane.")} /> : <>
          <div className="p-heading"><div><span className="p-kicker">{user.student ? t("TWÓJ KURS, TWOJE TEMPO") : t("WSZYSTKO POD KONTROLĄ")}</span><h1>{tab === 'overview' ? t("Cześć, ") + user.name.split(' ')[0] + '.' : links.find(l => l[0] === tab)?.[2]}</h1><p>{tab === 'overview' ? user.student ? t("Każda jazda przybliża Cię do samodzielności. Sprawdź, co przed Tobą.") : t("Aktualny grafik i sprawy wymagające Twojej uwagi.") : t("Wszystko w jednym miejscu. Terminy wyświetlamy w czasie polskim.")}</p></div>{user.student && tab !== 'calendar' && <button className="p-primary" onClick={() => setTab('calendar')}><Plus size={18} />{t("Zarezerwuj jazdę")}</button>}</div>
          {user.student && !user.student.bookingActive && <div className="p-alert warning"><ShieldCheck size={19} /><div><strong>{t("Rezerwacje są wstrzymane")}</strong>{user.student.blockReason?.trim() ? <ReasonDetails text={user.student.blockReason} label="Powód blokady" /> : <p>{t("Oczekujemy na aktywację dostępu przez szkołę.")}</p>}</div></div>}
          {tab === 'overview' && <>
            <div className="p-stats">{user.student ? <><Stat icon={GraduationCap} label={t("Odbyte jazdy")} value={data.summary.attended + ' h'} detail={user.student.courseType === 'FULL' ? t("z wymaganych 30 godzin") : t("jazdy doszkalające")} /><Stat icon={CalendarDays} label={t("Zarezerwowane")} value={data.summary.reserved + ' / 10 h'} detail={t("oczekujące i potwierdzone")} /><Stat icon={Clock3} label={t("Pozostała pula")} value={data.summary.balance + ' h'} detail={data.summary.reservable + t(" h dostępnych do rezerwacji")} /></> : Object.entries(overviewFilters).map(([key, filter]) => (
              <Stat key={key} icon={filter.icon} label={filter.label} value={filter.bookings.length} detail={filter.detail}
                onClick={() => { setOverviewFilter(key); if (key === 'completed') setRevision(value => value + 1) }} selected={overviewFilter === key} controls={overviewTableId} />
            ))}</div>
            <div className="p-overview-grid p-overview-tables">
              <section className="p-card" id={overviewTableId}><div className="p-section-title"><h2>{user.student ? t("Twoja najbliższa jazda") : overviewFilter === 'upcoming' ? t("Najbliższe jazdy") : selectedOverview.label}</h2><button className="p-link" onClick={() => openCalendar(!user.student && overviewFilter === 'completed')}>{t(!user.student && overviewFilter === 'completed' ? 'Wszystkie odbyte jazdy' : 'Cały terminarz') + ' '}<ArrowRight size={16} /></button></div>{!user.student ? <BookingList key={overviewFilter} table confirmationOnly={overviewFilter === 'pending'} bookings={selectedOverview.bookings} user={user} busy={busy} mutate={mutate} /> : upcoming.length ? <BookingList table bookings={upcoming.slice(0, 1)} user={user} busy={busy} mutate={mutate} /> : <Empty title={t("Wolna droga przed Tobą")} text={t("Nie masz jeszcze nadchodzących jazd. Wybierz termin w kalendarzu.")} />}</section>
<section className="p-road-card"><span className="p-kicker">{user.student ? t("PLAN NA DOBRY START") : t("WYMAGA UWAGI")}</span><h2>{user.student ? <>{t("Spokojnie.")}<br />{t("Krok po kroku.")}</> : adminView ? t("Sprawy do załatwienia") : <>{t("Mniej zaległości.")}<br />{t("Więcej porządku.")}</>}</h2>{user.student ? <><p>{t("Wybierz instruktora, dogodny termin i miejsce. Sprawdź potwierdzenie rezerwacji w panelu.")}</p>{user.student.courseType === 'FULL' && <><div className="p-progress"><i style={{ width: Math.min(100, data.summary.attended / 30 * 100) + '%' }} /></div><small>{data.summary.attended}{" " + t("z 30 godzin jazd")}</small></>}</> : adminView ? <><div className="p-admin-tasks"><button onClick={() => openCalendar(true)}><span>{t('Zakończone dzisiaj')}</span><strong>{overviewFilters.completed.bookings.length}</strong><ChevronRight size={15} /></button>{can('users.manage') && <button onClick={() => setTab('students')}><span>{t("Lista kursantów")}</span><ChevronRight size={15} /></button>}</div>{!unsettled.length && <p className="p-admin-current"><Check size={15} />{t("Wszystko na bieżąco.")}</p>}</> : <><p>{unsettled.length}{" " + t("jazd czeka na rozliczenie.")}</p><button className="p-primary" onClick={() => openCalendar()}>{t("Przejdź do grafiku") + " "}<ArrowRight size={17} /></button></>}</section>
            </div>
            <section className="p-card"><div className="p-section-title"><h2>{user.student ? t("Kolejne terminy") : t("Ostatnie rezerwacje")}</h2></div><BookingList table bookings={user.student ? upcoming.slice(1, 5) : data.bookings.slice(0, 5)} user={user} busy={busy} mutate={mutate} /></section>
          </>}
          {tab === 'calendar' && <>
            {!user.student && <div className="p-calendar-views">
              <button type="button" className="p-secondary" aria-pressed={!showCompleted} onClick={() => setShowCompleted(false)}>{t('Aktywne rezerwacje')}</button>
              <button type="button" className="p-secondary" aria-pressed={showCompleted} onClick={() => setShowCompleted(true)}>{t('Odbyte jazdy')}</button>
            </div>}
            {!user.student && showCompleted
              ? <CompletedLessons user={user} busy={busy} mutate={mutate} revision={revision} />
              : <>
                {user.student ? <Reservation data={data} busy={busy || loading} mutate={mutate} /> : staff && user.instructor && <UnavailableDays data={data} busy={busy || loading} mutate={mutate} />}
                <section className="p-card">
                  <div className="p-section-title">
                    <h2>{t('Aktywne rezerwacje')}</h2>
                    {!user.student && (can('calendar.all') || (can('calendar.own') && user.instructor)) &&
                      <button type="button" className="p-primary" disabled={busy || loading} onClick={() => setAddingLesson(true)}><Plus size={17} />{t('Dodaj jazdę')}</button>}
                    <span>{active.length}{' ' + t('terminów')}</span>
                  </div>
                  <BookingList table bookings={active} user={user} busy={busy} mutate={mutate} />
                  {addingLesson && <StaffBookingDialog data={data} busy={busy || loading} mutate={mutate} onClose={() => setAddingLesson(false)} />}
                </section>
              </>}
          </>}
          {tab === 'history' && <section className="p-card"><div className="p-section-title"><h2>{t("Wszystkie jazdy")}</h2><span>{t("Ostatnie 200 wpisów")}</span></div><BookingList table bookings={data.bookings} user={user} busy={busy} mutate={mutate} /></section>}
          {tab === 'hours' && <section className="p-card"><div className="p-section-title"><h2>{t("Historia godzin")}</h2><span>{t("Saldo:") + " "}{data.summary.balance} h</span></div>{!data.ledger.length ? <Empty title={t("Jeszcze bez operacji")} text={t("Tutaj pojawią się przyznane godziny i rozliczenia jazd.")} /> : data.ledger.map(e => <div className="p-ledger" key={e.id}><span className={e.delta > 0 ? 'positive' : ''}>{e.delta > 0 ? '+' : ''}{e.delta} h</span><div><small>{dateLabel(e.createdAt)}</small><ReasonDetails text={e.reason} /></div></div>)}</section>}
          {tab === 'students' && <Students busy={busy} mutate={mutate} revision={revision} canCredit={can('payments.confirm')} canComplete={can('course.complete')} />}
          {tab === 'resources' && <Resources data={data} busy={busy} mutate={mutate} />}
        </>}
      </div><div className="p-bottom-note">{t("KARO · Twoja przestrzeń do nauki jazdy")}</div>
    </main>
    {phone && <PhoneNavigation links={links} tab={tab} user={user} revision={revision} onSelect={view => view === 'calendar' ? openCalendar() : setTab(view)}
      refresh={() => setRevision(n => n + 1)} disabled={busy || loading} onHome={onClose} onLogout={onLogout} />}
  </div>
}

function Stat({ icon: Icon, label, value, detail, onClick, selected, controls }) {
  usePreferences()
 return <article className="p-stat"><span><Icon size={21} /></span><small>{t(label)}</small><strong>{value}</strong><p>{detail}</p>{onClick && <button type="button" className="p-stat-trigger" aria-label={t(label)} aria-pressed={selected} aria-controls={controls} onClick={onClick} />}</article> }
function PhoneNavigation({ links, tab, user, revision, onSelect, refresh, disabled, onHome, onLogout }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef(null), id = useId()
  const mainViews = ['overview', 'calendar', 'students']
  function close() {
    setOpen(false)
    trigger.current?.focus()
  }
  function select(view) {
    close()
    onSelect(view)
  }
  const link = ([view, Icon, label]) => <button key={view} aria-current={tab === view ? 'page' : undefined} onClick={() => select(view)}><Icon size={18} />{label}</button>
  return <div className="p-phone-nav" onKeyDown={event => {
    if (event.key === 'Escape' && open && !event.target.closest('.n-panel')) close()
  }} onBlur={event => {
    // Touch browsers can blur the summary without focusing the tapped button before click.
    const next = event.relatedTarget
    if (next instanceof Element && !event.currentTarget.contains(next) && !next.closest('.n-panel')) setOpen(false)
  }}>
    <button className="p-phone-trigger" ref={trigger} aria-label={t(open ? 'Zamknij menu' : 'Otwórz menu')} aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
    {open && <><div className="p-phone-scrim" onPointerDown={close} /><nav id={id} aria-label={t('Panel szkoły')}>
      {links.filter(([view]) => mainViews.includes(view)).map(link)}
      <details><summary>{t('Inne')}</summary>
        {links.filter(([view]) => !mainViews.includes(view)).map(link)}
        <NotificationBell menuRow userId={user?.id} revision={revision} onNavigate={view => { select(view); refresh() }} />
        <details><summary>{t('Ustawienia')}</summary><PreferencesControls list /></details>
        <button disabled={disabled} onClick={() => { close(); refresh() }}><RefreshCw size={18} />{t('Odśwież dane')}</button>
        <button onClick={onHome}><ArrowLeft size={18} />{t('Strona szkoły')}</button>
        <button onClick={() => { close(); onLogout() }}><LogOut size={18} />{t('Wyloguj się')}</button>
      </details>
    </nav></>}
  </div>
}

function BookingList({ bookings, table = false, confirmationOnly = false, ...props }) {
  usePreferences()
  const [expanded, setExpanded] = useState(null), id = useId()
  const phone = usePhoneLayout()
  if (!bookings.length) return <Empty title={t('Brak terminów')} text={t('Rezerwacje pojawią się tutaj po zapisaniu w terminarzu.')} />
  if (!table || phone) return bookings.map(b => <Booking key={b.id} b={b} confirmationOnly={confirmationOnly} {...props} />)
  const student = Boolean(props.user.student)
  return <div className="p-students-table-wrap p-bookings-scroll" role="region" aria-label={t('Tabela jazd')} tabIndex={0}><table className="p-students-table p-bookings-table"><thead><tr>{['Dzień', 'Godziny od–do', 'Godziny', ...(student ? ['Instruktor'] : ['Kursant', 'Instruktor']), 'Pojazd', 'Miejsce rozpoczęcia', 'Status', 'Akcje'].map(label => <th key={label} scope="col">{t(label)}</th>)}</tr></thead><tbody>{bookings.map(b => {
    const open = expanded === b.id, detailsId = `${id}-${b.id}`
    return <Fragment key={b.id}><tr><th scope="row"><time dateTime={b.start}>{new Intl.DateTimeFormat(locale(), { timeZone: 'Europe/Warsaw', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(b.start))}</time></th><td>{timeLabel(b.start)}–{timeLabel(b.end)}</td><td>{b.hours} h</td>{!student && <td>{b.student.user.name}</td>}<td>{b.instructor.user.name}</td><td>{b.vehicle.name}</td><td>{b.location.name}</td><td><span className={'p-badge ' + b.status.toLowerCase()}>{t(b.outcome === 'NOT_HELD' ? 'Jazda się nie odbyła' : statusNames[b.status]) || b.status}</span>{b.reschedules?.length > 0 && <span className="p-booking-proposal-mark" title={t('Propozycja zmiany jazdy')}><Clock3 size={14} /><span className="p-visually-hidden">{t('Propozycja zmiany jazdy')}</span></span>}</td><td>{confirmationOnly ? <BookingConfirmationActions b={b} {...props} /> : <button type="button" className="p-icon p-student-menu-trigger" aria-label={t('Szczegóły i akcje jazdy') + ': ' + dateLabel(b.start) + ' ' + timeLabel(b.start)} aria-expanded={open} aria-controls={open ? detailsId : undefined} onClick={() => setExpanded(open ? null : b.id)}>{open ? <X size={16} /> : <Menu size={16} />}</button>}</td></tr>{open && <tr className="p-booking-detail-row"><td colSpan={student ? 8 : 9}><div id={detailsId}><Booking b={b} {...props} /></div></td></tr>}</Fragment>
  })}</tbody></table></div>
}
function BookingConfirmationActions({ b, user, busy, mutate }) {
  const canConfirm = user.permissions.includes('calendar.all') ||
    (user.permissions.includes('calendar.own') && b.instructor.userId === user.id)
  if (!canConfirm || b.status !== 'PENDING') return null
  return <div className="p-booking-actions"><button className="p-primary" disabled={busy} onClick={() => mutate('/bookings/' + b.id + '/accept', null, t("Rezerwacja potwierdzona."))}>{t("Potwierdź")}</button><button className="p-secondary" disabled={busy} onClick={() => { if (window.confirm(t("Odrzucić rezerwację?"))) mutate('/bookings/' + b.id + '/reject', null, t("Rezerwacja odrzucona.")) }}>{t("Odrzuć")}</button></div>
}

function Booking({ b, user, busy, mutate, confirmationOnly = false }) {
  usePreferences()

  const own = b.studentId === user.student?.id
  const calendar = user.permissions.includes('calendar.all') || (user.permissions.includes('calendar.own') && b.instructor.userId === user.id)
  const canSettle = user.permissions.includes('settlement.all') || (user.permissions.includes('settlement.own') && b.instructor.userId === user.id)
  const proposal = b.reschedules?.[0]
  return <article className="p-booking"><div className="p-booking-line">
    <div className="p-date-tile"><strong>{new Intl.DateTimeFormat(locale(), { timeZone: 'Europe/Warsaw', day: 'numeric' }).format(new Date(b.start))}</strong><small>{new Intl.DateTimeFormat(locale(), { timeZone: 'Europe/Warsaw', month: 'short' }).format(new Date(b.start))}</small></div>
    <div className="p-booking-info"><span className={'p-badge ' + b.status.toLowerCase()}>{t(b.outcome === 'NOT_HELD' ? 'Jazda się nie odbyła' : statusNames[b.status]) || b.status}</span><h3>{timeLabel(b.start)}–{timeLabel(b.end)} <small>· {b.hours} h</small></h3><p>{dateLabel(b.start)}</p><div><span><Users size={14} />{own ? b.instructor.user.name : b.student.user.name}</span><span><MapPin size={14} />{b.location.name}</span><span><CarFront size={14} />{b.vehicle.name}</span></div>{b.status === 'SETTLED' && <p>{t("Odbyte:") + " "}{b.attended}{" " + t("h · Rozliczone:") + " "}{b.charged} h</p>}</div>
    <div className="p-booking-actions">
      {own && openStatuses.includes(b.status) && <button className="p-secondary" disabled={busy} onClick={() => { if (window.confirm(t("Czy chcesz anulować tę jazdę?"))) mutate('/bookings/' + b.id + '/cancel', null, t("Rezerwacja została anulowana.")) }}>{t("Anuluj")}</button>}
      <BookingConfirmationActions b={b} user={user} busy={busy} mutate={mutate} />
      {!confirmationOnly && <BookingStaffActions booking={b} canCalendar={calendar} canSettle={canSettle} busy={busy} mutate={mutate} />}
    </div></div>
    <ReasonDetails text={b.reason} />
    {proposal && <section className="b-reschedule"><strong>{t('Propozycja zmiany jazdy')}</strong><p>{dateLabel(proposal.start)} · {timeLabel(proposal.start)}–{timeLabel(proposal.end)} · {proposal.hours} h</p><p>{proposal.instructor.user.name} · {proposal.vehicle.name} · {proposal.location.name}</p><ReasonDetails text={proposal.reason} /><small>{t('Dotychczasowy termin obowiązuje do zaakceptowania zmiany. Nowy termin zostanie ponownie sprawdzony przy akceptacji.')}</small>{own && <div className="b-staff-actions"><button className="p-primary" disabled={busy} onClick={() => mutate(`/bookings/${b.id}/reschedule/${proposal.id}/accept`, null, t('Zmiana jazdy została zaakceptowana.'))}>{t('Akceptuj zmianę')}</button><button className="p-secondary" disabled={busy} onClick={() => mutate(`/bookings/${b.id}/reschedule/${proposal.id}/reject`, null, t('Propozycja zmiany została odrzucona.'))}>{t('Odrzuć zmianę')}</button></div>}</section>}
  </article>
}

function UnavailableDays({ data, busy, mutate }) {
  const [day, setDay] = useState('')
  const days = (data.unavailableDays || []).filter(item => item.instructorId === data.user.instructor.id)
  async function setUnavailable(date, unavailable) {
    return mutate('/portal/unavailable-days/' + date, { unavailable }, t(unavailable ? 'Dzień zablokowany.' : 'Dzień odblokowany.'), 'PATCH')
  }
  return <section className="p-card">
    <div className="p-section-title"><h2>{t('Dni niedostępne')}</h2></div>
    <p className="p-form-help">{t('Blokada dotyczy nowych zgłoszeń. Istniejące rezerwacje pozostają w terminarzu.')}</p>
    <form className="p-form" onSubmit={async event => { event.preventDefault(); if (day && await setUnavailable(day, true)) setDay('') }}>
      <label>{t('Dzień')}<input type="date" min={dayKey()} value={day} onChange={event => setDay(event.target.value)} required disabled={busy} /></label>
      <div><button className="p-primary" disabled={busy || !day || days.some(item => item.day === day)}>{t('Zablokuj dzień')}</button></div>
    </form>
    {days.length > 0 && <ul>{days.map(({ day }) => <li key={day}><time dateTime={day}>{dateLabel(day + 'T12:00:00Z')}</time>{' '}<button type="button" className="p-link" disabled={busy} onClick={() => setUnavailable(day, false)}>{t('Odblokuj dzień')}</button></li>)}</ul>}
  </section>
}

function Reservation({ data, busy, mutate }) {
  usePreferences()
  const phone = usePhoneLayout()

  const [instructor, setInstructor] = useState('')
  const [hours, setHours] = useState(1)
  const [locationOverride, setLocationOverride] = useState('')
  const preferredId = data.user.student.preferredLocationId
  const selectedLocation = data.locations.find(item => item.id === (locationOverride || preferredId))
  const location = selectedLocation?.id
  const [selected, setSelected] = useState('')
  const slots = selected ? availableSlots(data, instructor, dayKey(selected), hours) : []
  const selectedInstructor = data.instructors.find(item => item.id === instructor)
  const vehicleId = selected ? availableVehicleIds(data, instructor, selected, hours)[0] : null
  const selectedVehicle = data.vehicles.find(item => item.id === vehicleId)
  const valid = selected && slots.includes(selected) && location && data.user.student.bookingActive
  async function reserve() {
    if (!valid || busy) return
    const body = { instructorId: instructor, locationId: location, start: selected, end: new Date(Date.parse(selected) + hours * 3_600_000).toISOString() }
    if (await mutate('/bookings', body, t("Rezerwacja została zapisana. Sprawdź jej status poniżej."))) setSelected('')
  }
  return <section className="p-card p-reservation"><div className="p-section-title"><div><span className="p-kicker">{t("ZAPLANUJ KOLEJNY KROK")}</span><h2>{t("Dokąd jedziemy?")}</h2></div><span className="p-badge approved">{t("Dostępne do rezerwacji:") + " "}{data.summary.reservable} h</span></div>
    <div className="p-form p-reservation-fields">
      <label>{t("Instruktor")}<select required disabled={busy} value={instructor} onChange={e => { setInstructor(e.target.value); setSelected(''); setHours(1) }}><option value="">{t("Wybierz instruktora")}</option>{data.instructors.filter(i => i.user.active && i.vehicleIds?.length).map(i => <option key={i.id} value={i.id}>{i.user.name}</option>)}</select></label>
      <StartingLocationPicker locations={data.locations} selected={selectedLocation} preferredId={preferredId} disabled={busy}
        onSelect={id => { setLocationOverride(id); if (id !== location) { setSelected(''); setHours(1) } }}
        onRemember={id => mutate('/portal/preferred-location', { locationId: id }, t('Domyślne miejsce rozpoczęcia zostało zapisane.'), 'PATCH')} />
    </div>
    {instructor && location && <StudentWeekCalendar key={location} data={data} instructorId={instructor} value={{ start: selected, hours }} onChange={value => { setSelected(value.start); setHours(value.hours) }} busy={busy} bookingAction={!phone && <button className="p-primary" disabled={busy || !valid} onClick={reserve}>{t("Zarezerwuj jazdę")}<ArrowRight size={17} /></button>} />}
    {selected && <div className="w-draft-summary"><strong>{t('Wybrana jazda')}: {dateLabel(selected)} · {timeLabel(selected)}–{timeLabel(Date.parse(selected) + hours * 3600000)} · {hours} h</strong><dl className="w-draft-details"><div><dt>{t('Instruktor')}</dt><dd>{selectedInstructor?.user.name}</dd></div><div><dt>{t('Dostępny pojazd')}</dt><dd>{selectedVehicle ? selectedVehicle.name + (selectedVehicle.plate ? ' · ' + selectedVehicle.plate : '') : t('Pojazd zostanie przydzielony przy rezerwacji.')}</dd></div>{selectedLocation && <div><dt>{t('Miejsce rozpoczęcia')}</dt><dd>{selectedLocation.name}</dd></div>}</dl><p>{t(phone ? 'Zgłoszenie trafi do instruktora do potwierdzenia.' : 'Zaznaczenie zostanie zapisane dopiero po potwierdzeniu rezerwacji.')}</p>{!valid && <p role="status">{t('Sprawdź dostępność terminu i wybierz miejsce rozpoczęcia.')}</p>}<button type="button" className="p-link" disabled={busy} onClick={() => setSelected('')}>{t('Usuń zaznaczenie')}</button></div>}
    <div className="p-reserve-footer"><p><ShieldCheck size={17} />{t("Jedna ciągła jazda dziennie · maks. 2 h")}</p></div>
    {phone && selected && <button className="p-primary p-send-booking" disabled={busy || !valid} onClick={reserve}>{t('Wyślij zgłoszenie jazdy')}<ArrowRight size={17} /></button>}
  </section>
}


function CompletedLessons({ user, busy, mutate, revision }) {
  const [page, setPage] = useState(1)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let current = true
    setLoading(true)
    setError('')
    api('/portal/completed-lessons?page=' + page).then(payload => {
      if (!current) return
      if (!payload.items.length && page > 1) {
        setPage(page - 1)
        return
      }
      setResult(payload)
      setLoading(false)
    }).catch(error => {
      if (current) { setError(error.message); setLoading(false) }
    })
    return () => { current = false }
  }, [page, revision])

  return <section className="p-card">
    <div className="p-section-title"><h2>{t('Wszystkie odbyte jazdy')}</h2></div>
    {error && <div role="alert" className="p-alert error">{t(error)}</div>}
    {loading ? <p role="status">{t('Wczytywanie…')}</p> : !error && result &&
      <BookingList key={page} table bookings={result.items} user={user} busy={busy} mutate={mutate} />}
    {result && (page > 1 || result.hasNext) && <nav className="p-student-page-buttons" aria-label={t('Strony odbytych jazd')}>
      <button type="button" className="p-icon" aria-label={t('Poprzednia strona')} disabled={busy || loading || page === 1} onClick={() => setPage(page - 1)}><ArrowLeft size={17} /></button>
      <span>{t('Strona')} {page}</span>
      <button type="button" className="p-icon" aria-label={t('Następna strona')} disabled={busy || loading || !result.hasNext} onClick={() => setPage(page + 1)}><ArrowRight size={17} /></button>
    </nav>}
  </section>
}

function StudentActions({ student, phone, busy, canCredit, canComplete, onEdit, onCredit, onActivate, onExams, onArchive, onComplete, onRestore, onHistory }) {
  usePreferences()

  const [position, setPosition] = useState(null)
  const trigger = useRef(null), popup = useRef(null), id = useId()
  function close() { setPosition(null); trigger.current?.focus() }
  useEffect(() => {
    if (!position) return
    popup.current?.querySelector('button:not(:disabled)')?.focus({ preventScroll: true })
    function outside(event) { if (!popup.current?.contains(event.target) && !trigger.current?.contains(event.target)) setPosition(null) }
    function hide() { setPosition(null) }
    document.addEventListener('pointerdown', outside)
    window.addEventListener('resize', hide)
    window.addEventListener('scroll', hide, true)
    return () => { document.removeEventListener('pointerdown', outside); window.removeEventListener('resize', hide); window.removeEventListener('scroll', hide, true) }
  }, [position])
  function toggle() {
    if (position) return close()
    const rect = trigger.current.getBoundingClientRect()
    setPosition({ left: Math.max(8, Math.min(rect.right - 224, window.innerWidth - 232)), top: Math.max(8, Math.min(rect.bottom + 5, window.innerHeight - 240)) })
  }
  const actions = []
  function add(label, icon, action, disabled = busy, title) {
    actions.push({ label, icon, onClick: () => action(student), disabled, title })
  }
  if (student.archivedAt) {
    add('Dane archiwizacji', Info, onArchive, false)
    add('Przywróć kursanta', RefreshCw, onRestore)
  } else {
    add('Edytuj kursanta', Pencil, onEdit)
    if (student.courseType === 'FULL') add('Egzaminy', GraduationCap, onExams)
    if (canCredit) add('Dodaj godziny', Plus, onCredit)
    add(student.bookingActive ? 'Zablokuj rezerwacje' : 'Aktywuj rezerwacje', ShieldCheck, onActivate,
      busy || (!student.user.active && !student.bookingActive),
      !student.user.active ? t('Aktywacja rezerwacji wymaga aktywnego konta.') : undefined)
    if (canComplete && student.courseType === 'FULL' && studentExams.every(([field]) => student[field])) {
      add('Zakończ kurs', GraduationCap, onComplete)
    }
  }
  add('Historia szkoleń', Clock3, onHistory)
  const triggerLabel = t('Akcje kursanta: ') + student.user.name
  if (phone) return <ResourceActions name={student.user.name} actions={actions} phone disabled={busy} triggerLabel={triggerLabel} />

  return <><button ref={trigger} className="p-icon p-student-menu-trigger" disabled={busy} title={t("Akcje kursanta")} aria-label={t("Akcje kursanta: ") + student.user.name} aria-expanded={Boolean(position)} aria-haspopup="menu" aria-controls={position ? id : undefined} onClick={toggle}><Menu size={17} /></button>
    {position && createPortal(<div ref={popup} id={id} className="p-student-action-menu" role="menu" aria-label={t("Akcje: ") + student.user.name} style={position} onKeyDown={event => {
      const buttons = [...popup.current.querySelectorAll('button:not(:disabled)')], index = buttons.indexOf(document.activeElement)
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close() }
      if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
        event.preventDefault()
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
        buttons[next]?.focus()
      }
      if (event.key === 'Tab') { event.preventDefault(); close() }
    }}>
      {actions.map(({ label, icon: Icon, disabled, title, onClick }) =>
        <button key={label} type="button" role="menuitem" disabled={disabled} title={title}
          onClick={() => { close(); onClick() }}><Icon size={15} aria-hidden="true" />{t(label)}</button>
      )}
    </div>, document.body)}
  </>
}

function StudentPageButtons({ loading, page, pagination, setPage, showPage = false }) {
  usePreferences()

  return <div className="p-student-page-buttons"><button type="button" className="p-icon" aria-label={t("Poprzednia strona")} title={t("Poprzednia strona")} disabled={loading || page <= 1} onClick={() => setPage(n => n - 1)}><ArrowLeft size={17} aria-hidden="true" /></button>{showPage && <span>{t("Strona") + " "}{pagination.page}{" " + t("z") + " "}{pagination.pages}</span>}<button type="button" className="p-icon" aria-label={t("Następna strona")} title={t("Następna strona")} disabled={loading || page >= pagination.pages} onClick={() => setPage(n => n + 1)}><ArrowRight size={17} aria-hidden="true" /></button></div>
}

function Students({ busy, mutate, revision, canCredit, canComplete }) {
  usePreferences()
  const phone = usePhoneLayout()
  const previousPages = useRef({ key: '', pages: [] })
  const [retry, setRetry] = useState(0)

  const [infoStudent, setInfoStudent] = useState(null)
  const [restoreStudent, setRestoreStudent] = useState(null)
  const [historyStudent, setHistoryStudent] = useState(null)
  const [archived, setArchived] = useState(false)
  const [archiveStudent, setArchiveStudent] = useState(null)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const filtersId = useId()
  const [examStudent, setExamStudent] = useState(null)
  const [sort, setSort] = useState({ key: 'name', direction: 'asc' })
  const [search, setSearch] = useState('')
  const [courseFilter, setCourseFilter] = useState('')
  const [accountFilter, setAccountFilter] = useState('')
  const [bookingFilter, setBookingFilter] = useState('')
  const [examFilters, setExamFilters] = useState({})
  const [editingStudent, setEditingStudent] = useState(null)
  const [hoursStudent, setHoursStudent] = useState(null)
  const [creating, setCreating] = useState(false)
  const [students, setStudents] = useState([])
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState({ total: 0, schoolTotal: 0, pages: 1, page: 1 })
  const [listLoading, setListLoading] = useState(true)
  const [error, setError] = useState('')
  const [loaded, setLoaded] = useState(false)
  const query = new URLSearchParams({ page: String(page), pageSize: '25', sort: sort.key, direction: sort.direction, archived: String(archived) })
  if (search.trim()) query.set('search', search.trim())
  if (courseFilter) query.set('course', courseFilter)
  if (accountFilter) query.set('active', accountFilter)
  if (bookingFilter) query.set('booking', bookingFilter)
  studentExams.forEach(([field]) => { if (examFilters[field]) query.set(field, examFilters[field]) })
  const queryString = query.toString()
  query.delete('page')
  const listKey = query.toString() + ':' + revision
  useEffect(() => {
    let live = true
    if (previousPages.current.key !== listKey || !phone) {
      previousPages.current = { key: listKey, pages: [] }
    }
    if (phone && page > 1 && !previousPages.current.pages[page - 2]) {
      setPage(1)
      return
    }
    setListLoading(true)
    api('/students?' + queryString).then(result => {
      if (!live) return
      if (phone) {
        previousPages.current.pages[result.page - 1] = result.items
        const rows = previousPages.current.pages.slice(0, result.page).flat()
        setStudents([...new Map(rows.map(student => [student.id, student])).values()])
      } else setStudents(result.items)
      setPagination(result); setPage(result.page); setError(''); setLoaded(true)
    }).catch(error => {
      if (!live) return
      setError(error.message)
      if (phone && page > 1) return
      setStudents([]); setLoaded(false)
    }).finally(() => { if (live) setListLoading(false) })
    return () => { live = false }
  }, [listKey, queryString, phone, page, retry])
  async function activate(s) {
    const reason = window.prompt((s.bookingActive ? t("Podaj powód blokady rezerwacji:") : t("Podaj powód aktywacji rezerwacji:")) + "\n" + t("Możesz zostawić pole puste."))
    if (reason !== null) await mutate('/students/' + s.id + '/activation', { active: !s.bookingActive, reason: reason.trim() || undefined }, t("Dostęp do rezerwacji został zmieniony."))
  }
  function credit(s) { setHoursStudent(s) }
  const hasFilters = Boolean(search || courseFilter || accountFilter || bookingFilter || Object.values(examFilters).some(Boolean))
  const filterCount = [courseFilter, accountFilter, bookingFilter, ...Object.values(examFilters)].filter(Boolean).length
  const chips = [
    courseFilter && [t(courseFilter === 'FULL' ? 'Pełny kurs kat. B' : 'Doszkalanie'), () => setCourseFilter('')],
    accountFilter && [t(accountFilter === 'true' ? 'Konto aktywne' : 'Konto nieaktywne'), () => setAccountFilter('')],
    bookingFilter && [t(bookingFilter === 'true' ? 'Rezerwacje aktywne' : 'Rezerwacje wstrzymane'), () => setBookingFilter('')],
    ...studentExams.filter(([field]) => examFilters[field]).map(([field, short]) => [
      short + ' · ' + t(examFilters[field] === 'true' ? 'Zdany' : 'Brak potwierdzenia zdania'),
      () => setExamFilters(previous => ({ ...previous, [field]: '' })),
    ]),
  ].filter(Boolean)
  const columns = archived ? [['name', t("Imię i nazwisko")], ['email', t("E-mail")], ['phone', t("Telefon")]] : [['name', t("Imię i nazwisko")], ['email', t("E-mail")], ['phone', t("Telefon")], ['course', t("Typ kursu")], ['active', t("Aktywny"), t("Aktywność konta użytkownika")], ['booking', t("Rezerwacje")], ...studentExams]
  function changeSort(key) { setPage(1); setSort(previous => ({ key, direction: previous.key === key && previous.direction === 'asc' ? 'desc' : 'asc' })) }
  function clearFilters() { setPage(1); setSearch(''); setCourseFilter(''); setAccountFilter(''); setBookingFilter(''); setExamFilters({}) }
  function switchArchive() { setArchived(value => !value); clearFilters(); setSort({ key: 'name', direction: 'asc' }); setLoaded(false); setStudents([]) }
  function openArchive(student, completed = false) { setEditingStudent(null); setArchiveStudent({ student, completed }) }
  function actionsFor(s) { return <StudentActions student={s} phone={phone} busy={busy || listLoading} canCredit={canCredit} onRestore={setRestoreStudent} onHistory={setHistoryStudent} canComplete={canComplete} onArchive={student => openArchive(student)} onComplete={student => openArchive(student, true)} onEdit={setEditingStudent} onCredit={credit} onActivate={activate} onExams={student => setExamStudent({ student })} /> }
return <section className="p-card"><div className="p-section-title"><h2>{archived ? t("Archiwum kursantów") : t("Kursanci szkoły")}</h2><div className="p-student-header-actions"><button className="p-secondary" disabled={busy} onClick={switchArchive}><Archive size={16} />{archived ? t("Wróć do kursantów") : t("Archiwum")}</button>{!archived && <button className="p-primary" aria-label={t("Dodaj kursanta")} title={t("Dodaj kursanta")} disabled={busy} onClick={() => setCreating(true)}><Plus size={18} /></button>}</div></div>{creating && <StudentDialog busy={busy} mutate={mutate} canCredit={canCredit} onClose={() => setCreating(false)} />}{error && <div role="alert" className="p-alert error">{t(error)}</div>}
    <div className="p-form p-student-search" role="search" aria-label={t("Wyszukiwanie kursantów")}>
      <label>{t("Szukaj kursanta")}<input name="studentSearch" type="search" value={search} onChange={e => { setPage(1); setSearch(e.target.value) }} placeholder={t("Imię, nazwisko, e-mail lub telefon")} /></label>
      <button type="button" className={'p-secondary p-filter-toggle' + (filtersOpen ? ' active' : '')} aria-expanded={filtersOpen} aria-controls={filtersId} onClick={() => setFiltersOpen(open => !open)}><SlidersHorizontal size={16} aria-hidden="true" />{t("Filtry")}{filterCount > 0 && <span className="p-badge approved">{filterCount}</span>}</button>
    </div>
    {filtersOpen && <div id={filtersId} className="p-form p-student-filters" role="group" aria-label={t("Filtry kursantów")}>
      {phone && <label>{t('Sortuj według')}<select value={sort.key + ':' + sort.direction} onChange={event => {
        const [key, direction] = event.target.value.split(':')
        setPage(1); setSort({ key, direction })
      }}>{columns.flatMap(([key, label]) => ['asc', 'desc'].map(direction => <option key={key + direction} value={key + ':' + direction}>{label} {direction === 'asc' ? '↑' : '↓'}</option>))}</select></label>}
      <label>{t("Typ kursu")}<select name="courseFilter" value={courseFilter} onChange={e => { setPage(1); setCourseFilter(e.target.value) }}><option value="">{t("Wszystkie")}</option><option value="FULL">{t("Pełny kurs kat. B")}</option><option value="SUPPLEMENTARY">{t("Doszkalanie")}</option></select></label>
      <label>{t("Aktywność konta")}<select name="accountFilter" value={accountFilter} onChange={e => { setPage(1); setAccountFilter(e.target.value) }}><option value="">{t("Wszystkie")}</option><option value="true">{t("Aktywne")}</option><option value="false">{t("Nieaktywne")}</option></select></label>
      <label>{t("Rezerwacje")}<select name="bookingFilter" value={bookingFilter} onChange={e => { setPage(1); setBookingFilter(e.target.value) }}><option value="">{t("Wszystkie")}</option><option value="true">{t("Aktywne")}</option><option value="false">{t("Wstrzymane")}</option></select></label>
      <ExamFilters filters={examFilters} onChange={value => { setPage(1); setExamFilters(value) }} />
      <div className="p-filter-panel-footer"><button type="button" className="p-link" disabled={!hasFilters} onClick={clearFilters}>{t("Wyczyść filtry")}</button></div>
    </div>}
    <div className="p-student-filter-results"><span role="status">{listLoading ? t("Wczytywanie…") : loaded ? t("Wyniki: ") + pagination.total + t(' z ') + pagination.schoolTotal : t("Nie udało się pobrać listy")}</span>{!phone && <nav className="p-student-pagination p-student-pagination-top" aria-label={t("Strony kursantów — góra")}><StudentPageButtons loading={listLoading} page={page} pagination={pagination} setPage={setPage} /></nav>}</div>
{!listLoading && loaded && !pagination.schoolTotal && <Empty title={archived ? t("Archiwum jest puste") : t("Brak kursantów")} text={archived ? t("Zarchiwizowane profile pojawią się tutaj.") : t("Dodaj kursanta przyciskiem +.")} />}
    {!listLoading && loaded && pagination.schoolTotal > 0 && !pagination.total && <Empty title={t("Brak pasujących kursantów")} text={t("Zmień wyszukiwaną frazę lub wyczyść filtry.")} />}
    {phone && chips.length > 0 && <div className="p-contact-filters">{chips.map(([label, clear]) => <button key={label} type="button" className="p-secondary" aria-label={t('Usuń filtr') + ': ' + label} onClick={() => { setPage(1); clear() }}>{label}<X size={14} /></button>)}</div>}
    {phone && loaded && <ul className="p-phone-students">{students.map(s => <li key={s.id}>
      <button type="button" className="p-student-contact" onClick={() => setInfoStudent(s)}>
        <strong>{s.user.name}</strong>
        <small>{t(s.courseType === 'FULL' ? 'Pełny kurs kat. B' : 'Doszkalanie')} · {archived ? t('Archiwum') : t(s.bookingActive ? 'Rezerwacje aktywne' : 'Rezerwacje wstrzymane')}</small>
      </button>
      {s.phone && <a className="p-icon" href={'tel:' + s.phone.replace(/[^+0-9]/g, '')} aria-label={t('Zadzwoń') + ': ' + s.user.name}><Phone size={18} /></a>}
      {actionsFor(s)}
    </li>)}</ul>}
{!phone && loaded && pagination.schoolTotal > 0 && <><div className="p-students-table-scroll" role="region" aria-label={t("Lista kursantów")} tabIndex={0}><table className={'p-students-table' + (archived ? ' p-archive-students-table' : '')}><caption className="p-visually-hidden">{t("Dane kursantów i status kont")}</caption>
      <thead><tr>{columns.map(([key, label, description]) => {
        const active = sort.key === key, Icon = active ? (sort.direction === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown
        return <th key={key} className={key === 'active' ? 'p-account-active-cell' : undefined} scope="col" aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}><button type="button" className="p-table-sort" onClick={() => changeSort(key)} title={t("Sortuj: ") + (t(description) || t(label)) + (active && sort.direction === 'asc' ? t(" — malejąco") : t(" — rosnąco"))}>{t(label)}<Icon size={12} aria-hidden="true" /></button></th>
      })}{archived && <th scope="col" className="p-archive-info-cell">{t("Info")}</th>}<th scope="col">{t("Akcje")}</th></tr></thead>
      <tbody>{students.map(s => <tr key={s.id}>
        <th scope="row">{s.user.name}</th>
        <td><a href={'mailto:' + s.user.email}>{s.user.email}</a></td>
        <td>{s.phone ? <a href={'tel:' + s.phone.replace(/[^+0-9]/g, '')}>{s.phone}</a> : <span className="p-table-muted">{t("Brak danych")}</span>}</td>
        {archived ? <td className="p-archive-info-cell"><button type="button" className="p-icon" title={t("Informacje o kursancie")} aria-label={t("Informacje o kursancie: ") + s.user.name} disabled={busy || listLoading} onClick={() => setInfoStudent(s)}><Info size={17} /></button></td> : <>
          <td>{s.courseType === 'FULL' ? t("Pełny kurs kat. B") : t("Doszkalanie")}</td>
          <td className="p-account-active-cell"><span className="p-boolean-status" data-checked={Boolean(s.user.active)} role="img" aria-label={s.user.active ? t("Konto aktywne") : t("Konto nieaktywne")} title={s.user.active ? t("Konto aktywne (true)") : t("Konto nieaktywne (false)")}>{s.user.active && <Check size={12} aria-hidden="true" />}</span></td>
          <td><span className={'p-badge ' + (s.bookingActive ? 'approved' : 'pending')}>{s.bookingActive ? t("Aktywne") : t("Wstrzymane")}</span></td>
          {studentExams.map(([field, short, label]) => <td className="p-exam-cell" key={field}>{s.courseType === 'FULL' ? <button type="button" className="p-exam-edit" disabled={busy || listLoading} aria-label={t("Edytuj ") + short + ': ' + s.user.name} title={t(label) + ' — ' + (s[field] ? t("zdany") : t("brak potwierdzenia zdania"))} onClick={() => setExamStudent({ student: s, field })}><span className="p-exam-indicator" data-checked={Boolean(s[field])} aria-hidden="true">{s[field] && <Check size={12} />}</span></button> : <span className="p-table-muted" title={t("Nie dotyczy")} aria-label={short + t(": Nie dotyczy")}>—</span>}</td>)}
        </>}
<td>{actionsFor(s)}</td>
      </tr>)}</tbody>
    </table></div>{!archived && <p className="p-form-help">{t("WT — wewnętrzny teoria · WP — wewnętrzny praktyka · PT — państwowy teoria · PP — państwowy praktyka. Kliknij status lub wybierz „Egzaminy” w menu akcji, aby go zmienić. Dla doszkalania: — (nie dotyczy).")}</p>}</>}
    {phone ? (loaded && pagination.page < pagination.pages && <button className="p-secondary p-more-students" disabled={listLoading} onClick={() => page > pagination.page ? setRetry(n => n + 1) : setPage(page + 1)}>{t('Pokaż kolejnych')} {Math.min(25, pagination.total - pagination.page * 25)}</button>) : (
    <nav className="p-student-pagination" aria-label={t("Strony kursantów — dół")}><span>{pagination.total ? (pagination.page - 1) * 25 + 1 : 0}–{Math.min(pagination.page * 25, pagination.total)}{" " + t("z") + " "}{pagination.total}</span><StudentPageButtons loading={listLoading} page={page} pagination={pagination} setPage={setPage} showPage /></nav>
    )}
    {hoursStudent && <StudentHoursDialog student={hoursStudent} busy={busy} mutate={mutate} onClose={() => setHoursStudent(null)} />}
    {editingStudent && <StudentDialog student={editingStudent} onArchive={student => openArchive(student)} busy={busy} mutate={mutate} canCredit={canCredit} onClose={() => setEditingStudent(null)} />}
    {examStudent && <StudentExamsDialog student={examStudent.student} focusField={examStudent.field} busy={busy} mutate={mutate} onClose={() => setExamStudent(null)} />}
    {archiveStudent && <StudentArchiveDialog student={archiveStudent.student} completed={archiveStudent.completed} canCredit={canCredit} busy={busy} mutate={mutate} onClose={() => setArchiveStudent(null)} />}
    {restoreStudent && <StudentRestoreDialog student={restoreStudent} canCredit={canCredit} busy={busy} mutate={mutate} onClose={() => setRestoreStudent(null)} onRestored={() => { if (archived) switchArchive() }} />}
    {historyStudent && <StudentTrainingHistoryDialog student={historyStudent} onClose={() => setHistoryStudent(null)} />}
    {infoStudent && <StudentInfoDialog student={infoStudent} onClose={() => setInfoStudent(null)} />}
  </section>
}

