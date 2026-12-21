import { getAccessToken } from './authApi';
const base = import.meta.env.VITE_API_URL || '/api';
async function request(path, options = {}) {
  const token = await getAccessToken();
  if (!token) throw new Error('Inicia sesión para ver las finanzas.');
  const response = await fetch(`${base}/finance${path}`, { ...options, cache: 'no-store', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || 'No se pudo completar la operación.');
  return data;
}
export const fetchFinance = (cycle, signal) => request(cycle ? `?cycle=${encodeURIComponent(cycle)}` : '', { signal });
export const linkPendingBalance = payload => request('/balances/link', { method: 'POST', body: JSON.stringify(payload) });
export const createExpense = payload => request('/expenses', { method: 'POST', body: JSON.stringify(payload) });
export const updateExpense = (id, payload) => request(`/expenses/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) });
export const deleteExpense = id => request(`/expenses/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const createTransfer = payload => request('/transfers', { method: 'POST', body: JSON.stringify(payload) });
export const deleteTransfer = id => request(`/transfers/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const closeCycle = cycle => request('/cycles/close', { method: 'POST', body: JSON.stringify({ cycle }) });
