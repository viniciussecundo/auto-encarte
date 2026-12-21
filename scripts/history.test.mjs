import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHistory } from '../lib/history.ts';

const doc = (id, v) => ({ id, v });
const same = (a, b) => a.id === b.id;

test('desfaz e refaz passo a passo', () => {
  const h = createHistory(same);
  const a = doc(1, 'a'),
    b = doc(1, 'b'),
    c = doc(1, 'c');
  h.track(a, 0);
  h.track(b, 1000);
  h.track(c, 2000);
  assert.equal(h.undo(), b);
  h.track(b, 2100); // o estado restaurado volta como mudança: não vira passo novo
  assert.equal(h.undo(), a);
  h.track(a, 2200);
  assert.equal(h.undo(), null);
  assert.equal(h.redo(), b);
  h.track(b, 2300);
  assert.equal(h.redo(), c);
});

test('mudanças rápidas seguidas viram um passo só', () => {
  const h = createHistory(same);
  const a = doc(1, 0);
  h.track(a, 0);
  for (let i = 1; i <= 10; i++) h.track(doc(1, i), 1000 + i * 50);
  assert.equal(h.undo(), a);
  assert.equal(h.canUndo(), false);
});

test('nova alteração apaga o refazer; outro documento zera tudo', () => {
  const h = createHistory(same);
  h.track(doc(1, 'a'), 0);
  h.track(doc(1, 'b'), 1000);
  h.undo();
  h.track(doc(1, 'a'), 1100);
  h.track(doc(1, 'x'), 3000);
  assert.equal(h.canRedo(), false);
  h.track(doc(2, 'z'), 5000);
  assert.equal(h.canUndo(), false);
});

test('salvar não vira passo: o primeiro Desfazer já volta a última mudança', () => {
  const h = createHistory(same);
  const a = doc(1, 'a'),
    b = doc(1, 'b'),
    saved = doc(1, 'b');
  h.track(a, 0);
  h.track(b, 1000);
  h.sync(saved);
  h.track(saved, 5000);
  assert.equal(h.undo(), a);
  h.track(a, 6000);
  assert.equal(h.redo(), saved);
});
