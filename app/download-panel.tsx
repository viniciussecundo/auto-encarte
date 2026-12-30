'use client';
import { STALE_MESSAGE } from '@/lib/stale';
import { useEffect, useState } from 'react';
import { Download, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { arrowNav, Choice, NumberField } from './fields';
import {
  ARTBOARD_MAX,
  ARTBOARD_PRESETS,
  estimateBytes,
  exportPlan,
  MOBILE,
  type Artboard,
  type ArtboardPreset,
  type ExportOptions,
  type Mold,
} from '@/lib/encarte';
import type { ExportDownload } from '@/lib/render';

const memoryKey = 'auto-encarte:baixar-v1';
const formatInfo = {
  png: 'PNG — melhor para WhatsApp e Instagram (sem perda)',
  jpg: 'JPG — arquivo mais leve',
  pdf: 'PDF — para enviar ou imprimir',
} as const;
type Pages = 'tudo' | 'esta' | 'selecao';
type Remembered = Pick<ExportOptions, 'format' | 'quality' | 'pdf' | 'scale' | 'separate'>;

const lightKey = 'auto-encarte:modo-leve';
/** Celular: gôndolas já começam no modo leve; o resto, só depois de uma falha por memória. */
function startLight(print?: boolean) {
  if (!MOBILE) return false;
  try {
    const saved = localStorage.getItem(lightKey);
    return saved ? saved === '1' : Boolean(print);
  } catch {
    return Boolean(print);
  }
}
function remembered(): Remembered | null {
  try {
    const v = JSON.parse(localStorage.getItem(memoryKey) || 'null');
    return v && ['png', 'jpg', 'pdf'].includes(v.format) ? v : null;
  } catch {
    return null;
  }
}
const mb = (bytes: number) =>
  bytes < 1e6 ? Math.max(1, Math.round(bytes / 1e3)) + ' KB' : (bytes / 1e6).toFixed(1) + ' MB';

/** Painel "Baixar": formato, tamanho da arte, qualidade e páginas, escolhidos na hora. */
export default function DownloadPanel({
  mold,
  pageCount,
  currentPage,
  onlyCurrent,
  print,
  busy,
  result,
  error,
  onExport,
  onClose,
}: {
  mold: Mold;
  pageCount: number;
  currentPage: number;
  /** Abre já em "Esta página" (ex.: botão Baixar da tela cheia). */
  onlyCurrent?: boolean;
  /** Gôndolas: abre sempre em PDF, sem herdar o PNG do encarte (ZIP no computador). */
  print?: boolean;
  busy: boolean;
  result: ExportDownload | null;
  /** Erro da última tentativa (mostrado aqui; fora, a janela o esconderia). */
  error?: string;
  onExport: (opts: ExportOptions) => void;
  onClose: () => void;
}) {
  const start = remembered();
  const [format, setFormat] = useState<ExportOptions['format']>(
    print ? 'pdf' : (start?.format ?? 'pdf'),
  );
  const [quality, setQuality] = useState<NonNullable<ExportOptions['quality']>>(
    start?.quality ?? 'alta',
  );
  const [pdfMode, setPdfMode] = useState<NonNullable<ExportOptions['pdf']>>(
    start?.pdf ?? 'digital',
  );
  const [scale, setScale] = useState(start?.scale ?? 1);
  // Gôndolas: no computador, um ZIP com um PDF por folha; no celular, um PDF só. No encarte vale
  // só para este download: lembrada, fazia o "Tudo" sair picado.
  const [separate, setSeparate] = useState(Boolean(print) && !MOBILE);
  const [light, setLight] = useState(() => startLight(print));
  const [remember, setRemember] = useState(Boolean(start));
  // Tamanho da arte: começa no do molde e só vale para este download.
  const moldPreset: ArtboardPreset = mold.artboard?.preset ?? 'original';
  const [preset, setPreset] = useState<ArtboardPreset | 'feed'>(moldPreset);
  const feed = preset === 'feed';
  const [custom, setCustom] = useState({
    width: mold.artboard?.width ?? mold.background.width,
    height: mold.artboard?.height ?? mold.background.height,
  });
  const [mode, setMode] = useState<Artboard['mode']>(mold.artboard?.mode ?? 'ajustar');
  const [pages, setPages] = useState<Pages>(onlyCurrent && pageCount > 1 ? 'esta' : 'tudo');
  const [selected, setSelected] = useState<number[]>([currentPage]);

  const artboard: Artboard | undefined =
    preset === 'original' || preset === 'feed'
      ? undefined
      : preset === 'custom'
        ? { preset, width: custom.width, height: custom.height, mode, band: mold.artboard?.band }
        : {
            preset,
            width: ARTBOARD_PRESETS[preset].width,
            height: ARTBOARD_PRESETS[preset].height,
            mode,
            band: mold.artboard?.band,
          };
  const pageList =
    pages === 'tudo'
      ? undefined
      : pages === 'esta'
        ? [currentPage]
        : [...selected].sort((a, b) => a - b);
  const opts: ExportOptions = {
    // Posts de Feed saem em imagem; PDF vira PNG.
    format: feed && format === 'pdf' ? 'png' : format,
    feed: feed || undefined,
    // Sem tamanho escolhido no painel, vale o do molde (o original fica igual ao de sempre).
    artboard: preset === moldPreset && !mold.artboard ? undefined : (artboard ?? originalOf(mold)),
    scale,
    quality,
    pdf: pdfMode,
    pages: pageList,
    separate,
    ...(light && { light }),
  };
  const plan = exportPlan(mold, opts);
  // O arquivo pronto só vale para as escolhas com que foi gerado.
  const key = JSON.stringify(opts);
  const [madeWith, setMadeWith] = useState<string | null>(null);
  const KIT = JSON.stringify({ kit: true });
  const fresh = result?.url && (madeWith === key || madeWith === KIT);
  /** Celular: menu do próprio aparelho (WhatsApp, Salvar em Arquivos, Imprimir). */
  const [shared, setShared] = useState<{ url: string; file: File } | null>(null);
  const [shareError, setShareError] = useState(false);
  const url = result?.url,
    filename = result?.filename;
  useEffect(() => {
    if (!url || !filename || !MOBILE || !navigator.canShare) return;
    let off = false;
    // O arquivo já fica em mãos: o iPhone só abre o menu na mesma hora do toque.
    void fetch(url)
      .then((r) => r.blob())
      .then((b) => {
        const file = new File([b], filename, { type: b.type });
        if (off || !navigator.canShare({ files: [file] })) return;
        setShareError(false);
        setShared({ url, file });
      })
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [url, filename]);
  const share = shared && shared.url === url ? shared.file : null;
  const count = pageList ? pageList.length : pageCount;
  const sizeLabel = feed ? '1080 × 1350' : `${plan.width} × ${plan.height}`;
  const ratioChanged =
    artboard &&
    Math.abs(artboard.width / artboard.height - mold.background.width / mold.background.height) >
      0.005;

  useEffect(() => {
    if (!remember || print) return;
    try {
      localStorage.setItem(
        memoryKey,
        JSON.stringify({ format, quality, pdf: pdfMode, scale } satisfies Remembered),
      );
    } catch {}
  }, [remember, print, format, quality, pdfMode, scale]);

  return (
    <Dialog open onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="download-panel max-w-md">
        <DialogTitle>Baixar</DialogTitle>
        <DialogDescription>
          Escolha como o arquivo vai sair. Nada aqui muda o molde.
        </DialogDescription>

        <Choice
          label="Formato de arquivo"
          value={format}
          onChange={(v) => setFormat(v as ExportOptions['format'])}
          options={(['png', 'jpg', 'pdf'] as const).map((f) => ({
            value: f,
            label: formatInfo[f],
          }))}
        />

        <Choice
          label="Tamanho da arte"
          value={preset}
          onChange={(v) => setPreset(v as ArtboardPreset | 'feed')}
          options={[
            {
              value: 'original',
              label: `Original do molde · ${mold.background.width} × ${mold.background.height}`,
            },
            ...Object.entries(ARTBOARD_PRESETS).map(([value, p]) => ({
              value,
              label: `${p.label} · ${p.width} × ${p.height}`,
            })),
            {
              value: 'feed',
              label: 'Posts de Feed como na Canva · 1080 × 1350 (vários por página)',
            },
            { value: 'custom', label: 'Personalizado' },
          ]}
        />
        {feed && (
          <p className="small">
            Cada página vira posts com o fundo da campanha (logo e selo), cerca de 3 linhas de
            ofertas e a validade, como no modelo ENCARTES FEED. Sai em PNG ou JPG, num ZIP.
          </p>
        )}
        {preset === 'custom' && (
          <div className="two-fields">
            {(['width', 'height'] as const).map((k) => (
              <NumberField
                key={k}
                label={k === 'width' ? 'Largura (px)' : 'Altura (px)'}
                min={1}
                max={ARTBOARD_MAX}
                value={custom[k]}
                onChange={(v) => setCustom((c) => ({ ...c, [k]: Math.round(v) }))}
              />
            ))}
          </div>
        )}
        {ratioChanged && !feed && (
          <div
            className="dl-group"
            role="radiogroup"
            onKeyDown={arrowNav}
            aria-label="Como encaixar a arte"
          >
            {(
              [
                ['ajustar', 'Ajustar', 'Arte inteira, com faixas'],
                ['preencher', 'Preencher', 'Ocupa tudo, corta as bordas'],
              ] as const
            ).map(([v, label, hint]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={mode === v}
                tabIndex={mode === v ? 0 : -1}
                onClick={() => setMode(v)}
              >
                <strong>{label}</strong>
                <small>{hint}</small>
              </button>
            ))}
          </div>
        )}

        {format !== 'pdf' && (
          <label className="field">
            <span>
              Tamanho{' '}
              <small>
                · {plan.width} × {plan.height} px
              </small>
            </span>
            <div className="dl-scale">
              <input
                type="range"
                min={1}
                max={2}
                step={0.25}
                value={scale}
                aria-label="Multiplicador de tamanho"
                onChange={(e) => setScale(Number(e.target.value))}
              />
              <output>{scale}×</output>
            </div>
          </label>
        )}

        <div className="field">
          <span>{format === 'pdf' ? 'Opções predefinidas' : 'Qualidade'}</span>
          {format === 'png' ? (
            <p className="small">PNG sai sempre sem perda; use o Tamanho para mais nitidez.</p>
          ) : format === 'jpg' ? (
            <div className="dl-group" role="radiogroup" onKeyDown={arrowNav} aria-label="Qualidade">
              {(
                [
                  ['compressao', 'Compressão'],
                  ['alta', 'Alta'],
                  ['maxima', 'Tamanho máximo'],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={quality === v}
                  tabIndex={quality === v ? 0 : -1}
                  onClick={() => setQuality(v)}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : (
            <div
              className="dl-group"
              role="radiogroup"
              onKeyDown={arrowNav}
              aria-label="Uso do PDF"
            >
              {(
                [
                  ['digital', 'Digital', 'Leve, para enviar'],
                  ['impressao', 'Impressão', '300 DPI na página'],
                ] as const
              ).map(([v, label, hint]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={pdfMode === v}
                  tabIndex={pdfMode === v ? 0 : -1}
                  onClick={() => setPdfMode(v)}
                >
                  <strong>{label}</strong>
                  <small>{hint}</small>
                </button>
              ))}
            </div>
          )}
        </div>

        {pageCount > 1 && (
          <div className="field">
            <span>Selecionar páginas</span>
            <div className="dl-group" role="radiogroup" onKeyDown={arrowNav} aria-label="Páginas">
              {(
                [
                  ['tudo', 'Tudo'],
                  ['esta', `Esta página (${currentPage + 1})`],
                  ['selecao', 'Seleção'],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={pages === v}
                  tabIndex={pages === v ? 0 : -1}
                  onClick={() => setPages(v)}
                >
                  {label}
                </button>
              ))}
            </div>
            {pages === 'selecao' && (
              <div className="slot-checks">
                {Array.from({ length: pageCount }, (_, i) => (
                  <label key={i}>
                    <input
                      type="checkbox"
                      checked={selected.includes(i)}
                      onChange={(e) =>
                        setSelected((s) =>
                          e.target.checked ? [...s, i] : s.filter((x) => x !== i),
                        )
                      }
                    />{' '}
                    {i + 1}
                  </label>
                ))}
              </div>
            )}
          </div>
        )}

        {format === 'pdf' && count > 1 && (
          <label className="dl-switch">
            <input
              type="checkbox"
              checked={separate}
              onChange={(e) => setSeparate(e.target.checked)}
            />
            Baixar páginas como arquivos separados
          </label>
        )}
        {count > 1 && (
          <p className="small dl-summary">
            {feed
              ? `Sai em 1 ZIP com pelo menos ${count} posts: páginas com muitas linhas viram mais de um post.`
              : opts.format === 'pdf' && !separate
                ? `Sai em 1 arquivo PDF com ${count} páginas.`
                : `Sai em 1 ZIP com ${count} arquivos separados${opts.format !== 'pdf' ? ' (imagem só tem 1 página por arquivo; escolha PDF para juntar tudo)' : ''}.`}
          </p>
        )}
        <label className="dl-switch">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
          />
          Lembrar estas escolhas neste computador
        </label>

        {MOBILE && (
          <label className="dl-switch">
            <input
              type="checkbox"
              checked={light}
              onChange={(e) => {
                setLight(e.target.checked);
                try {
                  localStorage.setItem(lightKey, e.target.checked ? '1' : '0');
                } catch {}
              }}
            />
            Modo leve (recomendado no celular: 200 DPI, gasta menos memória)
          </label>
        )}
        {plan.capped && !light && (
          <p className="notice small">
            Reduzido para {plan.width} × {plan.height} px: é o máximo que o navegador consegue
            gerar.
          </p>
        )}
        {fresh && result?.warnings.length ? (
          <details className="dl-warnings">
            <summary>{result.warnings.length} observações</summary>
            {result.warnings.map((w) => (
              <p key={w} className="small">
                {w}
              </p>
            ))}
          </details>
        ) : null}

        <div className="dl-actions">
          {fresh ? (
            <div className="export-ready" role="status" aria-live="polite">
              <strong>Seu arquivo está pronto</strong>
              <div className="button-row">
                {share && (
                  <Button
                    onClick={() => {
                      setShareError(false);
                      navigator.share({ files: [share] }).catch((e: unknown) => {
                        // Fechar o menu sem escolher não é erro.
                        if (!(e instanceof DOMException && e.name === 'AbortError'))
                          setShareError(true);
                      });
                    }}
                  >
                    <Share2 /> Salvar ou compartilhar
                  </Button>
                )}
                <a
                  className="backup-download export-download"
                  href={result.url}
                  download={result.filename}
                >
                  <Download size={16} /> Baixar arquivo agora
                </a>
                <a
                  className="backup-download export-download export-open"
                  href={result.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  Abrir para salvar
                </a>
              </div>
              {shareError && (
                <p className="small">
                  O celular não abriu o menu. Toque em “Baixar arquivo agora” ou “Abrir para
                  salvar”.
                </p>
              )}
            </div>
          ) : null}
          {error && (madeWith === key || madeWith === KIT) && !busy && !fresh ? (
            <p className="notice" role="alert">
              {error === STALE_MESSAGE ? error : 'Não foi possível gerar o arquivo: ' + error}
              {error === STALE_MESSAGE && (
                <Button variant="outline" onClick={() => location.reload()}>
                  Recarregar agora
                </Button>
              )}
            </p>
          ) : null}
          {(!fresh || madeWith === KIT) && (
            <Button
              className="dl-go"
              disabled={busy || (pages === 'selecao' && !selected.length)}
              onClick={() => {
                setMadeWith(key);
                onExport(opts);
              }}
            >
              {busy ? (
                'Gerando…'
              ) : (
                <>
                  <Download /> Baixar{' '}
                  {print && opts.format === 'pdf' ? (separate && count > 1 ? 'ZIP' : 'PDF') : ''} ·{' '}
                  {sizeLabel} px · ~{mb(estimateBytes(plan) * count)}
                </>
              )}
            </Button>
          )}
        </div>
        {!print && (
          <Button
            variant="outline"
            className="dl-kit"
            disabled={busy}
            onClick={() => {
              setMadeWith(KIT);
              onExport({ format: 'png', kit: true });
            }}
          >
            <Download size={16} /> Kit redes sociais: Feed + Story + Status (ZIP)
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
/** Tamanho original explícito, para trocar um molde com tamanho próprio de volta ao original. */
function originalOf(m: Mold): Artboard {
  return {
    preset: 'original',
    width: m.background.width,
    height: m.background.height,
    mode: 'ajustar',
  };
}
