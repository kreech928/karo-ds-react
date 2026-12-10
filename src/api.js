import { t } from './preferences'
export class ApiError extends Error {
  constructor(message, status) { super(message); this.status = status }
}
export async function api(path, options = {}) {
  let response
  try {
    response = await fetch('/api' + path, {
      credentials: 'include', ...options,
      headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
      body: options.body ? JSON.stringify(options.body) : undefined,
    })
  } catch { throw new ApiError(t("Nie można połączyć się z serwerem. Sprawdź, czy backend jest uruchomiony."), 0) }
  let data
  try { data = await response.json() } catch { throw new ApiError(t("Niepoprawna odpowiedź. Sprawdź backend na porcie 3000."), response.status) }
  if (!response.ok) throw new ApiError(Array.isArray(data.message) ? data.message.join(' ') : data.message || t("Nie udało się wykonać operacji."), response.status)
  return data
}
