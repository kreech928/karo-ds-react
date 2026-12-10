import { t, usePreferences } from './preferences'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CarFront, Info, Pencil, Plus, Power, Trash2, X } from 'lucide-react'
import { api } from './api'
import ResourceTable from './ResourceTable'
import ResourceActions from './ResourceActions'
import usePhoneLayout from './usePhoneLayout'
import { dateLabel, dayKey } from './slots'

const fields = [
  ['givenNames', 'Imię lub imiona', 'text', 100],
  ['familyNames', 'Nazwisko lub nazwiska', 'text', 100],
  ['birthDate', 'Data urodzenia', 'date'],
  ['phone', 'Numer telefonu', 'tel', 25],
  ['email', 'E-mail', 'email', 254],
  ['instructorNumber', 'Numer instruktora', 'text', 60],
  ['licenseValidUntil', 'Data ważności legitymacji', 'date'],
]
const fieldGroups = [
  { title: 'Dane osobowe', names: ['givenNames', 'familyNames', 'birthDate'] },
  { title: 'Dane kontaktowe', names: ['phone', 'email'] },
  { title: 'Szczegóły instruktora', names: ['instructorNumber', 'licenseValidUntil'] },
]

export function InstructorDialog({ profile, busy, mutate, onClose, roles = [], canManageAccounts = false, canManageRoles = false }) {
  usePreferences()

  const dialog = useRef(null)
  const [error, setError] = useState('')
  const editing = !!profile?.id
  const instructorRoles = roles.filter(role => role.name !== 'Kursant')
  useEffect(() => {
    const element = dialog.current, previous = document.activeElement
    element.showModal()
    return () => { element.close(); previous?.focus() }
  }, [])
  async function submit(e) {
    e.preventDefault(); setError('')
    const form = new FormData(e.currentTarget)
    const body = Object.fromEntries(form)
    if (canManageAccounts) body.accountActive = form.has('accountActive')
    if (canManageRoles && instructorRoles.length) body.roleIds = form.getAll('roleIds')
    else delete body.roleIds
    const ok = await mutate('/instructor-profiles' + (editing ? '/' + profile.id : ''), body,
      editing ? t("Dane instruktora zostały zapisane.") : t("Profil instruktora został dodany. Konto oczekuje na wdrożenie zaproszeń e-mail."),
      editing ? 'PATCH' : 'POST', setError)
    if (ok) onClose()
    else setError(current => current || t("Nie udało się zapisać danych. Sprawdź formularz."))
  }
  return createPortal(<dialog ref={dialog} className="p-resource-dialog p-instructor-dialog" aria-labelledby="instructor-dialog-title" onCancel={e => { e.preventDefault(); if (!busy) onClose() }}>
    <div className="p-dialog-heading"><div><span className="p-kicker">{t("ZASOBY SZKOŁY")}</span><h2 id="instructor-dialog-title">{editing ? t("Edytuj instruktora") : t("Dodaj instruktora")}</h2></div><button className="p-icon" type="button" aria-label={t("Zamknij okno instruktora")} disabled={busy} onClick={onClose}><X size={18} /></button></div>
    <form className="p-form" onSubmit={submit}>
      {fieldGroups.map(group => <fieldset className="p-instructor-section" key={group.title}><legend>{t(group.title)}</legend><div className="p-instructor-fields">{fields.filter(([name]) => group.names.includes(name)).map(([name, label, type, maxLength]) => <label key={name}>{t(label)}<input name={name} type={type} maxLength={maxLength} defaultValue={profile?.[name] || ''} required autoFocus={name === 'givenNames'} autoComplete="off" {...(name === 'birthDate' ? { min: '1940-01-01', max: dayKey() } : {})} /></label>)}</div></fieldset>)}
      <fieldset className="p-instructor-account"><legend>{t("Konto użytkownika")}</legend><p className="p-form-help">{t("Profil jest powiązany z kontem logowania. Rola „Instruktor” jest przypisywana obowiązkowo.")}</p>
        {canManageAccounts && <label className="p-checkbox"><input type="checkbox" name="accountActive" defaultChecked={profile?.accountActive ?? true} />{t("Konto aktywne")}</label>}
        {canManageRoles && instructorRoles.length > 0 && <div className="p-role-options">{instructorRoles.map(role => <label className="p-checkbox" key={role.id}><input type="checkbox" name="roleIds" value={role.id} defaultChecked={role.name === 'Instruktor' || profile?.roleIds?.includes(role.id)} disabled={role.name === 'Instruktor'} />{role.name}{role.requiresMfa ? t(" (wymaga MFA)") : ''}</label>)}</div>}
      </fieldset>
      {!editing && <p className="p-form-help">{t("Tworzysz profil i konto w roli instruktora. Zaproszenia e-mail i ustawianie hasła nie są jeszcze dostępne.")}</p>}
      {editing && <p className="p-form-help">{t("Zmiana adresu e-mail unieważnia sesje i wymaga ponownego potwierdzenia adresu. Obsługa zaproszeń jest w przygotowaniu.")}</p>}
      {error && <div className="p-alert error" role="alert">{t(error)}</div>}
      <div className="p-resource-actions"><button className="p-secondary" type="button" disabled={busy} onClick={onClose}>{t("Anuluj")}</button><button className="p-primary" disabled={busy}>{busy ? t("Zapisywanie…") : t("Zapisz instruktora")}</button></div>
    </form>
  </dialog>, document.body)
}

export function InstructorVehiclesDialog({ profile, vehicles, busy, mutate, onClose }) {
  usePreferences()

  const dialog = useRef(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const element = dialog.current, previous = document.activeElement
    element.showModal()
    return () => { element.close(); previous?.focus() }
  }, [])
  async function submit(e) {
    e.preventDefault(); setError('')
    const vehicleIds = new FormData(e.currentTarget).getAll('vehicleIds')
    const ok = await mutate('/instructor-profiles/' + profile.id + '/vehicles', { vehicleIds }, t("Przypisania pojazdów zostały zapisane."), 'POST', setError)
    if (ok) onClose()
    else setError(current => current || t("Nie udało się zapisać przypisań."))
  }
  return createPortal(<dialog ref={dialog} className="p-resource-dialog" aria-labelledby="instructor-vehicles-title" onCancel={e => { e.preventDefault(); if (!busy) onClose() }}>
    <div className="p-dialog-heading"><div><span className="p-kicker">{profile.user.name}</span><h2 id="instructor-vehicles-title">{t("Przypisz pojazdy")}</h2></div><button className="p-icon" aria-label={t("Zamknij przypisania")} disabled={busy} onClick={onClose}><X size={18} /></button></div>
    <form className="p-form" onSubmit={submit}>
      <div className="p-role-options">{vehicles.map(v => <label className="p-checkbox" key={v.id}><input type="checkbox" name="vehicleIds" value={v.id} defaultChecked={(profile.vehicles || []).some(a => a.vehicleId === v.id)} />{v.name} · {v.plate}</label>)}</div>
      <p className="p-form-help">{vehicles.length ? t("Możesz zaznaczyć kilka pojazdów lub odznaczyć wszystkie. Przy rezerwacji system dobierze wolny samochód. Istniejące jazdy zachowają przypisany pojazd.") : t("Najpierw dodaj pojazd do zasobów szkoły.")}</p>
      {error && <div className="p-alert error" role="alert">{t(error)}</div>}
      <div className="p-resource-actions"><button className="p-secondary" type="button" disabled={busy} onClick={onClose}>{t("Anuluj")}</button><button className="p-primary" disabled={busy}>{busy ? t("Zapisywanie…") : t("Zapisz przypisania")}</button></div>
    </form>
  </dialog>, document.body)
}

export function InstructorInfoDialog({ profile, onClose }) {
  usePreferences()

  const dialog = useRef(null)
  const [detail, setDetail] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const element = dialog.current, previous = document.activeElement
    let current = true
    element.showModal()
    api('/instructor-profiles/' + profile.id).then(data => { if (current) setDetail(data) }).catch(e => { if (current) setError(e.message) })
    return () => { current = false; element.close(); previous?.focus() }
  }, [profile.id])
  return createPortal(<dialog ref={dialog} className="p-resource-dialog p-instructor-dialog" aria-labelledby="instructor-info-title" onCancel={e => { e.preventDefault(); onClose() }}>
    <div className="p-dialog-heading"><div><span className="p-kicker">{t("INFORMACJE O INSTRUKTORZE")}</span><h2 id="instructor-info-title">{profile.user.name}</h2></div><button className="p-icon" type="button" aria-label={t("Zamknij informacje o instruktorze")} onClick={onClose}><X size={18} /></button></div>
    {error && <div className="p-alert error" role="alert">{t(error)}</div>}
    {!detail && !error && <p className="p-form-help" role="status">{t("Wczytywanie szczegółów…")}</p>}
    {detail && <dl className="p-instructor-info">{fields.map(([name, label, type]) => <div key={name}><dt>{t(label)}</dt><dd>{detail[name] ? type === 'date' ? dateLabel(detail[name]) : detail[name] : t("Nie ustawiono")}</dd></div>)}
      <div><dt>{t("Status konta")}</dt><dd>{detail.accountActive ? t("Aktywne") : t("Nieaktywne")}</dd></div>
      <div><dt>{t("Potwierdzenie e-maila")}</dt><dd>{profile.user.verifiedAt ? t("Potwierdzony") : t("Oczekuje na potwierdzenie")}</dd></div>
      <div><dt>{t("Role")}</dt><dd>{(profile.user.roles || []).map(r => r.role.name).join(', ') || t("Nie przypisano")}</dd></div>
      <div><dt>{t("Przypisane pojazdy")}</dt><dd>{profile.vehicles?.length ? profile.vehicles.map(v => v.vehicle.name + ' · ' + v.vehicle.plate).join(', ') : t("Brak przypisań")}</dd></div>
    </dl>}
    <div className="p-resource-actions"><button className="p-secondary" type="button" onClick={onClose}>{t("Zamknij")}</button></div>
  </dialog>, document.body)
}

export default function InstructorManager({ busy, mutate, refreshKey, permissions = [], currentUserId, vehicles = [] }) {
  usePreferences()

  const phone = usePhoneLayout()
  const [profiles, setProfiles] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [editor, setEditor] = useState(null)
  const [assigning, setAssigning] = useState(null)
  const [viewing, setViewing] = useState(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [roles, setRoles] = useState([])
  const canManageAccounts = permissions.includes('users.manage')
  const canManageRoles = canManageAccounts && permissions.includes('roles.manage')
  useEffect(() => {
    let current = true
    setLoading(true)
    api('/instructor-profiles').then(items => { if (current) { setProfiles(items); setError('') } }).catch(e => { if (current) setError(e.message) }).finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [refreshKey])
  useEffect(() => {
    let current = true
    if (canManageRoles) api('/roles').then(items => { if (current) setRoles(items) }).catch(e => { if (current) setError(e.message) })
    return () => { current = false }
  }, [canManageRoles])
  function toggleAccount(profile) {
    const reason = window.prompt((profile.user.active ? t("Podaj powód dezaktywacji konta instruktora:") : t("Podaj powód aktywacji konta instruktora:")) + "\n" + t("Możesz zostawić pole puste."))
    if (reason !== null) mutate('/instructor-profiles/' + profile.id + '/account', { active: !profile.user.active, reason: reason.trim() || undefined }, profile.user.active ? t("Konto instruktora zostało dezaktywowane.") : t("Konto instruktora zostało aktywowane."))
  }
  async function edit(id) {
    setLoadingDetail(true); setError('')
    try { setEditor(await api('/instructor-profiles/' + id)) } catch (e) { setError(e.message) } finally { setLoadingDetail(false) }
  }
  function remove(profile) {
    if (window.confirm(t("Zarchiwizować profil ") + profile.user.name + '? Konto zostanie zablokowane. Historia jazd pozostanie zachowana.')) {
      mutate('/instructor-profiles/' + profile.id, null, t("Instruktor został zarchiwizowany."), 'DELETE')
    }
  }
  const disabled = busy || loading || loadingDetail
  return <section className="p-card p-instructors-card">
    <div className="p-section-title"><h2>{t("Instruktorzy")}</h2><button className="p-icon" type="button" title={t("Dodaj instruktora jako użytkownika")} aria-label={t("Dodaj instruktora")} disabled={disabled || !canManageAccounts} onClick={() => setEditor({})}><Plus size={18} /></button></div>
    {error && <div className="p-alert error" role="alert">{t(error)}</div>}
    {loadingDetail && <p className="p-form-help" role="status">{t("Wczytywanie danych instruktora…")}</p>}
    <ResourceTable title="Instruktorzy" columns={['Imię i nazwisko', 'E-mail', 'Telefon', 'Konto użytkownika', 'Akcje']} count={profiles.length} loading={loading} emptyText="Brak instruktorów. Dodaj profil przyciskiem „+”.">
      {profiles.map(profile => {
        const { user } = profile
        const name = profile.givenNames && profile.familyNames ? profile.givenNames + ' ' + profile.familyNames : user.name
        const email = <a href={'mailto:' + user.email}>{user.email}</a>
        const contact = profile.phone ? <a href={'tel:' + profile.phone.replace(/[^+0-9]/g, '')}>{profile.phone}</a> : <span className="p-table-muted">{t('Brak numeru telefonu')}</span>
        const status = <span className={'p-badge ' + (user.active ? 'approved' : 'pending')}>{t(user.active ? 'Konto aktywne' : 'Konto nieaktywne')}</span>
        const actions = [
          { label: 'Informacje o instruktorze', icon: Info, disabled, onClick: () => setViewing(profile) },
          { label: 'Przypisz pojazdy', icon: CarFront, disabled, onClick: () => setAssigning(profile) },
          { label: 'Edytuj instruktora', icon: Pencil, disabled, onClick: () => edit(profile.id) },
          { label: user.active ? 'Dezaktywuj konto' : 'Aktywuj konto', icon: Power, disabled: disabled || !canManageAccounts || profile.userId === currentUserId, onClick: () => toggleAccount(profile) },
          { label: 'Usuń instruktora', icon: Trash2, className: 'p-danger', disabled: disabled || !canManageAccounts, onClick: () => remove(profile) },
        ]
        return <tr key={profile.id}>
          <th scope="row">
            {name}
            {phone && <div className="r-summary">{email}{contact}<div>{status}</div></div>}
          </th>
          {!phone && <><td className="r-contact">{email}</td><td className="r-contact">{contact}</td><td className="r-account">{status}</td></>}
          <td><ResourceActions name={user.name} actions={actions} phone={phone} /></td>
        </tr>
      })}
    </ResourceTable>
    {editor && <InstructorDialog profile={editor} roles={roles} canManageAccounts={canManageAccounts} canManageRoles={canManageRoles} busy={busy} mutate={mutate} onClose={() => setEditor(null)} />}
    {assigning && <InstructorVehiclesDialog profile={assigning} vehicles={vehicles} busy={busy} mutate={mutate} onClose={() => setAssigning(null)} />}
    {viewing && <InstructorInfoDialog profile={viewing} onClose={() => setViewing(null)} />}
  </section>
}
