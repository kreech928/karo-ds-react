import { t, usePreferences } from './preferences'
import { contactFormEnabled } from './contact-settings'
import { defaultSchoolEmail, defaultSchoolPhone, instagramUrl, schoolName } from './site-copy'
import { useState } from 'react'
import BrandLogo from './BrandLogo'
import PreferencesControls from './PreferencesControls'
import LearningPath from './LearningPath'
import PhotoGallery from './PhotoGallery'
import { CoursePricing, CourseRequirements } from './CourseDetails'
import {
  ArrowRight, CalendarDays,
  Menu, MessageCircle, Phone, Play, ShieldCheck,
  MapPin, Mail, Gauge, CircleCheck, CircleAlert,
} from 'lucide-react'

function Logo({ lightWordmark = false }) {
  usePreferences()

  return (
    <a className="logo" href="#start" aria-label={t("Karo — strona główna")}>
      <BrandLogo lightWordmark={lightWordmark} />
    </a>
  )
}

function Header() {
  const { theme } = usePreferences()

  const [open, setOpen] = useState(false)
  return (
    <header className="site-header">
      <div className="nav-shell">
        <Logo />
        <button className="menu-button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="school-navigation" aria-label={t(open ? 'Zamknij menu' : 'Otwórz menu')}><Menu /></button>
        <nav id="school-navigation" className={open ? 'nav-links open' : 'nav-links'} onClick={() => setOpen(false)}>
          <a href="#o-nas">{t("O nas")}</a>
          <a href="#przed-kursem">{t("Przed kursem")}</a>
          <a href="#godziny">{t("Co zyskujesz")}</a>
          <a href="#cennik">{t("Cennik")}</a>
          <a href="#kontakt">{t("Kontakt")}</a>
          <a className="nav-instagram" href={instagramUrl} aria-label="Instagram @karo_naukajazdy">
            <img src={theme === 'dark' ? '/branding/instagram-white.svg' : '/branding/instagram-black.svg'} width={19} height={19} alt="" />
          </a>
        </nav>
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
          <a className="text-link" href="#kurs"><span className="play-dot" aria-hidden="true"><Play size={12} fill="currentColor" /></span>{t("Zobacz, jak uczymy")}</a>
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

function CourseBenefits() {
  usePreferences()

  return (
    <section className="section" id="godziny" aria-labelledby="benefits-title">
      <div className="section-heading"><h2 id="benefits-title">{t("Co zyskujesz")}</h2></div>
      <ul className="course-benefits" role="list">
        <li className="course-benefit-highlight">
          <h3><span className="course-benefit-lead">{t("kurs w")}</span>{' '}<br />{t("4 tygodnie")}</h3>
          <p>
            {t("W tym czasie nowe grupy przechodzą od pierwszych zajęć do ukończenia szkolenia.")}{' '}
            <br />
            {t("O najbliższy termin rozpoczęcia zapytaj przy zapisach.")}
          </p>
        </li>
        <li>
          <h3>{t("Kurs")} <em className="course-express">EKSPRES</em></h3>
          <p>{t("Kurs realizujemy w 14 dni. Codzienne jazdy pomagają utrzymać tempo nauki i szybko przygotować się do egzaminu na prawo jazdy.")}</p>
        </li>
        <li>
          <h3>{t("Jazdy dopasowane do Twojego grafiku")}</h3>
          <p>{t("Ustalamy terminy jazd z uwzględnieniem Twojej pracy, szkoły i innych obowiązków. Przy zapisach powiedz nam, które dni i pory Ci odpowiadają.")}</p>
        </li>
        <li lang="en">
          <h3>Driving lessons in English</h3>
          <p>Take practical driving lessons in English. Your instructor will explain each manoeuvre, answer your questions and tell you what to practise next.</p>
        </li>
      </ul>
    </section>
  )
}

function Contact() {
  usePreferences()
  const phone = import.meta.env.VITE_SCHOOL_PHONE?.trim() || defaultSchoolPhone
  const phoneNumber = phone.replace(/[^0-9+]/g, '')
  const email = import.meta.env.VITE_SCHOOL_EMAIL?.trim() || defaultSchoolEmail
  const emailLink = 'mailto:' + encodeURIComponent(email).replace('%40', '@')
  const address = import.meta.env.VITE_SCHOOL_ADDRESS?.trim()
  const [delivery, setDelivery] = useState('')

  async function sendMessage(event) {
    event.preventDefault()
    if (!contactFormEnabled || delivery === 'pending') return
    const form = event.currentTarget
    const fields = new FormData(form)
    const data = Object.fromEntries([...fields].map(([key, value]) => [key, value.trim()]))
    if (!data.name || !data.message) {
      setDelivery('invalid')
      return
    }

    setDelivery('pending')
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      if (response.status === 204) {
        form.reset()
        setDelivery('sent')
      } else {
        setDelivery(response.status === 429 ? 'limited' : 'error')
      }
    } catch {
      setDelivery('error')
    }
  }

  const feedback = {
    invalid: 'Uzupełnij imię i treść wiadomości.',
    sent: 'Wiadomość została wysłana.',
    limited: 'Wysłano zbyt wiele zgłoszeń. Spróbuj za kilka minut.',
    error: 'Nie udało się wysłać wiadomości. Spróbuj ponownie lub skorzystaj z numeru telefonu.',
  }[delivery]

  return (
    <section className="section contact" id="kontakt">
      <div className="contact-intro">
        <h2>{t("Zapisy na kurs i kontakt")}</h2>
        <p>{t("Szkoła jazdy Karo działa w Zielonej Górze. Skontaktuj się z nami, żeby zapytać o najbliższy termin rozpoczęcia kursu lub o dodatkowe jazdy.")}</p>
        <div className="contact-options">
          <a href={'tel:' + phoneNumber}><span><Phone aria-hidden="true" /></span>{phone}</a>
          <a href={emailLink}><span><Mail aria-hidden="true" /></span>{email}</a>
          <a href={instagramUrl}>
            <span><img src="/branding/instagram-gradient.png" width={21} height={21} alt="" loading="lazy" /></span>@karo_naukajazdy
          </a>
          {address && <p><MapPin size={17} aria-hidden="true" /> {address}</p>}
        </div>
      </div>
      <form className="contact-form" method="post" action="/api/contact" aria-labelledby="contact-form-title" onSubmit={sendMessage}>
        <h3 id="contact-form-title">{t("Formularz kontaktowy")}</h3>
        {!contactFormEnabled && <p>{t("Formularz jest nieaktywny. Skontaktuj się z nami telefonicznie lub e-mailem.")}</p>}
        <label>{t("Imię")}<input name="name" autoComplete="given-name" maxLength={60} disabled={!contactFormEnabled} required /></label>
        <label>{t("E-mail")}<input type="email" name="email" autoComplete="email" maxLength={254} disabled={!contactFormEnabled} required /></label>
        <label>{t("Wiadomość")}<textarea name="message" rows={5} maxLength={600} disabled={!contactFormEnabled} required /></label>
        <button className="button button-dark" type="submit" disabled={!contactFormEnabled || delivery === 'pending'}>
          {t(delivery === 'pending' ? "Wysyłanie…" : "Wyślij wiadomość")}
        </button>
        {feedback && (delivery === 'sent'
          ? <p role="status">{t(feedback)}</p>
          : <p className="contact-form-error" role="alert">
              <CircleAlert size={20} aria-hidden="true" />
              <span>{t(feedback)}</span>
            </p>
        )}
      </form>
    </section>
  )
}

function Footer() {
  usePreferences()

  return <footer><div><Logo lightWordmark /><p><strong>{schoolName}</strong><br />{t("NIP:")} 9731126275</p></div><div className="footer-links"><a href="#o-nas">{t("O nas")}</a><a href="#kurs">{t("Kurs")}</a><a href="#przed-kursem">{t("Przed kursem")}</a><a href="#godziny">{t("Co zyskujesz")}</a><a href="#cennik">{t("Cennik")}</a><a href="#kontakt">{t("Kontakt")}</a></div><small>© Karo</small></footer>
}

export default function App() {
  usePreferences()
  return <>
    <p className="opening-announcement">
      <CalendarDays size={18} aria-hidden="true" />
      {t("Otwarcie szkoły jazdy Karo od początku 2027 roku")}
    </p>
    <Header />
    <main>
      <Hero /><ValueStrip /><About /><PhotoGallery />
      <div className="checker-divider" aria-hidden="true" />
      <CourseRequirements />
      <LearningPath />
      <div className="checker-divider checker-divider-neutral" aria-hidden="true" />
      <CourseBenefits />
      <div className="checker-divider" aria-hidden="true" />
      <CoursePricing /><Contact />
    </main>
    <Footer />
  </>
}
