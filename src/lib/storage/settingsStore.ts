import type { InputMode } from '@/types/midi';

export interface UserSettings {
  inputMode: InputMode;
  globalOffsetMs: number;
  synthEnabled: boolean;
}

const SETTINGS_KEY = 'streetchord:settings:v1';

export const DEFAULT_SETTINGS: UserSettings = Object.freeze({
  inputMode: 'midi',
  globalOffsetMs: 0,
  synthEnabled: true,
});

const listeners = new Set<() => void>();
let cachedSettings: UserSettings | null = null;

function readSettingsFromStorage(): UserSettings {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return DEFAULT_SETTINGS;
  }
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return {
      inputMode: parsed.inputMode === 'keyboard' ? 'keyboard' : 'midi',
      globalOffsetMs:
        typeof parsed.globalOffsetMs === 'number' && Number.isFinite(parsed.globalOffsetMs)
          ? Math.max(-250, Math.min(250, Math.round(parsed.globalOffsetMs)))
          : 0,
      synthEnabled: typeof parsed.synthEnabled === 'boolean' ? parsed.synthEnabled : true,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function subscribeUserSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getUserSettingsClientSnapshot(): UserSettings {
  if (!cachedSettings) {
    cachedSettings = readSettingsFromStorage();
  }
  return cachedSettings;
}

export function getUserSettingsServerSnapshot(): UserSettings {
  return DEFAULT_SETTINGS;
}

export function loadUserSettings(): UserSettings {
  return getUserSettingsClientSnapshot();
}

export function saveUserSettings(settings: UserSettings): void {
  cachedSettings = settings;
  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage errors
    }
  }
  listeners.forEach((listener) => listener());
}
