import { ArrowRight, ClipboardList, FileCheck, Stethoscope } from 'lucide-react'
import { locale, t, usePreferences } from './preferences'
import PkkGuide from './PkkGuide'
import './course-details.css'

const preparations = [
  {
    Icon: Stethoscope,
    title: 'Badanie lekarskie',
    text: 'Umów badanie u lekarza uprawnionego do badania kierowców. Otrzymane orzeczenie dołączysz do wniosku.',
  },
  {
    Icon: ClipboardList,
    title: 'Zdjęcie i dokumenty',
    text: 'Przygotuj aktualne zdjęcie 35 × 45 mm, dokument tożsamości i wniosek o wydanie prawa jazdy. Sprawdź też, czy urząd wymaga potwierdzenia adresu lub innych załączników.',
  },
  {
    Icon: FileCheck,
    title: 'Numer PKK',
    text: 'Złóż wniosek w wydziale komunikacji właściwym dla miejsca zamieszkania. Otrzymany numer Profilu Kandydata na Kierowcę (PKK) podaj przy zapisie na kurs.',
  },
]

const prices = [
  { title: 'Pełny kurs na prawo jazdy kategorii B', amount: 4000 },
  { title: 'Kurs na prawo jazdy kategorii B', express: true, amount: 4500 },
  { title: 'Jazdy doszkalające', text: 'Dodatkowa godzina jazdy z instruktorem.', amount: 130, hourly: true },
]

export function CourseRequirements() {
  usePreferences()
  return (
    <section className="section course-requirements" id="przed-kursem" aria-labelledby="requirements-title">
      <div className="section-heading">
        <h2 id="requirements-title">{t('Co przygotować przed kursem?')}</h2>
        <p>{t('Jeśli zapisujesz się na pełny kurs prawa jazdy kat. B, zacznij od uzyskania numeru PKK.')}</p>
      </div>
      <ol className="preparation-list">
        {preparations.map(({ Icon, title, text }) => (
          <li key={title}>
            <div className="icon-box"><Icon aria-hidden="true" /></div>
            <h3>{t(title)}</h3>
            <p>{t(text)}</p>
          </li>
        ))}
      </ol>
      <div className="preparation-note">
        <p>{t('Osoby niepełnoletnie powinny sprawdzić wymagany wiek oraz zasady dotyczące zgody rodzica lub opiekuna prawnego.')}</p>
        <PkkGuide />
        <a className="text-link arrow-link" href="https://www.gov.pl/web/gov/uzyskaj-prawo-jazdy">
          {t('Pełna lista dokumentów na Gov.pl')} <ArrowRight size={17} aria-hidden="true" />
        </a>
      </div>
    </section>
  )
}

export function CoursePricing() {
  usePreferences()
  const currency = new Intl.NumberFormat(locale(), { style: 'currency', currency: 'PLN', minimumFractionDigits: 0, useGrouping: 'always' })

  return (
    <section className="section course-pricing" id="cennik" aria-labelledby="pricing-title">
      <div className="section-heading"><h2 id="pricing-title">{t('Cennik')}</h2></div>
      <dl className="course-prices">
        {prices.map(({ title, text, express, amount, hourly }) => {
          const price = currency.format(amount)
          return (
            <div className="course-price" key={title}>
              <dt>
                {t(title)}{express && <> <em className="course-express">EKSPRES</em></>}
                {text && <span>{t(text)}</span>}
              </dt>
              <dd><strong>{hourly ? t('{price} / godz.', { price }) : price}</strong></dd>
            </div>
          )
        })}
      </dl>
      <p className="course-installments">
        <strong>{t('3 raty 0%')}</strong>
        <span>{t('Płatność w ratach jest dostępna dla kursu pełnego i kursu EKSPRES.')}</span>
      </p>
    </section>
  )
}
