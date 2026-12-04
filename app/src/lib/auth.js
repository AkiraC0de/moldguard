import { API_URL } from './config';
import { clearSession, getSessionGeneration, loadSession, saveSession, tokenExpiry } from './session';

export class AuthError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'AuthError';
    this.status = status;
  }
}

export const SESSION_EXPIRED_MESSAGE = 'Your session expired. Please sign in again.';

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
let refreshInFlightGeneration = -1;

async function refreshTokens(session) {
  if (!session?.refreshToken) throw new AuthError(SESSION_EXPIRED_MESSAGE, 401);
  const generation = getSessionGeneration();
  if (!refreshInFlight || refreshInFlightGeneration !== generation) {
    refreshInFlightGeneration = generation;
    refreshInFlight = request('/refresh', {
      method: 'POST',
      body: { refreshToken: session.refreshToken },
    })
      .then(
        tokens => {
          // Sign-out (or any session clear) while the request was in flight
          // wins: never write the stale session back over the cleared one.
          if (getSessionGeneration() !== generation) return null;
          return saveSession({ ...withExpiry(tokens), user: session.user });
        },
        error => {
          if (getSessionGeneration() !== generation) return null;
          throw error;
        },
      )
      .finally(() => {
        if (refreshInFlightGeneration === generation) {
          refreshInFlight = null;
          refreshInFlightGeneration = -1;
        }
      });
  }
  return refreshInFlight;
}

// A rejected refresh is terminal: drop the persisted session and surface an
// honest auth failure instead of leaving callers to retry with a dead token.
export async function failSession() {
  await clearSession();
  throw new AuthError(SESSION_EXPIRED_MESSAGE, 401);
}

// Single entry point for a 401 response: at most one refresh happens (shared by
// concurrent callers), and a non-stale refresh failure clears the session.
export async function recoverSessionAfterUnauthorized(session) {
  if (!session?.refreshToken) return failSession();
  let refreshed;
  try {
    refreshed = await refreshTokens(session);
  } catch {
    return failSession();
  }
  // The session was cleared while the refresh was in flight; there is nothing
  // to recover, but do not clear again in case a new session has since landed.
  if (!refreshed) throw new AuthError(SESSION_EXPIRED_MESSAGE, 401);
  return refreshed;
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

export async function changePassword(currentPassword, newPassword) {
  const session = await getSession();
  if (!session?.accessToken) throw new AuthError(SESSION_EXPIRED_MESSAGE, 401);
  // The route uses 401 for a wrong current password as well as a bad token.
  // Refreshing on it would retry a credential failure and could sign the user
  // out, so this call surfaces the server's error directly.
  return request('/change-password', {
    method: 'POST',
    body: { currentPassword, newPassword },
    token: session.accessToken,
  });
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
    if (!session.refreshToken) return failSession();
    try {
      session = await refreshTokens(session);
    } catch {
      await clearSession();
      return null;
    }
    if (!session) return null;
  }
  return session;
}

export async function restoreSession() {
  let session = await loadSession();
  if (!session?.accessToken) return null;

  if (session.expiresAt - Date.now() < 60_000) {
    if (!session.refreshToken) {
      await clearSession();
      return null;
    }
    try {
      session = await refreshTokens(session);
    } catch {
      await clearSession();
      return null;
    }
    if (!session) return null;
  }

  try {
    const profile = await fetchProfile(session.accessToken);
    return saveSession({ ...session, user: profile });
  } catch (error) {
    if (error.status !== 401) return session.user ? session : null;
  }

  if (!session.refreshToken) {
    await clearSession();
    return null;
  }

  try {
    session = await refreshTokens(session);
    if (!session) return null;
    const profile = await fetchProfile(session.accessToken);
    return saveSession({ ...session, user: profile });
  } catch {
    await clearSession();
    return null;
  }
}
