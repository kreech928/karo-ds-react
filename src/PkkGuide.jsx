import { useId, useRef } from 'react'
import { ArrowUpRight, X } from 'lucide-react'
import { t, usePreferences } from './preferences'

const countyOffices = [
  {
    title: 'Wydział Komunikacji w Zielonej Górze',
    municipalities: 'Czerwieńsk, Nowogród Bobrzański, Świdnica, Zabór',
    email: 'prawojazdy@powiat-zielonogorski.pl',
    booking: 'https://powiat-zielonogorski.pl/rezerwacja-zielona-gora/',
    bookingLabel: 'Zarezerwuj wizytę w starostwie w Zielonej Górze',
  },
  {
    title: 'Delegatura w Sulechowie',
    municipalities: 'Babimost, Bojadła, Kargowa, Sulechów, Trzebiechów',
    email: 'prawojazdysulechow@powiat-zielonogorski.pl',
    booking: 'https://powiat-zielonogorski.pl/rezerwacja-sulechow/',
    bookingLabel: 'Zarezerwuj wizytę w Sulechowie',
  },
]

export default function PkkGuide() {
  usePreferences()
  const dialog = useRef(null)
  const trigger = useRef(null)
  const id = useId()

  function openGuide() {
    dialog.current.showModal()
    dialog.current.scrollTop = 0
  }

  return <>
    <button className="button button-outline" type="button" ref={trigger} aria-haspopup="dialog" aria-controls={id} onClick={openGuide}>
      {t('Jak uzyskać numer PKK?')}
    </button>
    <dialog className="pkk-guide" id={id} ref={dialog} aria-labelledby={id + '-title'} onClose={() => trigger.current.focus()}>
      <header className="pkk-guide-heading">
        <h2 id={id + '-title'}>{t('Jak uzyskać numer PKK?')}</h2>
        <button type="button" className="pkk-close" aria-label={t('Zamknij instrukcję PKK')} onClick={() => dialog.current.close()}><X size={20} aria-hidden="true" /></button>
      </header>
      <div className="pkk-guide-body">
        <p>{t('PKK to Profil Kandydata na Kierowcę. Numer otrzymasz w urzędzie właściwym dla miejsca zamieszkania i podasz go przy zapisie na kurs kat. B.')}</p>
        <section>
          <h3>{t('Co zabrać do urzędu?')}</h3>
          <ul className="pkk-documents">
            <li>{t('Wypełniony wniosek o wydanie prawa jazdy z podpisanymi oświadczeniami.')}</li>
            <li>{t('Orzeczenie lekarskie od lekarza uprawnionego do badania kierowców.')}</li>
            <li>{t('Kolorowe zdjęcie 35 × 45 mm na jasnym tle, zrobione w ciągu ostatnich 6 miesięcy.')}</li>
            <li>{t('Dokument tożsamości i potwierdzenie adresu zameldowania, jeśli urząd go potrzebuje.')}</li>
            <li>{t('Jeśli nie masz 18 lat, przygotuj pisemną zgodę rodzica lub opiekuna prawnego. Jeśli masz już prawo jazdy, zabierz jego kopię.')}</li>
            <li>{t('Jeśli urząd skierował Cię na badanie psychologiczne, dołącz także orzeczenie z tego badania.')}</li>
          </ul>
          <a className="text-link arrow-link" href="https://www.gov.pl/web/gov/uzyskaj-prawo-jazdy">{t('Wniosek i pełna lista dokumentów na Gov.pl')} <ArrowUpRight size={16} aria-hidden="true" /></a>
        </section>
        <section>
          <h3>{t('Gdzie złożyć wniosek?')}</h3>
          <div className="pkk-office pkk-city">
            <h4>{t('Mieszkasz w mieście Zielona Góra')}</h4>
            <p>{t('Biuro Rejestracji Pojazdów i Praw Jazdy Urzędu Miasta Zielona Góra. W systemie wybierz „Prawo jazdy PKK i PKZ – OBYWATELE POLSCY” albo „Prawo jazdy – OBCOKRAJOWCY”, zależnie od sytuacji.')}</p>
            <a className="text-link arrow-link" href="https://rezerwacja.zielona-gora.pl/">{t('Zarezerwuj wizytę w Urzędzie Miasta')} <ArrowUpRight size={16} aria-hidden="true" /></a>
          </div>
          <h4 className="pkk-county-title">{t('Mieszkasz w gminie powiatu zielonogórskiego')}</h4>
          <div className="pkk-county-offices">
            {countyOffices.map(({ title, municipalities, email, booking, bookingLabel }) => (
              <div className="pkk-office" key={email}>
                <h5>{t(title)}</h5>
                <p>{municipalities}</p>
                <a className="pkk-email" href={'mailto:' + email}>{email}</a>
                <a className="text-link arrow-link" href={booking}>{t(bookingLabel)} <ArrowUpRight size={16} aria-hidden="true" /></a>
              </div>
            ))}
          </div>
          <p>{t('Godziny przyjęć według procedury powiatowej: pon. 7:45–15:15, wt.–czw. 7:45–14:30, pt. 7:45–14:00. Dostępne terminy sprawdzisz w systemie rezerwacji.')}</p>
          <a className="text-link arrow-link" href="https://bip.powiat-zielonogorski.pl/procedury/79/13/Pierwsze_prawo_jazdy_-_PKK/">{t('Procedura i formularz w BIP powiatu')} <ArrowUpRight size={16} aria-hidden="true" /></a>
        </section>
        <section className="pkk-summary">
          <h3>{t('Czas oczekiwania i opłaty')}</h3>
          <p>{t('PKK jest bezpłatny. Przy kompletnym wniosku urząd zwykle nadaje numer od razu lub w ciągu 2 dni, jeśli musi sprawdzić dane. Za wydanie dokumentu prawa jazdy zapłacisz 100 zł po zdanym egzaminie.')}</p>
        </section>
      </div>
    </dialog>
  </>
}
