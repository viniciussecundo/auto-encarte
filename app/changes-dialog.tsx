'use client';
import { useDeferredValue, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { applyChanges, parseChanges, type Edition, type Product } from '@/lib/encarte';

const label = {
  preco: 'Preço novo',
  remover: 'Tirar',
  incluir: 'Incluir',
  igual: 'Sem mudança',
  duvida: 'Conferir',
} as const;
const money = (c: number | null | undefined) =>
  c === null || c === undefined
    ? '—'
    : (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;

/** Atualiza um encarte pronto com uma lista parcial: preços novos, saídas e inclusões. */
export default function ChangesDialog({
  edition,
  products,
  onApply,
  onClose,
}: {
  edition: Edition;
  products: Product[];
  onApply: (next: Edition, summary: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState('');
  const [off, setOff] = useState<Record<string, boolean>>({});
  // Lista grande: a leitura fica para depois da digitação, sem travar o campo.
  const read = useDeferredValue(text);
  const changes = useMemo(
    () => parseChanges(read, edition.offers, products),
    [read, edition.offers, products],
  );
  const accepted = changes.filter(
    (c) => !off[c.id] && ['preco', 'remover', 'incluir'].includes(c.kind),
  );
  const count = (k: string) => accepted.filter((c) => c.kind === k).length;
  const doubts = changes.filter((c) => c.kind === 'duvida').length;
  function apply() {
    const offers = applyChanges(edition.offers, accepted);
    const pendingNew = offers.some((o) => !o.assets.length || !o.confirmed);
    onApply(
      { ...edition, offers, stage: pendingNew ? 'catalog' : edition.stage },
      `Mudanças aplicadas: ${many(count('preco'), 'preço', 'preços')}, ${many(count('remover'), 'saída', 'saídas')} e ${many(count('incluir'), 'inclusão', 'inclusões')}.`,
    );
  }
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className={'changes-dialog' + (changes.length ? ' with-list' : '')}>
        <DialogTitle>Atualizar &quot;{edition.name}&quot; só com as mudanças</DialogTitle>
        <DialogDescription>
          Cole só o que o cliente mandou. Preço de produto que já está no encarte vira preço novo;
          &quot;Tirar …&quot; ou &quot;… sai&quot; retira; &quot;Incluir …&quot; ou produto novo com
          preço entra no fim. Será criada uma cópia, o encarte original não muda.
        </DialogDescription>
        <div className="changes-body">
          <Textarea
            aria-label="Mudanças recebidas"
            className="offer-input"
            placeholder={'Coca Cola 2L 8,99\nTirar Fanta Laranja 2L\nIncluir Guaraná 2L 6,99'}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          {changes.length > 0 && (
            <section className="changes-result" aria-label="Mudanças encontradas">
              <p className="changes-count">
                {many(changes.length, 'linha lida', 'linhas lidas')}:{' '}
                {many(count('preco'), 'preço', 'preços')},{' '}
                {many(count('incluir'), 'inclusão', 'inclusões')},{' '}
                {many(count('remover'), 'saída', 'saídas')}
                {doubts > 0 && <strong> · {doubts} para conferir</strong>}
              </p>
              <ul className="imp-list">
                {changes.map((c) => {
                  const old = c.index !== undefined ? edition.offers[c.index] : null;
                  const selectable = ['preco', 'remover', 'incluir'].includes(c.kind);
                  return (
                    <li key={c.id} className={'imp-row' + (selectable && !off[c.id] ? ' on' : '')}>
                      <input
                        type="checkbox"
                        aria-label={'Aplicar: ' + c.line}
                        disabled={!selectable}
                        checked={selectable && !off[c.id]}
                        onChange={(e) => setOff((o) => ({ ...o, [c.id]: !e.target.checked }))}
                      />
                      <span className="imp-text">
                        <strong>
                          {label[c.kind]}: {old?.description || c.offer?.description || c.line}
                        </strong>
                        <small>
                          {c.kind === 'preco' &&
                            `R$ ${money(c.from)} → R$ ${money(c.offer?.cents)}`}
                          {c.kind === 'incluir' &&
                            `R$ ${money(c.offer?.cents)}${c.offer?.assets.length ? ' · foto encontrada' : ' · vai para conferir foto'}`}
                          {c.kind === 'igual' && 'Mesmo preço que já está no encarte.'}
                          {c.kind === 'remover' && 'Sai do encarte.'}
                          {c.kind === 'duvida' && c.note}
                        </small>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
        <div className="button-row">
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={!accepted.length || read !== text} onClick={apply}>
            Criar cópia com {accepted.length} {accepted.length === 1 ? 'mudança' : 'mudanças'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
