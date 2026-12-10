import { CarFront, Check, GraduationCap, UserRound } from 'lucide-react'
import { t, usePreferences } from './preferences'
import Carousel from './Carousel'
import './course-carousel.css'

const steps = [
  { Icon: UserRound, title: 'Poznajmy się', text: 'Krótka rozmowa, formalności i plan dopasowany do Twojego kalendarza.' },
  { Icon: GraduationCap, title: 'Teoria, która ma sens', text: 'Przepisy tłumaczymy przez sytuacje, które naprawdę spotkasz na drodze.' },
  { Icon: CarFront, title: 'Jazdy krok po kroku', text: 'Od podstaw po trudniejsze trasy — zawsze z konkretnym celem lekcji.' },
  { Icon: Check, title: 'Gotowość do egzaminu', text: 'Powtórka, jazda próbna i plan na dzień egzaminu.' },
]

const labels = {
  track: 'Etapy kursu',
  previous: 'Poprzedni etap',
  next: 'Następny etap',
  item: 'Etap {step}: {title}',
  position: 'Etap {step} z {total}',
}

export default function LearningPath() {
  usePreferences()

  return (
    <section className="section path-section" id="kurs" aria-labelledby="course-title">
      <div className="path-top">
        <div className="section-heading"><h2 id="course-title">{t('Etapy nauki jazdy')}</h2></div>
        <p>{t('Zaczynamy od omówienia formalności i planu nauki. Potem przychodzi czas na teorię, ćwiczenia na placu manewrowym i jazdę po Zielonej Górze.')}</p>
      </div>
      <Carousel items={steps} labels={labels} current="step" renderSlide={({ Icon, title, text }) => (
        <article className="course-slide" key={title}>
          <div className="course-slide-icon" aria-hidden="true"><Icon /></div>
          <div className="course-slide-copy"><h3>{t(title)}</h3><p>{t(text)}</p></div>
        </article>
      )} />
    </section>
  )
}
