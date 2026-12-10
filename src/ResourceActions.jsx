import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Ellipsis, X } from 'lucide-react'
import { t } from './preferences'

export default function ResourceActions({ name, actions, phone, triggerLabel = t('Akcje: ') + name, disabled: triggerDisabled = false }) {
  const [open, setOpen] = useState(false)
  const dialog = useRef(null), trigger = useRef(null), id = useId()
  useEffect(() => {
    if (!phone || !open) return
    const element = dialog.current
    element.showModal()
    return () => { element.close(); trigger.current?.focus() }
  }, [phone, open])

  if (!phone) return <div className="r-actions">{actions.map(({ label, icon: Icon, onClick, disabled, className = '' }) =>
    <button key={label} type="button" className={'p-icon ' + className} title={t(label)} aria-label={t(label) + ': ' + name} disabled={disabled} onClick={onClick}><Icon size={16} aria-hidden="true" /></button>
  )}</div>

  return <>
    <button type="button" ref={trigger} className="p-icon" aria-haspopup="dialog" aria-expanded={open} aria-label={triggerLabel} disabled={triggerDisabled} onClick={() => setOpen(true)}><Ellipsis size={20} aria-hidden="true" /></button>
    {open && createPortal(<dialog className="p-resource-dialog r-action-dialog" ref={dialog} aria-labelledby={id} onCancel={event => { event.preventDefault(); setOpen(false) }}>
      <div className="p-dialog-heading">
        <h2 id={id}>{t('Akcje: ')}{name}</h2>
        <button type="button" className="p-icon" aria-label={t('Zamknij okno')} onClick={() => setOpen(false)}><X size={18} /></button>
      </div>
      <div className="r-action-list">{actions.map(({ label, icon: Icon, onClick, disabled, title, className = '' }) =>
        <button key={label} type="button" className={'p-secondary ' + className} disabled={disabled} title={title} onClick={() => { dialog.current.close(); trigger.current?.focus({ preventScroll: true }); setOpen(false); onClick() }}><Icon size={18} aria-hidden="true" />{t(label)}</button>
      )}</div>
    </dialog>, document.body)}
  </>
}
