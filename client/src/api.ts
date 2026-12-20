import type { Dashboard, Meta, QualityReport } from '../../shared/types';

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string }).error ?? `Request failed (${res.status})`);
  return body as T;
}

export const getMeta = () => getJson<Meta>('/api/meta');
export const getQuality = () => getJson<QualityReport>('/api/quality');
export const getDashboard = (query: string, signal?: AbortSignal) =>
  getJson<Dashboard>(`/api/dashboard${query}`, signal);
