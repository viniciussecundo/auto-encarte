'use client';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Archive, Copy, MoveRight, MoreHorizontal, Settings2 } from 'lucide-react';
import { Choice } from './fields';
import {
  profileDays,
  flyerDays,
  dayLabel,
  profileMolds,
  duplicateVariant,
  bestCapacity,
  isSpecialDay,
} from '@/lib/mold-profiles';
import { clientOf, clientOptions, NEW_CLIENT, type Client, type Mold } from '@/lib/encarte';
const capacities = ['16', '20', '24', 'other'];
export function MoldSelection({
  molds,
  day,
  capacity,
  value,
  onDay,
  onCapacity,
  onSelect,
  onAdd,
  offerCount = 0,
  auto = false,
}: {
  molds: Mold[];
  day: string;
  capacity: string;
  value: string;
  onDay: (s: string) => void;
  onCapacity: (s: string) => void;
  onSelect: (s: string) => void;
  onAdd: () => void;
  offerCount?: number;
  auto?: boolean;
}) {
  const matches = profileMolds(molds, day, capacity);
  const fit = (cap: number) => {
    const pages = Math.ceil(offerCount / cap);
    return { cap, pages, empty: pages * cap - offerCount };
  };
  const special = isSpecialDay(day);
  const chosen = matches.find((m) => m.id === value) || matches[0];
  const best = bestCapacity(molds, day, offerCount);
  // Nos dias especiais a quantidade vem da campanha escolhida.
  const current = special
    ? chosen && fit(chosen.slots.length)
    : Number(capacity)
      ? fit(Number(capacity))
      : null;
  const describe = (f: { pages: number; empty: number }) =>
    (f.pages === 1 ? '1 página' : f.pages + ' páginas') +
    (f.empty ? ' · ' + (f.empty === 1 ? '1 espaço vazio' : f.empty + ' espaços vazios') : '');
  return (
    <div className="mold-selection">
      <Choice
        label="1. Dia"
        value={day}
        onChange={onDay}
        options={flyerDays.map((d) => ({ value: d, label: dayLabel(d) }))}
      />
      {!special && (
        <Choice
          label="2. Quantidade de espaços"
          value={capacity}
          onChange={onCapacity}
          options={[16, 20, 24]
            .map((n) => ({ value: String(n), label: n + ' espaços' }))
            .concat([{ value: 'other', label: 'Outras quantidades' }])}
        />
      )}
      {matches.length ? (
        <Choice
          label={special ? '2. Campanha' : '3. Molde'}
          value={value}
          onChange={onSelect}
          options={matches.map((m) => ({
            value: m.id,
            label: m.name + ' · ' + m.slots.length + ' espaços',
          }))}
        />
      ) : (
        <div className="notice">
          <p>
            {special
              ? 'Nenhum molde de dia especial instalado.'
              : 'Nenhum molde ativo nesta opção.'}
          </p>
          <Button variant="outline" onClick={onAdd}>
            {special ? 'Instalar dias especiais' : 'Cadastrar molde nesta opção'}
          </Button>
        </div>
      )}
      {offerCount > 0 &&
        current &&
        matches.length > 0 &&
        (!special && best && best.cap !== current.cap && best.empty < current.empty ? (
          <div className="mold-hint warn">
            <p>
              {offerCount} ofertas em {current.cap} espaços: {describe(current)}. Com {best.cap}:{' '}
              {describe(best)}.
            </p>
            <Button size="sm" variant="outline" onClick={() => onCapacity(String(best.cap))}>
              Usar {best.cap} espaços
            </Button>
          </div>
        ) : (
          <div className="mold-hint">
            <p>
              {offerCount} ofertas: {describe(current)}.
              {auto && ' Quantidade de espaços escolhida automaticamente.'}
            </p>
          </div>
        ))}
    </div>
  );
}
export default function MoldProfiles({
  molds,
  day,
  onDay,
  busy,
  onUpload,
  onEdit,
  onArchive,
  onMove,
  clients,
  onClient,
  onNewClient,
}: {
  molds: Mold[];
  day: string;
  onDay: (d: string) => void;
  busy: boolean;
  onUpload: (file: File, day: string, n: number) => void;
  onEdit: (m: Mold) => void;
  onArchive: (m: Mold) => void;
  onMove: (m: Mold) => Promise<void>;
  /** Clientes para escolher a quem o molde pertence. */
  clients: Client[];
  onClient: (m: Mold, client: string) => void;
  /** Cadastra um cliente novo e devolve o id. */
  onNewClient: (done: (id: string) => void) => void;
}) {
  const [moving, setMoving] = useState<Mold | null>(null),
    [moveDay, setMoveDay] = useState(day),
    [saving, setSaving] = useState(false),
    [moveError, setMoveError] = useState(''),
    [archived, setArchived] = useState(false),
    [copy, setCopy] = useState<Mold | null>(null),
    [target, setTarget] = useState(day),
    [capacity, setCapacity] = useState('24');
  const available = useMemo(
    () => capacities.map((cap) => ({ cap, count: profileMolds(molds, day, cap, archived).length })),
    [molds, day, archived],
  );
  const matches = profileMolds(molds, day, capacity, archived);
  async function move() {
    if (!moving) return;
    setSaving(true);
    setMoveError('');
    try {
      await onMove({ ...moving, day: moveDay });
      setMoving(null);
    } catch (e) {
      setMoveError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      {moving && (
        <Dialog open onOpenChange={(v) => !v && !saving && setMoving(null)}>
          <DialogContent>
            <DialogTitle>Mover molde para outro dia</DialogTitle>
            <DialogDescription>
              {moving.name} · {moving.slots.length} espaços. O fundo e os ajustes serão mantidos.
            </DialogDescription>
            <Choice
              label="Dia de destino"
              value={moveDay}
              onChange={setMoveDay}
              options={profileDays.map((d) => ({ value: d, label: dayLabel(d) }))}
            />
            {moveError && (
              <p role="alert" className="notice">
                {moveError}
              </p>
            )}
            <div className="button-row">
              <Button disabled={saving || moveDay === moving.day} onClick={() => void move()}>
                {saving ? 'Movendo…' : 'Mover molde'}
              </Button>
              <Button variant="ghost" disabled={saving} onClick={() => setMoving(null)}>
                Cancelar
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
      <div className="mold-profile-picker">
        <Choice
          label="Dia"
          value={day}
          onChange={onDay}
          options={profileDays.map((d) => ({ value: d, label: dayLabel(d) }))}
        />
        {!isSpecialDay(day) && (
          <div className="field">
            <span>Quantidade e variações</span>
            <div className="capacity-buttons">
              {available
                .sort((a, b) => Number(b.count > 0) - Number(a.count > 0))
                .map(({ cap, count }) => (
                  <Button
                    key={cap}
                    variant={capacity === cap ? 'default' : 'outline'}
                    aria-pressed={capacity === cap}
                    onClick={() => setCapacity(cap)}
                  >
                    {cap === 'other' ? 'Outras' : cap} <span>{count}</span>
                  </Button>
                ))}
            </div>
          </div>
        )}
        <Button variant="outline" onClick={() => setArchived(!archived)}>
          {archived ? 'Mostrar ativos' : 'Mostrar arquivados'}
        </Button>
      </div>
      {copy && (
        <section className="panel">
          <h2>Duplicar {copy.name}</h2>
          <Choice
            label="Dia da cópia"
            value={target}
            onChange={setTarget}
            options={profileDays.map((d) => ({ value: d, label: dayLabel(d) }))}
          />
          <div className="button-row">
            <Button
              onClick={() => {
                onEdit(duplicateVariant(copy, target));
                setCopy(null);
              }}
            >
              Configurar cópia
            </Button>
            <Button variant="ghost" onClick={() => setCopy(null)}>
              Cancelar
            </Button>
          </div>
        </section>
      )}
      <section className="profile-section">
        <div className="toolbar">
          <div>
            <p className="eyebrow">{dayLabel(day)}</p>
            <h2>
              {isSpecialDay(day)
                ? 'Campanhas e datas'
                : capacity === 'other'
                  ? 'Outras quantidades'
                  : capacity + ' espaços'}{' '}
              <span className="tag">{matches.length} variação(ões)</span>
            </h2>
          </div>
          {!archived && (
            <label className="upload-label">
              Adicionar molde
              <input
                aria-label="Adicionar molde"
                type="file"
                accept="image/png,image/jpeg"
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUpload(file, day, capacity === 'other' ? 24 : Number(capacity));
                  e.target.value = '';
                }}
              />
            </label>
          )}
        </div>
        {matches.length ? (
          <div className="card-grid mold-grid">
            {matches.map((m) => (
              <article className="panel mold-card" key={m.id}>
                <div className="mold-thumb">
                  <img loading="lazy" src={'/api/assets/' + m.background.id} alt={m.name} />
                </div>
                <div className="card-heading">
                  <div>
                    <h2>{m.name}</h2>
                    <p>
                      {dayLabel(day)} · {m.slots.length} espaços
                    </p>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" aria-label={'Mais ações para ' + m.name}>
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        disabled={busy}
                        onClick={() => {
                          setMoving(m);
                          setMoveDay(m.day);
                          setMoveError('');
                        }}
                      >
                        <MoveRight /> Mover para outro dia
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => {
                          setCopy(m);
                          setTarget(day);
                        }}
                      >
                        <Copy /> Duplicar
                      </DropdownMenuItem>
                      <DropdownMenuItem disabled={busy} onClick={() => onArchive(m)}>
                        <Archive /> {m.archived ? 'Restaurar' : 'Arquivar'}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                {clients.length > 0 && (
                  <Choice
                    label="Cliente"
                    value={clientOf(m)}
                    onChange={(v) =>
                      v === NEW_CLIENT
                        ? onNewClient((id) => onClient(m, id))
                        : v !== clientOf(m) && onClient(m, v)
                    }
                    options={clientOptions(clients)}
                  />
                )}
                <div className="card-actions">
                  <Button onClick={() => onEdit(m)}>
                    <Settings2 /> Configurar molde
                  </Button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="panel empty-state">
            <h2>Nenhuma variação nesta opção</h2>
            <p>Anexe um fundo correspondente à quantidade escolhida.</p>
          </div>
        )}
      </section>
    </>
  );
}
