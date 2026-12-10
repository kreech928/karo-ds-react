import { ChevronDown, Languages, Monitor, Moon, Sun } from 'lucide-react'
import { t, setPreference, usePreferences } from './preferences'

export default function PreferencesControls({ list = false }) {
  const { theme, themeChoice, language, languageChoice } = usePreferences()
  const controls = [
    {
      name: 'theme',
      label: t('Motyw'),
      value: themeChoice,
      Icon: themeChoice === 'system' ? Monitor : theme === 'dark' ? Moon : Sun,
      display: themeChoice === 'system' ? 'Auto' : t(theme === 'dark' ? 'Ciemny' : 'Jasny'),
      options: [['system', t('Systemowy')], ['light', t('Jasny')], ['dark', t('Ciemny')]],
    },
    {
      name: 'language',
      label: t('Język'),
      value: languageChoice,
      Icon: Languages,
      display: language.toUpperCase(),
      options: [['system', t('Język systemu')], ['pl', 'Polski', 'pl'], ['en', 'English', 'en']],
    },
  ]

  return <div className={list ? 'preferences-list' : 'preferences-controls'} role="group" aria-label={t('Ustawienia wyglądu i języka')}>
    {controls.map(({ name, label, value, Icon, display, options }) => (
      <label key={name} data-preference={name} className="preference-control">
        {list ? <span>{label}</span> : <span className="preference-display" aria-hidden="true">
          <Icon className="preference-icon" size={17} />
          <span className="preference-value">{display}</span>
          <ChevronDown className="preference-chevron" size={13} />
        </span>}
        <select aria-label={label} value={value} onChange={event => setPreference(name, event.target.value)}>
          {options.map(([option, text, lang]) => <option key={option} value={option} lang={lang}>{text}</option>)}
        </select>
      </label>
    ))}
  </div>
}
