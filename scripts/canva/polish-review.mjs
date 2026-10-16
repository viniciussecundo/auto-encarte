// Gera polish/review.html: comparação antes/depois das fotos tratadas, para aprovar.
// Uso: node scripts/canva/polish-review.mjs   (depois: node scripts/canva/inbox.mjs polish)
//   → http://localhost:5181/review.html
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const sources = [
  {
    key: 'canva',
    label: 'Canva',
    before: 'canva-import/images',
    after: 'polish/out-canva',
    names: JSON.parse(readFileSync('polish/canva-names.json', 'utf8')),
  },
  {
    key: 'bank',
    label: 'Banco original',
    before: '../banco-de-imagens',
    after: 'polish/out-bank',
    names: null,
  },
];
mkdirSync('polish/thumbs/before', { recursive: true });
mkdirSync('polish/thumbs/after', { recursive: true });

const rows = [];
for (const s of sources) {
  const report = JSON.parse(readFileSync(path.join(s.after, 'report.json'), 'utf8'));
  for (const [file, info] of Object.entries(report)) {
    const base = file.replace(/\.[a-z]+$/i, '');
    const id = `${s.key}/${base}`;
    const after = path.join(s.after, base + '.png');
    if (!existsSync(after)) continue;
    const tb = `polish/thumbs/before/${s.key}-${base}.webp`;
    const ta = `polish/thumbs/after/${s.key}-${base}.webp`;
    if (!existsSync(tb))
      await sharp(path.join(s.before, file))
        .resize(260, 260, { fit: 'inside' })
        .webp({ quality: 78 })
        .toFile(tb);
    if (!existsSync(ta))
      await sharp(after).resize(260, 260, { fit: 'inside' }).webp({ quality: 82 }).toFile(ta);
    rows.push({
      id,
      source: s.key,
      file: base,
      name: s.names?.[file] || base.replace(/-/g, ' '),
      flags: info.flags || [],
      size: info.to ? info.to.join('×') : '',
      from: info.from ? info.from.join('×') : '',
    });
  }
}

const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Revisão das fotos</title>
<style>
:root{--bg:#f6f7f9;--card:#fff;--ink:#16181d;--muted:#5d6470;--line:#e2e5ea;--accent:#2f4fd8;--warn:#9a5b00}
@media (prefers-color-scheme:dark){:root{--bg:#121417;--card:#1b1e23;--ink:#eceef1;--muted:#a3a9b3;--line:#2c3038;--accent:#7d95ff;--warn:#f0b354}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.4 system-ui,Segoe UI,Roboto,sans-serif}
header{position:sticky;top:0;z-index:2;background:var(--bg);border-bottom:1px solid var(--line);padding:12px 16px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}
h1{font-size:18px;margin:0 12px 0 0}input[type=search]{flex:1;min-width:160px;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink)}
.chip{border:1px solid var(--line);background:var(--card);color:var(--ink);padding:6px 10px;border-radius:999px;cursor:pointer}.chip[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:#fff}
button.primary{background:var(--accent);color:#fff;border:0;padding:8px 14px;border-radius:8px;cursor:pointer;font-weight:600}
.summary{width:100%;color:var(--muted);font-size:13px}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:12px;padding:16px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden}.card.off{opacity:.5}
.pair{display:grid;grid-template-columns:1fr 1fr}
.pair div{height:170px;display:flex;align-items:center;justify-content:center;position:relative;background:#fff}
.pair div.after{background-color:#e9e9e9;background-image:linear-gradient(45deg,#cfcfcf 25%,transparent 25%,transparent 75%,#cfcfcf 75%),linear-gradient(45deg,#cfcfcf 25%,transparent 25%,transparent 75%,#cfcfcf 75%);background-size:16px 16px;background-position:0 0,8px 8px}
.pair img{max-width:100%;max-height:100%;object-fit:contain;cursor:zoom-in}
.pair b{position:absolute;left:6px;top:4px;font-size:11px;background:#000a;color:#fff;border-radius:4px;padding:1px 6px}
.body{padding:8px 10px;display:flex;flex-direction:column;gap:4px}.name{font-weight:600}
.meta{color:var(--muted);font-size:12px}.warn{color:var(--warn);font-size:12px}
select{width:100%;padding:6px;border:1px solid var(--line);border-radius:6px;background:var(--card);color:var(--ink)}
dialog{border:0;border-radius:12px;padding:0;max-width:96vw}dialog img{display:block;max-width:92vw;max-height:88vh;background:#e9e9e9}
</style></head><body>
<header><h1>Fotos tratadas</h1><input type="search" id="q" placeholder="Buscar produto…"><div id="chips" style="display:flex;gap:6px;flex-wrap:wrap"></div>
<button class="primary" id="save">Baixar aprovadas</button><div class="summary" id="summary"></div></header>
<main id="grid"></main><dialog id="zoom"><img id="zimg" alt=""></dialog>
<script>
const rows=${JSON.stringify(rows)};
const F={todas:()=>true,'com aviso':r=>r.flags.length,'sem aviso':r=>!r.flags.length,'baixa resolução':r=>r.flags.some(f=>f.startsWith('baixa')),'cortadas':r=>r.flags.some(f=>f.startsWith('cortado')),'fundo não removido':r=>r.flags.some(f=>f.startsWith('fundo')||f.startsWith('verificar')),'Canva':r=>r.source==='canva','Banco original':r=>r.source==='bank',mantidas:r=>r.use==='original'};
let filter='todas';
const saved=(()=>{try{return JSON.parse(localStorage.getItem('polish-review')||'{}')}catch{return{}}})();
for(const r of rows){r.use=saved[r.id]||'tratada'}
const persist=()=>{try{localStorage.setItem('polish-review',JSON.stringify(Object.fromEntries(rows.map(r=>[r.id,r.use]))))}catch{}};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
const chips=document.getElementById('chips');
for(const f of Object.keys(F)){const b=document.createElement('button');b.className='chip';b.textContent=f;b.setAttribute('aria-pressed',f===filter);b.onclick=()=>{filter=f;[...chips.children].forEach(c=>c.setAttribute('aria-pressed',c===b));render()};chips.append(b)}
function render(){
 const q=document.getElementById('q').value.toLowerCase();
 const list=rows.filter(F[filter]).filter(r=>!q||r.name.toLowerCase().includes(q)||r.file.includes(q));
 document.getElementById('grid').innerHTML=list.map(r=>\`<article class="card \${r.use==='original'?'off':''}" data-id="\${esc(r.id)}">
  <div class="pair"><div><b>antes</b><img loading="lazy" src="thumbs/before/\${r.source}-\${esc(r.file)}.webp" alt=""></div>
  <div class="after"><b>depois</b><img loading="lazy" data-full="out-\${r.source}/\${esc(r.file)}.png" src="thumbs/after/\${r.source}-\${esc(r.file)}.webp" alt=""></div></div>
  <div class="body"><div class="name">\${esc(r.name)}</div><div class="meta">\${r.source==='canva'?'Canva':'Banco original'} · \${r.from} → \${r.size}</div>
  \${r.flags.length?'<div class="warn">'+esc(r.flags.join(' · '))+'</div>':''}
  <select><option value="tratada" \${r.use==='tratada'?'selected':''}>Usar a foto tratada</option><option value="original" \${r.use==='original'?'selected':''}>Manter a original</option></select></div></article>\`).join('');
 const t=rows.filter(r=>r.use==='tratada').length;
 document.getElementById('summary').textContent=\`\${rows.length} fotos · mostrando \${list.length} · tratadas aprovadas: \${t} · mantidas originais: \${rows.length-t}\`;
}
document.getElementById('q').oninput=render;
document.getElementById('grid').addEventListener('change',e=>{const r=rows.find(x=>x.id===e.target.closest('.card').dataset.id);r.use=e.target.value;persist();render()});
document.getElementById('grid').addEventListener('click',e=>{if(e.target.tagName==='IMG'&&e.target.dataset.full){document.getElementById('zimg').src=e.target.dataset.full;document.getElementById('zoom').showModal()}});
document.getElementById('zoom').addEventListener('click',()=>document.getElementById('zoom').close());
document.getElementById('save').onclick=()=>{const out=rows.filter(r=>r.use==='tratada').map(r=>({id:r.id,source:r.source,file:r.file}));const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(out,null,1)],{type:'application/json'}));a.download='fotos-aprovadas.json';a.click()};
render();
</script></body></html>`;
writeFileSync('polish/review.html', html);
const flagged = rows.filter((r) => r.flags.length).length;
console.log(`review.html: ${rows.length} fotos (${flagged} com aviso)`);
