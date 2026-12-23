export type UnlistenFn = () => void;

interface TauriEvent<T> {
  event: string;
  id: number;
  payload: T;
}

interface TauriGlobal {
  core?: {
    invoke?: <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
  };
  event?: {
    listen?: <T>(
      event: string,
      handler: (event: TauriEvent<T>) => void
    ) => Promise<UnlistenFn>;
  };
}

interface TauriInternals {
  invoke?: <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: TauriInternals;
    __TAURI__?: TauriGlobal;
  }
}

export interface DiscordActivityPayload {
  details?: string;
  state?: string;
  largeImageKey?: string;
}

const DEFAULT_DESKTOP_API_BASE = 'https://novablast-livid.vercel.app';

export function isTauriDesktop(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.__TAURI_INTERNALS__ || window.__TAURI__);
}

export function isElectronDesktop(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.electron);
}

export function isDesktopApp(): boolean {
  return isTauriDesktop() || isElectronDesktop();
}

/**
 * Calls Tauri v2 commands via the runtime global injected when `withGlobalTauri: true`.
 * Keeping zero static imports from `@tauri-apps/api/*` ensures web/Vercel builds succeed
 * even without Tauri packages installed.
 */
async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const invokeFn = window.__TAURI__?.core?.invoke ?? window.__TAURI_INTERNALS__?.invoke;
  if (typeof invokeFn !== 'function') {
    throw new Error(`Tauri invoke API is unavailable for command "${cmd}"`);
  }
  return invokeFn<T>(cmd, args);
}

async function tauriListen<T>(
  event: string,
  handler: (event: TauriEvent<T>) => void
): Promise<UnlistenFn | null> {
  const listenFn = window.__TAURI__?.event?.listen;
  if (typeof listenFn !== 'function') {
    return null;
  }
  return listenFn<T>(event, handler);
}

/**
 * Resolves `/api/...` routes so the web build uses relative same-origin URLs
 * while the Tauri Rust desktop app calls the deployed serverless backend.
 */
export function resolveApiUrl(path: string): string {
  if (!path.startsWith('/')) return path;
  if (!isTauriDesktop()) return path;

  const customBase =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_DESKTOP_API_URL
      ? String(import.meta.env.VITE_DESKTOP_API_URL).trim().replace(/\/+$/, '')
      : '';

  return `${customBase || DEFAULT_DESKTOP_API_BASE}${path}`;
}

export async function getDesktopAuthLoopbackPort(): Promise<number | null> {
  if (!isTauriDesktop()) return null;
  try {
    return await tauriInvoke<number>('get_auth_loopback_port');
  } catch (err) {
    console.warn('[Desktop] Failed to start auth loopback server:', err);
    return null;
  }
}

export async function desktopGoogleLogin(): Promise<boolean> {
  if (isTauriDesktop()) {
    await tauriInvoke<number>('open_google_login');
    return true;
  }
  if (isElectronDesktop() && window.electron?.googleLogin) {
    await window.electron.googleLogin();
    return true;
  }
  return false;
}

export async function desktopSteamLogin(loginId: string): Promise<boolean> {
  if (isTauriDesktop()) {
    await tauriInvoke<number>('open_steam_login', { loginId });
    return true;
  }
  return false;
}

export async function desktopOpenExternal(url: string): Promise<boolean> {
  if (isTauriDesktop()) {
    await tauriInvoke<void>('open_external_url', { url });
    return true;
  }
  return false;
}

export function desktopSetDiscordActivity(activity: DiscordActivityPayload): void {
  if (isTauriDesktop()) {
    tauriInvoke<void>('set_discord_activity', {
      details: activity.details ?? null,
      stateText: activity.state ?? null,
      largeImageKey: activity.largeImageKey ?? 'icon',
    }).catch(() => {});
    return;
  }
  if (isElectronDesktop() && window.electron?.setDiscordActivity) {
    window.electron.setDiscordActivity(activity);
  }
}

export async function desktopListenGoogleAuth(
  callback: (authData: any) => void
): Promise<UnlistenFn | null> {
  if (isTauriDesktop()) {
    return tauriListen<any>('auth-received', (event) => {
      callback(event.payload);
    });
  }
  return null;
}

export async function desktopListenSocialAuth(
  callback: (payload: any) => void
): Promise<UnlistenFn | null> {
  if (isTauriDesktop()) {
    return tauriListen<any>('social-auth-received', (event) => {
      callback(event.payload);
    });
  }
  return null;
}
