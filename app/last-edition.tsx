'use client';
import { useEffect, useState } from 'react';
import { Copy, Repeat2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { request } from '@/lib/client';
import { friendlyError } from '@/lib/stale';
import type { Edition } from '@/lib/encarte';

type Last = { id: string; name: string; validity: string; offers: number; updatedAt?: string };

/**
 * Atalho do Novo encarte: o último encarte do mesmo cliente e dia da semana, para começar
 * dele (cópia com as mesmas ofertas) ou aplicar só as mudanças de preço e itens.
 */
export default function LastEdition({
  client,
  day,
  onCopy,
  onChanges,
}: {
  client: string;
  day: string;
  onCopy: (e: Edition) => void;
  onChanges: (e: Edition) => void;
}) {
  const key = client + '|' + day;
  const [found, setFound] = useState<{ key: string; item: Last | null } | null>(null);
  const last = found?.key === key ? found.item : null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!day || day === 'Sem dia fixo') return;
    const controller = new AbortController();
    const qs = new URLSearchParams({ client, day, limit: '1' });
    request<{ items: Last[] }>('/api/editions?' + qs, { signal: controller.signal })
      .then((r) => setFound({ key: client + '|' + day, item: r.items[0] ?? null }))
      .catch(() => {});
    return () => controller.abort();
  }, [client, day]);
  if (!last) return null;
  async function open(then: (e: Edition) => void) {
    setBusy(true);
    setError('');
    try {
      then(await request<Edition>('/api/editions/' + encodeURIComponent(last!.id)));
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }
  const when = last.updatedAt ? new Date(last.updatedAt).toLocaleDateString('pt-BR') : '';
  return (
    <div className="last-edition">
      <div>
        <strong>Último encarte de {day.toLowerCase()} deste cliente</strong>
        <p className="small">
          {last.name} · {last.offers} ofertas{last.validity ? ' · ' + last.validity : ''}
          {when ? ' · feito em ' + when : ''}
        </p>
      </div>
      <div className="button-row">
        <Button variant="outline" disabled={busy} onClick={() => void open(onCopy)}>
          <Copy /> Começar desta
        </Button>
        <Button variant="outline" disabled={busy} onClick={() => void open(onChanges)}>
          <Repeat2 /> Só trocar preços e itens
        </Button>
      </div>
      {error && (
        <p role="alert" className="notice">
          {error}
        </p>
      )}
    </div>
  );
}
