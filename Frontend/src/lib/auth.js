const STORAGE_KEY = 'campus-connect-session'

export function getSession() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    if (!value || typeof value !== 'object') return null
    return value
  } catch { return null }
}

export function saveSession(session) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
  window.dispatchEvent(new Event('campus-session-updated'))
}

export function clearSession() {
  localStorage.removeItem(STORAGE_KEY)
  window.dispatchEvent(new Event('campus-session-updated'))
}

export function getAccessToken() { return getSession()?.accessToken || null }
export function getRefreshToken() { return getSession()?.refreshToken || null }

export function updateTokens(tokens) {
  const current = getSession()
  if (!current) return
  const accessToken = tokens?.accessToken || tokens?.token
  if (!accessToken) throw new Error('The session refresh response did not include an access token.')
  saveSession({ ...current, accessToken, refreshToken: tokens.refreshToken || current.refreshToken })
}
