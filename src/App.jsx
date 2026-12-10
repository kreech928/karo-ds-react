import { t, usePreferences } from './preferences'
import { lazy, Suspense, useEffect, useState } from 'react'
import { api } from './api'
import BrandLogo from './BrandLogo'
import PreferencesControls from './PreferencesControls'
import LearningPath from './LearningPath'
import PhotoGallery from './PhotoGallery'
import { CoursePricing, CourseRequirements } from './CourseDetails'
import {
  ArrowRight, CalendarDays, Check,
  Menu, MessageCircle, Phone, ShieldCheck,
  UserRound, MapPin, Mail, Send, Gauge, CircleCheck,
} from 'lucide-react'

const Portal = lazy(() => import('./Portal'))
const Login = lazy(() => import('./Portal').then(module => ({ default: module.Login })))

function Logo() {
  usePreferences()

  return (
    <a className="logo" href="#start" aria-label={t("Karo — strona główna")}>
      <BrandLogo />
    </a>
  )
}

function Header({ user, onLogin, onDashboard }) {
  usePreferences()

  const [open, setOpen] = useState(false)
  return (
    <header className="site-header">
      <div className="nav-shell">
        <Logo />
        <button className="menu-button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="school-navigation" aria-label={t(open ? 'Zamknij menu' : 'Otwórz menu')}><Menu /></button>
        <nav id="school-navigation" className={open ? 'nav-links open' : 'nav-links'} onClick={() => setOpen(false)}>
          <a href="#o-nas">{t("O nas")}</a>
          <a href="#przed-kursem">{t("Przed kursem")}</a>
          <a href="#godziny">{t("Godziny jazd")}</a>
          <a href="#cennik">{t("Cennik")}</a>
          <a href="#kontakt">{t("Kontakt")}</a>
          <button className="mobile-login button button-dark" onClick={user ? onDashboard : onLogin}>{t(user ? 'Mój panel' : 'Zaloguj się')}</button>
        </nav>
        {user ? (
          <button className="button button-dark header-cta" onClick={onDashboard}>
            <UserRound size={17} />{" " + t("Mój panel")}</button>
        ) : (
          <button className="button button-outline header-cta" onClick={onLogin}>
            {t("Zaloguj się") + " "}<ArrowRight size={17} />
          </button>
        )}
        <PreferencesControls />
      </div>
    </header>
  )
}

function Hero() {
  usePreferences()

  return (
    <section className="hero" id="start">
      <div className="hero-copy">
        <h1>{t("Szkoła jazdy Karo")}<br />{' '}<span>{t("w Zielonej Górze")}</span></h1>
        <p>{t("Przygotuj się do egzaminu na prawo jazdy. Uczymy teorii i praktycznej jazdy w Twoim tempie, od pierwszej lekcji po samodzielną jazdę.")}</p>
        <div className="hero-actions">
          <a className="button button-primary" href="#kontakt">{t("Zapytaj o kurs") + " "}<ArrowRight size={18} /></a>
          <a className="text-link" href="#kurs"><span className="play-dot">▶</span>{" " + t("Zobacz, jak uczymy")}</a>
        </div>
        <div className="hero-note"><ShieldCheck size={19} /><span>{t("Jasny plan nauki")}<br /><strong>{t("i stałe wsparcie instruktora")}</strong></span></div>
      </div>
      <div className="hero-visual">
        <div className="sun"></div>
        <div className="road-line line-a"></div><div className="road-line line-b"></div>
        <div className="floating-card next-lesson"><CalendarDays size={20} /><span>{t("Następna jazda")}<strong>{t("Wtorek, 15:00")}</strong></span></div>
        <div className="floating-card ready"><CircleCheck size={20} /><span>{t("Gotowi?")}<strong>{t("Ruszamy!")}</strong></span></div>
        <img className="hero-car" src="/branding/hyundai-i20-hero.png" alt={t("Hyundai i20 w barwach Karo")} width={960} height={320} fetchPriority="high" decoding="async" />
        <div className="visual-caption"><MapPin size={16} />{" " + t("Plac manewrowy · Miasto")}</div>
      </div>
    </section>
  )
}

function ValueStrip() {
  usePreferences()

  return (
    <section className="value-strip" aria-label={t("Najważniejsze zalety")}>
      <div><span>01</span><strong>{t("Spokojna atmosfera")}</strong><small>{t("Uczysz się bez zbędnego stresu")}</small></div>
      <div><span>02</span><strong>{t("Elastyczny grafik")}</strong><small>{t("Dopasujesz jazdy do swojego planu")}</small></div>
      <div><span>03</span><strong>{t("Praktyczne podejście")}</strong><small>{t("Ćwiczymy realne sytuacje")}</small></div>
      <div><span>04</span><strong>{t("Stały kontakt")}</strong><small>{t("Masz instruktora pod ręką")}</small></div>
    </section>
  )
}

function About() {
  usePreferences()

  return (
    <section className="section about" id="o-nas">
      <div className="section-heading">
        <h2>{t("O szkole jazdy Karo")}</h2>
      </div>
      <div className="about-grid">
        <div className="about-story">
          <p className="lead">{t("Prowadzimy kursy prawa jazdy kat. B i jazdy doszkalające w Zielonej Górze.")}</p>
          <p>{t("Na kursie łączymy teorię z ćwiczeniami na placu manewrowym i jazdą po mieście. Tempo nauki dopasowujemy do Twojego doświadczenia, a po jeździe omawiamy z Tobą, co warto jeszcze przećwiczyć.")}</p>
          <a className="text-link arrow-link" href="#kurs">{t("Zobacz, jak uczymy") + " "}<ArrowRight size={17} aria-hidden="true" /></a>
        </div>
        <div className="principles">
          <article><div className="icon-box"><Gauge /></div><div><h3>{t("Twoje tempo")}</h3><p>{t("Plan dopasowany do Twojego doświadczenia i dyspozycyjności.")}</p></div></article>
          <article><div className="icon-box"><MessageCircle /></div><div><h3>{t("Prosty feedback")}</h3><p>{t("Po każdej jeździe wiesz, co już wychodzi i co ćwiczymy dalej.")}</p></div></article>
          <article><div className="icon-box"><ShieldCheck /></div><div><h3>{t("Bezpieczne nawyki")}</h3><p>{t("Budujemy pewność, przewidywanie i odpowiedzialność na drodze.")}</p></div></article>
        </div>
      </div>
    </section>
  )
}

function CourseHours() {
  usePreferences()

  return (
    <section className="section" id="godziny" aria-labelledby="hours-title">
      <div className="course-hours">
        <div className="icon-box"><CalendarDays aria-hidden="true" /></div>
        <div className="section-heading">
          <h2 id="hours-title">{t("Elastyczne godziny jazd")}</h2>
          <p>{t("Jazdy praktyczne możesz dopasować do pracy lub szkoły, wybierając spośród dostępnych terminów instruktorów.")}</p>
          <a className="text-link arrow-link" href="#kontakt">{t("Zapytaj o dostępne godziny")} <ArrowRight size={17} aria-hidden="true" /></a>
        </div>
      </div>
    </section>
  )
}

function Contact() {
  usePreferences()

  const [sent, setSent] = useState(false)
  const [contact, setContact] = useState(null)
  const [contactError, setContactError] = useState(false)
  useEffect(() => {
    let live = true
    function load() { api('/school-contact').then(data => { if (live) { setContact(data); setContactError(false) } }).catch(() => { if (live) setContactError(true) }) }
    load()
    window.addEventListener('karo:school-contact-updated', load)
    return () => { live = false; window.removeEventListener('karo:school-contact-updated', load) }
  }, [])
  function submit(e) { e.preventDefault(); setSent(true); e.currentTarget.reset() }
  return (
    <section className="section contact" id="kontakt">
      <div className="contact-intro">
        <div className="eyebrow">{t("Kontakt")}</div>
        <h2>{t("Zapisy na kurs i kontakt")}</h2>
        <p>{t("Szkoła jazdy Karo działa w Zielonej Górze. Skontaktuj się z nami, żeby zapytać o najbliższy termin rozpoczęcia kursu lub o dodatkowe jazdy.")}</p>
        <div className="contact-options">
          {contact?.phone && <a href={'tel:' + contact.phone.replace(/[^\d+]/g, '')}><span><Phone /></span><div><small>{t("Zadzwoń")}</small><strong>{contact.phone}</strong></div></a>}
          {contact?.email && <a href={'mailto:' + contact.email}><span><Mail /></span><div><small>{t("Napisz")}</small><strong>{contact.email}</strong></div></a>}
          {contact?.address && <div className="public-school-address"><MapPin size={18} /><span>{contact.address}</span></div>}
          {contactError && <p className="public-contact-note" role="status">{t("Nie udało się pobrać danych kontaktowych.")}</p>}
          {contact && !contact.phone && !contact.email && !contact.address && <p className="public-contact-note">{t("Dane kontaktowe zostaną wkrótce uzupełnione.")}</p>}
        </div>
        {contact && <div className="public-school-details">{contact.companyName && <strong>{contact.companyName}</strong>}{contact.taxId && <p>{t("NIP:") + " "}{contact.taxId}</p>}{contact.regon && <p>{t("REGON:") + " "}{contact.regon}</p>}{contact.website && /^https?:\/\//i.test(contact.website) && <p><a href={contact.website}>{contact.website}</a></p>}{contact.contactHours && <p>{t("Godziny kontaktu:") + " "}{contact.contactHours}</p>}{contact.additionalInfo && <p>{contact.additionalInfo}</p>}</div>}
      </div>
      <form className="contact-form" onSubmit={submit}>
        <label>{t("Imię")}<input required placeholder={t("Jak masz na imię?")} /></label>
        <label>{t("E-mail")}<input required type="email" placeholder={t("twoj@email.pl")} /></label>
        <label>{t("W czym możemy pomóc?")}<select defaultValue=""><option value="" disabled>{t("Wybierz temat")}</option><option>{t("Chcę zapisać się na kurs")}</option><option>{t("Chcę dokupić jazdy")}</option><option>{t("Mam inne pytanie")}</option></select></label>
        <label>{t("Wiadomość")}<textarea required placeholder={t("Napisz kilka słów…")} rows="4"></textarea></label>
        <button className="button button-dark" type="submit">{t("Wyślij wiadomość") + " "}<Send size={17} /></button>
        {sent && <div className="success-message"><Check size={17} />{" " + t("Dziękujemy! Wiadomość została zapisana.")}</div>}
      </form>
    </section>
  )
}

function Footer() {
  usePreferences()

  return <footer><div><Logo /><p>{t("Szkoła jazdy w Zielonej Górze")}</p></div><div className="footer-links"><a href="#o-nas">{t("O nas")}</a><a href="#kurs">{t("Kurs")}</a><a href="#przed-kursem">{t("Przed kursem")}</a><a href="#godziny">{t("Godziny jazd")}</a><a href="#cennik">{t("Cennik")}</a><a href="#kontakt">{t("Kontakt")}</a></div><small>© Karo</small></footer>
}

export default function App() {
  usePreferences()

  const [user, setUser] = useState(null)
  const [loginOpen, setLoginOpen] = useState(false)
  const [dashboardOpen, setDashboardOpen] = useState(false)
  const [sessionError, setSessionError] = useState('')
  useEffect(() => {
    let live = true
    api('/auth/me').then(u => { if (live) setUser(u) }).catch(() => {})
    return () => { live = false }
  }, [])
  useEffect(() => {
    document.body.style.overflow = loginOpen || dashboardOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [loginOpen, dashboardOpen])
  function login(data) { setUser(data); setLoginOpen(false); setDashboardOpen(true); setSessionError('') }
  async function logout() {
    try { await api('/auth/logout', { method: 'POST' }) }
    catch (e) { if (e.status !== 401) { setSessionError(e.message); return } }
    setUser(null); setDashboardOpen(false); setLoginOpen(true); setSessionError('')
  }
  return <>
    <Header user={user} onLogin={() => setLoginOpen(true)} onDashboard={() => setDashboardOpen(true)} />
    <main><Hero /><ValueStrip /><About /><PhotoGallery /><CourseRequirements /><LearningPath /><CourseHours /><CoursePricing /><Contact /></main><Footer />
    {sessionError && !dashboardOpen && <div className="p-global-error" role="alert">{t(sessionError)}<button onClick={() => setSessionError('')}>{t("Zamknij")}</button></div>}
    <Suspense fallback={<div className="p-global-error" role="status">{t("Wczytywanie…")}</div>}>
      {loginOpen && <Login onClose={() => setLoginOpen(false)} onLogin={login} />}
      {dashboardOpen && user && <Portal onClose={() => setDashboardOpen(false)} onLogout={logout} logoutError={sessionError} />}
    </Suspense>
  </>
}
