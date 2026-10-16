// Troca a foto dos produtos pelas fotos tratadas (polish/upload.json).
//
// Roda no console do navegador, na aba do Auto Encarte já logada com a conta autorizada,
// com `node scripts/canva/inbox.mjs polish` ligado (serve as fotos e guarda o backup).
// Antes de trocar, grava em polish/backup-assets.json as fotos atuais de cada produto;
// as fotos antigas continuam no armazenamento do site (nada é apagado), então dá para
// desfazer com restoreFromBackup().
//
// Uso:  await polishUpload({ limit: 1 })   // teste com 1 produto
//       await polishUpload()               // todos
//       await restoreFromBackup()          // volta as fotos antigas
(() => {
  const LOCAL = 'http://localhost:5181';
  const json = async (r) => {
    const t = await r.text();
    try {
      return JSON.parse(t);
    } catch {
      return { error: t.slice(0, 200) };
    }
  };
  async function allProducts() {
    const all = [];
    let cursor = '0';
    while (cursor !== null) {
      const j = await json(await fetch('/api/products?status=all&limit=100&cursor=' + cursor));
      all.push(...j.items);
      cursor = j.nextCursor;
    }
    return all;
  }
  async function saveLocal(name, data) {
    const r = await fetch(`${LOCAL}/save?name=${encodeURIComponent(name)}`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
    if (!r.ok) throw Error('não consegui gravar ' + name);
  }
  async function putProduct(product, assets) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { updatedAt, ...rest } = product;
    const r = await fetch('/api/records/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...rest, assets }),
    });
    return [r, await json(r)];
  }

  window.polishUpload = async ({ limit = Infinity } = {}) => {
    const list = (await (await fetch(`${LOCAL}/upload.json`)).json()).slice(0, limit);
    const products = await allProducts();
    const byId = new Map(products.map((p) => [p.id, p]));
    const byName = new Map(products.map((p) => [p.name, p]));
    const targets = list.map((item) => ({
      item,
      product: byId.get(item.id) || byName.get(item.libraryName),
    }));

    // Backup antes de qualquer troca (junta com o que já existir, sem sobrescrever).
    let backup = {};
    try {
      backup = await (await fetch(`${LOCAL}/backup-assets.json`)).json();
    } catch {
      /* primeira vez */
    }
    for (const { product } of targets)
      if (product && !backup[product.id])
        backup[product.id] = {
          name: product.name,
          version: product.version,
          assets: product.assets,
        };
    await saveLocal('backup-assets.json', backup);

    const progress = (window.polishProgress = {
      done: 0,
      total: targets.length,
      results: {},
      failed: [],
    });
    const count = (k) => (progress.results[k] = (progress.results[k] || 0) + 1);
    for (const { item, product } of targets) {
      try {
        if (!product) {
          count('produto não encontrado');
          continue;
        }
        const blob = await (await fetch(`${LOCAL}/${item.file}`)).blob();
        const bmp = await createImageBitmap(blob);
        const form = new FormData();
        form.append('file', new File([blob], item.file.split('/').pop(), { type: 'image/png' }));
        form.append('width', String(bmp.width));
        form.append('height', String(bmp.height));
        const ra = await fetch('/api/assets', { method: 'POST', body: form });
        const asset = await json(ra);
        if (!ra.ok) throw Error('foto: ' + ra.status + ' ' + asset.error);
        const assets = [asset, ...product.assets.slice(1)];
        let [r, body] = await putProduct(product, assets);
        if (r.status === 409) {
          // Alguém mexeu no produto: pega a versão atual e tenta de novo uma vez.
          const fresh = (await allProducts()).find((p) => p.id === product.id);
          [r, body] = await putProduct(fresh, [asset, ...fresh.assets.slice(1)]);
        }
        if (!r.ok) throw Error('produto: ' + r.status + ' ' + body.error);
        count('foto trocada');
      } catch (e) {
        progress.failed.push((item.name || item.libraryName) + ': ' + e.message);
      }
      progress.done++;
    }
    return progress;
  };

  window.restoreFromBackup = async () => {
    const backup = await (await fetch(`${LOCAL}/backup-assets.json`)).json();
    const products = new Map((await allProducts()).map((p) => [p.id, p]));
    const out = { restored: 0, failed: [] };
    for (const [id, old] of Object.entries(backup)) {
      const p = products.get(id);
      if (!p) continue;
      const [r, body] = await putProduct(p, old.assets);
      if (r.ok) out.restored++;
      else out.failed.push(old.name + ': ' + r.status + ' ' + body.error);
    }
    return out;
  };
})();
