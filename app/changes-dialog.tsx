'use client';
import { useMemo, useState } from 'react';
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
  const changes = useMemo(
    () => parseChanges(text, edition.offers, products),
    [text, edition.offers, products],
  );
  const accepted = changes.filter(
    (c) => !off[c.id] && ['preco', 'remover', 'incluir'].includes(c.kind),
  );
  const count = (k: string) => accepted.filter((c) => c.kind === k).length;
  function apply() {
    const offers = applyChanges(edition.offers, accepted);
    const pendingNew = offers.some((o) => !o.assets.length || !o.confirmed);
    onApply(
      { ...edition, offers, stage: pendingNew ? 'catalog' : edition.stage },
      `${count('preco')} preços, ${count('remover')} saídas e ${count('incluir')} inclusões aplicados.`,
    );
  }
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogTitle>Atualizar &quot;{edition.name}&quot; só com as mudanças</DialogTitle>
        <DialogDescription>
          Cole só o que o cliente mandou. Preço de produto que já está no encarte vira preço novo;
          &quot;Tirar …&quot; ou &quot;… sai&quot; retira; &quot;Incluir …&quot; ou produto novo com
          preço entra no fim. Será criada uma cópia, o encarte original não muda.
        </DialogDescription>
        <Textarea
          aria-label="Mudanças recebidas"
          className="offer-input"
          placeholder={'Coca Cola 2L 8,99\nTirar Fanta Laranja 2L\nIncluir Guaraná 2L 6,99'}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        {changes.length > 0 && (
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
                      {c.kind === 'preco' && `R$ ${money(c.from)} → R$ ${money(c.offer?.cents)}`}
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
        )}
        <div className="button-row">
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={!accepted.length} onClick={apply}>
            Criar cópia com {accepted.length} {accepted.length === 1 ? 'mudança' : 'mudanças'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
