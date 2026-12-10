import { t, usePreferences } from './preferences'
import { useState } from 'react'
import BrandLogo from './BrandLogo'
import PreferencesControls from './PreferencesControls'
import LearningPath from './LearningPath'
import PhotoGallery from './PhotoGallery'
import { CoursePricing, CourseRequirements } from './CourseDetails'
import {
  ArrowRight, CalendarDays,
  Menu, MessageCircle, Phone, ShieldCheck,
  MapPin, Mail, Gauge, CircleCheck,
} from 'lucide-react'


function Logo() {
  usePreferences()

  return (
    <a className="logo" href="#start" aria-label={t("Karo — strona główna")}>
      <BrandLogo />
    </a>
  )
}

function Header() {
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
  const phone = import.meta.env.VITE_SCHOOL_PHONE?.trim()
  const email = import.meta.env.VITE_SCHOOL_EMAIL?.trim()
  const address = import.meta.env.VITE_SCHOOL_ADDRESS?.trim()

  return (
    <section className="section contact" id="kontakt">
      <div className="contact-intro">
        <h2>{t("Zapisy na kurs i kontakt")}</h2>
        <p>{t("Szkoła jazdy Karo działa w Zielonej Górze. Skontaktuj się z nami, żeby zapytać o najbliższy termin rozpoczęcia kursu lub o dodatkowe jazdy.")}</p>
        <div className="contact-options">
          {phone && <a href={'tel:' + phone.replace(/[^0-9+]/g, '')}><span><Phone aria-hidden="true" /></span>{phone}</a>}
          {email && <a href={'mailto:' + email}><span><Mail aria-hidden="true" /></span>{email}</a>}
          {address && <p><MapPin size={17} aria-hidden="true" /> {address}</p>}
          {!phone && !email && !address && <p>{t("Dane kontaktowe zostaną wkrótce uzupełnione.")}</p>}
        </div>
      </div>
    </section>
  )
}

function Footer() {
  usePreferences()

  return <footer><div><Logo /><p>{t("Szkoła jazdy w Zielonej Górze")}</p></div><div className="footer-links"><a href="#o-nas">{t("O nas")}</a><a href="#kurs">{t("Kurs")}</a><a href="#przed-kursem">{t("Przed kursem")}</a><a href="#godziny">{t("Godziny jazd")}</a><a href="#cennik">{t("Cennik")}</a><a href="#kontakt">{t("Kontakt")}</a></div><small>© Karo</small></footer>
}

export default function App() {
  return <>
    <Header />
    <main>
      <Hero /><ValueStrip /><About /><PhotoGallery /><CourseRequirements />
      <LearningPath /><CourseHours /><CoursePricing /><Contact />
    </main>
    <Footer />
  </>
}
