import { request } from './client';
import { zip } from './zip';

type Row = Record<string, unknown>;
export type BackupDownload = {
  url?: string;
  filename: string;
  saved: boolean;
  produtos: number;
  moldes: number;
  edicoes: number;
  linhasRecords: number;
  linhasAssets: number;
  imagensBaixadas: number;
  falhas: string[];
};

/** Baixa banco (records e assets) e todas as imagens do armazenamento num único ZIP. */
export async function downloadBackup(onProgress: (message: string) => void) {
  const filename = 'backup-auto-encarte-' + new Date().toISOString().slice(0, 10) + '.zip';
  type SaveHandle = {
    createWritable: () => Promise<{
      write: (data: Blob) => Promise<void>;
      close: () => Promise<void>;
    }>;
  };
  type WindowWithSavePicker = Window & {
    showSaveFilePicker?: (options: {
      suggestedName: string;
      types: { description: string; accept: Record<string, string[]> }[];
    }) => Promise<SaveHandle>;
  };
  // Abrir o seletor agora, durante o clique do usuário, evita que o navegador
  // bloqueie o download depois que a coleta das imagens terminar.
  let saveHandle: Promise<SaveHandle | null> | null = null;
  const picker = (window as WindowWithSavePicker).showSaveFilePicker;
  if (picker) {
    try {
      saveHandle = picker
        .call(window, {
          suggestedName: filename,
          types: [{ description: 'Arquivo ZIP', accept: { 'application/zip': ['.zip'] } }],
        })
        .catch(() => null);
    } catch {
      saveHandle = Promise.resolve(null);
    }
  }
  const dump = await request<{ exportedAt: string; records: Row[]; assets: Row[] }>('/api/backup');
  const encoder = new TextEncoder();
  const files = [{ name: 'banco.json', data: encoder.encode(JSON.stringify(dump)) }];
  const failed: string[] = [];
  for (const [i, asset] of dump.assets.entries()) {
    const id = String(asset.id);
    if (i % 25 === 0) onProgress(`Baixando imagens: ${i} de ${dump.assets.length}`);
    try {
      const res = await fetch('/api/assets/' + encodeURIComponent(id));
      if (!res.ok) throw Error(String(res.status));
      files.push({ name: 'imagens/' + id, data: new Uint8Array(await res.arrayBuffer()) });
    } catch {
      failed.push(id);
    }
  }
  const count = (kind: string) => dump.records.filter((r) => r.kind === kind).length;
  const summary = {
    exportedAt: dump.exportedAt,
    produtos: count('products'),
    moldes: count('molds'),
    edicoes: count('editions'),
    linhasRecords: dump.records.length,
    linhasAssets: dump.assets.length,
    imagensBaixadas: dump.assets.length - failed.length,
    falhas: failed,
  };
  files.push({ name: 'resumo.json', data: encoder.encode(JSON.stringify(summary, null, 1)) });
  const blob = new Blob([zip(files) as BlobPart], { type: 'application/zip' });
  if (saveHandle) {
    const handle = await saveHandle;
    if (handle) {
      try {
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        return { ...summary, filename, saved: true };
      } catch {
        // If the browser cannot write the chosen file, offer a regular download link.
      }
    }
  }
  const url = URL.createObjectURL(blob);
  return {
    ...summary,
    url,
    filename,
    saved: false,
  };
}
