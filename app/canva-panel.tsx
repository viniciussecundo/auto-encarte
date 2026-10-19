'use client';
import { useEffect, useState } from 'react';
import { ExternalLink, Link2, Unlink, Wand2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { request } from '@/lib/client';
import { CANVA_PRODUCT_LIMIT } from '@/lib/canva';
import type { Edition } from '@/lib/encarte';

type Status = { enabled: boolean; connected: boolean; designId: string | null };
type Job = {
  id: string;
  status: 'in_progress' | 'success' | 'failed';
  result?: { design?: { urls?: { edit_url?: string } } };
  error?: { message?: string };
};
type Generated = { page: number; url: string };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Acompanha o trabalho de Autofill até a Canva concluir o novo design. */
async function finished(jobId: string) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const { job } = await request<{ job: Job }>('/api/canva/jobs/' + encodeURIComponent(jobId));
    if (job.status === 'success') {
      const url = job.result?.design?.urls?.edit_url;
      if (!url) throw new Error('A Canva concluiu, mas não informou o link do design.');
      return url;
    }
    if (job.status === 'failed')
      throw new Error(job.error?.message || 'A Canva não conseguiu gerar o design.');
    await wait(2000);
  }
  throw new Error('A Canva está demorando. Confira seus designs na Canva em instantes.');
}

/** Conexão com a conta Canva e geração do encarte no modelo. Some quando a integração está desligada. */
export default function CanvaPanel({
  edition,
  dirty,
  busy,
  run,
  onStatus,
}: {
  edition: Edition;
  dirty: boolean;
  busy: boolean;
  run: (action: () => Promise<void>) => Promise<void>;
  onStatus: (message: string) => void;
}) {
  const [status, setStatus] = useState<Status | null>(null);
  const [generated, setGenerated] = useState<Generated[]>([]);
  useEffect(() => {
    request<Status>('/api/canva/status')
      .then(setStatus)
      .catch(() => setStatus(null));
    const result = new URLSearchParams(window.location.search).get('canva');
    if (!result) return;
    onStatus(
      result === 'conectado'
        ? 'Conta Canva conectada.'
        : result === 'cancelado'
          ? 'Conexão com a Canva cancelada.'
          : 'Não foi possível conectar a Canva. Tente novamente.',
    );
    const url = new URL(window.location.href);
    url.searchParams.delete('canva');
    window.history.replaceState(null, '', url);
  }, [onStatus]);
  if (!status?.enabled) return null;
  const ready = edition.offers.filter((o) => o.confirmed && o.productId);
  const skipped = edition.offers.length - ready.length;
  const pages = Math.ceil(ready.length / CANVA_PRODUCT_LIMIT);
  return (
    <>
      <h2>Canva</h2>
      {!status.connected ? (
        <>
          <p className="small">Conecte a conta Canva da agência para gerar o encarte no modelo.</p>
          <div className="button-row">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => window.location.assign('/api/canva/oauth/start')}
            >
              <Link2 /> Conectar com Canva
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="small">
            Cria {pages === 1 ? 'um design novo' : pages + ' designs novos'} a partir do modelo. O
            modelo original não é alterado.
          </p>
          <div className="button-row">
            <Button
              disabled={
                busy || dirty || !status.designId || !ready.length || edition.stage !== 'layout'
              }
              onClick={() =>
                run(async () => {
                  const links: Generated[] = [];
                  for (let page = 0; page < pages; page++) {
                    onStatus(`Gerando página ${page + 1} de ${pages} na Canva…`);
                    const offers = ready.slice(
                      page * CANVA_PRODUCT_LIMIT,
                      (page + 1) * CANVA_PRODUCT_LIMIT,
                    );
                    const { job } = await request<{ job: Job }>('/api/canva/autofill', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        editionId: edition.id,
                        designId: status.designId,
                        offerIds: offers.map((o) => o.id),
                      }),
                    });
                    links.push({ page: page + 1, url: await finished(job.id) });
                    setGenerated([...links]);
                  }
                  onStatus('Encarte gerado na Canva. Abra os links para revisar.');
                })
              }
            >
              <Wand2 /> Gerar no Canva
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await request('/api/canva/disconnect', { method: 'POST' });
                  setStatus({ ...status, connected: false });
                  setGenerated([]);
                  onStatus('Conta Canva desconectada.');
                })
              }
            >
              <Unlink /> Desconectar
            </Button>
          </div>
          {!status.designId && (
            <p className="small warning-text">Configure o modelo Canva (CANVA_DESIGN_ID).</p>
          )}
          {dirty && <p className="small warning-text">Salve o encarte antes de gerar na Canva.</p>}
          {edition.stage !== 'layout' && (
            <p className="small warning-text">Conclua a conferência do catálogo antes.</p>
          )}
          {skipped > 0 && (
            <p className="small warning-text">
              {skipped === 1
                ? '1 oferta não confirmada fica'
                : skipped + ' ofertas não confirmadas ficam'}{' '}
              de fora da Canva.
            </p>
          )}
          {generated.map((g) => (
            <p key={g.page} className="small">
              <a href={g.url} target="_blank" rel="noopener noreferrer">
                <ExternalLink size={14} /> Abrir página {g.page} na Canva
              </a>
            </p>
          ))}
        </>
      )}
    </>
  );
}
