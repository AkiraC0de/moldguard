import { API_URL } from './config';
import {
  AuthError,
  SESSION_EXPIRED_MESSAGE,
  getSession,
  recoverSessionAfterUnauthorized,
} from './auth';
import { clearSession } from './session';

async function fetchAuthorized(path, accessToken) {
  try {
    return await fetch(`${API_URL}${path}`, {
      headers: { authorization: `Bearer ${accessToken}` },
    });
  } catch {
    throw new Error('Cannot reach MoldGuard servers.');
  }
}

async function readJson(response) {
  const text = await response.text();
  try { return text ? JSON.parse(text) : null; } catch { return null; }
}

export async function apiGet(path) {
  let session = await getSession();
  if (!session?.accessToken) throw new AuthError(SESSION_EXPIRED_MESSAGE, 401);

  let response = await fetchAuthorized(path, session.accessToken);

  // One refresh + retry for an expired/revoked access token. The retry never
  // recurses through apiGet, so a persistently rejecting server cannot loop.
  if (response.status === 401) {
    session = await recoverSessionAfterUnauthorized(session);
    response = await fetchAuthorized(path, session.accessToken);
    if (response.status === 401) {
      await clearSession();
      throw new AuthError(SESSION_EXPIRED_MESSAGE, 401);
    }
  }

  const data = await readJson(response);
  if (!response.ok) throw new Error(data?.error ?? 'Request failed');
  return data;
}
