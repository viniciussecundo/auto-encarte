import assert from 'node:assert/strict';
const origin = 'http://localhost:5173';
const login = async () => {
  const r = await fetch(origin + '/signin-with-chatgpt?return_to=/', { redirect: 'manual' });
  return r.headers
    .getSetCookie()
    .map((s) => s.split(';')[0])
    .join('; ');
};
const cookie = await login();
const data = await (await fetch(origin + '/api/data', { headers: { cookie } })).json();
const original = data.molds.find((m) => m.name === 'Validação local 16 espaços');
assert.equal(original.day, 'Segunda-feira');
assert.equal(original.slots.length, 16);
const copy = {
  ...structuredClone(original),
  id: crypto.randomUUID(),
  day: 'Terça-feira',
  name: 'Validação cópia terça',
  version: 0,
};
copy.slots[0].image.w = 0.8;
const post = async (value) =>
  fetch(origin + '/api/records/molds', {
    method: 'POST',
    headers: { cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  });
let r = await post(copy);
assert.equal(r.status, 200);
const saved = await r.json();
assert.equal((await post({ ...saved, archived: true })).status, 200);
const second = await login();
const reload = await (await fetch(origin + '/api/data', { headers: { cookie: second } })).json();
assert.equal(reload.molds.find((m) => m.id === saved.id).archived, true);
assert.equal(reload.molds.find((m) => m.id === original.id).slots[0].image.w, 0.94);
assert.equal(reload.molds.find((m) => m.id === saved.id).slots[0].image.w, 0.8);
assert.equal((await post(saved)).status, 409);
console.log('PASS: cadastro, cópia entre dias, ajuste, arquivamento, segunda sessão e conflito.');
