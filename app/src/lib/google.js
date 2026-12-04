import { Platform } from 'react-native';
import { GOOGLE_CLIENT_ID, GOOGLE_REDIRECT_URI } from './config';
import { requestGoogleIdToken } from './googleSignIn';

const NONCE_KEY = 'moldguard.auth.google.nonce';
const NONCE_TTL_MS = 10 * 60 * 1000;
const VERIFY_FAILED = 'Google sign-in could not be verified. Please try again.';

function randomToken(bytes = 32) {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi || typeof cryptoApi.getRandomValues !== 'function') {
    throw new Error('Google sign-in cannot start without secure browser randomness.');
  }
  const buffer = new Uint8Array(bytes);
  cryptoApi.getRandomValues(buffer);
  return Array.from(buffer, value => value.toString(16).padStart(2, '0')).join('');
}

function getBrowserStorage() {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

function readPendingRedirect() {
  const storage = getBrowserStorage();
  if (!storage) return null;
  let raw;
  try {
    raw = storage.getItem(NONCE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (
      typeof parsed?.nonce !== 'string'
      || typeof parsed?.state !== 'string'
      || typeof parsed?.createdAt !== 'number'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writePendingRedirect(record) {
  const storage = getBrowserStorage();
  if (!storage) {
    throw new Error('Google sign-in needs browser storage. Allow site data and try again.');
  }
  try {
    storage.setItem(NONCE_KEY, JSON.stringify(record));
  } catch {
    throw new Error('Google sign-in needs browser storage. Allow site data and try again.');
  }
}

function clearPendingRedirect() {
  const storage = getBrowserStorage();
  try { storage?.removeItem(NONCE_KEY); } catch { /* storage unavailable */ }
}

function authUrl() {
  const nonce = randomToken();
  const state = randomToken();
  writePendingRedirect({ nonce, state, createdAt: Date.now() });

  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: GOOGLE_REDIRECT_URI,
    response_type: 'id_token',
    scope: 'openid email profile',
    nonce,
    state,
    prompt: 'select_account',
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export function googleConfigured() {
  return Boolean(GOOGLE_CLIENT_ID);
}

export async function startGoogleSignIn() {
  if (!googleConfigured()) {
    throw new Error('Google sign-in is not configured. Set EXPO_PUBLIC_GOOGLE_CLIENT_ID.');
  }

  if (Platform.OS === 'web') {
    window.location.assign(authUrl());
    return null;
  }

  return requestGoogleIdToken();
}

export function parseRedirect(url) {
  const hash = url.includes('#') ? url.split('#')[1] : '';
  const params = new URLSearchParams(hash);
  const state = params.get('state');
  if (params.get('error')) {
    return { error: params.get('error_description') || 'Google sign-in failed.', state };
  }
  const idToken = params.get('id_token');
  return idToken ? { idToken, state } : { error: 'Google sign-in failed.', state };
}

function decodeBase64UrlJson(segment) {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = globalThis.atob(padded);
  const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
  const text = typeof TextDecoder === 'function' ? new TextDecoder().decode(bytes) : binary;
  return JSON.parse(text);
}

function idTokenNonce(idToken) {
  try {
    const payload = decodeBase64UrlJson(idToken.split('.')[1]);
    return typeof payload.nonce === 'string' ? payload.nonce : null;
  } catch {
    return null;
  }
}

export function consumeGoogleRedirect() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const hash = window.location.hash || '';
  if (!hash.includes('id_token=') && !hash.includes('error=')) return null;

  const result = parseRedirect(window.location.href);
  window.history.replaceState(null, '', window.location.pathname + window.location.search);

  const pending = readPendingRedirect();
  clearPendingRedirect();

  // Fail closed: a redirect without the nonce/state we stored before leaving the app
  // cannot be attributed to this sign-in attempt.
  if (!pending) return { error: VERIFY_FAILED };
  if (Date.now() - pending.createdAt > NONCE_TTL_MS) return { error: VERIFY_FAILED };
  if (typeof result.state !== 'string' || result.state.length === 0 || result.state !== pending.state) {
    return { error: VERIFY_FAILED };
  }
  if (result.error) return { error: result.error };
  if (result.idToken && idTokenNonce(result.idToken) !== pending.nonce) {
    return { error: VERIFY_FAILED };
  }
  return result;
}
