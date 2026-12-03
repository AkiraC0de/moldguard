import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { GOOGLE_CLIENT_ID, GOOGLE_REDIRECT_URI } from './config';

const NONCE_KEY = 'moldguard.auth.google.nonce';

function randomNonce() {
  return `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}

function authUrl() {
  const nonce = randomNonce();
  try { globalThis.sessionStorage?.setItem(NONCE_KEY, nonce); } catch { /* storage unavailable */ }

  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: GOOGLE_REDIRECT_URI,
    response_type: 'id_token',
    scope: 'openid email profile',
    nonce,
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

  const result = await WebBrowser.openAuthSessionAsync(authUrl(), GOOGLE_REDIRECT_URI);
  if (result.type !== 'success' || !result.url) throw new Error('Google sign-in was cancelled.');
  return parseRedirect(result.url);
}

export function parseRedirect(url) {
  const hash = url.includes('#') ? url.split('#')[1] : '';
  const params = new URLSearchParams(hash);
  if (params.get('error')) {
    return { error: params.get('error_description') || 'Google sign-in failed.' };
  }
  const idToken = params.get('id_token');
  return idToken ? { idToken } : { error: 'Google sign-in failed.' };
}

function idTokenNonce(idToken) {
  try {
    const payload = JSON.parse(globalThis.atob(idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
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

  if (result.idToken) {
    let expected = null;
    try { expected = globalThis.sessionStorage?.getItem(NONCE_KEY); } catch { /* storage unavailable */ }
    try { globalThis.sessionStorage?.removeItem(NONCE_KEY); } catch { /* storage unavailable */ }
    if (expected && idTokenNonce(result.idToken) !== expected) {
      return { error: 'Google sign-in could not be verified. Please try again.' };
    }
  }
  return result;
}
