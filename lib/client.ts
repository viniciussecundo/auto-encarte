import type { Asset } from './encarte';
export class RequestError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  // Queda do servidor ou da conexão pode devolver uma página HTML em vez de JSON.
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!data)
    throw new RequestError(
      res.status,
      'O servidor não respondeu direito (código ' + res.status + '). Tente de novo em instantes.',
    );
  if (!res.ok) throw new RequestError(res.status, data.error || 'Não foi possível concluir.');
  return data;
}
export function save<T>(kind: string, value: T) {
  return request<T>('/api/records/' + kind, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  });
}
export function changeRecord<T>(
  kind: 'products' | 'editions',
  id: string,
  action: 'trash' | 'restore',
  version: number,
) {
  return request<T>('/api/records/' + kind + '/' + encodeURIComponent(id), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, version }),
  });
}
export function deleteRecord(
  kind: 'products' | 'editions' | 'themes' | 'badges',
  id: string,
  version: number,
) {
  return request<{ deleted: true }>('/api/records/' + kind + '/' + encodeURIComponent(id), {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ version }),
  });
}
export async function upload(file: File): Promise<Asset> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const form = new FormData();
    form.append('file', file);
    form.append('width', String(image.naturalWidth));
    form.append('height', String(image.naturalHeight));
    return await request<Asset>('/api/assets', { method: 'POST', body: form });
  } finally {
    URL.revokeObjectURL(url);
  }
}
