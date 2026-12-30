'use client';
import { Button } from '@/components/ui/button';
import { APP_VERSION } from '@/lib/version';

/** Falha inesperada na tela: mostra o motivo, para dar para mandar um print, e deixa voltar. */
export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <main className="crash-page">
      <h1>Algo deu errado nesta tela</h1>
      <p>O que você fez fica guardado neste aparelho. Toque em recarregar para continuar.</p>
      <div className="button-row">
        <Button onClick={() => location.reload()}>Recarregar</Button>
        <Button variant="outline" onClick={reset}>
          Tentar de novo
        </Button>
      </div>
      <p className="small">
        Se repetir, mande um print desta tela:
        <br />
        {APP_VERSION}: <code>{(error.message || String(error)).slice(0, 300)}</code>
      </p>
    </main>
  );
}
