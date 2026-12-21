'use client';
import { useEffect, useState } from 'react';

type View = {
  name: string;
  validity: string;
  pages: { id: string; width: number; height: number }[];
  offers: { n: number; description: string; price: string }[];
  status: 'pendente' | 'aprovado' | 'ajustes';
  comments: { at: string; offer?: number; text: string; by?: string }[];
};

/** Tela do cliente: vê o encarte no celular, aprova ou aponta o que mudar. */
export default function Approve({ token }: { token: string }) {
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [offer, setOffer] = useState('');
  const [text, setText] = useState('');
  const [by, setBy] = useState(() => {
    try {
      return localStorage.getItem('aprovar:nome') || '';
    } catch {
      return '';
    }
  });
  const [done, setDone] = useState('');
  useEffect(() => {
    fetch('/api/aprovar/' + token)
      .then(async (r) => {
        const d = (await r.json()) as View & { error?: string };
        if (!r.ok) throw Error(d.error || 'Link indisponível.');
        setView(d);
      })
      .catch((e) => setError(e.message));
  }, [token]);
  async function send(action: 'aprovar' | 'comentar') {
    setBusy(true);
    setError('');
    try {
      try {
        localStorage.setItem('aprovar:nome', by);
      } catch {}
      const r = await fetch('/api/aprovar/' + token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          offer: offer ? Number(offer) : undefined,
          text: text.trim() || undefined,
          by: by.trim() || undefined,
        }),
      });
      const d = (await r.json()) as View & { error?: string };
      if (!r.ok) throw Error(d.error || 'Não foi possível enviar.');
      setView(d);
      setText('');
      setOffer('');
      setDone(
        action === 'aprovar'
          ? 'Encarte aprovado. Obrigado! A agência verá a sua aprovação.'
          : 'Comentário enviado para a agência.',
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (error && !view)
    return (
      <main className="approve">
        <h1>Aprovação do encarte</h1>
        <p className="notice" role="alert">
          {error}
        </p>
      </main>
    );
  if (!view)
    return (
      <main className="approve">
        <p>Carregando…</p>
      </main>
    );
  return (
    <main className="approve">
      <header>
        <h1>{view.name}</h1>
        {view.validity && <p>Validade: {view.validity}</p>}
        <span className={'approve-status ' + view.status}>
          {view.status === 'aprovado'
            ? 'Aprovado'
            : view.status === 'ajustes'
              ? 'Com pedidos de ajuste'
              : 'Aguardando sua aprovação'}
        </span>
      </header>
      {view.pages.map((p, i) => (
        <figure key={p.id}>
          <img
            src={`/api/aprovar/${token}/img/${p.id}`}
            alt={`Página ${i + 1} do encarte`}
            width={p.width}
            height={p.height}
          />
          {view.pages.length > 1 && <figcaption>Página {i + 1}</figcaption>}
        </figure>
      ))}
      <section className="approve-box">
        <h2>Está tudo certo?</h2>
        <label>
          Seu nome
          <input value={by} maxLength={80} onChange={(e) => setBy(e.target.value)} />
        </label>
        <button className="approve-ok" disabled={busy} onClick={() => void send('aprovar')}>
          ✓ Aprovar encarte
        </button>
        <h2>Precisa mudar algo?</h2>
        <label>
          Qual produto
          <select value={offer} onChange={(e) => setOffer(e.target.value)}>
            <option value="">Geral / vários</option>
            {view.offers.map((o) => (
              <option key={o.n} value={o.n}>
                {o.n}. {o.description} — {o.price}
              </option>
            ))}
          </select>
        </label>
        <label>
          O que mudar
          <textarea
            rows={3}
            maxLength={1000}
            value={text}
            placeholder="Ex.: o preço do arroz é 22,90"
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <button
          className="approve-fix"
          disabled={busy || !text.trim()}
          onClick={() => void send('comentar')}
        >
          Enviar pedido de ajuste
        </button>
        <p className="approve-done" role="status">
          {done}
        </p>
        {error && (
          <p className="notice" role="alert">
            {error}
          </p>
        )}
      </section>
      {view.comments.length > 0 && (
        <section className="approve-box">
          <h2>Pedidos enviados</h2>
          <ul>
            {view.comments.map((c, i) => (
              <li key={i}>
                <strong>
                  {c.offer
                    ? `${c.offer}. ${view.offers.find((o) => o.n === c.offer)?.description ?? ''}`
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
        </section>
      )}
    </main>
  );
}
