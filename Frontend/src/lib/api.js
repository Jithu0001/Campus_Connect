import axios from 'axios'
import { clearSession, getAccessToken, getRefreshToken, updateTokens } from './auth.js'

const baseURL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api'
export const api = axios.create({ baseURL, timeout: 25000 })
let refreshPromise = null

api.interceptors.request.use((config) => {
  const token = getAccessToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use((response) => response, async (error) => {
  const original = error.config
  const requestUrl = String(original?.url || '')
  const isAuthRequest = ['/login-student', '/login-hod', '/login-admin', '/refresh-token', '/logout'].some((path) => requestUrl.includes(path))
  if (error.response?.status === 401 && original && !original._retry && !isAuthRequest && getRefreshToken()) {
    original._retry = true
    try {
      if (!refreshPromise) {
        refreshPromise = axios.post(`${baseURL}/refresh-token`, { refreshToken: getRefreshToken() }, { timeout: 15000 })
          .then(({ data }) => { updateTokens(data); return data })
          .finally(() => { refreshPromise = null })
      }
      const tokens = await refreshPromise
      original.headers = original.headers || {}
      original.headers.Authorization = `Bearer ${tokens.accessToken || tokens.token}`
      return api(original)
    } catch (refreshError) {
      clearSession()
      window.dispatchEvent(new Event('campus-session-expired'))
      return Promise.reject(refreshError)
    }
  }
  return Promise.reject(error)
})

export const messageFromError = (error) => error?.response?.data?.message || error?.response?.data?.error || error?.message || 'Something went wrong. Please try again.'
