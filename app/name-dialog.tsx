'use client';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { parseTypedPrice, type Asset } from '@/lib/encarte';

/** Foto nova num bloco sem produto: pergunta o nome (e o preço) para cadastrar na hora. */
export default function NameDialog({
  photo,
  onSave,
  onClose,
}: {
  /** Foto colada ou enviada, para mostrar o que está sendo cadastrado. */
  photo?: File | Asset;
  onSave: (name: string, cents: number | null) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const preview = useMemo(
    () =>
      photo instanceof File
        ? URL.createObjectURL(photo)
        : photo
          ? '/api/assets/' + photo.id
          : undefined,
    [photo],
  );
  useEffect(
    () => () => {
      if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  const [price, setPrice] = useState('');
  const cents = price.trim() ? parseTypedPrice(price) : null;
  const invalid = Boolean(price.trim()) && cents === null;
  const submit = () => name.trim() && !invalid && onSave(name.trim(), cents);
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogTitle>Produto novo</DialogTitle>
        <DialogDescription>
          Que produto é esse? Ele já vai para a biblioteca com esta foto.
        </DialogDescription>
        {preview && <img src={preview} alt="" className="name-preview" />}
        <label className="field">
          <span>Nome do produto</span>
          <Input
            autoFocus
            value={name}
            placeholder="Ex.: Arroz Tio João 5kg"
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
        </label>
        <label className="field">
          <span>Preço (opcional)</span>
          <Input
            value={price}
            inputMode="decimal"
            placeholder="Ex.: 19,90"
            aria-invalid={invalid}
            onChange={(e) => setPrice(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
        </label>
        {invalid && <p className="small notice">Preço inválido. Use o formato 19,90.</p>}
        <div className="button-row">
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={!name.trim() || invalid} onClick={submit}>
            Cadastrar e colocar no bloco
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
