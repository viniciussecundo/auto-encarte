'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';

/** "+ Novo cliente…" em qualquer campo Cliente: só o nome; cadastra e já escolhe. */
export default function ClientDialog({
  onSave,
  onClose,
}: {
  onSave: (name: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const submit = () => name.trim() && onSave(name.trim());
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogTitle>Novo cliente</DialogTitle>
        <DialogDescription>Digite o nome. Ele já fica escolhido.</DialogDescription>
        <form
          className="client-add"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Input
            autoFocus
            aria-label="Nome do cliente"
            placeholder="Nome do cliente"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button type="submit" disabled={!name.trim()}>
            Cadastrar
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
