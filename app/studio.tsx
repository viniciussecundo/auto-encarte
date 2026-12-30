'use client';
import { friendlyError } from '@/lib/stale';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/components/ui/alert-dialog';
import {
  Command,
  CommandInput,
  CommandList,
  CommandItem,
  CommandEmpty,
} from '@/components/ui/command';
import {
  SidebarProvider,
  Sidebar,
  SidebarContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
} from '@/components/ui/sidebar';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ShoppingBasket,
  Plus,
  Images,
  LayoutGrid,
  FolderOpen,
  ArrowRight,
  Save,
  Download,
  Check,
  ArrowUp,
  ArrowDown,
  Settings2,
  Maximize2,
  X,
  Undo2,
  Redo2,
  Rows2,
  Users,
  FileUp,
} from 'lucide-react';
import { arrowNav, Choice, NumberField, PriceInput, TextField } from './fields';
import CanvasPreview from './canvas-preview';
import OfferAdjustPanel from './offer-adjust';
import OfferStyle from './offer-style';
import ApprovalPanel from './approval-panel';
import LastEdition from './last-edition';
import ChangesDialog from './changes-dialog';
import BgRemover from './bg-remover';
import PhotoImport from './photo-import';
import DownloadPanel from './download-panel';
import NameDialog from './name-dialog';
import ClientDialog from './client-dialog';
import RegisterDialog, { type RegisterValues } from './register-dialog';
import MoldEditor from './mold-editor';
import MoldProfiles, { MoldSelection } from './mold-profiles';
import {
  profileDay,
  profileMolds,
  createVariant,
  dayLabel,
  todayDay,
  bestCapacity,
  SPECIAL_DAY,
  isSpecialDay,
  GONDOLA_DAY,
} from '@/lib/mold-profiles';
import ProductEditor from './product-editor';
import ProductLibrary from './product-library';
import HistoryView from './history-view';
import CatalogReview from './catalog-review';
import CanvaPanel from './canva-panel';
import ThemeSwitch, { savedTheme, type Theme } from './theme-switch';
import { request, save, upload, RequestError, deleteRecord } from '@/lib/client';
import {
  associate,
  applyCatalogProduct,
  refreshCatalog,
  normalize,
  splitProducts,
  parseList,
  cleanAdjust,
  fullAdjust,
  priceStyleOf,
  validityLine,
  pending,
  emptyOffer,
  gondolaOffers,
  gondolaSheets,
  newMold,
  DEFAULT_CLIENT,
  clientList,
  clientOf,
  clientOptions,
  NEW_CLIENT,
  type Client,
  type Badge,
  type Theme as ArtTheme,
  type Approval,
  slotColors,
  canSpan as canSpanAt,
  setHighlight,
  isSalgado,
  gondolaView as gondolaCard,
  gondolaAdjust,
  moveOffer as moveInList,
  clearOffer,
  parseTypedPrice,
  price,
  layoutPages,
  suggest,
  uid,
  type Mold,
  type Offer,
  type OfferAdjust,
  type Product,
  type Asset,
  type ExportOptions,
  type Edition,
} from '@/lib/encarte';
import { exportEdition, type ExportDownload } from '@/lib/render';
import { downloadBackup, type BackupDownload } from '@/lib/backup';
import { sample } from '@/lib/sample';
import { importedMold } from '@/lib/import';
import { createHistory } from '@/lib/history';
import { PROMO_MOLDS } from '@/lib/promo-molds';
import { GONDOLA_MOLDS, fitGondola, gondolaLayout, gondolaSlug } from '@/lib/gondola-molds';
import { MOBILE, saleUnit } from '@/lib/encarte';
import { APP_VERSION } from '@/lib/version';
type Data = {
  products: Product[];
  molds: Mold[];
  clients?: Client[];
  badges?: Badge[];
  themes?: ArtTheme[];
  approvals?: Approval[];
  editions: Edition[];
  warnings?: string[];
  user: { email: string; name: string };
};
const emptyOffers: Offer[] = [];
const emptyProducts: Product[] = [];
/** Aplica a mudança no molde do encarte e nas grades próprias das páginas. */
function eachMold(e: Edition, fn: (m: Mold) => Mold): Edition {
  return { ...e, mold: fn(e.mold), pageMolds: e.pageMolds?.map((m) => (m ? fn(m) : m)) };
}
const EDITION_DRAFT = 'auto-encarte-edition-v1';
function clearDrafts() {
  try {
    localStorage.removeItem('auto-encarte-draft-v1');
    localStorage.removeItem(EDITION_DRAFT);
  } catch {}
}
export default function Studio() {
  const [moldDay, setMoldDay] = useState(todayDay),
    [capacity, setCapacity] = useState('24'),
    [capacityTouched, setCapacityTouched] = useState(false),
    [previousValidity, setPreviousValidity] = useState(''),
    [profile, setProfile] = useState('Segunda-feira');
  const [productStatus, setProductStatus] = useState('pending');
  const [productOrigin, setProductOrigin] = useState<string | null>(null);
  /** O que fazer se a pessoa aceitar descartar o que não foi salvo. */
  const [discard, setDiscard] = useState<(() => void) | null>(null);
  const [data, setData] = useState<Data | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [status, setStatus] = useState(''),
    [auth, setAuth] = useState(0),
    [view, setView] = useState('new'),
    // Cliente escolhido no topo do menu: filtra moldes, gôndolas e encartes.
    [client, setClientState] = useState(() => {
      try {
        return localStorage.getItem('auto-encarte:cliente') || DEFAULT_CLIENT;
      } catch {
        return DEFAULT_CLIENT;
      }
    }),
    [newClient, setNewClient] = useState(''),
    [renaming, setRenaming] = useState(''),
    [linked, setLinked] = useState(''),
    // Cadastro rápido de cliente ("+ Novo cliente…"): o que fazer com o id criado.
    [askClient, setAskClient] = useState<((id: string) => void) | null>(null),
    [registering, setRegistering] = useState<'encarte' | 'gondola' | null>(null),
    [onlyCurrent, setOnlyCurrent] = useState(false),
    [edition, setEdition] = useState<Edition | null>(null),
    [text, setText] = useState(''),
    [importing, setImporting] = useState(''),
    [name, setName] = useState(''),
    [validity, setValidity] = useState(''),
    [moldId, setMoldId] = useState(''),
    [page, setPage] = useState(0),
    [busy, setBusy] = useState(false),
    [dirty, setDirty] = useState(false),
    [backupFile, setBackupFile] = useState<BackupDownload | null>(null),
    [exportFile, setExportFile] = useState<ExportDownload | null>(null),
    [downloadOpen, setDownloadOpen] = useState(false),
    [gondolaOpen, setGondolaOpen] = useState(false),
    [gondolaView, setGondolaView] = useState(false),
    /** Celular: a montagem mostra a lista ou a prévia, uma de cada vez. */
    [pane, setPane] = useState<'lista' | 'previa'>('lista'),
    [gondolaPage, setGondolaPage] = useState(0),
    [editingMold, setEditingMold] = useState<{
      mold: Mold;
      edition: boolean;
      gondola?: boolean;
      /** Grade própria desta página do encarte. */
      page?: number;
    } | null>(null),
    [adjusting, setAdjusting] = useState<number | null>(null),
    [zoom, setZoom] = useState(1),
    [fullscreen, setFullscreen] = useState(false),
    [photoImport, setPhotoImport] = useState(false),
    [fsZoom, setFsZoom] = useState(1),
    [validityActive, setValidityActive] = useState(false),
    [theme, setTheme] = useState<Theme>('light'),
    [editingProduct, setEditingProduct] = useState<Product | 'new' | null>(null),
    [picker, setPicker] = useState<number | null>(null),
    [changesFor, setChangesFor] = useState<Edition | null>(null),
    [cutting, setCutting] = useState<Asset | null>(null),
    [dragging, setDragging] = useState(false),
    [naming, setNaming] = useState<{ index: number; incoming: Asset[] | File[] } | null>(null),
    [query, setQuery] = useState(''),
    [warnings, setWarnings] = useState<string[]>([]),
    [conflict, setConflict] = useState(false),
    [revision, setRevision] = useState(0),
    [recovered, setRecovered] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const d = await request<Data>('/api/data');
      setData(d);
      setAuth(0);
      setError('');
    } catch (e) {
      setError(friendlyError(e));
      if (e instanceof RequestError) setAuth(e.status);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => setTheme(savedTheme()), []);
  useEffect(
    () => () => {
      if (backupFile?.url) URL.revokeObjectURL(backupFile.url);
    },
    [backupFile],
  );
  useEffect(
    () => () => {
      if (exportFile?.url) URL.revokeObjectURL(exportFile.url);
    },
    [exportFile],
  );
  useEffect(() => {
    let active = true;
    request<Data>('/api/data')
      .then((d) => {
        if (active) {
          setData(d);
          setAuth(0);
        }
      })
      .catch((e) => {
        if (active) {
          setError(friendlyError(e));
          if (e instanceof RequestError) setAuth(e.status);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  // O celular fechou a página no meio de uma geração: explica e passa para o modo leve.
  useEffect(() => {
    try {
      const raw = localStorage.getItem('auto-encarte:gerando');
      if (!raw) return;
      localStorage.removeItem('auto-encarte:gerando');
      localStorage.setItem('auto-encarte:modo-leve', '1');
      const c = JSON.parse(raw) as { page: number; total: number };
      setError(
        `A página fechou enquanto gerava a folha ${c.page} de ${c.total}, provavelmente por falta de memória do celular. ` +
          'O modo leve foi ligado: abra o encarte e tente de novo. Se repetir, escolha “Seleção” e baixe menos folhas por vez.',
      );
    } catch {}
  }, []);
  useEffect(() => {
    try {
      const kept = localStorage.getItem(EDITION_DRAFT);
      if (kept) {
        const d = JSON.parse(kept) as { edition?: Edition; name?: string; validity?: string };
        if (d.edition?.id && Array.isArray(d.edition.offers)) {
          setEdition(d.edition);
          // Moldes e gôndolas são filtrados pelo cliente: acompanha o do encarte recuperado.
          setClientState(clientOf(d.edition));
          setName(d.name ?? d.edition.name);
          setValidity(d.validity ?? d.edition.validity);
          setText(d.edition.original || '');
          setView('new');
          setDirty(true);
          setRecovered(true);
          return;
        }
      }
      const raw = localStorage.getItem('auto-encarte-draft-v1');
      if (!raw) return;
      const draft = JSON.parse(raw) as {
        text?: string;
        name?: string;
        validity?: string;
        moldDay?: string;
        capacity?: string;
        moldId?: string;
      };
      if (draft.text) {
        setText(draft.text);
        setName(draft.name || '');
        setValidity(draft.validity || '');
        setMoldDay(draft.moldDay || 'Sábado');
        setCapacity(draft.capacity || '24');
        setCapacityTouched(true);
        setMoldId(draft.moldId || '');
        setDirty(true);
        setRecovered(true);
      }
    } catch {}
  }, []);
  const listCount = useMemo(() => (text.trim() ? parseList(text).length : 0), [text]);
  // Sem escolha manual, a quantidade de espaços segue o tamanho da lista.
  const clients = clientList(data?.clients ?? []);
  /** Id dos moldes prontos instalados para o cliente escolhido. */
  const seedId = (base: string) => (client === DEFAULT_CLIENT ? base : base + '--' + client);
  const myMolds = (data?.molds || []).filter((m) => clientOf(m) === client);
  function setClient(id: string) {
    setClientState(id);
    try {
      localStorage.setItem('auto-encarte:cliente', id);
    } catch {}
  }
  const autoCapacity = capacityTouched ? undefined : bestCapacity(myMolds, moldDay, listCount)?.cap;
  const effectiveCapacity = autoCapacity ? String(autoCapacity) : capacity;
  useEffect(() => {
    if (edition || !dirty) return;
    try {
      localStorage.setItem(
        'auto-encarte-draft-v1',
        JSON.stringify({ text, name, validity, moldDay, capacity: effectiveCapacity, moldId }),
      );
    } catch {}
  }, [edition, dirty, text, name, validity, moldDay, effectiveCapacity, moldId]);
  // Encarte aberto com alterações não salvas: guarda neste computador para recuperar.
  useEffect(() => {
    if (!edition || !dirty) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(EDITION_DRAFT, JSON.stringify({ edition, name, validity }));
      } catch {}
    }, 400);
    return () => clearTimeout(t);
  }, [edition, dirty, name, validity]);
  useEffect(() => {
    if (!dirty) return;
    const f = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', f);
    return () => window.removeEventListener('beforeunload', f);
  }, [dirty]);
  useEffect(() => {
    if (!status) return;
    // Tempo para ler: mensagens longas ficam mais.
    const timer = setTimeout(() => setStatus(''), Math.max(5000, status.length * 90));
    return () => clearTimeout(timer);
  }, [status]);
  const availableMolds = profileMolds(myMolds, moldDay, effectiveCapacity);
  const selectedMold = availableMolds.find((m) => m.id === moldId) || availableMolds[0];
  const currentMold = edition?.mold || selectedMold;
  // Cada página com a sua grade (pageMolds); sem grade própria, a do encarte.
  const layout = useMemo(
    () =>
      edition && edition.mold.slots.length
        ? layoutPages(edition.offers, edition.mold, edition.pageMolds)
        : [],
    [edition],
  );
  const chunks = useMemo(
    () => (layout.length ? layout.map((p) => p.offers) : [emptyOffers]),
    [layout],
  );
  const pageIndex = Math.min(page, chunks.length - 1);
  const currentOffers = chunks[pageIndex] || emptyOffers;
  const pageMold = layout[pageIndex]?.mold ?? currentMold;
  const ownGrid = Boolean(edition?.pageMolds?.[pageIndex]);
  // Ajuste por produto: só na montagem, e só para produtos da página exibida.
  const layoutStage = Boolean(edition && edition.stage !== 'catalog');
  const pageStart = layout[pageIndex]?.start ?? 0;
  const adjustingOffer =
    adjusting !== null && adjusting >= pageStart && adjusting < pageStart + currentOffers.length
      ? edition?.offers[adjusting]
      : undefined;
  const activeLocal = adjustingOffer ? (adjusting ?? 0) - pageStart : null;
  const allProducts = data?.products ?? emptyProducts;
  const products = useMemo(() => allProducts.filter((p) => !p.deletedAt), [allProducts]);
  const unresolved = edition?.offers.filter(pending).length || 0;
  useEffect(() => {
    if (!recovered) return;
    const timer = setTimeout(() => setRecovered(false), 8000);
    return () => clearTimeout(timer);
  }, [recovered]);
  // Trocar de etapa tira da tela o botão clicado: sem isto o foco do teclado se perdia.
  const place = view + '|' + (edition?.stage ?? '') + '|' + (editingMold ? 'molde' : '');
  const placed = useRef(place);
  useEffect(() => {
    if (placed.current === place) return;
    placed.current = place;
    if (document.activeElement && document.activeElement !== document.body) return;
    document.getElementById('conteudo')?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [place]);
  /** Esc na tela cheia: primeiro fecha o painel do produto, depois a tela. */
  const closeTop = useRef(() => {});
  useEffect(() => {
    closeTop.current = () => {
      if (adjusting !== null || validityActive) {
        setAdjusting(null);
        setValidityActive(false);
      } else setFullscreen(false);
    };
  });
  useEffect(() => {
    if (!fullscreen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // O resto da página sai do teclado e do leitor de tela; ao fechar, o foco volta ao botão.
    const opener = document.activeElement as HTMLElement | null;
    const behind = document.querySelectorAll('.studio > header, .studio > .workspace');
    behind.forEach((el) => el.setAttribute('inert', ''));
    document.querySelector<HTMLElement>('.fs-editor')?.focus();
    const key = (e: KeyboardEvent) => {
      // Esc de uma janela ou lista aberta por cima fecha só ela.
      if (e.key !== 'Escape' || e.defaultPrevented || e.target instanceof HTMLInputElement) return;
      if (document.querySelector('[role="dialog"]:not(.fs-editor), [role="alertdialog"]')) return;
      closeTop.current();
    };
    window.addEventListener('keydown', key);
    return () => {
      behind.forEach((el) => el.removeAttribute('inert'));
      if (opener?.isConnected) opener.focus();
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', key);
    };
  }, [fullscreen]);
  // Selecionar um produto na prévia leva a lista da esquerda direto ao card dele.
  useEffect(() => {
    if (adjusting === null || fullscreen) return;
    const frame = requestAnimationFrame(() => {
      const card = document.querySelector<HTMLElement>(`[data-offer-index="${adjusting}"]`);
      const list = card?.closest<HTMLElement>('.offer-list');
      if (!card || !list) return;
      const c = card.getBoundingClientRect(),
        l = list.getBoundingClientRect();
      const top = list.scrollTop + (c.top - l.top) - (list.clientHeight - c.height) / 2;
      list.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [adjusting, fullscreen, page]);
  // Celular: ao trocar de aba, a tela sobe até o começo do que foi aberto.
  const shownPane = useRef(pane);
  useEffect(() => {
    if (shownPane.current === pane) return;
    shownPane.current = pane;
    if (fullscreen || !window.matchMedia('(max-width: 1050px)').matches) return;
    // Produto escolhido na prévia: a lista abre no cartão dele, não no começo.
    const card =
      pane === 'lista' && adjusting !== null
        ? document.querySelector(`[data-offer-index="${adjusting}"]`)
        : null;
    if (card) return card.scrollIntoView({ block: 'center' });
    const target = pane === 'previa' ? '.mold-preview .preview-stage' : '.pane-switch + .work-grid';
    document.querySelector(target)?.scrollIntoView({ block: 'start' });
  }, [pane, fullscreen, adjusting]);
  // Só troca quando os avisos mudam, para não redesenhar a tela à toa.
  const onWarnings = useCallback(
    (w: string[]) => setWarnings((old) => (old.join('|') === w.join('|') ? old : w)),
    [],
  );
  const [history] = useState(() => createHistory<Edition>((a, b) => a.id === b.id));
  /** O que está na tela agora, para comparar quando um salvamento termina. */
  const latest = useRef({ edition, name, validity });
  useEffect(() => {
    latest.current = { edition, name, validity };
  });
  /**
   * Salvou: troca a cópia da tela pela do servidor. Se a pessoa continuou editando enquanto
   * salvava, o que ela fez fica (e continua pendente); só a versão do servidor é atualizada.
   */
  function keepSaved(sent: Edition, saved: Edition, sentName: string, sentValidity: string) {
    const now = latest.current;
    // Outro encarte foi aberto no meio do caminho: não mexe nele.
    if (now.edition && now.edition.id !== sent.id) return;
    const untouched =
      !now.edition ||
      (now.edition === sent && now.name === sentName && now.validity === sentValidity);
    if (!untouched) {
      setEdition((e) => (e ? { ...e, id: saved.id, version: saved.version } : e));
      return;
    }
    history.sync(saved);
    setEdition(saved);
    setName(saved.name);
    setValidity(saved.validity);
    setDirty(false);
    clearDrafts();
  }
  const canReview = Boolean(currentMold && text.trim() && validity.trim());
  /** Por que "Analisar catálogo" está desligado, dito na tela. */
  const lacks = [
    !currentMold && 'um molde',
    !validity.trim() && 'a validade',
    !text.trim() && 'a lista de ofertas',
  ].filter(Boolean);
  const missing = lacks.length
    ? 'Falta ' + lacks.join(', ').replace(/, ([^,]*)$/, ' e $1') + '.'
    : '';
  const review = async (value = text) => {
    if (!currentMold) throw Error('Cadastre ou escolha um molde.');
    if (!value.trim()) throw Error('Cole a lista de ofertas.');
    if (!validity.trim()) throw Error('Informe a validade das ofertas.');
    const offers = associate(parseList(value), products);
    if (offers.length > 500) throw Error('Use até 500 ofertas por edição.');
    const draft: Edition = {
      id: uid(),
      name: name.trim() || 'Encarte ' + new Date().toLocaleDateString('pt-BR'),
      validity,
      original: value,
      mold: structuredClone(currentMold),
      offers,
      stage: 'catalog',
      client,
      // As gôndolas saem junto com o encarte; quem não quer, desliga na montagem. Sem gravar o
      // modelo, ele acompanha o dia, a campanha e a validade até alguém escolher outro.
      ...(myMolds.some((m) => m.day === GONDOLA_DAY && !m.archived) && { gondola: { on: true } }),
      version: 0,
    };
    setEdition(draft);
    setName(draft.name);
    setEditingMold(null);
    setText(value);
    setPage(0);
    setDirty(true);
    setView('new');
    try {
      const saved = await save<Edition>('editions', draft);
      setData((d) => (d ? { ...d, editions: [saved, ...d.editions] } : d));
      keepSaved(draft, saved, draft.name, draft.validity);
      setStatus('Rascunho salvo online. Confira o catálogo.');
    } catch {
      setStatus(
        'A conferência está preservada neste computador. Salve novamente quando a conexão voltar.',
      );
    }
    return offers.length;
  };
  useEffect(() => {
    const context = (
      document as unknown as {
        modelContext?: {
          registerTool: (t: unknown, o: { signal: AbortSignal }) => Promise<void> | void;
        };
      }
    ).modelContext;
    if (!context) return;
    const controller = new AbortController();
    try {
      void Promise.resolve(
        context.registerTool(
          {
            name: 'stage_offer_list',
            description:
              'Prepara a lista de ofertas para revisão no molde selecionado e salva um rascunho online.',
            inputSchema: {
              type: 'object',
              properties: { text: { type: 'string' } },
              required: ['text'],
              additionalProperties: false,
            },
            annotations: { readOnlyHint: false },
            execute: async (input: unknown) => {
              if (
                !input ||
                typeof input !== 'object' ||
                !('text' in input) ||
                typeof input.text !== 'string' ||
                input.text.length > 100000
              )
                throw Error('Informe uma lista válida.');
              return { offers: await review(input.text), status: 'revisao' };
            },
          },
          { signal: controller.signal },
        ),
      ).catch(() => {});
    } catch {}
    return () => controller.abort();
  }, [currentMold, data, name, validity]);

  useEffect(() => {
    const context = (
      document as unknown as {
        modelContext?: {
          registerTool: (t: unknown, o: { signal: AbortSignal }) => Promise<void> | void;
        };
      }
    ).modelContext;
    if (!context || !data) return;
    const controller = new AbortController();
    const definitions = [
      {
        name: 'list_catalog_products',
        description:
          'Consulta produtos cadastrados no Auto Encarte. Aceita busca, status e paginação; sem parâmetros mantém a consulta ampla.',
        inputSchema: {
          type: 'object',
          properties: {
            q: { type: 'string' },
            status: { type: 'string', enum: ['all', 'ready', 'pending', 'archived', 'trash'] },
            cursor: { type: 'number', minimum: 0 },
            limit: { type: 'number', minimum: 1, maximum: 100 },
          },
          additionalProperties: false,
        },
        annotations: { readOnlyHint: true },
        execute: async (input: unknown) => {
          const value = (input && typeof input === 'object' ? input : {}) as {
            q?: string;
            status?: string;
            cursor?: number;
            limit?: number;
          };
          const params = new URLSearchParams({
            q: value.q || '',
            status: value.status || 'all',
            cursor: String(value.cursor || 0),
            limit: String(value.limit || 100),
            sort: 'updated',
          });
          const current = await request<{
            items: Product[];
            total: number;
            nextCursor: string | null;
          }>('/api/products?' + params);
          return {
            products: current.items.map((p) => ({
              id: p.id,
              name: p.name,
              brand: p.brand,
              pack: p.pack,
              unit: p.unit,
              aliases: p.aliases,
              notes: p.notes || '',
              images: p.assets.length,
              archived: !!p.archived,
              inTrash: !!p.deletedAt,
            })),
            total: current.total,
            nextCursor: current.nextCursor,
          };
        },
      },
      {
        name: 'add_catalog_without_images',
        description:
          'Cadastra nomes e informações de produtos sem imagens, apenas quando o usuário pedir para adicionar produtos. Não altera existentes nem define preços. Repetições de nome exato são ignoradas.',
        inputSchema: {
          type: 'object',
          properties: {
            products: {
              type: 'array',
              maxItems: 100,
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  brand: { type: 'string' },
                  pack: { type: 'string' },
                  unit: { type: 'string' },
                  notes: { type: 'string' },
                },
                required: ['name', 'brand', 'pack', 'unit', 'notes'],
                additionalProperties: false,
              },
            },
          },
          required: ['products'],
          additionalProperties: false,
        },
        annotations: { readOnlyHint: false },
        execute: async (input: unknown) => {
          if (
            !input ||
            typeof input !== 'object' ||
            !('products' in input) ||
            !Array.isArray(input.products) ||
            input.products.length > 100
          )
            throw Error('Lista inválida.');
          const current = await request<Data>('/api/data');
          const added: string[] = [],
            skipped: string[] = [],
            failed: { name: string; error: string }[] = [];
          for (const raw of input.products) {
            if (!raw || typeof raw.name !== 'string' || !raw.name.trim())
              throw Error('Nome inválido.');
            const same = current.products.find((p) => normalize(p.name) === normalize(raw.name));
            if (same) {
              skipped.push(same.name);
              continue;
            }
            try {
              const normalized = normalize(raw.name);
              const hash = Array.from(
                new Uint8Array(
                  await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalized)),
                ),
              )
                .map((x) => x.toString(16).padStart(2, '0'))
                .join('');
              const saved = await save<Product>('products', {
                id: 'text-' + hash,
                name: raw.name.trim(),
                brand: raw.brand,
                pack: raw.pack,
                unit: raw.unit,
                notes: raw.notes,
                aliases: [],
                assets: [],
                version: 0,
              });
              current.products.push(saved);
              added.push(saved.name);
            } catch (e) {
              failed.push({ name: raw.name, error: (e as Error).message });
            }
          }
          setData(current);
          setStatus(added.length + ' produtos cadastrados com imagem pendente.');
          return { added, skipped, failed };
        },
      },
    ];
    for (const definition of definitions)
      void Promise.resolve(context.registerTool(definition, { signal: controller.signal })).catch(
        () => {},
      );
    return () => controller.abort();
  }, [data]);
  function patchOffer(index: number, patch: Partial<Offer>) {
    setEdition((prev) =>
      prev
        ? {
            ...prev,
            offers: prev.offers.map((o, i) => {
              if (i !== index) return o;
              const next = { ...o, ...patch };
              if (next.empty && (next.description.trim() || next.assets.length || next.cents)) {
                next.empty = false;
                next.covered = undefined;
              }
              return next;
            }),
          }
        : prev,
    );
    setDirty(true);
  }
  /** Fotos copiadas de uma oferta (Ctrl+C), para colar em outra (Ctrl+V). */
  const copiedOffer = useRef<Offer | null>(null);
  /** Saiu da aba depois de copiar? Então o que vier no Ctrl+V pode ser outra imagem. */
  const leftAfterCopy = useRef(false);
  useEffect(() => {
    const blur = () => (leftAfterCopy.current = true);
    window.addEventListener('blur', blur);
    return () => window.removeEventListener('blur', blur);
  }, []);
  /** Estilo do selo e tamanhos de selo e validade, direto na edição (valem só para este encarte). */
  function patchStyle(patch: Partial<Mold['style']>) {
    setEdition((e) => (e ? eachMold(e, (m) => ({ ...m, style: { ...m.style, ...patch } })) : e));
    setDirty(true);
  }
  function moveOffer(index: number, delta: -1 | 1) {
    if (!edition) return;
    const moved = moveInList(edition.offers, index, delta);
    if (!moved) return;
    setEdition({ ...edition, offers: moved.offers });
    // O painel de ajuste acompanha o produto, não a posição.
    if (adjusting !== null) {
      const id = edition.offers[adjusting]?.id;
      const at = moved.offers.findIndex((o) => o.id === id);
      setAdjusting(at < 0 ? null : at);
    }
    setDirty(true);
    setStatus('Oferta movida para a posição ' + (moved.index + 1) + '.');
  }
  function exportNow(opts: ExportOptions) {
    if (!edition || busy || !edition.offers.length) return;
    if (exportFile?.url) URL.revokeObjectURL(exportFile.url);
    setExportFile(null);
    void run(async () => {
      const file =
        (name || edition.name)
          .replace(/[./]+/g, '-')
          .replace(/[^\p{L}\p{N} _-]/gu, '')
          .slice(0, 100) || 'encarte';
      const result = opts.kit
        ? await (
            await import('@/lib/render')
          ).exportKit(edition.mold, edition.offers, validity, file, edition.pageMolds)
        : await exportEdition(
            edition.mold,
            edition.offers,
            validity,
            opts,
            file,
            edition.pageMolds,
          );
      setWarnings(result.warnings);
      setExportFile(result);
      setStatus(`Exportação pronta: ${result.filename}`);
    });
  }
  /** Gôndolas: as mesmas ofertas do encarte, 2 cartazes por folha no molde de gôndola. */
  // Na ordem da semana (a das artes da Canva); os criados à mão vão para o fim.
  const gondolaOrder = Object.values(GONDOLA_MOLDS).map((g) => g.name);
  const rank = (m: Mold) => (gondolaOrder.indexOf(m.name) + 1 || 99) as number;
  const gondolaMolds = myMolds
    .filter((m) => m.day === GONDOLA_DAY && !m.archived)
    .sort((a, b) => rank(a) - rank(b));
  // O layout ajustado neste encarte vale sobre o modelo da biblioteca.
  const gondolaMold = edition?.gondola?.on
    ? edition.gondola.mold ||
      gondolaMolds.find((m) => m.id === edition.gondola?.moldId) ||
      gondolaMolds.find((m) => m.id === gondolaForDay(edition.mold)) ||
      gondolaMolds[0]
    : undefined;
  const gondolaList = edition ? gondolaOffers(edition.offers) : [];
  // Modelos prontos que ainda faltam para este cliente (pelo nome, como na instalação).
  const missingGondolas = Object.values(GONDOLA_MOLDS)
    .map((g) => g.name)
    .filter((n) => !myMolds.some((m) => m.name === n && !m.archived));
  const salgadosMold = gondolaMolds.find(
    (m) => m.id === seedId('seed-gondola-festival-de-salgados'),
  );
  // O Festival de Salgados só vale em encarte que tem o festival: gôndola da Quarta Feirinha
  // ou algum molde (do encarte ou de uma página) com "salgado" no nome. Fora disso, calabresa,
  // bacon e defumados ficam na gôndola do próprio encarte.
  const withSalgados = Boolean(
    salgadosMold &&
      edition &&
      (gondolaMold?.id === seedId('seed-gondola-quarta-feirinha') ||
        [edition.mold, ...(edition.pageMolds ?? [])].some(
          (m) => m && normalize(m.name).includes('salgad'),
        )),
  );
  /** Modelo de cada cartaz: o escolhido na oferta, o Festival de Salgados para os salgados, ou o do encarte. */
  function gondolaModelFor(o: Offer): Mold | undefined {
    if (!gondolaMold || !edition) return gondolaMold;
    const own = (id: string) =>
      id === gondolaMold.id
        ? gondolaMold
        : edition.gondola?.molds?.[id] || gondolaMolds.find((m) => m.id === id);
    if (o.gondolaMoldId) return own(o.gondolaMoldId) || gondolaMold;
    if (withSalgados && salgadosMold && isSalgado(o.description))
      return own(salgadosMold.id) || gondolaMold;
    return gondolaMold;
  }
  const withValidityText = (m: Mold): Mold =>
    edition ? { ...m, style: { ...m.style, validityText: edition.mold.style.validityText } } : m;
  /** Sem modelo escolhido, a gôndola segue o dia (ou a campanha) do encarte. */
  function gondolaForDay(m: Mold) {
    return gondolaFor({ mold: m.name, day: m.day, name, validity, linked: m.gondolaId });
  }
  function gondolaFor(e: Parameters<typeof gondolaSlug>[0] & { linked?: string | null }) {
    // Gôndola vinculada no cadastro do encarte vale primeiro.
    if (e.linked && gondolaMolds.some((g) => g.id === e.linked)) return e.linked;
    return seedId('seed-gondola-' + gondolaSlug(e));
  }
  function setGondola(patch: Partial<NonNullable<Edition['gondola']>>) {
    setEdition((e) => (e ? { ...e, gondola: { on: false, ...e.gondola, ...patch } } : e));
    setDirty(true);
  }
  /** Layout ajustado: o modelo do encarte, ou o de uma folha com outro modelo (ex.: salgados). */
  function setGondolaMold(m: Mold) {
    if (gondolaMold && m.id !== gondolaMold.id)
      setEdition((e) =>
        e
          ? {
              ...e,
              gondola: { on: true, ...e.gondola, molds: { ...e.gondola?.molds, [m.id]: m } },
            }
          : e,
      );
    else setGondola({ moldId: m.id, mold: m });
    setDirty(true);
  }
  function exportGondolas(opts: ExportOptions) {
    if (!edition || busy || !gondolaMold || !gondolaList.length) return;
    if (exportFile?.url) URL.revokeObjectURL(exportFile.url);
    setExportFile(null);
    void run(async () => {
      // Cada folha com o seu modelo; folha incompleta completa com espaço vazio.
      const molds = gondolaSheetList.map((g) => withValidityText(g.mold));
      const cards = gondolaSheetList.flatMap((g) => [
        ...g.indexes.map((i) => gondolaCard(edition.offers[i])),
        ...Array.from({ length: g.mold.slots.length - g.indexes.length }, () => emptyOffer()),
      ]);
      const result = await exportEdition(
        molds[0],
        cards,
        validity,
        opts,
        ((name || edition.name)
          .replace(/[./]+/g, '-')
          .replace(/[^\p{L}\p{N} _-]/gu, '')
          .slice(0, 90) || 'encarte') + '-gondolas',
        molds,
      );
      setWarnings(result.warnings);
      setExportFile(result);
      setStatus(`Gôndolas prontas: ${result.filename}`);
    });
  }
  function showPending() {
    if (!edition) return;
    const index = edition.offers.findIndex(pending);
    if (index < 0) return;
    setPage(
      Math.max(
        0,
        layout.findIndex((p) => index >= p.start && index < p.start + p.offers.length),
      ),
    );
    setTimeout(() =>
      document
        .getElementById('offer-' + edition.offers[index].id)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
    );
  }
  // Desfazer/refazer: guarda os estados do encarte aberto.
  useSyncExternalStore(history.subscribe, history.snapshot, history.snapshot);
  useEffect(() => history.track(edition), [edition, history]);
  function undo(redo = false) {
    const v = redo ? history.redo() : history.undo();
    if (!v) return;
    // Mantém a versão do servidor: o histórico guarda cópias anteriores ao último salvar.
    setEdition((cur) => (cur && cur.id === v.id ? { ...v, version: cur.version } : v));
    setDirty(true);
    setStatus(redo ? 'Refeito.' : 'Desfeito.');
  }
  const shortcuts = useRef<(e: KeyboardEvent) => void>(() => {});
  const onShortcut = (e: KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || !edition || view !== 'new') return;
    // No editor de layout os atalhos são dele (senão desfaziam o encarte por trás).
    if (editingMold) return;
    // A tela cheia não é uma janela que bloqueia: atalhos continuam valendo nela.
    if (document.querySelector('[role="dialog"]:not(.fs-editor)')) return;
    const key = e.key.toLowerCase();
    const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
    if ((key === 'z' || key === 'y') && !typing) {
      e.preventDefault();
      undo(key === 'y' || e.shiftKey);
    } else if (key === 's') {
      e.preventDefault();
      if (!busy) void saveEdition();
    } else if (key === 'e' && edition.stage !== 'catalog') {
      e.preventDefault();
      setDownloadOpen(true);
    }
  };
  useEffect(() => {
    shortcuts.current = onShortcut;
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => shortcuts.current(e);
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);
  /** Ctrl+C / Ctrl+V de fotos: na janela de imagens, ou na oferta selecionada na montagem. */
  const clip = useRef<{ copy: (e: ClipboardEvent) => void; paste: (e: ClipboardEvent) => void }>({
    copy: () => {},
    paste: () => {},
  });
  const typingTarget = (t: EventTarget | null) =>
    t instanceof HTMLInputElement ||
    t instanceof HTMLTextAreaElement ||
    (t instanceof HTMLElement && t.isContentEditable);
  /** Bloco da arte sob o mouse (página atual); colar vai para ele. */
  const hoveredSlot = useRef<number | null>(null);
  const target = () =>
    picker !== null
      ? picker
      : edition?.stage === 'layout'
        ? (hoveredSlot.current ?? adjusting)
        : null;
  useEffect(() => {
    clip.current = {
      copy: (e) => {
        const i = target();
        // Com o mouse sobre a arte, o atalho é do bloco, mesmo com o cursor num campo.
        const overArt = hoveredSlot.current !== null;
        if (
          i === null ||
          !edition ||
          (!overArt && (typingTarget(e.target) || window.getSelection()?.toString()))
        )
          return;
        if (!edition.offers[i]?.assets.length) return;
        e.preventDefault();
        copyOffer(i);
      },
      paste: (e) => {
        const i = target();
        if (i === null || !edition || busy) return;
        // Imagens podem vir em `files` ou só em `items`, conforme o navegador e a origem.
        const data = e.clipboardData;
        const files = [
          ...Array.from(data?.files || []),
          ...Array.from(data?.items || [])
            .filter((it) => it.kind === 'file')
            .map((it) => it.getAsFile())
            .filter((f): f is File => Boolean(f)),
        ].filter((f, k, all) => f.type.startsWith('image/') && all.indexOf(f) === k);
        const copied = copiedOffer.current;
        const text = data?.getData('text/plain') ?? '';
        // Copiou aqui e colou aqui sem sair da aba: é o produto copiado.
        const overArt = hoveredSlot.current !== null;
        const internal =
          copied?.assets.length &&
          (overArt || !typingTarget(e.target)) &&
          !leftAfterCopy.current &&
          (files.length > 0 || text === copied.description);
        if (internal) {
          e.preventDefault();
          pasteCopied(i);
        } else if (files.length) {
          e.preventDefault();
          void addOfferAssets(i, files.slice(0, 1));
        }
      },
    };
  });
  useEffect(() => {
    const copy = (e: ClipboardEvent) => clip.current.copy(e);
    const paste = (e: ClipboardEvent) => clip.current.paste(e);
    window.addEventListener('copy', copy);
    window.addEventListener('paste', paste);
    return () => {
      window.removeEventListener('copy', copy);
      window.removeEventListener('paste', paste);
    };
  }, []);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    setStatus('');
    setConflict(false);
    try {
      await action();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  } /**
   * Coloca fotos novas (enviadas, arrastadas ou coladas) numa oferta e sempre salva no cadastro:
   * no produto ligado à oferta, ou num produto novo com o nome da oferta.
   */
  async function addOfferAssets(
    index: number,
    incoming: Asset[] | File[],
    named?: { name: string; cents: number | null },
  ) {
    if (!edition || !incoming.length) return;
    // Bloco vazio (ou além do fim da lista) também recebe foto: o espaço é criado na hora.
    const o = edition.offers[index] ?? emptyOffer();
    const description = (named?.name ?? o.description).trim();
    // Foto nova sem nome: pergunta o que é antes de cadastrar o produto.
    if (!description) {
      setNaming({ index, incoming });
      return;
    }
    await run(async () => {
      const assets: Asset[] = [];
      for (const item of incoming) {
        if (item instanceof File) {
          if (!item.type.startsWith('image/')) continue;
          setStatus('Enviando foto ' + (assets.length + 1) + '…');
          assets.push(await upload(item));
        } else assets.push(item);
      }
      if (!assets.length) throw Error('Nenhuma imagem encontrada para adicionar.');
      const merge = (list: Asset[]) =>
        [...list, ...assets]
          .filter((a, i, all) => all.findIndex((b) => b.id === a.id) === i)
          .slice(0, 8);
      const linked = products.find((p) => p.id === o.productId);
      const saved = await save<Product>(
        'products',
        linked
          ? { ...linked, assets: merge(linked.assets) }
          : {
              id: uid(),
              name: description.slice(0, 250),
              brand: '',
              pack: '',
              unit: o.unit,
              aliases: [],
              assets: merge([]),
              version: 0,
            },
      );
      updateProduct(saved);
      const added = merge(o.assets).length - o.assets.length;
      setEdition((prev) => {
        if (!prev) return prev;
        const offers = [...prev.offers];
        while (offers.length <= index) offers.push(emptyOffer());
        const x = offers[index];
        offers[index] = {
          ...x,
          description,
          cents: named ? (named.cents ?? x.cents) : x.cents,
          assets: merge(x.assets),
          productId: saved.id,
          confirmed: true,
          empty: false,
          covered: undefined,
        };
        return { ...prev, offers };
      });
      setDirty(true);
      const where = linked
        ? 'salvas no cadastro do produto.'
        : 'salvas num produto novo da biblioteca.';
      setStatus(
        added <= 0
          ? 'Essas fotos já estavam na oferta (limite de 8 fotos por oferta).'
          : added === 1
            ? '1 foto adicionada e ' + where.replace('salvas', 'salva')
            : added + ' fotos adicionadas e ' + where,
      );
    });
  }
  /**
   * Copia o produto do bloco: a foto vai para a área de transferência do computador (cola em
   * qualquer site ou app) e, dentro do encarte, colar traz o produto inteiro.
   */
  function copyOffer(index: number) {
    const o = edition?.offers[index];
    if (!o?.assets.length) return;
    copiedOffer.current = structuredClone(o);
    leftAfterCopy.current = false;
    const png = fetch('/api/assets/' + o.assets[0].id)
      .then((r) => r.blob())
      .then(async (blob) => {
        if (blob.type === 'image/png') return blob;
        // A área de transferência só aceita PNG: converte as outras imagens.
        const bitmap = await createImageBitmap(blob);
        const c = document.createElement('canvas');
        c.width = bitmap.width;
        c.height = bitmap.height;
        c.getContext('2d')!.drawImage(bitmap, 0, 0);
        return new Promise<Blob>((ok, fail) =>
          c.toBlob((b) => (b ? ok(b) : fail(Error('png'))), 'image/png'),
        );
      });
    const done = (image: boolean) =>
      setStatus(
        (image ? 'Foto copiada' : 'Produto copiado') +
          ': aponte para outro bloco e aperte Ctrl+V' +
          (image ? ', ou cole a foto em qualquer site.' : '.'),
      );
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write)
      navigator.clipboard
        .write([new ClipboardItem({ 'image/png': png })])
        .then(() => done(true))
        .catch(() => {
          void navigator.clipboard?.writeText(o.description).catch(() => {});
          done(false);
        });
    else {
      void navigator.clipboard?.writeText(o.description).catch(() => {});
      done(false);
    }
  }
  /** Cola as fotos copiadas; num bloco sem nome, cola o produto inteiro (nome, preço e cadastro). */
  function pasteCopied(index: number) {
    const src = copiedOffer.current;
    if (!edition || !src) return;
    const target = edition.offers[index];
    if (target?.description.trim()) return void addOfferAssets(index, src.assets);
    setEdition((prev) => {
      if (!prev) return prev;
      const offers = [...prev.offers];
      while (offers.length <= index) offers.push(emptyOffer());
      offers[index] = {
        ...structuredClone(src),
        id: offers[index].id,
        adjust: undefined,
        empty: false,
      };
      return { ...prev, offers };
    });
    setDirty(true);
    setStatus('Produto colado no bloco ' + (index + 1) + '.');
  }
  /** Lê imagens da área de transferência (botão "Colar imagem", útil no celular). */
  async function pasteFromClipboard(index: number) {
    try {
      const items = await navigator.clipboard.read();
      const files: File[] = [];
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith('image/'));
        if (type) files.push(new File([await item.getType(type)], 'colada.png', { type }));
      }
      if (copiedOffer.current?.assets.length && !leftAfterCopy.current) return pasteCopied(index);
      if (files.length) return void addOfferAssets(index, files);
      setError('Não há imagem copiada. Copie uma imagem e tente de novo.');
    } catch {
      setError('O navegador não liberou a área de transferência. Use Ctrl+V ou envie o arquivo.');
    }
  }

  async function importFolder(files: FileList | File[] | null, kind: 'products' | 'molds') {
    if (!files || !data) return;
    const selected = Array.from(files).filter((f) => /\.(png|jpe?g)$/i.test(f.name));
    await run(async () => {
      let count = 0;
      for (const file of selected) {
        const slug = file.name
          .replace(/\.[^.]+$/, '')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-');
        // Já instalado (para moldes: já instalado para o cliente escolhido).
        const seed =
          kind === 'molds' && client !== DEFAULT_CLIENT
            ? 'seed-' + slug + '--' + client
            : 'seed-' + slug;
        if (data[kind].some((x) => x.id === seed)) continue;
        setStatus('Importando ' + (count + 1) + ' de ' + selected.length + ': ' + file.name);
        const asset = await upload(file);
        if (kind === 'products') {
          const product: Product = {
            id: 'seed-' + slug,
            name: slug.replaceAll('-', ' '),
            brand: '',
            pack: '',
            unit: saleUnit(slug.replaceAll('-', ' ')),
            aliases: [],
            assets: [asset],
            version: 0,
          };
          updateProduct(await save('products', product));
        } else {
          const m = importedMold(asset, slug);
          // Os moldes prontos de outro cliente ganham id próprio (não sobrescrevem os do padrão).
          if (client !== DEFAULT_CLIENT && m.id.startsWith('seed-')) m.id += '--' + client;
          await saveMold({ ...m, client });
        }
        count++;
      }
      setStatus(
        count + ' ' + (kind === 'products' ? 'produtos importados.' : 'moldes importados.'),
      );
    });
  }
  /**
   * Instala os moldes de dias especiais que já vêm no site, sem escolher pasta. Os que já
   * existem (mesmo nome) não são duplicados: só passam para "Dias especiais" se estiverem
   * em outro dia, como os instalados antes desta categoria existir.
   */
  async function installPromos(gondolas = false) {
    const molds = myMolds;
    const files: File[] = [];
    let moved = 0,
      ok = false;
    await run(async () => {
      for (const [slug, promo] of Object.entries(gondolas ? GONDOLA_MOLDS : PROMO_MOLDS)) {
        const existing = molds.find((m) => m.name === promo.name && !m.archived);
        if (existing) {
          if (!gondolas && existing.day !== SPECIAL_DAY) {
            await saveMold({ ...existing, day: SPECIAL_DAY });
            moved++;
          }
          continue;
        }
        const r = await fetch('/promo/' + slug + '.jpg');
        if (!r.ok) throw Error('Não consegui carregar o fundo ' + slug + '.');
        files.push(new File([await r.blob()], slug + '.jpg', { type: 'image/jpeg' }));
      }
      ok = true;
    });
    if (!ok) return;
    if (files.length) await importFolder(files, 'molds');
    else
      setStatus(
        moved ? moved + ' moldes movidos para Dias especiais.' : 'Os moldes já estão instalados.',
      );
    if (gondolas) return;
    setMoldDay(SPECIAL_DAY);
    setProfile(SPECIAL_DAY);
  }
  function chooseCatalog(id: string, p: Product) {
    setEdition((e) => (e ? { ...e, offers: applyCatalogProduct(e.offers, id, p) } : e));
    setDirty(true);
  }
  function createForOffer(id: string, p?: Product) {
    const o = edition?.offers.find((o) => o.id === id);
    if (!o) return;
    setProductOrigin(id);
    setEditingProduct(
      p || {
        id: uid(),
        name: o.description.slice(0, 250),
        brand: '',
        pack: '',
        unit: o.unit,
        assets: [],
        aliases: [],
        version: 0,
      },
    );
    setPicker(null);
  }
  function productSaved(p: Product) {
    updateProduct(p);
    if (productOrigin) {
      setEdition((e) =>
        e
          ? {
              ...e,
              offers: refreshCatalog(applyCatalogProduct(e.offers, productOrigin, p), [
                p,
                ...products.filter((x) => x.id !== p.id),
              ]),
            }
          : e,
      );
      setDirty(true);
      setStatus(
        'Produto salvo na biblioteca e aplicado à lista. Salve o rascunho para guardar a montagem.',
      );
    } else setStatus('Produto salvo na biblioteca.');
  }
  /**
   * Troca KG/CADA da oferta e, se ela está ligada a um produto, grava no cadastro: das
   * próximas vezes o produto já vem certo quando a lista não disser a unidade.
   */
  async function setOfferUnit(index: number, unit: 'KG' | 'CADA') {
    const o = edition?.offers[index];
    if (!o) return;
    patchOffer(index, { unit });
    const p = o.productId ? data?.products.find((x) => x.id === o.productId) : undefined;
    if (!p || normalize(p.unit) === normalize(unit)) return;
    try {
      updateProduct(await save<Product>('products', { ...p, unit }));
      setStatus(`${p.name}: agora fica ${unit} no cadastro.`);
    } catch (e) {
      setError(friendlyError(e));
    }
  }
  function updateProduct(p: Product) {
    setData((d) => (d ? { ...d, products: [p, ...d.products.filter((x) => x.id !== p.id)] } : d));
    setRevision((v) => v + 1);
  }
  // Nomes dos clientes recém-criados (a lista do estado ainda não chegou ao callback).
  const clientNames = useRef<Record<string, string>>({});
  const clientName = (id: string) =>
    clients.find((c) => c.id === id)?.name ?? clientNames.current[id] ?? 'novo cliente';
  function newClientThen(done: (id: string) => void) {
    setAskClient(() => done);
  }
  async function saveClient(c: Client) {
    let saved: Client | undefined;
    await run(async () => {
      saved = await save<Client>('clients', c);
      clientNames.current[saved.id] = saved.name;
      setData((d) =>
        d ? { ...d, clients: [saved!, ...(d.clients ?? []).filter((x) => x.id !== saved!.id)] } : d,
      );
      setStatus('Cliente salvo: ' + saved.name + '.');
    });
    return saved;
  }
  /** Troca o cliente dono do molde (ou o arquiva, com `archived`), sem mexer no resto. */
  async function moveMoldTo(m: Mold, id: string, archived?: boolean) {
    await run(async () => {
      const saved = await save<Mold>('molds', {
        ...m,
        client: id,
        ...(archived !== undefined ? { archived } : {}),
      });
      setData((d) =>
        d ? { ...d, molds: [saved, ...d.molds.filter((x) => x.id !== saved.id)] } : d,
      );
      setStatus(
        archived
          ? 'Molde removido (arquivado). Ele pode ser restaurado em Moldes → Mostrar arquivados.'
          : 'Molde passou para o cliente ' + clientName(id) + '.',
      );
    });
  }
  /**
   * Cadastro pelo site: lê a arte em branco, envia como fundo e cria o molde com os espaços
   * achados. A gôndola enviada junto é criada antes e fica vinculada ao encarte.
   */
  async function registerArt(v: RegisterValues) {
    const { artToCanvas, canvasPixels, detectGrid, detectGondola } = await import('@/lib/register');
    const asFile = async (canvas: HTMLCanvasElement, base: string) =>
      new File(
        [await new Promise<Blob>((ok) => canvas.toBlob((b) => ok(b!), 'image/jpeg', 0.92))],
        base + '.jpg',
        { type: 'image/jpeg' },
      );
    const makeGondola = async (file: File, name: string) => {
      const { canvas } = await artToCanvas(file, 2480);
      const fit = detectGondola(canvasPixels(canvas, 794));
      if (!fit)
        throw Error(
          'Não achei os 2 cartazes na arte da gôndola. Envie a folha A4 em branco (cabeçalho, espaço do produto e faixa da validade).',
        );
      const asset = await upload(await asFile(canvas, 'gondola'));
      const g = fitGondola(name, fit);
      const m = newMold(asset, name);
      Object.assign(m, gondolaLayout(g));
      m.day = GONDOLA_DAY;
      m.client = v.client;
      m.style = {
        ...m.style,
        font: 'Poppins',
        size: 44,
        text: '#000000',
        priceStyle: 'caixa',
        validitySize: 160,
        priceBg: g.priceBg,
        priceText: '#FFDE59',
        validityColor: '#F6F6F6',
      };
      m.artboard = { preset: 'a4', width: 2480, height: 3508, mode: 'preencher' };
      return save<Mold>('molds', m);
    };
    await run(async () => {
      let saved: Mold;
      if (v.kind === 'gondola') {
        saved = await makeGondola(v.file, v.name);
        setStatus('Gôndola cadastrada: ' + saved.name + '. Confira os espaços e salve.');
      } else {
        let gondolaId = v.gondolaId || undefined;
        if (v.gondolaFile) {
          const g = await makeGondola(v.gondolaFile, 'Gôndola ' + v.name);
          setData((d) => (d ? { ...d, molds: [g, ...d.molds] } : d));
          gondolaId = g.id;
        }
        const { canvas, fromPdf } = await artToCanvas(v.file, 1250);
        const found = detectGrid(canvasPixels(canvas));
        const asset = await upload(fromPdf ? await asFile(canvas, 'encarte') : v.file);
        const m = newMold(asset, v.name);
        m.day = v.day;
        m.client = v.client;
        m.gondolaId = gondolaId;
        if (found) {
          m.slots = found.slots.map((x) => ({ id: uid(), ...x }));
          m.validity = found.validity;
        }
        m.style = {
          ...m.style,
          font: 'Poppins',
          size: Math.max(10, Math.round(asset.width * 0.0103 * 10) / 10),
          text: '#000000',
          priceBg: found?.priceBg ?? m.style.priceBg,
          priceText: '#FFDE59',
          validityColor: '#FFFFFF',
        };
        saved = await save<Mold>('molds', m);
        setStatus(
          found
            ? `Encarte cadastrado: ${found.slots.length} espaços em ${found.rows} linhas. Confira e salve.`
            : 'Não achei as linhas da grade: criei 24 espaços padrão. Ajuste no Configurar molde.',
        );
      }
      setData((d) =>
        d ? { ...d, molds: [saved, ...d.molds.filter((x) => x.id !== saved.id)] } : d,
      );
      setClient(v.client);
      setRegistering(null);
      // Abre o Configurar molde para conferir os espaços achados.
      setEditingMold({ mold: saved, edition: false });
    });
  }
  async function saveMold(m: Mold) {
    // Molde novo fica no cliente escolhido no topo do menu.
    const saved = await save<Mold>('molds', { ...m, client: m.client ?? client });
    setData((d) => (d ? { ...d, molds: [saved, ...d.molds.filter((x) => x.id !== saved.id)] } : d));
    setMoldId(saved.id);
    setMoldDay(profileDay(saved));
    setProfile(profileDay(saved));
    setCapacity([16, 20, 24].includes(saved.slots.length) ? String(saved.slots.length) : 'other');
    setStatus('Molde salvo. Configurações disponíveis nas próximas montagens.');
  }
  async function saveEdition(copy = false) {
    if (!edition) return;
    await run(async () => {
      try {
        const saved = await save<Edition>('editions', {
          ...edition,
          name: name.trim() || edition.name,
          validity,
          ...(copy ? { id: uid(), version: 0, name: (name || edition.name) + ' — cópia' } : {}),
        });
        setData((d) =>
          d ? { ...d, editions: [saved, ...d.editions.filter((e) => e.id !== saved.id)] } : d,
        );
        setRevision((v) => v + 1);
        keepSaved(edition, saved, name, validity);
        setStatus('Encarte salvo online.');
      } catch (e) {
        if (e instanceof RequestError && e.status === 409) setConflict(true);
        throw e;
      }
    });
  }
  async function remember(index: number) {
    const o = edition?.offers[index];
    if (!o?.productId) return;
    const p = products.find((p) => p.id === o.productId);
    if (!p) return;
    await run(async () => {
      const aliases = [...new Set([...p.aliases, o.description])];
      const saved = await save('products', { ...p, aliases });
      updateProduct(saved);
      patchOffer(index, { confirmed: true });
      setStatus('Associação salva para as próximas listas.');
    });
  }
  function pick(product: Product, append = false) {
    if (picker === null || !edition) return;
    const o = edition.offers[picker];
    if (edition.stage === 'catalog' && !append) {
      chooseCatalog(o.id, product);
      setPicker(null);
      return;
    }
    const assets = append
      ? [...o.assets, ...product.assets]
          .filter((a, i, all) => all.findIndex((b) => b.id === a.id) === i)
          .slice(0, 8)
      : structuredClone(product.assets);
    const parts = splitProducts(o.description);
    if (append && parts.length >= 3) {
      setError('Máximo de 3 produtos por bloco.');
      return;
    }
    const joined =
      append && !parts.some((x) => normalize(x) === normalize(product.name))
        ? [...parts, product.name].join(' / ')
        : o.description;
    patchOffer(picker, {
      ...(append ? { description: joined } : {}),
      assets,
      unit: append ? o.unit : product.unit,
      productId: append ? undefined : product.id,
      confirmed: false,
    });
    setPicker(null);
  }
  /** Volta a prévia ao começo ao trocar de encarte (página, painel aberto, gôndolas). */
  function resetStage() {
    setPage(0);
    setAdjusting(null);
    setValidityActive(false);
    setGondolaView(false);
    setGondolaPage(0);
    setPane('lista');
    setEditingMold(null);
    setConflict(false);
  }
  /** Só troca de encarte depois de confirmar, se houver alteração não salva. */
  function guard(action: () => void) {
    if (dirty && (edition || text.trim())) setDiscard(() => action);
    else action();
  }
  function newEdition() {
    resetStage();
    setEdition(null);
    setName('');
    setValidity('');
    setPreviousValidity('');
    setCapacityTouched(false);
    setMoldDay(todayDay());
    setText('');
    setDirty(false);
    setRecovered(false);
    clearDrafts();
    setView('new');
    setStatus('');
    setError('');
  }
  const title =
    view === 'new'
      ? edition
        ? edition.stage === 'catalog'
          ? 'Conferir catálogo'
          : 'Revisar encarte'
        : 'Novo encarte'
      : view === 'clients'
        ? 'Clientes'
        : view === 'molds'
          ? 'Moldes'
          : view === 'library'
            ? 'Biblioteca de produtos'
            : view === 'gondolas'
              ? 'Minhas gôndolas'
              : 'Meus encartes';
  const suggestions = picker !== null && edition ? suggest(edition.offers[picker], products) : [];
  const candidates = query
    ? products.filter(
        (p) =>
          !p.archived && normalize(p.name + ' ' + p.aliases.join(' ')).includes(normalize(query)),
      )
    : suggestions.map((x) => x.product);
  if (auth === 401 || auth === 403)
    return (
      <div className="login panel">
        <ShoppingBasket size={42} />
        <h1>Auto Encarte</h1>
        <p>
          {auth === 401
            ? 'Entre com sua conta do ChatGPT para acessar seus moldes e encartes.'
            : error}
        </p>
        <a
          className="login-link"
          href={
            auth === 401 ? '/signin-with-chatgpt?return_to=/' : '/signout-with-chatgpt?return_to=/'
          }
          target="_top"
        >
          {auth === 401 ? 'Entrar com ChatGPT' : 'Trocar de conta'}
        </a>
      </div>
    );
  const productCounts = {
    all: products.length,
    ready: products.filter((p) => !p.archived && p.assets.length > 0).length,
    pending: products.filter((p) => !p.archived && !p.assets.length).length,
    archived: products.filter((p) => p.archived).length,
    trash: allProducts.filter((p) => p.deletedAt).length,
  };
  // Prévia: o encarte ou as gôndolas geradas dele. Na gôndola cada cartaz aponta para a
  // oferta do encarte, então os ajustes valem para os dois.
  const showGondola = Boolean(gondolaView && gondolaMold && edition && layoutStage);
  const gondolaIndexes = edition
    ? edition.offers.flatMap((o, i) => (gondolaOffers([o]).length ? [i] : []))
    : [];
  const gondolaSheetList =
    gondolaMold && edition
      ? gondolaSheets(
          gondolaIndexes.map((i) => ({
            index: i,
            mold: gondolaModelFor(edition.offers[i]) ?? gondolaMold,
          })),
        )
      : [];
  const gondolaPages = Math.max(1, gondolaSheetList.length);
  const sheetAt = Math.min(gondolaPage, gondolaPages - 1);
  const sheet = gondolaSheetList[sheetAt];
  const sheetMold = sheet?.mold ?? gondolaMold;
  const stageMold = showGondola && sheetMold && edition ? withValidityText(sheetMold) : pageMold;
  const stageOffers =
    showGondola && edition
      ? (sheet?.indexes ?? []).map((i) => gondolaCard(edition.offers[i]))
      : currentOffers;
  const toIndex = (local: number) =>
    showGondola ? (sheet?.indexes[local] ?? 0) : pageStart + local;
  const stageActive = showGondola
    ? (() => {
        const at = adjusting === null || !sheet ? -1 : sheet.indexes.indexOf(adjusting);
        return at >= 0 ? at : null;
      })()
    : activeLocal;
  const panelOffer = showGondola
    ? stageActive !== null
      ? edition && gondolaCard(edition.offers[adjusting ?? 0])
      : undefined
    : adjustingOffer;
  /** Na gôndola o selo de preço tem ajuste próprio; foto e nome valem nos dois. */
  const setAdjust = (index: number, adjust: OfferAdjust | undefined) => {
    const o = edition?.offers[index];
    if (!o) return;
    patchOffer(index, showGondola ? gondolaAdjust(o, adjust) : { adjust });
  };
  const renderStage = (z: number, setZ: (n: number) => void, min = 1) =>
    stageMold ? (
      <div className="preview-stage">
        {edition?.gondola?.on && gondolaMold && layoutStage && (
          <div className="stage-switch" role="group" aria-label="O que mostrar">
            <span className="dl-group" role="radiogroup" aria-label="Prévia" onKeyDown={arrowNav}>
              {(
                [
                  [false, 'Encarte'],
                  [true, 'Gôndolas'],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={label}
                  type="button"
                  role="radio"
                  aria-checked={gondolaView === v}
                  tabIndex={gondolaView === v ? 0 : -1}
                  onClick={() => {
                    setGondolaView(v);
                    setAdjusting(null);
                    setValidityActive(false);
                  }}
                >
                  {label}
                </button>
              ))}
            </span>
            {showGondola && gondolaPages > 1 && (
              <span className="zoom-bar" role="group" aria-label="Folha da gôndola">
                <Button
                  size="sm"
                  variant="outline"
                  aria-label="Folha anterior"
                  disabled={sheetAt === 0}
                  onClick={() => {
                    setAdjusting(null);
                    setGondolaPage(sheetAt - 1);
                  }}
                >
                  ‹
                </Button>
                <span className="zoom-value">
                  {sheetAt + 1}/{gondolaPages}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  aria-label="Próxima folha"
                  disabled={sheetAt >= gondolaPages - 1}
                  onClick={() => {
                    setAdjusting(null);
                    setGondolaPage(sheetAt + 1);
                  }}
                >
                  ›
                </Button>
              </span>
            )}
            {showGondola && <small>Ajustes feitos aqui também valem no encarte.</small>}
          </div>
        )}
        {MOBILE && (gondolaOpen || downloadOpen) ? (
          // Celular: com a janela de baixar aberta, a prévia devolve a memória para a geração.
          <div
            aria-hidden="true"
            style={{
              aspectRatio: `${stageMold.background.width} / ${stageMold.background.height}`,
            }}
          />
        ) : (
          <CanvasPreview
            mold={stageMold}
            offers={stageOffers}
            validity={validity}
            onWarnings={onWarnings}
            activeOffer={stageActive}
            onOfferSelect={
              layoutStage
                ? (local) => {
                    setValidityActive(false);
                    // Bloco vazio no fim da lista: abre o espaço para receber foto ou produto.
                    if (
                      !showGondola &&
                      local !== null &&
                      edition &&
                      pageStart + local >= edition.offers.length
                    ) {
                      const index = pageStart + local;
                      setEdition((prev) => {
                        if (!prev) return prev;
                        const offers = [...prev.offers];
                        while (offers.length <= index) offers.push(emptyOffer());
                        return { ...prev, offers };
                      });
                      setDirty(true);
                    }
                    setAdjusting((now) =>
                      local === null || now === toIndex(local) ? null : toIndex(local),
                    );
                  }
                : undefined
            }
            onHoverSlot={(local) => {
              hoveredSlot.current = local === null ? null : toIndex(local);
            }}
            zoom={z}
            minZoom={min}
            onZoom={setZ}
            validityActive={validityActive && layoutStage}
            onValiditySelect={
              layoutStage
                ? (on) => {
                    setValidityActive(on);
                    if (on) setAdjusting(null);
                  }
                : undefined
            }
            onValidityChange={(v) => {
              if (showGondola && sheetMold) {
                // A faixa de cada cartaz anda junto com a do primeiro.
                const old = sheetMold.validity;
                const dx = v.x - old.x,
                  dy = v.y - old.y;
                setGondolaMold({
                  ...sheetMold,
                  validity: { x: v.x, y: v.y, w: v.w, h: v.h },
                  extraValidity: sheetMold.extraValidity?.map((b) => ({
                    ...b,
                    x: b.x + dx,
                    y: b.y + dy,
                    w: v.w,
                    h: v.h,
                  })),
                  style: { ...sheetMold.style, validitySize: Math.round(v.size) },
                });
                return;
              }
              const moved = (m: Mold): Mold => ({
                ...m,
                validity: { x: v.x, y: v.y, w: v.w, h: v.h },
                style: { ...m.style, validitySize: Math.round(v.size) },
              });
              // Página com grade própria: a validade muda só nela.
              setEdition((e) =>
                !e
                  ? e
                  : ownGrid && e.pageMolds?.[pageIndex]
                    ? {
                        ...e,
                        pageMolds: Object.assign([...e.pageMolds], {
                          [pageIndex]: moved(e.pageMolds[pageIndex]!),
                        }),
                      }
                    : { ...e, mold: moved(e.mold) },
              );
              setDirty(true);
            }}
            onAdjust={(local, patch) =>
              setAdjust(toIndex(local), cleanAdjust(fullAdjust({ adjust: patch })))
            }
          />
        )}
        {layoutStage && validityActive && edition && (
          <div
            className={
              'adjust-overlay validity-edit ' +
              // Gôndola: as faixas ficam no pé de cada cartaz; o painel vai para o meio de cima.
              (showGondola ? 'top' : 'bottom')
            }
          >
            <div className="offer-adjust-head">
              <strong>Texto da validade</strong>
              <Button variant="ghost" size="sm" onClick={() => setValidityActive(false)}>
                Fechar
              </Button>
            </div>
            <div className="validity-fields">
              <Input
                aria-label="Texto da validade"
                value={validityLine(edition.mold.style, validity)}
                placeholder="Escreva o que quiser aqui"
                onChange={(e) => patchStyle({ validityText: e.target.value })}
              />
              <input
                type="color"
                aria-label="Cor do texto da validade"
                value={edition.mold.style.validityColor}
                onChange={(e) => patchStyle({ validityColor: e.target.value })}
              />
            </div>
            <div className="offer-adjust-foot">
              <span className="small">Arraste para mover; puxe os cantos para aumentar.</span>
              <Button
                variant="outline"
                size="sm"
                disabled={edition.mold.style.validityText === undefined}
                onClick={() => patchStyle({ validityText: undefined })}
              >
                Usar data da edição
              </Button>
            </div>
          </div>
        )}
        {layoutStage && panelOffer && (
          <div
            className={
              'adjust-overlay ' +
              ((stageMold.slots[stageActive ?? 0]?.y ?? 0) > 0.45 ? 'top' : 'bottom')
            }
          >
            <OfferAdjustPanel
              offer={panelOffer}
              number={(adjusting ?? 0) + 1}
              onChange={(adjust) => setAdjust(adjusting ?? 0, adjust)}
              onClose={() => setAdjusting(null)}
              style={
                <OfferStyle
                  key={panelOffer.id}
                  offer={panelOffer}
                  canSpan={
                    !showGondola && stageActive !== null && canSpanAt(stageMold, stageActive)
                  }
                  defaults={slotColors(
                    stageMold,
                    stageMold.slots[stageActive ?? 0] ?? stageMold.slots[0],
                  )}
                  badges={(data?.badges ?? []).filter((b) => clientOf(b) === client)}
                  onPatch={(patch) => patchOffer(adjusting ?? 0, patch)}
                  onHighlight={(h) => {
                    const at = adjusting ?? 0;
                    const span =
                      !showGondola && stageActive !== null && canSpanAt(stageMold, stageActive);
                    setEdition((prev) =>
                      prev ? { ...prev, offers: setHighlight(prev.offers, at, h, span) } : prev,
                    );
                    setDirty(true);
                  }}
                  onUploadBadge={async (file) => {
                    let saved: Badge | null = null;
                    await run(async () => {
                      const asset = await upload(file);
                      saved = await save<Badge>('badges', {
                        id: uid(),
                        name: file.name.replace(/\.[^.]+$/, '').slice(0, 80) || 'Selo',
                        asset,
                        client,
                        version: 0,
                      });
                      const b = saved;
                      setData((d) => (d ? { ...d, badges: [b, ...(d.badges ?? [])] } : d));
                      setStatus('Selo guardado na biblioteca deste cliente.');
                    });
                    return saved;
                  }}
                />
              }
              photos={
                <div className="offer-photo-actions">
                  <label className="upload-label">
                    Enviar foto
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={busy}
                      onChange={(e) => {
                        void addOfferAssets(adjusting ?? 0, Array.from(e.target.files || []));
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => void pasteFromClipboard(adjusting ?? 0)}
                  >
                    Colar imagem
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!panelOffer.assets.length}
                    onClick={() => {
                      copyOffer(adjusting ?? 0);
                    }}
                  >
                    Copiar fotos
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setPicker(adjusting ?? 0);
                      setQuery('');
                    }}
                  >
                    Mais opções
                  </Button>
                  {showGondola && edition && adjusting !== null && (
                    <Choice
                      label="Modelo desta gôndola"
                      value={edition.offers[adjusting]?.gondolaMoldId ?? ''}
                      onChange={(v) => {
                        const index = adjusting;
                        patchOffer(index, { gondolaMoldId: v || undefined });
                        setAdjusting(null);
                      }}
                      options={[
                        {
                          value: '',
                          label:
                            withSalgados && isSalgado(edition.offers[adjusting]?.description ?? '')
                              ? 'Automático (Festival de Salgados)'
                              : 'Automático (' + (gondolaMold?.name ?? '') + ')',
                        },
                        ...gondolaMolds.map((m) => ({ value: m.id, label: m.name })),
                      ]}
                    />
                  )}
                  {showGondola && (
                    <Button
                      variant="ghost"
                      size="sm"
                      title="O espaço dela no encarte fica vazio"
                      onClick={() => {
                        const index = adjusting ?? 0;
                        setEdition((e) =>
                          e
                            ? {
                                ...e,
                                offers: clearOffer(e.offers, index),
                              }
                            : e,
                        );
                        setAdjusting(null);
                        setDirty(true);
                      }}
                    >
                      Retirar oferta
                    </Button>
                  )}
                </div>
              }
            />
          </div>
        )}
      </div>
    ) : null;

  return (
    <div className="studio">
      <a className="skip-link" href="#conteudo">
        Ir para o conteúdo
      </a>
      <header>
        <div className="brand">
          <img
            src={theme === 'light' ? '/turbine-tech-logo-dark.png' : '/turbine-tech-logo-light.png'}
            alt="Turbine Tech"
          />
          <div>
            <strong>Auto Encarte</strong>
            <span>por Turbine Tech · {APP_VERSION}</span>
          </div>
        </div>
        {view === 'new' && edition && (
          <div className="undo-bar" role="group" aria-label="Desfazer e refazer">
            <Button
              variant="ghost"
              size="sm"
              title="Desfazer (Ctrl+Z)"
              aria-label="Desfazer"
              disabled={!history.canUndo()}
              onClick={() => undo()}
            >
              <Undo2 />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              title="Refazer (Ctrl+Shift+Z)"
              aria-label="Refazer"
              disabled={!history.canRedo()}
              onClick={() => undo(true)}
            >
              <Redo2 />
            </Button>
          </div>
        )}
        {view === 'new' && edition && (
          <span className="market">
            {name || edition.name} · {edition.mold.name}
          </span>
        )}
        <ThemeSwitch theme={theme} onChange={setTheme} />
        <span className="account-chip">{data?.user.email || 'Conectando…'}</span>
      </header>
      {/* Avisos fora da área de trabalho: aparecem em qualquer tela (molde, tela cheia, janelas). */}
      <div className="toast-stack">
        {/* No painel de baixar o erro já aparece dentro dele; aqui cobriria o botão. */}
        {error && !gondolaOpen && !downloadOpen && (
          <div className="notice toast-message error-toast" role="alert">
            <p>{error}</p>
            <div className="button-row">
              {conflict && <Button onClick={() => saveEdition(true)}>Salvar cópia</Button>}
              <Button variant="outline" onClick={() => void load()}>
                Atualizar dados
              </Button>
              <Button variant="ghost" onClick={() => setError('')}>
                Fechar
              </Button>
            </div>
          </div>
        )}
        <div role="status" aria-live="polite">
          {recovered && (
            <div className="success toast-message">Rascunho recuperado neste computador.</div>
          )}
          {status && !gondolaOpen && !downloadOpen && (
            <div className="success toast-message">{status}</div>
          )}
        </div>
      </div>
      <SidebarProvider className="workspace">
        <Sidebar
          collapsible="none"
          className="app-sidebar"
          role="navigation"
          aria-label="Menu principal"
        >
          <SidebarContent>
            <Button className="new" onClick={() => guard(newEdition)}>
              <Plus /> Novo encarte
            </Button>
            <SidebarMenu>
              {[
                ['history', 'Meus encartes', FolderOpen],
                ['gondolas', 'Minhas gôndolas', Rows2],
                ['molds', 'Moldes', LayoutGrid],
                ['library', 'Biblioteca', Images],
                ['clients', 'Clientes', Users],
              ].map(([key, label, Icon]) => {
                const I = Icon as typeof Images;
                return (
                  <SidebarMenuItem key={String(key)}>
                    <SidebarMenuButton
                      isActive={view === key}
                      aria-current={view === key ? 'page' : undefined}
                      onClick={() => {
                        // Moldes abre no dia escolhido para a edição.
                        if (key === 'molds' && view !== 'molds') setProfile(moldDay);
                        setView(String(key));
                        setEditingMold(null);
                      }}
                    >
                      <I />
                      <span>{String(label)}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
            <div className="aside-note">
              <Button variant="outline" disabled={loading || busy} onClick={() => void load()}>
                Atualizar dados
              </Button>
              <Button
                variant="outline"
                disabled={loading || busy}
                onClick={() =>
                  void run(async () => {
                    if (backupFile?.url) URL.revokeObjectURL(backupFile.url);
                    setBackupFile(null);
                    const r = await downloadBackup(setStatus);
                    if (!r.saved) setBackupFile(r);
                    setStatus(
                      r.saved
                        ? `Backup salvo: ${r.produtos} produtos, ${r.moldes} moldes, ${r.edicoes} edições e ${r.imagensBaixadas} imagens${r.falhas.length ? ` (${r.falhas.length} com falha).` : '.'}`
                        : `Backup preparado: ${r.produtos} produtos, ${r.moldes} moldes, ${r.edicoes} edições e ${r.imagensBaixadas} imagens${r.falhas.length ? ` (${r.falhas.length} com falha).` : '. Clique em “Salvar arquivo ZIP” para baixar.'}`,
                    );
                  })
                }
              >
                Baixar backup
              </Button>
              {backupFile?.url && (
                <a className="backup-download" href={backupFile.url} download={backupFile.filename}>
                  <Download size={16} /> Salvar arquivo ZIP
                </a>
              )}
              <a href="/signout-with-chatgpt?return_to=/" target="_top">
                Sair da conta
              </a>
            </div>
          </SidebarContent>
        </Sidebar>
        <main id="conteudo" tabIndex={-1}>
          {editingMold ? (
            <MoldEditor
              initial={editingMold.mold}
              clients={clients}
              onNewClient={newClientThen}
              edition={editingMold.edition}
              products={products}
              offers={
                editingMold.gondola ? stageOffers : editingMold.edition ? currentOffers : undefined
              }
              onClose={() => setEditingMold(null)}
              themes={data?.themes ?? []}
              onSaveTheme={async (t) => {
                const saved = await save<ArtTheme>('themes', t);
                setData((d) =>
                  d
                    ? {
                        ...d,
                        themes: [saved, ...(d.themes ?? []).filter((x) => x.id !== saved.id)],
                      }
                    : d,
                );
                return saved;
              }}
              onDeleteTheme={async (t) => {
                await deleteRecord('themes', t.id, t.version);
                setData((d) =>
                  d ? { ...d, themes: (d.themes ?? []).filter((x) => x.id !== t.id) } : d,
                );
              }}
              onSave={async (m) => {
                if (editingMold.gondola) {
                  setGondolaMold(m);
                } else if (editingMold.page !== undefined) {
                  const at = editingMold.page;
                  setEdition((e) =>
                    e
                      ? { ...e, pageMolds: Object.assign([...(e.pageMolds ?? [])], { [at]: m }) }
                      : e,
                  );
                  setDirty(true);
                } else if (editingMold.edition) {
                  setEdition((e) => (e ? { ...e, mold: m } : e));
                  setDirty(true);
                } else await saveMold(m);
              }}
            />
          ) : (
            <>
              <div className="page-title">
                <div>
                  <h1>{title}</h1>
                </div>
                {(dirty || busy || (edition && view === 'new')) && (
                  <span className={'save-state ' + (dirty ? 'pending' : 'saved')}>
                    {busy ? 'Aguarde…' : dirty ? 'Alterações pendentes' : 'Salvo'}
                  </span>
                )}
              </div>
              {loading ? (
                <div className="panel">
                  <Skeleton className="h-8 w-48" />
                  <Skeleton className="h-60 w-full mt-5" />
                </div>
              ) : null}
              {data?.warnings?.length ? (
                <div className="notice">
                  {data.warnings.length} registro(s) inválido(s) foram isolados.
                </div>
              ) : null}
              {view === 'new' && !loading && (
                <>
                  <ol className="steps" aria-label="Progresso da montagem">
                    {['Preparar', 'Conferir catálogo', 'Montar e exportar'].map((label, i) => {
                      const now = !edition ? 0 : edition.stage === 'catalog' ? 1 : 2;
                      return (
                        <li
                          key={label}
                          className={i === now ? 'current' : i < now ? 'complete' : 'muted'}
                          aria-current={i === now ? 'step' : undefined}
                        >
                          <span aria-hidden="true">{i < now ? '✓' : i + 1}</span> {label}
                          {i < now && <span className="sr-only">(concluída)</span>}
                        </li>
                      );
                    })}
                  </ol>
                  {edition && (
                    <div className="panel two-fields edition-bar">
                      <TextField
                        label="Nome da edição"
                        value={name}
                        onChange={(v) => {
                          setName(v);
                          setDirty(true);
                        }}
                      />
                      <TextField
                        label="Validade das ofertas"
                        value={validity}
                        placeholder="Ex.: 10 a 12/09"
                        error={
                          validity.trim() ? undefined : 'Obrigatória: sai impressa no encarte.'
                        }
                        onChange={(v) => {
                          setValidity(v);
                          setDirty(true);
                        }}
                      />
                    </div>
                  )}
                  {edition?.stage === 'catalog' ? (
                    <>
                      <CatalogReview
                        offers={edition.offers}
                        products={products}
                        busy={busy}
                        onCreate={createForOffer}
                        onChoose={chooseCatalog}
                        onSearch={(id) => {
                          setPicker(edition.offers.findIndex((o) => o.id === id));
                          setQuery('');
                        }}
                        onRemember={(id) => remember(edition.offers.findIndex((o) => o.id === id))}
                        onSave={() => saveEdition()}
                        onContinue={() => {
                          setEdition({ ...edition, stage: 'layout' });
                          setDirty(true);
                          setPage(0);
                          if (gondolaMold && gondolaList.length)
                            setStatus(
                              `Encarte montado e gôndolas prontas: ${gondolaList.length} cartaz(es) em ${gondolaSheetList.length} folha(s).`,
                            );
                        }}
                      />
                    </>
                  ) : (
                    <>
                      {edition && (
                        <div
                          className="dl-group pane-switch"
                          role="radiogroup"
                          aria-label="O que ver"
                          onKeyDown={arrowNav}
                        >
                          {(
                            [
                              ['lista', 'Lista de ofertas'],
                              ['previa', edition.gondola?.on ? 'Prévia e gôndolas' : 'Prévia'],
                            ] as const
                          ).map(([v, label]) => (
                            <button
                              key={v}
                              type="button"
                              role="radio"
                              aria-checked={pane === v}
                              tabIndex={pane === v ? 0 : -1}
                              onClick={() => setPane(v)}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      )}
                      <div className={'work-grid' + (edition ? ' layout-grid pane-' + pane : '')}>
                        <section className="panel">
                          {!edition && (
                            <div className="two-fields">
                              <TextField
                                label="Nome da edição"
                                value={name}
                                onChange={(v) => {
                                  setName(v);
                                  setDirty(true);
                                }}
                              />
                              <TextField
                                label="Validade das ofertas"
                                value={validity}
                                placeholder={
                                  previousValidity
                                    ? 'Anterior: ' + previousValidity
                                    : 'Ex.: 10 a 12/09'
                                }
                                error={
                                  validity.trim()
                                    ? undefined
                                    : previousValidity
                                      ? 'Informe a nova validade deste encarte.'
                                      : 'Obrigatória: sai impressa no encarte.'
                                }
                                onChange={(v) => {
                                  setValidity(v);
                                  setDirty(true);
                                }}
                              />
                            </div>
                          )}
                          {!edition ? (
                            <>
                              <LastEdition
                                client={client}
                                day={moldDay}
                                onCopy={(e) =>
                                  guard(() => {
                                    setEdition({
                                      ...structuredClone(e),
                                      id: uid(),
                                      version: 0,
                                      deletedAt: undefined,
                                    });
                                    setName(e.name);
                                    setValidity('');
                                    setText(e.original);
                                    setPage(0);
                                    setDirty(true);
                                    setStatus(
                                      'Cópia do último encarte: troque o que mudou e informe a validade nova.',
                                    );
                                  })
                                }
                                onChanges={setChangesFor}
                              />
                              <h2>Sua lista de ofertas</h2>
                              <p>Cole a mensagem recebida no WhatsApp.</p>
                              <Textarea
                                aria-label="Lista de ofertas"
                                className="offer-input"
                                value={text}
                                onChange={(e) => {
                                  setText(e.target.value);
                                  setDirty(true);
                                  setRecovered(false);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && canReview) {
                                    e.preventDefault();
                                    void run(async () => {
                                      await review();
                                    });
                                  }
                                }}
                                placeholder={
                                  'Arroz Tio José 5kg — R$ 15,95\nFeijão preto Tio Lano kg — R$ 4,99'
                                }
                              />
                              <label className="art-import">
                                <input
                                  type="file"
                                  accept="application/pdf,image/*"
                                  className="file-hidden"
                                  disabled={Boolean(importing)}
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    if (!file) return;
                                    void (async () => {
                                      try {
                                        const { importArt } = await import('@/lib/art-import');
                                        const { lines, validity: found } = await importArt(
                                          file,
                                          setImporting,
                                        );
                                        if (found && !validity.trim()) setValidity(found);
                                        if (!lines.length)
                                          throw Error(
                                            'Não encontrei produtos nesse arquivo. Tente o PDF exportado do encarte.',
                                          );
                                        setText(
                                          (t) =>
                                            (t.trim() ? t.trim() + '\n' : '') + lines.join('\n'),
                                        );
                                        setDirty(true);
                                        setRecovered(false);
                                        setImporting(
                                          `${lines.length} produtos importados${found ? ` · validade ${found}` : ''}. Confira nomes e preços e clique em Analisar catálogo.`,
                                        );
                                      } catch (err) {
                                        setImporting(
                                          err instanceof Error
                                            ? err.message
                                            : 'Não foi possível importar.',
                                        );
                                      }
                                    })();
                                  }}
                                />
                                <FileUp size={16} /> Importar arte ou PDF pronto
                              </label>
                              <p className="small art-import-status" role="status">
                                {importing}
                              </p>
                              <div className="panel-footer">
                                {!text.trim() ? (
                                  <Button
                                    variant="ghost"
                                    onClick={() => {
                                      setText(sample);
                                      setDirty(true);
                                      setRecovered(false);
                                    }}
                                  >
                                    Usar lista de exemplo
                                  </Button>
                                ) : (
                                  <span />
                                )}
                                {missing && (
                                  <span id="falta-analisar" className="small missing-hint">
                                    {missing}
                                  </span>
                                )}
                                <Button
                                  disabled={!canReview}
                                  aria-describedby={missing ? 'falta-analisar' : undefined}
                                  title="Ctrl+Enter"
                                  onClick={() =>
                                    void run(async () => {
                                      await review();
                                    })
                                  }
                                >
                                  Analisar catálogo <ArrowRight />
                                </Button>
                              </div>
                            </>
                          ) : (
                            <>
                              <Button
                                variant="outline"
                                onClick={() => {
                                  setEdition({ ...edition, stage: 'catalog' });
                                  setDirty(true);
                                }}
                              >
                                Voltar à conferência do catálogo
                              </Button>
                              <div className="review-summary">
                                <strong>{edition.offers.length} ofertas</strong>
                                <span className={unresolved ? 'warning-text' : 'ok-text'}>
                                  {unresolved ? unresolved + ' para conferir' : 'Todas conferidas'}
                                </span>
                              </div>
                              <details>
                                <summary>Lista original recebida</summary>
                                <pre className="original">{edition.original}</pre>
                              </details>
                              <div className="offer-list">
                                {currentOffers.map((o, local) => {
                                  const index = pageStart + local;
                                  // Espaço tomado pelo destaque anterior não aparece na lista.
                                  if (o.covered && edition.offers[index - 1]?.highlight)
                                    return null;
                                  return (
                                    <article
                                      key={o.id}
                                      id={'offer-' + o.id}
                                      data-offer-index={index}
                                      className={
                                        'offer-card ' +
                                        (pending(o) ? 'pending ' : '') +
                                        (adjusting === index ? 'selected' : '')
                                      }
                                    >
                                      <div className="offer-head">
                                        <span className="number">{index + 1}</span>
                                        <span className="small">
                                          {o.empty
                                            ? 'Espaço vazio'
                                            : pending(o)
                                              ? 'Conferir oferta'
                                              : 'Conferida'}
                                        </span>
                                        <Button
                                          variant="ghost"
                                          size="icon"
                                          disabled={index === 0}
                                          aria-label={`Mover a oferta ${index + 1} para cima`}
                                          onClick={() => moveOffer(index, -1)}
                                        >
                                          <ArrowUp />
                                        </Button>
                                        <Button
                                          variant="ghost"
                                          size="icon"
                                          disabled={index === edition.offers.length - 1}
                                          aria-label={`Mover a oferta ${index + 1} para baixo`}
                                          onClick={() => moveOffer(index, 1)}
                                        >
                                          <ArrowDown />
                                        </Button>
                                      </div>
                                      <Input
                                        aria-label={'Descrição da oferta ' + (index + 1)}
                                        value={o.description}
                                        onChange={(e) =>
                                          patchOffer(index, {
                                            description: e.target.value,
                                            confirmed: false,
                                          })
                                        }
                                      />
                                      <div className="offer-body">
                                        <div className="offer-images">
                                          {o.assets.length ? (
                                            o.assets.map((a) => (
                                              <img
                                                loading="lazy"
                                                decoding="async"
                                                key={a.id}
                                                src={'/api/assets/' + a.id}
                                                alt={a.name}
                                              />
                                            ))
                                          ) : (
                                            <span>Imagem pendente</span>
                                          )}
                                        </div>
                                        <div className="price-fields">
                                          <label className="field">
                                            <span>Preço R$</span>
                                            <PriceInput
                                              key={o.id + 'price'}
                                              label={'Preço da oferta ' + (index + 1)}
                                              cents={o.cents}
                                              parse={parseTypedPrice}
                                              format={price}
                                              onChange={(cents) => patchOffer(index, { cents })}
                                            />
                                          </label>
                                          <TextField
                                            label="Símbolo"
                                            value={o.currency ?? 'R$'}
                                            onChange={(currency) => patchOffer(index, { currency })}
                                          />
                                          <div className="unit-field">
                                            <TextField
                                              label="Unidade"
                                              value={o.unit}
                                              onChange={(unit) => patchOffer(index, { unit })}
                                            />
                                            <div
                                              className="unit-quick"
                                              role="group"
                                              aria-label="Unidade rápida"
                                            >
                                              {(['KG', 'CADA'] as const).map((u) => (
                                                <button
                                                  key={u}
                                                  type="button"
                                                  className={
                                                    normalize(o.unit) === normalize(u) ? 'on' : ''
                                                  }
                                                  aria-pressed={normalize(o.unit) === normalize(u)}
                                                  title={
                                                    o.productId
                                                      ? 'Usa ' +
                                                        u +
                                                        ' e lembra no cadastro do produto'
                                                      : 'Usa ' + u
                                                  }
                                                  onClick={() => void setOfferUnit(index, u)}
                                                >
                                                  {u}
                                                </button>
                                              ))}
                                            </div>
                                          </div>
                                        </div>
                                      </div>
                                      <div className="button-row">
                                        <Button
                                          variant="outline"
                                          onClick={() => {
                                            setPicker(index);
                                            setQuery('');
                                          }}
                                        >
                                          <Images /> Escolher imagens
                                        </Button>
                                        <Button
                                          variant={adjusting === index ? 'secondary' : 'outline'}
                                          onClick={() => {
                                            setAdjusting(index);
                                            setPane('previa');
                                            // Nas gôndolas, vai até a folha que tem este produto.
                                            const at = gondolaSheetList.findIndex((g) =>
                                              g.indexes.includes(index),
                                            );
                                            if (gondolaView && at >= 0) setGondolaPage(at);
                                          }}
                                        >
                                          <Settings2 /> Ajustar tamanho
                                          <span className="sr-only"> da oferta {index + 1}</span>
                                          {o.adjust ? ' •' : ''}
                                        </Button>
                                        <Button
                                          variant={o.confirmed ? 'secondary' : 'default'}
                                          aria-pressed={o.confirmed}
                                          disabled={!o.assets.length || o.cents === null}
                                          onClick={() =>
                                            patchOffer(index, { confirmed: !o.confirmed })
                                          }
                                        >
                                          <Check />
                                          {o.confirmed ? 'Conferida' : 'Conferir'}
                                        </Button>
                                        {o.confirmed && o.productId && (
                                          <Button
                                            variant="ghost"
                                            disabled={busy}
                                            onClick={() => remember(index)}
                                          >
                                            Lembrar associação
                                          </Button>
                                        )}
                                        <Button
                                          variant="ghost"
                                          onClick={() => {
                                            // Como no Canva: o espaço fica vazio e as seguintes não andam.
                                            setEdition({
                                              ...edition,
                                              offers: clearOffer(edition.offers, index),
                                            });
                                            setAdjusting(null);
                                            setDirty(true);
                                            setStatus(
                                              'Oferta removida. O espaço ficou vazio; use Desfazer para voltar.',
                                            );
                                          }}
                                        >
                                          Remover oferta
                                        </Button>
                                      </div>
                                    </article>
                                  );
                                })}
                              </div>
                              <div className="button-row">
                                <Button
                                  variant="outline"
                                  disabled={page === 0}
                                  onClick={() => setPage(page - 1)}
                                >
                                  Anterior
                                </Button>
                                <span>
                                  Página {page + 1} de {chunks.length}
                                </span>
                                <Button
                                  variant="outline"
                                  disabled={page >= chunks.length - 1}
                                  onClick={() => setPage(page + 1)}
                                >
                                  Próxima
                                </Button>
                              </div>
                              <Button
                                variant="outline"
                                onClick={() => {
                                  const added = { ...emptyOffer(), empty: undefined };
                                  const next = { ...edition, offers: [...edition.offers, added] };
                                  setEdition(next);
                                  setDirty(true);
                                  // A oferta nova entra no fim: vai até ela e já deixa o nome pronto para digitar.
                                  setPage(
                                    Math.max(
                                      0,
                                      layoutPages(next.offers, next.mold, next.pageMolds).length -
                                        1,
                                    ),
                                  );
                                  setTimeout(
                                    () =>
                                      document
                                        .querySelector<HTMLInputElement>(
                                          '#offer-' + CSS.escape(added.id) + ' input',
                                        )
                                        ?.focus(),
                                    80,
                                  );
                                }}
                              >
                                Adicionar oferta
                              </Button>
                            </>
                          )}
                        </section>
                        <section className="panel mold-preview sticky-preview">
                          <div className="preview-title">
                            <h2>{edition ? 'Prévia da página' : 'Molde da edição'}</h2>
                            <div className="preview-actions">
                              {pageMold && (
                                <span className="tag">{pageMold.slots.length} espaços</span>
                              )}
                              {edition && (
                                <span
                                  className="zoom-bar"
                                  role="group"
                                  aria-label="Desfazer e refazer"
                                >
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    title="Desfazer (Ctrl+Z)"
                                    disabled={!history.canUndo()}
                                    onClick={() => undo()}
                                  >
                                    <Undo2 /> Desfazer
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    title="Refazer (Ctrl+Shift+Z)"
                                    disabled={!history.canRedo()}
                                    onClick={() => undo(true)}
                                  >
                                    <Redo2 /> Refazer
                                  </Button>
                                </span>
                              )}
                              {edition && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  aria-label="Editar em tela cheia"
                                  onClick={() => {
                                    setFsZoom(1);
                                    setFullscreen(true);
                                  }}
                                >
                                  <Maximize2 /> Tela cheia
                                </Button>
                              )}
                              {edition && (
                                <span className="zoom-bar" role="group" aria-label="Zoom da prévia">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    aria-label="Diminuir zoom"
                                    disabled={zoom <= 1}
                                    onClick={() =>
                                      setZoom((z) =>
                                        Math.max(1, Math.round((z - 0.25) * 100) / 100),
                                      )
                                    }
                                  >
                                    −
                                  </Button>
                                  <button
                                    type="button"
                                    className="zoom-value"
                                    aria-label="Voltar ao zoom ajustado"
                                    onClick={() => setZoom(1)}
                                  >
                                    {Math.round(zoom * 100)}%
                                  </button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    aria-label="Aumentar zoom"
                                    disabled={zoom >= 3}
                                    onClick={() =>
                                      setZoom((z) =>
                                        Math.min(3, Math.round((z + 0.25) * 100) / 100),
                                      )
                                    }
                                  >
                                    +
                                  </Button>
                                </span>
                              )}
                              {edition && (
                                <Button
                                  size="sm"
                                  onClick={() => {
                                    setAdjusting(null);
                                    if (showGondola && sheetMold)
                                      setEditingMold({
                                        mold: sheetMold,
                                        edition: true,
                                        gondola: true,
                                      });
                                    else if (ownGrid)
                                      setEditingMold({
                                        mold: pageMold,
                                        edition: true,
                                        page: pageIndex,
                                      });
                                    else setEditingMold({ mold: edition.mold, edition: true });
                                  }}
                                >
                                  <Settings2 /> Editar layout
                                </Button>
                              )}
                            </div>
                          </div>
                          {layoutStage && !panelOffer && !validityActive && (
                            <p className="small hint">
                              Clique num produto, ou na validade, para editar. Clique duas vezes no
                              selo para mexer em R$, número, centavos e unidade. Ctrl + roda do
                              mouse dá zoom.
                            </p>
                          )}
                          {edition && (
                            <details className="preview-style-box">
                              <summary>Estilo do selo e da validade</summary>
                              <div className="preview-style">
                                <Choice
                                  label="Estilo do selo de preço"
                                  value={priceStyleOf(edition.mold.style)}
                                  onChange={(v) =>
                                    patchStyle({
                                      priceStyle: v === 'grande' || v === 'caixa' ? v : 'compacto',
                                    })
                                  }
                                  options={[
                                    { value: 'grande', label: 'Grande (número em destaque)' },
                                    { value: 'compacto', label: 'Compacto (Fim de Semana)' },
                                    { value: 'caixa', label: 'Caixa do molde (promoções)' },
                                  ]}
                                />
                                <NumberField
                                  label="Tamanho do selo (%)"
                                  min={40}
                                  max={200}
                                  value={edition.mold.style.priceSize ?? 100}
                                  onChange={(priceSize) => patchStyle({ priceSize })}
                                />
                                <NumberField
                                  label="Tamanho da validade (%)"
                                  min={50}
                                  max={400}
                                  value={edition.mold.style.validitySize ?? 100}
                                  onChange={(validitySize) => patchStyle({ validitySize })}
                                />
                              </div>
                            </details>
                          )}
                          {clients.length > 0 && (
                            <div className="edition-client">
                              <Choice
                                label="Cliente"
                                value={edition ? clientOf(edition) : client}
                                onChange={(v) => {
                                  const apply = (id: string) => {
                                    setClient(id);
                                    setMoldId('');
                                    // Encarte aberto passa para o cliente escolhido.
                                    if (edition) {
                                      setEdition((e) => (e ? { ...e, client: id } : e));
                                      setDirty(true);
                                    }
                                  };
                                  if (v === NEW_CLIENT) newClientThen(apply);
                                  else apply(v);
                                }}
                                options={clientOptions(clients)}
                              />
                            </div>
                          )}
                          {!edition && (
                            <MoldSelection
                              molds={myMolds}
                              day={moldDay}
                              capacity={effectiveCapacity}
                              auto={Boolean(autoCapacity)}
                              value={selectedMold?.id || ''}
                              onDay={(d) => {
                                setMoldDay(d);
                                setMoldId('');
                              }}
                              onCapacity={(c) => {
                                setCapacity(c);
                                setCapacityTouched(true);
                                setMoldId('');
                              }}
                              onSelect={setMoldId}
                              onAdd={() => {
                                if (isSpecialDay(moldDay))
                                  return void installPromos(moldDay === GONDOLA_DAY);
                                setProfile(moldDay);
                                setView('molds');
                              }}
                              offerCount={listCount}
                            />
                          )}{' '}
                          {currentMold ? (
                            fullscreen ? (
                              <div className="empty-state">
                                Editando em tela cheia.
                                <Button onClick={() => setFullscreen(false)}>Voltar</Button>
                              </div>
                            ) : (
                              renderStage(zoom, setZoom)
                            )
                          ) : (
                            <div className="empty-state">
                              Cadastre um molde para começar.
                              <Button onClick={() => setView('molds')}>Ir para Moldes</Button>
                            </div>
                          )}
                          {fullscreen &&
                            edition &&
                            createPortal(
                              <div
                                className="fs-editor"
                                role="dialog"
                                aria-modal="true"
                                tabIndex={-1}
                                aria-label="Edição em tela cheia"
                              >
                                <div className="fs-bar">
                                  <Button size="sm" onClick={() => setFullscreen(false)}>
                                    <X /> Fechar
                                  </Button>
                                  <span className="fs-title">
                                    {edition.name || 'Encarte'}
                                    {showGondola ? ' — Gôndolas' : ''}
                                    {dirty ? ' •' : ''}
                                  </span>
                                  <span
                                    className="zoom-bar"
                                    role="group"
                                    aria-label="Desfazer e refazer"
                                  >
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      title="Desfazer (Ctrl+Z)"
                                      disabled={!history.canUndo()}
                                      onClick={() => undo()}
                                    >
                                      <Undo2 /> Desfazer
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      title="Refazer (Ctrl+Shift+Z)"
                                      disabled={!history.canRedo()}
                                      onClick={() => undo(true)}
                                    >
                                      <Redo2 /> Refazer
                                    </Button>
                                  </span>
                                  {chunks.length > 1 && (
                                    <span className="zoom-bar" role="group" aria-label="Página">
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        aria-label="Página anterior"
                                        disabled={page === 0}
                                        onClick={() => {
                                          setAdjusting(null);
                                          setPage(page - 1);
                                        }}
                                      >
                                        ‹
                                      </Button>
                                      <span className="zoom-value">
                                        {page + 1}/{chunks.length}
                                      </span>
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        aria-label="Próxima página"
                                        disabled={page >= chunks.length - 1}
                                        onClick={() => {
                                          setAdjusting(null);
                                          setPage(page + 1);
                                        }}
                                      >
                                        ›
                                      </Button>
                                    </span>
                                  )}
                                  <span className="zoom-bar" role="group" aria-label="Zoom">
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      aria-label="Diminuir zoom"
                                      disabled={fsZoom <= 0.5}
                                      onClick={() =>
                                        setFsZoom((z) =>
                                          Math.max(0.5, Math.round((z - 0.25) * 100) / 100),
                                        )
                                      }
                                    >
                                      −
                                    </Button>
                                    <button
                                      type="button"
                                      className="zoom-value"
                                      aria-label="Voltar ao zoom ajustado"
                                      onClick={() => setFsZoom(1)}
                                    >
                                      {Math.round(fsZoom * 100)}%
                                    </button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      aria-label="Aumentar zoom"
                                      disabled={fsZoom >= 3}
                                      onClick={() =>
                                        setFsZoom((z) =>
                                          Math.min(3, Math.round((z + 0.25) * 100) / 100),
                                        )
                                      }
                                    >
                                      +
                                    </Button>
                                  </span>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={busy}
                                    title="Baixar só a folha que está na tela (dá para trocar para todas)"
                                    onClick={() => {
                                      setOnlyCurrent(true);
                                      if (showGondola) setGondolaOpen(true);
                                      else setDownloadOpen(true);
                                    }}
                                  >
                                    <Download />{' '}
                                    {showGondola ? 'Baixar esta folha' : 'Baixar esta página'}
                                  </Button>
                                  <Button size="sm" disabled={busy} onClick={() => saveEdition()}>
                                    <Save /> Salvar
                                  </Button>
                                </div>
                                <div className="fs-body">
                                  <div className="fs-stage">
                                    {renderStage(fsZoom, setFsZoom, 0.5)}
                                  </div>
                                </div>
                              </div>,
                              document.body,
                            )}
                          {warnings.length > 0 && (
                            <details className="notice">
                              <summary>{warnings.length} observações de impressão</summary>
                              {warnings.slice(0, 8).map((w) => (
                                <p key={w}>{w}</p>
                              ))}
                            </details>
                          )}
                          {edition && (
                            <>
                              {unresolved > 0 && (
                                <div className="export-pending">
                                  <p>
                                    {unresolved === 1
                                      ? '1 oferta incompleta'
                                      : unresolved + ' ofertas incompletas'}
                                    : o que faltar (foto, nome ou preço) sai em branco.
                                  </p>
                                  <Button variant="outline" size="sm" onClick={showPending}>
                                    Ver pendentes
                                  </Button>
                                </div>
                              )}
                              <div className="export-bar">
                                <Button
                                  disabled={busy || !edition.offers.length}
                                  title="Ctrl+E"
                                  onClick={() => setDownloadOpen(true)}
                                >
                                  <Download /> Baixar
                                </Button>
                              </div>
                              <p className="small">
                                Escolha formato, tamanho, qualidade e páginas na hora de baixar.
                              </p>
                              <div className="gondola-box">
                                <label className="dl-switch">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(edition.gondola?.on)}
                                    onChange={(e) => setGondola({ on: e.target.checked })}
                                  />
                                  Gerar gôndolas deste encarte (2 por folha A4)
                                </label>
                                {edition.gondola?.on &&
                                  (gondolaMold ? (
                                    <>
                                      {gondolaMolds.length > 1 && (
                                        <Choice
                                          label="Modelo da gôndola"
                                          value={gondolaMold.id}
                                          onChange={(v) =>
                                            setGondola({ moldId: v, mold: undefined })
                                          }
                                          options={gondolaMolds.map((m) => ({
                                            value: m.id,
                                            label: m.name,
                                          }))}
                                        />
                                      )}
                                      <p className="small">
                                        {gondolaList.length === 1
                                          ? '1 cartaz'
                                          : gondolaList.length + ' cartazes'}{' '}
                                        ·{' '}
                                        {gondolaSheetList.length === 1
                                          ? '1 folha'
                                          : gondolaSheetList.length + ' folhas'}
                                        . Mesmos produtos, preços e ajustes do encarte.
                                      </p>
                                      <Button
                                        disabled={!gondolaList.length}
                                        title="Abre as gôndolas em tela cheia para editar"
                                        onClick={() => {
                                          setGondolaView(true);
                                          setGondolaPage(0);
                                          setAdjusting(null);
                                          setValidityActive(false);
                                          setFsZoom(1);
                                          setFullscreen(true);
                                        }}
                                      >
                                        <Maximize2 /> Editar gôndolas
                                      </Button>
                                      <Button
                                        variant="outline"
                                        disabled={busy || !gondolaList.length}
                                        onClick={() => setGondolaOpen(true)}
                                      >
                                        <Download /> Baixar gôndolas
                                      </Button>
                                      {missingGondolas.length > 0 && (
                                        <Button
                                          variant="outline"
                                          size="sm"
                                          disabled={busy}
                                          onClick={() => void installPromos(true)}
                                        >
                                          {missingGondolas.length === 1
                                            ? 'Instalar ' + missingGondolas[0]
                                            : `Instalar ${missingGondolas.length} modelos de gôndola novos`}
                                        </Button>
                                      )}
                                      {gondolaOpen && (
                                        <DownloadPanel
                                          mold={gondolaMold}
                                          pageCount={gondolaSheetList.length}
                                          currentPage={sheetAt}
                                          onlyCurrent={onlyCurrent}
                                          print
                                          busy={busy}
                                          result={exportFile}
                                          error={error}
                                          onExport={exportGondolas}
                                          onClose={() => {
                                            setGondolaOpen(false);
                                            setOnlyCurrent(false);
                                            setError('');
                                          }}
                                        />
                                      )}
                                    </>
                                  ) : (
                                    <Button
                                      variant="outline"
                                      disabled={busy}
                                      onClick={() => void installPromos(true)}
                                    >
                                      Instalar moldes de gôndola
                                    </Button>
                                  ))}
                              </div>
                              {edition && !showGondola && layoutStage && (
                                <div className="page-grid">
                                  <Choice
                                    label={`Grade da página ${pageIndex + 1}`}
                                    value={edition.pageMolds?.[pageIndex]?.id ?? ''}
                                    onChange={(v) => {
                                      const chosen = myMolds.find((m) => m.id === v);
                                      setEdition((e) => {
                                        if (!e) return e;
                                        const list = [...(e.pageMolds ?? [])];
                                        list[pageIndex] = chosen
                                          ? {
                                              ...structuredClone(chosen),
                                              // Mesma validade e textos do encarte.
                                              style: {
                                                ...chosen.style,
                                                validityText: e.mold.style.validityText,
                                              },
                                            }
                                          : null;
                                        while (list.length && !list[list.length - 1]) list.pop();
                                        return { ...e, pageMolds: list.length ? list : undefined };
                                      });
                                      setAdjusting(null);
                                      setDirty(true);
                                    }}
                                    options={[
                                      {
                                        value: '',
                                        label: `Igual ao encarte · ${edition.mold.name} (${edition.mold.slots.length} espaços)`,
                                      },
                                      ...myMolds
                                        .filter((m) => !m.archived && m.day !== GONDOLA_DAY)
                                        .map((m) => ({
                                          value: m.id,
                                          label: `${m.name} · ${m.slots.length} espaços`,
                                        })),
                                    ]}
                                  />
                                  <p className="small">
                                    Ex.: página 1 com 16 produtos + salgados e página 2 com 20. As
                                    ofertas seguem na ordem da lista; as gôndolas continuam um só
                                    conjunto.
                                  </p>
                                </div>
                              )}
                              {downloadOpen && (
                                <DownloadPanel
                                  mold={edition.mold}
                                  pageCount={chunks.length}
                                  currentPage={page}
                                  onlyCurrent={onlyCurrent}
                                  busy={busy}
                                  result={exportFile}
                                  error={error}
                                  onExport={exportNow}
                                  onClose={() => {
                                    setDownloadOpen(false);
                                    setOnlyCurrent(false);
                                    setError('');
                                  }}
                                />
                              )}
                              <div className="button-row">
                                <Button
                                  variant="outline"
                                  onClick={() => saveEdition()}
                                  disabled={busy}
                                >
                                  <Save /> Salvar encarte
                                </Button>
                                <span className="small shortcut-hint">
                                  <kbd>Ctrl</kbd>+<kbd>S</kbd> salva · <kbd>Ctrl</kbd>+<kbd>E</kbd>{' '}
                                  exporta
                                </span>
                              </div>
                              <ApprovalPanel
                                edition={edition}
                                name={name}
                                validity={validity}
                                client={client}
                                existing={
                                  (data?.approvals ?? [])
                                    .filter((a) => a.editionId === edition.id)
                                    .sort((a, b) =>
                                      (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''),
                                    )[0]
                                }
                                busy={busy}
                                run={run}
                                onSaved={(a) => {
                                  setData((d) =>
                                    d ? { ...d, approvals: [a, ...(d.approvals ?? [])] } : d,
                                  );
                                  setStatus(
                                    'Link de aprovação pronto: copie ou envie pelo WhatsApp.',
                                  );
                                }}
                              />
                              <CanvaPanel
                                edition={edition}
                                dirty={dirty}
                                busy={busy}
                                run={run}
                                onStatus={setStatus}
                              />
                            </>
                          )}
                        </section>
                      </div>
                    </>
                  )}
                </>
              )}
              {view === 'clients' && !loading && (
                <section className="panel clients-panel">
                  <p className="small">
                    Cada cliente tem os seus moldes, gôndolas e encartes. A biblioteca de produtos é
                    de todos.
                  </p>
                  {clients.map((c) => {
                    const molds = (data?.molds || []).filter(
                      (m) => clientOf(m) === c.id && !m.archived,
                    );
                    const gondolas = molds.filter((m) => m.day === GONDOLA_DAY).length;
                    const editions = (data?.editions || []).filter(
                      (e) => clientOf(e) === c.id && !e.deletedAt,
                    ).length;
                    return (
                      <div className="client-row" key={c.id}>
                        {renaming === c.id ? (
                          <Input
                            autoFocus
                            aria-label={'Novo nome de ' + c.name}
                            defaultValue={c.name}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') setRenaming('');
                              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                            }}
                            onBlur={(e) => {
                              const v = e.target.value.trim();
                              setRenaming('');
                              if (v && v !== c.name) void saveClient({ ...c, name: v });
                            }}
                          />
                        ) : (
                          <strong>
                            {c.name}
                            {c.id === client && <span className="tag">em uso</span>}
                          </strong>
                        )}
                        <span className="tag">
                          {molds.length - gondolas} moldes · {gondolas} gôndolas · {editions}{' '}
                          encartes
                        </span>
                        <span className="button-row">
                          {c.id !== client && (
                            <Button size="sm" variant="outline" onClick={() => setClient(c.id)}>
                              Usar
                            </Button>
                          )}
                          <Button size="sm" variant="outline" onClick={() => setRenaming(c.id)}>
                            Renomear
                          </Button>
                          <Button
                            size="sm"
                            variant={linked === c.id ? 'default' : 'outline'}
                            aria-expanded={linked === c.id}
                            onClick={() => setLinked(linked === c.id ? '' : c.id)}
                          >
                            {linked === c.id ? 'Fechar' : 'Ver vinculados'}
                          </Button>
                        </span>
                        {linked === c.id && (
                          <div className="client-linked">
                            {molds.length ? (
                              [...molds]
                                .sort(
                                  (a, b) =>
                                    Number(a.day === GONDOLA_DAY) - Number(b.day === GONDOLA_DAY) ||
                                    a.name.localeCompare(b.name),
                                )
                                .map((m) => (
                                  <div className="client-linked-row" key={m.id}>
                                    <img
                                      loading="lazy"
                                      src={'/api/assets/' + m.background.id}
                                      alt=""
                                    />
                                    <span>
                                      <strong>{m.name}</strong>
                                      <small>
                                        {m.day === GONDOLA_DAY
                                          ? 'Gôndola'
                                          : 'Encarte · ' + dayLabel(m.day)}{' '}
                                        · {m.slots.length} espaços
                                      </small>
                                    </span>
                                    {clients.length > 1 && (
                                      <Choice
                                        label="Enviar para"
                                        value={c.id}
                                        onChange={(v) =>
                                          v === NEW_CLIENT
                                            ? newClientThen((id) => void moveMoldTo(m, id))
                                            : v !== c.id && void moveMoldTo(m, v)
                                        }
                                        options={clientOptions(clients)}
                                      />
                                    )}
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      disabled={busy}
                                      title="Arquiva o molde (pode ser restaurado em Moldes)"
                                      onClick={() => void moveMoldTo(m, c.id, true)}
                                    >
                                      Remover
                                    </Button>
                                  </div>
                                ))
                            ) : (
                              <p className="small">Nenhum molde ou gôndola neste cliente.</p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <form
                    className="client-add"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const v = newClient.trim();
                      if (!v) return;
                      if (clients.some((c) => normalize(c.name) === normalize(v))) {
                        setError('Já existe um cliente com esse nome.');
                        return;
                      }
                      void saveClient({ id: uid(), name: v, version: 0 }).then((c) => {
                        if (c) setClient(c.id);
                      });
                      setNewClient('');
                    }}
                  >
                    <Input
                      aria-label="Nome do cliente"
                      placeholder="Nome do cliente"
                      value={newClient}
                      onChange={(e) => setNewClient(e.target.value)}
                    />
                    <Button type="submit" disabled={busy || !newClient.trim()}>
                      Adicionar
                    </Button>
                  </form>
                </section>
              )}
              {view === 'molds' && !loading && (
                <>
                  <div className="toolbar">
                    <label className="upload-label">
                      Importar pasta de moldes
                      <input
                        type="file"
                        multiple
                        {...{ webkitdirectory: '' }}
                        disabled={busy}
                        onChange={(e) => {
                          void importFolder(e.target.files, 'molds');
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <Button disabled={busy} onClick={() => setRegistering('encarte')}>
                      Cadastrar encarte
                    </Button>
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => setRegistering('gondola')}
                    >
                      Cadastrar gôndola
                    </Button>
                    <div className="molds-client">
                      <Choice
                        label="Cliente"
                        value={client}
                        onChange={(v) =>
                          v === NEW_CLIENT
                            ? newClientThen((id) => setClient(id))
                            : (setClient(v), setMoldId(''))
                        }
                        options={clientOptions(clients)}
                      />
                    </div>
                    <Button variant="outline" disabled={busy} onClick={() => void installPromos()}>
                      Instalar dias especiais
                    </Button>
                    <Button variant="outline" onClick={() => setView('new')}>
                      Voltar à montagem
                    </Button>
                  </div>
                  <MoldProfiles
                    molds={myMolds}
                    day={profile}
                    onDay={setProfile}
                    busy={busy}
                    onUpload={(file, day, n) =>
                      void run(async () => {
                        const bg = await upload(file);
                        setEditingMold({
                          mold: createVariant(bg, dayLabel(day) + ' · ' + n + ' espaços', day, n),
                          edition: false,
                        });
                      })
                    }
                    onEdit={(mold) => setEditingMold({ mold, edition: false })}
                    clients={clients}
                    onClient={(m, id) => void moveMoldTo(m, id)}
                    onNewClient={newClientThen}
                    onMove={async (m) => {
                      await saveMold(m);
                      setStatus(
                        'Molde movido para ' +
                          (m.day === 'Sem dia fixo' ? 'Sem dia definido' : m.day) +
                          '. Fundo e ajustes preservados.',
                      );
                    }}
                    onArchive={(m) => void run(() => saveMold({ ...m, archived: !m.archived }))}
                  />
                </>
              )}
              {view === 'library' && !loading && (
                <ProductLibrary
                  key={productStatus}
                  counts={productCounts}
                  initialStatus={productStatus}
                  busy={busy}
                  revision={revision}
                  onStatusChange={setProductStatus}
                  onEdit={setEditingProduct}
                  onPhotoImport={() => setPhotoImport(true)}
                  onNew={() => setEditingProduct('new')}
                  onArchive={(p) =>
                    void run(async () =>
                      updateProduct(
                        await save<Product>('products', { ...p, archived: !p.archived }),
                      ),
                    )
                  }
                  onChanged={(p, message, id) => {
                    if (p) updateProduct(p);
                    else {
                      setData((d) =>
                        d ? { ...d, products: d.products.filter((x) => x.id !== id) } : d,
                      );
                      setRevision((v) => v + 1);
                    }
                    setStatus(message);
                  }}
                  onImport={(files) => void importFolder(files, 'products')}
                />
              )}
              {(view === 'history' || view === 'gondolas') && !loading && (
                <HistoryView
                  key={view}
                  gondolas={view === 'gondolas'}
                  client={client}
                  gondolaMolds={gondolaMolds}
                  gondolaFor={gondolaFor}
                  revision={revision}
                  onNew={() => guard(newEdition)}
                  onOpen={(e) =>
                    guard(() => {
                      resetStage();
                      // Vindo de "Minhas gôndolas", abre direto os cartazes em tela cheia.
                      const cards = view === 'gondolas' && gondolaOffers(e.offers).length > 0;
                      setGondolaView(cards);
                      setPane(cards ? 'previa' : 'lista');
                      setFsZoom(1);
                      setFullscreen(cards && Boolean(e.gondola?.mold || gondolaMolds.length));
                      // As gôndolas só existem na montagem, mesmo se o encarte parou na conferência.
                      setEdition({ ...structuredClone(e), ...(cards ? { stage: 'layout' } : {}) });
                      setName(e.name);
                      setValidity(e.validity);
                      setText(e.original);
                      setView('new');
                      setDirty(false);
                      setRecovered(false);
                      clearDrafts();
                    })
                  }
                  onUpdate={setChangesFor}
                  onDuplicate={(e) =>
                    guard(() => {
                      resetStage();
                      setEdition({ ...structuredClone(e), id: uid(), version: 0 });
                      setName(e.name + ' — cópia');
                      setValidity('');
                      setText(e.original);
                      setView('new');
                      setDirty(true);
                    })
                  }
                  onRepeat={(e) =>
                    guard(() => {
                      newEdition();
                      setName(e.name);
                      setPreviousValidity(e.validity);
                      const original = data?.molds.find((m) => m.id === e.mold.id && !m.archived);
                      if (original) {
                        const n = original.slots.length;
                        setMoldDay(profileDay(original));
                        setCapacity([16, 20, 24].includes(n) ? String(n) : 'other');
                        setCapacityTouched(true);
                        setMoldId(original.id);
                        setStatus('Cole a lista nova e informe a validade.');
                      } else
                        setStatus(
                          'O molde original não está mais ativo: escolha outro e cole a lista.',
                        );
                    })
                  }
                  onChanged={(message) => {
                    setRevision((v) => v + 1);
                    setStatus(message);
                  }}
                />
              )}
            </>
          )}
          <p className="app-version">Auto Encarte {APP_VERSION}</p>
        </main>
      </SidebarProvider>
      <AlertDialog open={Boolean(discard)} onOpenChange={(open) => !open && setDiscard(null)}>
        <AlertDialogContent>
          <AlertDialogTitle>Descartar as alterações deste encarte?</AlertDialogTitle>
          <AlertDialogDescription>
            {edition ? '“' + (name || edition.name) + '”' : 'A lista que você digitou'} tem
            alterações que ainda não foram salvas. Volte e salve primeiro, ou descarte para
            continuar.
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar editando</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const next = discard;
                setDiscard(null);
                next?.();
              }}
            >
              Descartar e continuar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {editingProduct && (
        <ProductEditor
          initial={editingProduct === 'new' ? undefined : editingProduct}
          useForOffer={Boolean(productOrigin)}
          onClose={() => {
            setEditingProduct(null);
            setProductOrigin(null);
          }}
          onSaved={productSaved}
          onSavedNext={() => {
            const next = products.find(
              (p) =>
                !p.archived &&
                !p.assets.length &&
                p.id !== (editingProduct === 'new' ? '' : editingProduct.id),
            );
            setProductOrigin(null);
            setEditingProduct(next || null);
            if (!next) setStatus('Todos os produtos pendentes foram revisados.');
          }}
        />
      )}
      {picker !== null && edition && (
        <Dialog open onOpenChange={(v) => !v && setPicker(null)}>
          <DialogContent className="max-w-2xl">
            <DialogTitle>Imagens da oferta {picker + 1}</DialogTitle>
            <DialogDescription>
              {edition.offers[picker].description}. Confira marca e embalagem antes de confirmar.
            </DialogDescription>
            <div className="asset-row">
              {edition.offers[picker].assets.map((a) => (
                <div key={a.id}>
                  <img loading="lazy" decoding="async" src={'/api/assets/' + a.id} alt={a.name} />
                  <Button
                    variant="ghost"
                    onClick={() =>
                      patchOffer(picker, {
                        assets: edition.offers[picker].assets.filter((x) => x.id !== a.id),
                        confirmed: false,
                      })
                    }
                  >
                    Remover
                  </Button>
                  <Button variant="ghost" onClick={() => setCutting(a)}>
                    Tirar fundo
                  </Button>
                </div>
              ))}
            </div>
            {cutting && (
              <BgRemover
                asset={cutting}
                onClose={() => setCutting(null)}
                onDone={(fresh) => {
                  const o = edition.offers[picker];
                  patchOffer(picker, {
                    assets: o.assets.map((x) => (x.id === cutting.id ? fresh : x)),
                  });
                  const prod = products.find((x) => x.id === o.productId);
                  if (prod?.assets.some((x) => x.id === cutting.id))
                    void save<Product>('products', {
                      ...prod,
                      assets: prod.assets.map((x) => (x.id === cutting.id ? fresh : x)),
                    })
                      .then(updateProduct)
                      .catch(() =>
                        setStatus('Foto trocada no encarte; o cadastro não foi atualizado.'),
                      );
                  setCutting(null);
                }}
              />
            )}
            <div
              className={'photo-drop' + (dragging ? ' over' : '')}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                void addOfferAssets(picker, Array.from(e.dataTransfer.files));
              }}
            >
              <span className="small">
                Arraste uma foto aqui ou cole com <kbd>Ctrl</kbd>+<kbd>V</kbd>. A foto vai para o
                encarte e para o cadastro do produto.
              </span>
              <div className="button-row">
                <label className="upload-label">
                  Enviar foto
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={busy}
                    onChange={(e) => {
                      void addOfferAssets(picker, Array.from(e.target.files || []));
                      e.target.value = '';
                    }}
                  />
                </label>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => void pasteFromClipboard(picker)}
                >
                  Colar imagem
                </Button>
                <Button
                  variant="outline"
                  disabled={!edition.offers[picker].assets.length}
                  onClick={() => {
                    copyOffer(picker);
                  }}
                >
                  Copiar fotos
                </Button>
              </div>
            </div>
            <Command shouldFilter={false}>
              <CommandInput
                placeholder="Buscar em toda a biblioteca…"
                value={query}
                onValueChange={setQuery}
              />
              <CommandList>
                <CommandEmpty>
                  Nenhum produto encontrado. Cadastre a imagem na biblioteca.
                </CommandEmpty>
                {candidates.slice(0, 40).map((p) => (
                  <CommandItem
                    key={p.id}
                    value={p.id}
                    onSelect={() => pick(p)}
                    className="candidate"
                  >
                    <img
                      loading="lazy"
                      decoding="async"
                      src={'/api/assets/' + p.assets[0]?.id}
                      alt=""
                    />
                    <span>
                      {p.name}
                      {p.assets.some((a) => a.name.startsWith('v2-')) && (
                        <b className="badge-v2"> 2.0</b>
                      )}
                      <small>{p.pack}</small>
                    </span>
                    <Button
                      variant="outline"
                      onClick={(e) => {
                        e.stopPropagation();
                        pick(p, true);
                      }}
                    >
                      {splitProducts(edition.offers[picker].description).length >= 1 &&
                      edition.offers[picker].assets.length
                        ? `+ Produto ${Math.min(3, splitProducts(edition.offers[picker].description).length + 1)}`
                        : 'Adicionar'}
                    </Button>
                  </CommandItem>
                ))}
              </CommandList>
            </Command>
            <Button variant="outline" onClick={() => createForOffer(edition.offers[picker].id)}>
              Cadastrar produto com nova imagem
            </Button>
          </DialogContent>
        </Dialog>
      )}
      {registering && (
        <RegisterDialog
          kind={registering}
          clients={clients}
          client={client}
          molds={data?.molds || []}
          busy={busy}
          onNewClient={newClientThen}
          onSubmit={(v) => void registerArt(v)}
          onClose={() => setRegistering(null)}
        />
      )}
      {askClient && (
        <ClientDialog
          onClose={() => setAskClient(null)}
          onSave={(name) => {
            const done = askClient;
            const existing = clients.find((c) => normalize(c.name) === normalize(name));
            setAskClient(null);
            if (existing) return done(existing.id);
            void saveClient({ id: uid(), name, version: 0 }).then((c) => c && done(c.id));
          }}
        />
      )}
      {naming && (
        <NameDialog
          photo={naming.incoming[0]}
          onClose={() => setNaming(null)}
          onSave={(name, cents) => {
            const n = naming;
            setNaming(null);
            void addOfferAssets(n.index, n.incoming, { name, cents });
          }}
        />
      )}
      {changesFor && data && (
        <ChangesDialog
          edition={changesFor}
          products={products}
          onClose={() => setChangesFor(null)}
          onApply={(next, summary) => {
            const from = changesFor;
            setChangesFor(null);
            guard(() => {
              resetStage();
              setEdition({ ...next, id: uid(), version: 0, deletedAt: undefined });
              setName(from.name + ' — atualizado');
              setValidity(from.validity);
              setText(from.original);
              setView('new');
              setDirty(true);
              setStatus(summary + ' Revise e salve.');
            });
          }}
        />
      )}
      {photoImport && data && (
        <PhotoImport
          products={data.products}
          onSaved={updateProduct}
          onClose={() => setPhotoImport(false)}
        />
      )}
    </div>
  );
}
