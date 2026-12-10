import { useState } from 'react'
import { ArrowLeft, CarFront, GraduationCap, KeyRound, Mail } from 'lucide-react'
import { t } from './preferences'
import './account-forms.css'

const trainingOptions = [
  { value: 'FULL', label: 'Pełny kurs kat. B', Icon: GraduationCap },
  { value: 'SUPPLEMENTARY', label: 'Jazdy doszkalające', Icon: CarFront },
]

const headings = { register: 'Załóż konto', recovery: 'Odzyskaj hasło', reset: 'Ustaw nowe hasło' }

function PasswordFields({ reset, inputRef }) {
  return <>
    <label>{t(reset ? 'Nowe hasło' : 'Hasło')}
      <input ref={inputRef} name="password" type="password" autoComplete="new-password" minLength={12} maxLength={200} required />
      <small>{t('Co najmniej 12 znaków.')}</small>
    </label>
    <label>{t('Powtórz hasło')}
      <input name="passwordConfirmation" type="password" autoComplete="new-password" minLength={12} maxLength={200} required />
    </label>
  </>
}

export default function AccountForms({ mode, inputRef, onNavigate }) {
  const [courseType, setCourseType] = useState('')
  const [error, setError] = useState('')
  const [checked, setChecked] = useState(false)
  const registering = mode === 'register'
  const resetting = mode === 'reset'
  const hasPassword = registering || resetting
  const Icon = registering ? GraduationCap : resetting ? KeyRound : Mail

  function checkForm(event) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    if (registering && fields.get('name').trim().length < 2) {
      setError('Podaj imię i nazwisko.')
      form.elements.name.focus()
      return
    }
    if (hasPassword && fields.get('password') !== fields.get('passwordConfirmation')) {
      setError('Hasła muszą być takie same.')
      form.elements.passwordConfirmation.focus()
      return
    }
    setError('')
    setChecked(true)
    for (const field of form.querySelectorAll('input[type=password]')) field.value = ''
  }

  return <>
    <div className="p-login-symbol"><Icon aria-hidden="true" /></div>
    <h2 id="login-title">{t(headings[mode])}</h2>
    {mode === 'recovery' && <p>{t('Podaj adres e-mail powiązany z kontem, aby otrzymać link do ustawienia nowego hasła.')}</p>}
    <p className="p-account-preview">{t('Podgląd formularza. Rejestracja i odzyskiwanie hasła będą dostępne po podłączeniu e-maili. Dane z podglądu nie są wysyłane do serwera.')}</p>
    <form className="p-form" onSubmit={checkForm} onInput={() => { setError(''); setChecked(false) }}>
      {registering && <>
        <fieldset className="p-training-choice">
          <legend>{t('Rodzaj szkolenia')}</legend>
          <div className="p-account-fields">
            {trainingOptions.map(({ value, label, Icon }, index) => <label key={value}>
              <input ref={index === 0 ? inputRef : undefined} type="radio" name="courseType" value={value}
                checked={courseType === value} onChange={() => setCourseType(value)} required />
              <span><Icon size={20} aria-hidden="true" />{t(label)}</span>
            </label>)}
          </div>
        </fieldset>
        <label>{t('Imię i nazwisko')}
          <input name="name" autoComplete="name" minLength={2} maxLength={100} required />
        </label>
      </>}
      {!resetting && <div className={registering ? 'p-account-fields' : undefined}>
        <label>{t('E-mail')}
          <input ref={registering ? undefined : inputRef} name="email" type="email" autoComplete="email" maxLength={254} required />
        </label>
        {registering && <label>{t('Numer telefonu')}
          <input name="phone" type="tel" autoComplete="tel" maxLength={25} pattern={String.raw`[+0-9 \(\)\-]{7,25}`} required />
        </label>}
      </div>}
      {registering && <div className="p-account-fields">
        <label>PESEL
          <input name="pesel" inputMode="numeric" autoComplete="off" maxLength={11} pattern="[0-9]{11}" required />
        </label>
        {courseType === 'FULL' && <label>{t('Numer PKK (opcjonalny)')}
          <input name="pkk" inputMode="numeric" autoComplete="off" maxLength={20} pattern="[0-9]{20}" />
        </label>}
      </div>}
      {hasPassword && <div className={registering ? 'p-account-fields' : 'p-account-password-fields'}>
        <PasswordFields reset={resetting} inputRef={resetting ? inputRef : undefined} />
      </div>}
      {error && <div className="p-alert error" role="alert">{t(error)}</div>}
      {checked && <p className="p-form-help" role="status">{t('Formularz jest poprawny. Dane nie zostały wysłane.')}</p>}
      <button className="p-primary" type="submit">{t('Sprawdź formularz')}</button>
      {mode === 'recovery' && checked && <button className="p-secondary" type="button" onClick={() => onNavigate('reset')}>{t('Zobacz ekran ustawiania hasła')}</button>}
      <button className="p-link" type="button" onClick={() => onNavigate('login')}><ArrowLeft size={16} aria-hidden="true" />{t('Wróć do logowania')}</button>
    </form>
  </>
}
