import { CarFront, Check, GraduationCap, UserRound } from 'lucide-react'
import { t, usePreferences } from './preferences'
import './course-steps.css'

const steps = [
  { Icon: UserRound, title: 'Poznajmy się', text: 'Krótka rozmowa, formalności i plan dopasowany do Twojego kalendarza.' },
  { Icon: GraduationCap, title: 'Teoria, która ma sens', text: 'Przepisy tłumaczymy przez sytuacje, które naprawdę spotkasz na drodze.' },
  { Icon: CarFront, title: 'Jazdy krok po kroku', text: 'Od podstaw po trudniejsze trasy — zawsze z konkretnym celem lekcji.' },
  { Icon: Check, title: 'Gotowość do egzaminu', text: 'Powtórka, jazda próbna i plan na dzień egzaminu.' },
]

export default function LearningPath() {
  usePreferences()

  return (
    <section className="section path-section" id="kurs" aria-labelledby="course-title">
      <div className="path-top">
        <div className="section-heading"><h2 id="course-title">{t('Etapy nauki jazdy')}</h2></div>
        <p>{t('Zaczynamy od omówienia formalności i planu nauki. Potem przychodzi czas na teorię, ćwiczenia na placu manewrowym i jazdę po Zielonej Górze.')}</p>
      </div>
      <ol className="course-steps" role="list">
        {steps.map(({ Icon, title, text }, index) => (
          <li className={index === 2 ? 'course-step featured' : 'course-step'} key={title}>
            <span className="course-step-number" aria-hidden="true">0{index + 1}</span>
            <div className="course-step-icon" aria-hidden="true"><Icon size={22} /></div>
            <h3>{t(title)}</h3>
            <p>{t(text)}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}
