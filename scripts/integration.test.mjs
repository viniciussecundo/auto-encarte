import assert from 'node:assert/strict';
const origin='http://localhost:5173';
async function login(){const r=await fetch(origin+'/signin-with-chatgpt?return_to=/',{redirect:'manual'});return r.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ')}
const cookie=await login();
async function req(p,init={}){return fetch(origin+p,{...init,headers:{cookie,...init.headers}})}
assert.equal((await fetch(origin+'/api/data')).status,401);
const data=await (await req('/api/data')).json();assert.ok(data.products.length>=125);assert.equal(data.molds.filter(m=>m.id.startsWith('seed-')).length,5);
const summary=await (await req('/api/summary')).json();assert.equal(summary.counts.products,data.products.length);assert.equal(summary.counts.pending,data.products.filter(p=>!p.archived&&!p.assets.length).length);
const productPage=await (await req('/api/products?status=all&limit=24&cursor=0')).json();assert.equal(productPage.items.length,24);assert.equal(productPage.total,data.products.length);assert.ok(productPage.nextCursor);
const mold={...structuredClone(data.molds.find(m=>m.id==='seed-fim-de-semana')),id:'test-mold-'+crypto.randomUUID(),name:'Molde de teste de persistência',version:0,archived:true};
async function post(kind,value){return req('/api/records/'+kind,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)})}
let res=await post('molds',mold);assert.equal(res.status,200);const saved=await res.json();assert.equal(saved.version,1);assert.equal((await post('molds',mold)).status,409);
const offers=Array.from({length:48},(_,i)=>{const p=data.products[i];return {id:crypto.randomUUID(),description:p.name,original:p.name+' - 15.98',cents:1598,unit:p.unit,assets:p.assets,confirmed:true,productId:p.id}});
const edition={id:'test-edition-'+crypto.randomUUID(),name:'Validação local — 48 ofertas',validity:'10 A 12/09/2026',original:'Dados de teste de composição',mold:structuredClone(saved),offers,version:0};res=await post('editions',edition);assert.equal(res.status,200);
const editionPage=await (await req('/api/editions?limit=12')).json();assert.ok(editionPage.items.some(e=>e.id===edition.id&&e.pageCount===2));
const editionDetail=await (await req('/api/editions/'+edition.id)).json();assert.equal(editionDetail.offers.length,48);
saved.slots[0].image.w=.6;res=await post('molds',saved);assert.equal(res.status,200);
const second=await login();const reread=await (await fetch(origin+'/api/data',{headers:{cookie:second}})).json();assert.equal(reread.editions.find(e=>e.id===edition.id).mold.slots[0].image.w,.94);assert.equal(reread.molds.find(m=>m.id===saved.id).slots[0].image.w,.6);
const imageProduct=data.products.find(p=>p.assets.length);assert.equal((await fetch(origin+'/api/assets/'+imageProduct.assets[0].id)).status,401);
assert.ok([401,403].includes((await fetch(origin+'/api/data',{headers:{'oai-authenticated-user-id':'outsider','oai-authenticated-user-email':'outsider@example.com'}})).status));
assert.equal((await req('/api/records/molds',{method:'POST',headers:{'Content-Type':'application/json',origin:'https://outsider.example'},body:JSON.stringify(saved)})).status,403);
console.log('PASS: importação, acesso 401/403, salvamento, conflito 409, segunda sessão e preservação do molde na edição.');

