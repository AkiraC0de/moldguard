import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const KEY = 'moldguard.auth.session';
const isWeb = Platform.OS === 'web';
const secureStore = isWeb ? null : require('expo-secure-store');

// On web the refresh token is kept in memory only. Persisting it in localStorage
// exposes a long-lived credential to any script injection. The access token may
// still be persisted so a reload can restore the profile until it expires.
let webSessionCache = null;

// Monotonic session generation. It advances whenever the session is written or
// cleared so asynchronous work that started against an older session (for
// example an in-flight token refresh) can detect that it has been superseded.
let sessionGeneration = 0;

export function getSessionGeneration() {
  return sessionGeneration;
}

function persistedShape(session) {
  if (!isWeb) return session;
  const persisted = { ...session };
  delete persisted.refreshToken;
  return persisted;
}

export function tokenExpiry(token) {
  try {
    const segment = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = segment + '='.repeat((4 - (segment.length % 4)) % 4);
    const payload = JSON.parse(globalThis.atob(padded));
    return typeof payload.exp === 'number' ? payload.exp * 1000 : 0;
  } catch {
    return 0;
  }
}

async function readPersisted() {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return null;
  return JSON.parse(raw);
}

async function writePersisted(session) {
  await AsyncStorage.setItem(KEY, JSON.stringify(persistedShape(session)));
}

export async function loadSession() {
  if (isWeb) {
    if (webSessionCache) return { ...webSessionCache };
    try {
      const stored = await readPersisted();
      if (!stored) return null;
      if (typeof stored.refreshToken === 'string' && stored.refreshToken) {
        // Older builds persisted the refresh token in localStorage. Do not
        // migrate that credential into another tab: scrub it and let the
        // short-lived access token finish its term.
        const clean = { ...stored };
        delete clean.refreshToken;
        try {
          await AsyncStorage.setItem(KEY, JSON.stringify(clean));
        } catch {
          // Scrubbing is best effort; the token is never used by this build.
        }
        return clean;
      }
      return stored;
    } catch {
      return null;
    }
  }

  try {
    const raw = await secureStore.getItemAsync(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function saveSession(session) {
  sessionGeneration += 1;
  if (isWeb) {
    webSessionCache = { ...session };
    await writePersisted(session);
    return session;
  }

  await secureStore.setItemAsync(KEY, JSON.stringify(session));
  return session;
}

export async function clearSession() {
  sessionGeneration += 1;
  if (isWeb) webSessionCache = null;
  try {
    if (secureStore) await secureStore.deleteItemAsync(KEY);
    else await AsyncStorage.removeItem(KEY);
  } catch {
    // A storage failure must not keep the user signed in.
  }
}
