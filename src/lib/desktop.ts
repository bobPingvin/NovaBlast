import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
    __TAURI__?: unknown;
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
    return await invoke<number>('get_auth_loopback_port');
  } catch (err) {
    console.warn('[Desktop] Failed to start auth loopback server:', err);
    return null;
  }
}

export async function desktopGoogleLogin(): Promise<boolean> {
  if (isTauriDesktop()) {
    await invoke<number>('open_google_login');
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
    await invoke<number>('open_steam_login', { loginId });
    return true;
  }
  return false;
}

export async function desktopOpenExternal(url: string): Promise<boolean> {
  if (isTauriDesktop()) {
    await invoke<void>('open_external_url', { url });
    return true;
  }
  return false;
}

export function desktopSetDiscordActivity(activity: DiscordActivityPayload): void {
  if (isTauriDesktop()) {
    invoke<void>('set_discord_activity', {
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
    return listen<any>('auth-received', (event) => {
      callback(event.payload);
    });
  }
  return null;
}

export async function desktopListenSocialAuth(
  callback: (payload: any) => void
): Promise<UnlistenFn | null> {
  if (isTauriDesktop()) {
    return listen<any>('social-auth-received', (event) => {
      callback(event.payload);
    });
  }
  return null;
}
