import { t, usePreferences } from './preferences'
import './resources.css'
import usePhoneLayout from './usePhoneLayout'

export default function ResourceTable({ title, columns, count, loading = false, emptyText, children }) {
  usePreferences()
  const phone = usePhoneLayout()
  const visibleColumns = phone ? [columns[0], columns.at(-1)] : columns
  return <div className="r-table-scroll" role="region" aria-label={t(title)} tabIndex={0} aria-busy={loading}>
    <table className="r-table"><caption className="p-visually-hidden">{t(title)}</caption>
      <thead><tr>{visibleColumns.map(column => <th key={column} scope="col">{t(column)}</th>)}</tr></thead>
      <tbody>{count ? children : <tr><td className="r-empty" colSpan={visibleColumns.length}><span role="status">{t(loading ? 'Wczytywanie…' : emptyText)}</span></td></tr>}</tbody>
    </table>
  </div>
}
