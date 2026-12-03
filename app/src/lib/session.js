import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const KEY = 'moldguard.auth.session';
const secureStore = Platform.OS === 'web' ? null : require('expo-secure-store');

export function tokenExpiry(token) {
  try {
    const payload = JSON.parse(globalThis.atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.exp === 'number' ? payload.exp * 1000 : 0;
  } catch {
    return 0;
  }
}

export async function loadSession() {
  try {
    const raw = secureStore ? await secureStore.getItemAsync(KEY) : await AsyncStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function saveSession(session) {
  const raw = JSON.stringify(session);
  if (secureStore) await secureStore.setItemAsync(KEY, raw);
  else await AsyncStorage.setItem(KEY, raw);
  return session;
}

export async function clearSession() {
  try {
    if (secureStore) await secureStore.deleteItemAsync(KEY);
    else await AsyncStorage.removeItem(KEY);
  } catch {
    // A storage failure must not keep the user signed in.
  }
}
