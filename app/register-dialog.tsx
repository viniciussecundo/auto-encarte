'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Choice, TextField } from './fields';
import { clientOf, clientOptions, NEW_CLIENT, type Client, type Mold } from '@/lib/encarte';
import { flyerDays, dayLabel, GONDOLA_DAY } from '@/lib/mold-profiles';

export type RegisterValues = {
  kind: 'encarte' | 'gondola';
  name: string;
  client: string;
  day: string;
  file: File;
  /** Encarte: gôndola já cadastrada ('' = escolha automática pelo nome/dia). */
  gondolaId: string;
  /** Encarte: arte de gôndola nova enviada junto, vinculada a ele. */
  gondolaFile?: File;
};

const UPLOAD = '__enviar';

/** Cadastro direto pelo site: nome, cliente, gôndola e a arte em branco (PDF ou imagem). */
export default function RegisterDialog({
  kind,
  clients,
  client,
  molds,
  busy,
  onNewClient,
  onSubmit,
  onClose,
}: {
  kind: 'encarte' | 'gondola';
  clients: Client[];
  client: string;
  /** Todos os moldes (a lista de gôndolas segue o cliente escolhido aqui). */
  molds: Mold[];
  busy: boolean;
  onNewClient: (done: (id: string) => void) => void;
  onSubmit: (v: RegisterValues) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(''),
    [owner, setOwner] = useState(client),
    [day, setDay] = useState(flyerDays[0]),
    [gondolaId, setGondolaId] = useState(''),
    [file, setFile] = useState<File | null>(null),
    [gondolaFile, setGondolaFile] = useState<File | null>(null);
  const gondolas = molds.filter(
    (m) => m.day === GONDOLA_DAY && !m.archived && clientOf(m) === owner,
  );
  const encarte = kind === 'encarte';
  const ready = name.trim() && file && (!encarte || gondolaId !== UPLOAD || Boolean(gondolaFile));
  const pick = (set: (f: File | null) => void) => (e: React.ChangeEvent<HTMLInputElement>) =>
    set(e.target.files?.[0] ?? null);
  return (
    <Dialog open onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="register-dialog max-w-md">
        <DialogTitle>{encarte ? 'Cadastrar encarte' : 'Cadastrar gôndola'}</DialogTitle>
        <DialogDescription>
          {encarte
            ? 'Envie a arte em branco (só fundo e linhas da grade). O sistema acha o tamanho e os espaços.'
            : 'Envie a folha A4 em branco com os 2 cartazes. O sistema acha o cabeçalho, o espaço do produto e a faixa da validade.'}
        </DialogDescription>
        <TextField label="Nome" value={name} onChange={setName} />
        <Choice
          label="Cliente"
          value={owner}
          onChange={(v) => (v === NEW_CLIENT ? onNewClient(setOwner) : setOwner(v))}
          options={clientOptions(clients)}
        />
        {encarte && (
          <>
            <Choice
              label="Dia"
              value={day}
              onChange={setDay}
              options={flyerDays.map((d) => ({ value: d, label: dayLabel(d) }))}
            />
            <Choice
              label="Gôndola vinculada"
              value={gondolaId}
              onChange={setGondolaId}
              options={[
                { value: '', label: 'Automática (pelo nome ou dia)' },
                ...gondolas.map((m) => ({ value: m.id, label: m.name })),
                { value: UPLOAD, label: '+ Enviar arte de gôndola nova' },
              ]}
            />
            {gondolaId === UPLOAD && (
              <label className="field">
                <span>Arte da gôndola (PDF ou imagem, A4 com 2 cartazes)</span>
                <Input
                  type="file"
                  accept="application/pdf,image/png,image/jpeg"
                  onChange={pick(setGondolaFile)}
                />
              </label>
            )}
          </>
        )}
        <label className="field">
          <span>{encarte ? 'Arte do encarte' : 'Arte da gôndola'} (PDF, JPG ou PNG)</span>
          <Input
            type="file"
            accept="application/pdf,image/png,image/jpeg"
            onChange={pick(setFile)}
          />
        </label>
        <Button
          disabled={busy || !ready}
          onClick={() =>
            file &&
            onSubmit({
              kind,
              name: name.trim(),
              client: owner,
              day: encarte ? day : GONDOLA_DAY,
              file,
              gondolaId: gondolaId === UPLOAD ? '' : gondolaId,
              gondolaFile: gondolaId === UPLOAD ? (gondolaFile ?? undefined) : undefined,
            })
          }
        >
          {busy ? 'Lendo a arte…' : encarte ? 'Cadastrar encarte' : 'Cadastrar gôndola'}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
