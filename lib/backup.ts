import { request } from './client';
import { zip } from './zip';

type Row = Record<string, unknown>;

/** Baixa banco (records e assets) e todas as imagens do armazenamento num único ZIP. */
export async function downloadBackup(onProgress: (message: string) => void) {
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
  const url = URL.createObjectURL(new Blob([zip(files) as BlobPart], { type: 'application/zip' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'backup-auto-encarte-' + dump.exportedAt.slice(0, 10) + '.zip';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return summary;
}
