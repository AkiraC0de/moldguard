import { API_URL } from './config';
import { getSession } from './auth';

export async function apiGet(path) {
  const session = await getSession();
  if (!session?.accessToken) throw new Error('Not signed in');

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      headers: { authorization: `Bearer ${session.accessToken}` },
    });
  } catch {
    throw new Error('Cannot reach MoldGuard servers.');
  }

  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* non-json */ }
  if (!response.ok) throw new Error(data?.error ?? 'Request failed');
  return data;
}
