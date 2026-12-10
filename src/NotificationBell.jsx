import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Bell, CheckCheck, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { api } from './api'
import { locale, t, usePreferences } from './preferences'
import './notifications.css'

export default function NotificationBell({ userId, revision, onNavigate, menuRow = false }) {
  usePreferences()
  const [open, setOpen] = useState(false), [data, setData] = useState({ items: [], unread: 0, pages: 1 })
  const [page, setPage] = useState(1), [reload, setReload] = useState(0), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const [position, setPosition] = useState({ top: 100, right: 16 })
  const button = useRef(null), panel = useRef(null), id = useId()
  useEffect(() => {
    if (!userId) return
    let live = true, pending = false
    async function refresh() {
      if (pending || document.visibilityState === 'hidden') return
      pending = true
      try {
        const result = await api(`/notifications?page=${page}`)
        if (live) { setData({ items: Array.isArray(result.items) ? result.items : [], unread: result.unread || 0, pages: result.pages || 1 }); setError('') }
      } catch (error) { if (live) setError(error.message) }
      finally { pending = false }
    }
    refresh()
    const interval = setInterval(refresh, 30000)
    const visible = () => { if (document.visibilityState === 'visible') refresh() }
    document.addEventListener('visibilitychange', visible)
    return () => { live = false; clearInterval(interval); document.removeEventListener('visibilitychange', visible) }
  }, [userId, page, revision, reload])
  useEffect(() => {
    if (!open) return
    panel.current?.querySelector('button')?.focus()
    const outside = event => { if (!panel.current?.contains(event.target) && !button.current?.contains(event.target)) setOpen(false) }
    const escape = event => { if (event.key === 'Escape') { setOpen(false); button.current?.focus() } }
    const resized = () => setOpen(false)
    document.addEventListener('pointerdown', outside); document.addEventListener('keydown', escape); window.addEventListener('resize', resized)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); window.removeEventListener('resize', resized) }
  }, [open])
  function toggle() {
    if (!menuRow) {
      const rect = button.current.getBoundingClientRect()
      setPosition({ top: Math.min(rect.bottom + 8, window.innerHeight - 220), right: Math.max(12, window.innerWidth - rect.right) })
    }
    setOpen(!open)
    if (!open) { setPage(1); setReload(value => value + 1) }
  }
  async function read(item) {
    if (busy) return
    setBusy(true)
    try {
      if (!item.readAt) await api(`/notifications/${item.id}/read`, { method: 'POST' })
      setReload(value => value + 1); setOpen(false); button.current?.focus()
      onNavigate(item.destination === 'history' ? 'history' : 'calendar')
    } catch (error) { setError(error.message) }
    finally { setBusy(false) }
  }
  async function readAll() {
    setBusy(true)
    try { await api('/notifications/read-all', { method: 'POST' }); setReload(value => value + 1) }
    catch (error) { setError(error.message) }
    finally { setBusy(false) }
  }
  if (!userId) return null
  return <><button ref={button} type="button" className={menuRow ? 'n-menu-row' : 'p-icon n-bell'} aria-label={t('Powiadomienia')} title={t('Powiadomienia')} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? id : undefined} onClick={toggle}>
    <Bell size={menuRow ? 18 : 19} />{menuRow && t('Powiadomienia')}
    {data.unread > 0 && <span className="n-count" aria-label={t('Nieprzeczytane powiadomienia')}>{data.unread > 99 ? '99+' : data.unread}</span>}
  </button>
    {open && createPortal(<section ref={panel} id={id} role="dialog" aria-label={t('Powiadomienia')} className={menuRow ? 'n-panel n-fullscreen' : 'n-panel'} style={menuRow ? undefined : position}>
      <div className="n-heading"><h2>{t('Powiadomienia')}</h2><button className="p-icon" aria-label={t('Zamknij powiadomienia')} onClick={() => { setOpen(false); button.current?.focus() }}><X size={18} /></button></div>
      <button className="p-link n-read-all" disabled={busy || !data.unread} onClick={readAll}><CheckCheck size={16} />{t('Oznacz wszystkie jako przeczytane')}</button>
      {error && <div className="p-alert error" role="alert">{t(error)}</div>}
      <div className="n-list">{!data.items.length && <p className="n-empty">{t('Brak powiadomień')}</p>}{data.items.map(item => <button key={item.id} className="n-item" data-unread={!item.readAt} disabled={busy} onClick={() => read(item)}>
        <strong>{t(item.title)}</strong><span>{item.message}</span><small>{new Intl.DateTimeFormat(locale(), { timeZone: 'Europe/Warsaw', dateStyle: 'short', timeStyle: 'short' }).format(new Date(item.createdAt))}{item.actionRequired && <> · {t(item.resolvedAt ? 'Sprawa rozpatrzona' : 'Wymaga działania')}</>}</small>
      </button>)}</div>
      {data.pages > 1 && <div className="n-pages"><button className="p-icon" disabled={busy || page <= 1} aria-label={t('Poprzednia strona')} onClick={() => setPage(value => value - 1)}><ChevronLeft size={17} /></button><span>{page} / {data.pages}</span><button className="p-icon" disabled={busy || page >= data.pages} aria-label={t('Następna strona')} onClick={() => setPage(value => value + 1)}><ChevronRight size={17} /></button></div>}
    </section>, document.body)}
  </>
}
