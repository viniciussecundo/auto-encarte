'use client';
import { useEffect, useState } from 'react';
import { CheckCircle2, Link2, MessageCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { save, upload } from '@/lib/client';
import { exportEdition } from '@/lib/render';
import type { Approval, Edition } from '@/lib/encarte';

const money = (c: number | null) =>
  c === null ? '—' : 'R$ ' + (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
const token = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');

/**
 * Link de aprovação: gera as páginas em imagem, cria um link secreto e mostra o que o cliente
 * respondeu (aprovado ou pedidos de ajuste por produto).
 */
export default function ApprovalPanel({
  edition,
  name,
  validity,
  client,
  existing,
  busy,
  run,
  onSaved,
}: {
  edition: Edition;
  name: string;
  validity: string;
  client: string;
  existing?: Approval;
  busy: boolean;
  run: (action: () => Promise<void>) => Promise<void>;
  onSaved: (a: Approval) => void;
}) {
  /** Última leitura do que o cliente respondeu (vale só para o link atual). */
  const [fetched, setFetched] = useState<Approval | null>(null);
  const [copied, setCopied] = useState(false);
  const live = existing && fetched?.id === existing.id ? { ...existing, ...fetched } : existing;
  const url = live ? location.origin + '/aprovar/' + live.id : '';
  const [tick, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);
  useEffect(() => {
    if (!existing) return;
    const controller = new AbortController();
    fetch('/api/aprovar/' + existing.id, { cache: 'no-store', signal: controller.signal })
      .then(async (r) => {
        if (r.ok) setFetched({ ...existing, ...((await r.json()) as Partial<Approval>) });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [existing, tick]);
  function create() {
    void run(async () => {
      if (!validity.trim()) throw Error('Informe a validade antes de enviar para aprovação.');
      const file =
        (name || edition.name).replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 80) || 'encarte';
      const r = await exportEdition(
        edition.mold,
        edition.offers,
        validity,
        { format: 'jpg', quality: 'alta' },
        file,
        edition.pageMolds,
      );
      const buf = await (await fetch(r.url!)).arrayBuffer();
      URL.revokeObjectURL(r.url!);
      const images: Uint8Array[] = [];
      if (r.filename.endsWith('.zip')) {
        const { readZip } = await import('@/lib/zip');
        for (const [, get] of [...readZip(buf)].sort(([a], [b]) =>
          a.localeCompare(b, undefined, { numeric: true }),
        ))
          images.push(await get());
      } else images.push(new Uint8Array(buf));
      const pages = [];
      for (const [i, bytes] of images.entries())
        pages.push(
          await upload(
            new File([bytes as BlobPart], `aprovacao-${i + 1}.jpg`, { type: 'image/jpeg' }),
          ),
        );
      const a = await save<Approval>('approvals', {
        id: token(),
        editionId: edition.id,
        name: name || edition.name,
        validity,
        client,
        pages,
        offers: edition.offers
          .map((o, i) => ({ o, n: i + 1 }))
          .filter(({ o }) => !o.empty && !o.covered)
          .map(({ o, n }) => ({
            n,
            description: o.description,
            price: money(o.cents) + ' ' + o.unit,
          })),
        status: 'pendente',
        comments: [],
        version: 0,
      });
      onSaved(a);
    });
  }
  const share =
    'https://wa.me/?text=' +
    encodeURIComponent(`Olá! Segue o encarte "${live?.name}" para aprovação: ${url}`);
  return (
    <div className="approval-panel">
      <div className="approval-head">
        <strong>Aprovação do cliente</strong>
        {live && (
          <span className={'approve-status ' + live.status}>
            {live.status === 'aprovado'
              ? 'Aprovado'
              : live.status === 'ajustes'
                ? 'Pediu ajustes'
                : 'Aguardando'}
          </span>
        )}
      </div>
      {!live ? (
        <p className="small">
          Gera um link para o mercado ver o encarte no celular e aprovar ou apontar o que mudar, sem
          precisar de login.
        </p>
      ) : (
        <>
          <div className="approval-link">
            <input
              readOnly
              value={url}
              aria-label="Link de aprovação"
              onFocus={(e) => e.target.select()}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void navigator.clipboard?.writeText(url).then(() => setCopied(true));
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              <Link2 /> {copied ? 'Copiado!' : 'Copiar'}
            </Button>
            <a className="approval-wa" href={share} target="_blank" rel="noreferrer">
              <MessageCircle size={16} /> WhatsApp
            </a>
            <Button variant="ghost" size="sm" onClick={refresh}>
              <RefreshCw /> Atualizar
            </Button>
          </div>
          {live.status === 'aprovado' && (
            <p className="approve-done">
              <CheckCircle2 size={16} /> Aprovado
              {live.decidedAt ? ' em ' + new Date(live.decidedAt).toLocaleString('pt-BR') : ''}.
            </p>
          )}
          {live.comments.length > 0 && (
            <ul className="approval-comments">
              {live.comments.map((c, i) => (
                <li key={i}>
                  <strong>
                    {c.offer
                      ? `${c.offer}. ${live.offers.find((o) => o.n === c.offer)?.description ?? ''}`
                      : 'Geral'}
                  </strong>
                  : {c.text}
                  <small>
                    {' '}
                    — {c.by ? c.by + ', ' : ''}
                    {new Date(c.at).toLocaleString('pt-BR')}
                  </small>
                </li>
              ))}
            </ul>
          )}
          <p className="small">
            O link mostra o encarte como estava quando foi gerado. Depois de ajustar, gere um link
            novo.
          </p>
        </>
      )}
      <Button variant={live ? 'outline' : 'default'} disabled={busy} onClick={create}>
        <Link2 /> {live ? 'Gerar link novo (versão atualizada)' : 'Gerar link de aprovação'}
      </Button>
    </div>
  );
}
