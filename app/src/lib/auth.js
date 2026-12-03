import { API_URL } from './config';
import { clearSession, loadSession, saveSession, tokenExpiry } from './session';

export class AuthError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'AuthError';
    this.status = status;
  }
}

const FALLBACK_MESSAGE = 'Something went wrong. Please try again.';

async function request(path, { method = 'GET', body, token, headers = {} } = {}) {
  let response;
  try {
    response = await fetch(`${API_URL}/api/auth${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new AuthError('Cannot reach MoldGuard servers. Check your connection and try again.', 0);
  }

  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* non-json body */ }

  if (!response.ok) {
    const message = typeof data?.error === 'string' && data.error ? data.error : FALLBACK_MESSAGE;
    throw new AuthError(message, response.status);
  }
  return data;
}

function withExpiry(tokens) {
  return {
    ...tokens,
    expiresAt: tokenExpiry(tokens.accessToken),
    user: null,
  };
}

async function fetchProfile(accessToken) {
  const data = await request('/me', { token: accessToken });
  return {
    id: data.user.id,
    email: data.user.email,
    name: data.user.displayName,
    avatarUrl: data.user.avatarUrl ?? null,
  };
}

async function completeSignIn(tokens) {
  const profile = await fetchProfile(tokens.accessToken);
  await saveSession({ ...withExpiry(tokens), user: profile });
  return profile;
}

let refreshInFlight = null;

async function refreshTokens(session) {
  if (!refreshInFlight) {
    refreshInFlight = request('/refresh', {
      method: 'POST',
      body: { refreshToken: session.refreshToken },
    })
      .then(tokens => saveSession({ ...withExpiry(tokens), user: session.user }))
      .finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight;
}

export async function signIn(email, password) {
  const tokens = await request('/signin', { method: 'POST', body: { email, password } });
  return completeSignIn(tokens);
}

export async function signUpRequest({ name, email, password }) {
  return request('/signup/request', {
    method: 'POST',
    body: { email, displayName: name, password },
  });
}

export async function signUpVerify(email, code) {
  const tokens = await request('/signup/verify', { method: 'POST', body: { email, code } });
  return completeSignIn(tokens);
}

export async function resendSignUpCode(email) {
  return request('/signup/resend', { method: 'POST', body: { email } });
}

export async function signInWithGoogle(idToken) {
  const tokens = await request('/google', { method: 'POST', body: { idToken } });
  return completeSignIn(tokens);
}

export async function requestPasswordReset(email) {
  return request('/password-reset/request', { method: 'POST', body: { email } });
}

export async function verifyPasswordReset(email, code) {
  const data = await request('/password-reset/verify', { method: 'POST', body: { email, code } });
  return data.resetToken;
}

export async function confirmPasswordReset(resetToken, newPassword) {
  return request('/password-reset/confirm', { method: 'POST', body: { resetToken, newPassword } });
}

export async function signOut(session) {
  if (session?.refreshToken) {
    try {
      await request('/logout', { method: 'POST', body: { refreshToken: session.refreshToken } });
    } catch {
      // Local sign-out still has to succeed when the server is unreachable.
    }
  }
  await clearSession();
}

export async function getSession() {
  let session = await loadSession();
  if (!session?.accessToken) return null;
  if (session.expiresAt - Date.now() < 60_000) {
    try { session = await refreshTokens(session); } catch { return null; }
  }
  return session;
}

export async function restoreSession() {
  let session = await loadSession();
  if (!session?.accessToken || !session?.refreshToken) return null;

  if (session.expiresAt - Date.now() < 60_000) {
    try {
      session = await refreshTokens(session);
    } catch {
      await clearSession();
      return null;
    }
  }

  try {
    const profile = await fetchProfile(session.accessToken);
    return saveSession({ ...session, user: profile });
  } catch (error) {
    if (error.status !== 401) return session.user ? session : null;
  }

  try {
    session = await refreshTokens(session);
    const profile = await fetchProfile(session.accessToken);
    return saveSession({ ...session, user: profile });
  } catch {
    await clearSession();
    return null;
  }
}
