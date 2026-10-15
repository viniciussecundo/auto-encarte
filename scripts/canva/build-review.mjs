// Gera canva-import/revisao.html: página local para revisar os produtos extraídos do Canva.
// Uso: node scripts/canva/build-review.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const catalog = JSON.parse(readFileSync('canva-import/catalog.json', 'utf8'));
const rows = catalog.map((c) => ({
  key: c.key,
  name: c.name,
  unit: c.unit,
  price: c.lastCents,
  prices: c.prices,
  occurrences: c.occurrences,
  designs: c.designs,
  images: c.images,
  library: c.library,
  // Sugestão inicial: importar novos com imagem; e completar a imagem dos que já existem sem foto.
  status: !c.images.length ? 'skip' : !c.library ? 'new' : c.library.hasImage ? 'skip' : 'image',
}));

const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Revisão Canva</title>
<style>
:root{--bg:#f6f7f9;--card:#fff;--ink:#16181d;--muted:#5d6470;--line:#e2e5ea;--accent:#2f4fd8;--ok:#1d7a46;--warn:#9a5b00;--off:#8a909a}
@media (prefers-color-scheme:dark){:root{--bg:#121417;--card:#1b1e23;--ink:#eceef1;--muted:#a3a9b3;--line:#2c3038;--accent:#7d95ff;--ok:#5fcf8f;--warn:#f0b354;--off:#6d737c}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
header{position:sticky;top:0;z-index:2;background:var(--bg);border-bottom:1px solid var(--line);padding:12px 16px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}
h1{font-size:18px;margin:0 12px 0 0}
input[type=search]{flex:1;min-width:180px;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink)}
.chips{display:flex;gap:6px;flex-wrap:wrap}.chip{border:1px solid var(--line);background:var(--card);color:var(--ink);padding:6px 10px;border-radius:999px;cursor:pointer}
.chip[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:#fff}
button.primary{background:var(--accent);color:#fff;border:0;padding:8px 14px;border-radius:8px;cursor:pointer;font-weight:600}
.summary{color:var(--muted);font-size:13px;width:100%}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px;padding:16px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden;display:flex;flex-direction:column}
.card.off{opacity:.45}
.imgs{display:flex;gap:4px;padding:8px;background:#fff;height:170px;align-items:center;justify-content:center}
.imgs img{max-height:154px;max-width:100%;object-fit:contain;cursor:pointer;border:2px solid transparent;border-radius:6px}
.imgs img.sel{border-color:var(--accent)}
.imgs .none{color:#888;font-size:12px}
.body{padding:10px;display:flex;flex-direction:column;gap:6px;flex:1}
.body input,.body select{width:100%;padding:6px 8px;border:1px solid var(--line);border-radius:6px;background:var(--card);color:var(--ink);font:inherit}
.row{display:flex;gap:6px}.row select{flex:0 0 90px}
.meta{color:var(--muted);font-size:12px}
.tag{display:inline-block;font-size:11px;padding:2px 6px;border-radius:4px;border:1px solid currentColor}
.tag.new{color:var(--ok)}.tag.lib{color:var(--warn)}
.status{margin-top:auto}
</style>
</head>
<body>
<header>
  <h1>Produtos do Canva</h1>
  <input type="search" id="q" placeholder="Buscar produto…">
  <div class="chips" id="filters"></div>
  <button class="primary" id="save">Baixar aprovados</button>
  <div class="summary" id="summary"></div>
</header>
<main id="grid"></main>
<script>
const rows = ${JSON.stringify(rows)};
const STATUS = { new: 'Importar como novo', image: 'Usar imagem no produto existente', skip: 'Não importar' };
const FILTERS = { todos: () => true, novos: (r) => !r.library, existentes: (r) => !!r.library, 'sem imagem': (r) => !r.images.length, aprovados: (r) => r.status !== 'skip' };
let filter = 'todos';
const saved = (() => { try { return JSON.parse(localStorage.getItem('canva-review') || '{}'); } catch { return {}; } })();
for (const r of rows) { Object.assign(r, saved[r.key] || {}); r.image ??= r.images[0]; }
const persist = () => { try { localStorage.setItem('canva-review', JSON.stringify(Object.fromEntries(rows.map((r) => [r.key, { name: r.name, unit: r.unit, status: r.status, image: r.image }])))); } catch {} };
const price = (c) => c == null ? '—' : 'R$ ' + (c / 100).toFixed(2).replace('.', ',');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const filtersEl = document.getElementById('filters');
for (const f of Object.keys(FILTERS)) {
  const b = document.createElement('button'); b.className = 'chip'; b.textContent = f; b.setAttribute('aria-pressed', f === filter);
  b.onclick = () => { filter = f; [...filtersEl.children].forEach((c) => c.setAttribute('aria-pressed', c === b)); render(); };
  filtersEl.append(b);
}
function render() {
  const q = document.getElementById('q').value.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '');
  const list = rows.filter(FILTERS[filter]).filter((r) => !q || r.key.includes(q) || r.name.toLowerCase().includes(q));
  document.getElementById('grid').innerHTML = list.map((r) => \`
    <article class="card \${r.status === 'skip' ? 'off' : ''}" data-key="\${esc(r.key)}">
      <div class="imgs">\${r.images.length ? r.images.map((i) => \`<img loading="lazy" src="thumbs/\${i}.jpg" data-img="\${i}" class="\${i === r.image ? 'sel' : ''}" title="Clique para escolher esta imagem">\`).join('') : '<span class="none">Sem imagem</span>'}</div>
      <div class="body">
        <input data-f="name" value="\${esc(r.name)}" aria-label="Nome">
        <div class="row"><select data-f="unit">\${['CADA', 'KG'].map((u) => \`<option \${u === r.unit ? 'selected' : ''}>\${u}</option>\`).join('')}</select>
        <span class="meta" style="align-self:center">\${price(r.price)}\${r.prices.length > 1 ? ' · ' + r.prices.length + ' preços' : ''}</span></div>
        <div class="meta">\${r.library ? \`<span class="tag lib">Na Biblioteca\${r.library.hasImage ? '' : ' sem foto'}</span> \${esc(r.library.name)}\` : '<span class="tag new">Novo</span>'}</div>
        <div class="meta">\${r.occurrences}× em: \${esc(r.designs.join(', '))}</div>
        <select class="status" data-f="status">\${Object.entries(STATUS).filter(([k]) => k !== 'image' || r.library).filter(([k]) => k !== 'new' || !r.library).map(([k, v]) => \`<option value="\${k}" \${k === r.status ? 'selected' : ''}>\${v}</option>\`).join('')}</select>
      </div>
    </article>\`).join('');
  const ok = rows.filter((r) => r.status !== 'skip');
  document.getElementById('summary').textContent = \`\${rows.length} produtos · mostrando \${list.length} · aprovados: \${ok.filter((r) => r.status === 'new').length} novos e \${ok.filter((r) => r.status === 'image').length} imagens para produtos existentes\`;
}
document.getElementById('q').oninput = render;
document.getElementById('grid').addEventListener('input', (e) => {
  const card = e.target.closest('.card'); const r = rows.find((x) => x.key === card.dataset.key);
  r[e.target.dataset.f] = e.target.value; persist();
  if (e.target.dataset.f === 'status') { card.classList.toggle('off', r.status === 'skip'); render(); }
});
document.getElementById('grid').addEventListener('click', (e) => {
  if (!e.target.dataset.img) return;
  const r = rows.find((x) => x.key === e.target.closest('.card').dataset.key); r.image = e.target.dataset.img; persist(); render();
});
document.getElementById('save').onclick = () => {
  const approved = rows.filter((r) => r.status !== 'skip').map((r) => ({ key: r.key, name: r.name, unit: r.unit, status: r.status, image: r.image, libraryId: r.library?.id || null }));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(approved, null, 1)], { type: 'application/json' }));
  a.download = 'canva-aprovados.json'; a.click();
};
render();
</script>
</body>
</html>`;
writeFileSync('canva-import/revisao.html', html);
const count = (s) => rows.filter((r) => r.status === s).length;
console.log(
  `revisao.html: ${rows.length} produtos; sugeridos ${count('new')} novos, ${count('image')} imagens para existentes`,
);
