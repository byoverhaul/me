/**
 * Behaviour shared by every signed-in admin page: the navigation, the
 * session check, and sign-out. A page marks its own content with
 * `data-admin-content`; the shell reveals it once the owner is verified.
 */
import {
  ADMIN_FETCH_TIMEOUT_MS,
  ADMIN_ROUTES,
  ADMIN_SESSION_TIMEOUT_MS,
  CMS_ENDPOINTS,
  HTTP_STATUS,
  STORAGE_KEYS,
} from '../lib/constants'
import { mountColorModeSwitch } from './color-mode-switch'

const signInUrl = ADMIN_ROUTES.login
const ownerKey = STORAGE_KEYS.adminOwner

/**
 * The last verified login in this tab, so the rail is complete as soon as a
 * page opens. Only a label: the session check still guards the content.
 */
function rememberedOwner() {
  try {
    return sessionStorage.getItem(ownerKey) ?? ''
  } catch {
    return ''
  }
}

function rememberOwner(login: string) {
  try {
    if (login) sessionStorage.setItem(ownerKey, login)
    else sessionStorage.removeItem(ownerKey)
  } catch {
    // Storage is blocked; the name appears after the session check instead.
  }
}

export function byId<T extends HTMLElement = HTMLElement>(id: string) {
  const element = document.getElementById(id)
  if (!element) throw new Error(`Missing #${id}`)
  return element as T
}

function mountNavigation() {
  const ownerLogin = byId('owner-login')
  const ownerAvatar = byId('owner-avatar')
  const profile = byId<HTMLDetailsElement>('admin-profile')
  const profileTrigger = profile.querySelector('summary')!

  document.addEventListener('click', (event) => {
    if (profile.open && !profile.contains(event.target as Node)) {
      profile.open = false
    }
  })
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && profile.open) {
      event.preventDefault()
      profile.open = false
      profileTrigger.focus()
    }
  })

  function setOwner(login: string) {
    profile.toggleAttribute('data-owner', Boolean(login))
    ownerLogin.textContent = login ? `@${login}` : ''
    ownerAvatar.textContent = login ? login.slice(0, 2).toUpperCase() : ''
    if (!login) profile.open = false
  }
  setOwner(rememberedOwner())

  return {
    setOwner(login: string) {
      rememberOwner(login)
      setOwner(login)
    },
    restoreProfileFocus() {
      if (profile.open && document.activeElement === document.body) {
        profileTrigger.focus()
      }
    },
  }
}

export interface AdminShellOptions {
  /** Runs each time the owner's session is verified. */
  onReady?: (login: string) => void | Promise<void>
}

export function mountAdminShell({ onReady }: AdminShellOptions = {}) {
  const navigation = mountNavigation()
  mountColorModeSwitch()
  const checking = byId('checking-session')
  const unavailable = byId('session-unavailable')
  const retry = byId<HTMLButtonElement>('retry-session')
  const content = document.querySelector<HTMLElement>('[data-admin-content]')
  const signOut = byId<HTMLFormElement>('sign-out')
  const signOutError = byId('sign-out-error')
  const signOutButton = signOut.querySelector('button')!
  const signOutLabel = byId('sign-out-label')

  function show(panel: HTMLElement | null) {
    checking.hidden = panel !== checking
    unavailable.hidden = panel !== unavailable
    if (content) content.hidden = panel !== content
  }

  async function checkSession() {
    show(checking)
    let login: unknown
    try {
      const response = await fetch(CMS_ENDPOINTS.adminSession, {
        cache: 'no-store',
        signal: AbortSignal.timeout(ADMIN_SESSION_TIMEOUT_MS),
      })
      if (response.status === HTTP_STATUS.unauthorized) {
        navigation.setOwner('')
        location.replace(signInUrl)
        return
      }
      if (!response.ok) throw new Error('Session lookup failed')
      ;({ login } = await response.json())
      if (typeof login !== 'string' || !login) {
        throw new Error('Invalid session')
      }
    } catch {
      show(unavailable)
      return
    }
    navigation.setOwner(login)
    show(content)
    await onReady?.(login)
  }

  retry.addEventListener('click', checkSession)
  window.addEventListener('pagehide', (event) => {
    if (event.persisted) show(checking)
  })
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) void checkSession()
  })
  signOut.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (signOutButton.disabled) return
    signOutError.hidden = true
    signOutButton.disabled = true
    signOutLabel.textContent = 'Signing out…'
    try {
      const response = await fetch(signOut.action, {
        method: 'POST',
        signal: AbortSignal.timeout(ADMIN_SESSION_TIMEOUT_MS),
      })
      if (
        response.status !== HTTP_STATUS.noContent &&
        response.status !== HTTP_STATUS.unauthorized
      ) {
        throw new Error('Sign-out failed')
      }
      navigation.setOwner('')
      show(checking)
      location.replace(signInUrl)
    } catch {
      signOutError.hidden = false
      navigation.restoreProfileFocus()
    } finally {
      signOutButton.disabled = false
      signOutLabel.textContent = 'Sign out'
    }
  })

  void checkSession()
}

/** Sends an owner API request. 401 means the session ended: go to sign-in. */
export async function adminFetch(path: string, init: RequestInit = {}) {
  const response = await fetch(path, {
    cache: 'no-store',
    signal: AbortSignal.timeout(ADMIN_FETCH_TIMEOUT_MS),
    ...init,
    headers: init.body
      ? { 'Content-Type': 'application/json', ...init.headers }
      : init.headers,
  })
  if (response.status === HTTP_STATUS.unauthorized) {
    location.replace(signInUrl)
    throw new Error('Signed out')
  }
  return response
}
