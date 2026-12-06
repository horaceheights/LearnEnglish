import { fetch } from 'expo/fetch';
import { API_BASE_URL, APP_API_KEY } from './config';
import { accountHeaders, captureAccountIdentity } from './accountSession';
import type { NeoStatus } from './neoPractice';

async function call(path: string, init: { method: 'GET' | 'POST'; body?: string }) {
  const check = captureAccountIdentity();
  const headers = await accountHeaders();
  check();
  if (!headers.Authorization) throw new Error('signed-out');
  const response = await fetch(`${API_BASE_URL}/api/account/neo/${path}`, {
    ...init, headers: { ...headers, 'X-App-Key': APP_API_KEY, 'Content-Type': 'application/json' } });
  check();
  if (!response.ok) throw new Error(`neo-${response.status}`);
  return response.json();
}
export const neoStatus = (unitId: string): Promise<NeoStatus> =>
  call(`status?unit_id=${encodeURIComponent(unitId)}`, { method: 'GET' });
/** A one-time link to the Neo page. The page trades its ticket for the conversation; no key reaches the phone.
 * `help` is the learner's help language: Neo explains in it when he has that call, else in the unit's own. */
export async function neoLink(unitId: string, help: string): Promise<string> {
  const { path } = await call('session', { method: 'POST', body: JSON.stringify({ unit_id: unitId, help }) });
  if (typeof path !== 'string' || !path.startsWith('/neo/practice#t=')) throw new Error('neo-link');
  return API_BASE_URL + path;
}
