// Importa canva-import/import.json para a Biblioteca do site de produção.
//
// Roda no console do navegador, na aba do Auto Encarte já logada com a conta autorizada,
// enquanto `node scripts/canva/serve.mjs` serve os arquivos locais em localhost:5180.
// Usa a própria sessão do navegador: não precisa de token. Na primeira vez o Chrome
// pede permissão para o site acessar a rede local; é preciso aceitar.
//
// Seguro para repetir: produtos novos têm ID estável (canva-<hash>) e o site responde
// 409 para os que já existem; produtos existentes só recebem foto se ainda não tiverem.
(async () => {
  const LOCAL = 'http://localhost:5180';
  const read = async (r) => {
    const t = await r.text();
    try {
      return [r, JSON.parse(t)];
    } catch {
      return [r, { error: t.slice(0, 200) }];
    }
  };
  const post = (url, body) =>
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

  async function importOne(item) {
    let assets = [];
    if (item.image) {
      const blob = await (await fetch(`${LOCAL}/images/${item.image}.png`)).blob();
      const bmp = await createImageBitmap(blob);
      const form = new FormData();
      form.append('file', new File([blob], item.image + '.png', { type: 'image/png' }));
      form.append('width', String(bmp.width));
      form.append('height', String(bmp.height));
      const [r, asset] = await read(await fetch('/api/assets', { method: 'POST', body: form }));
      if (!r.ok) throw Error('imagem: ' + r.status + ' ' + asset.error);
      assets = [asset];
    }
    if (item.mode === 'new') {
      const product = {
        id: item.id,
        name: item.name,
        brand: '',
        pack: '',
        unit: item.unit,
        aliases: [],
        assets,
        version: 0,
      };
      const [r, body] = await read(await post('/api/records/products', product));
      if (r.status === 409) return 'já existia';
      if (!r.ok) throw Error('produto: ' + r.status + ' ' + body.error);
      return 'criado';
    }
    // Produto existente sem foto: busca a versão atual e acrescenta a imagem.
    const [, list] = await read(
      await fetch('/api/products?status=all&limit=100&q=' + encodeURIComponent(item.libraryName)),
    );
    const current = list.items.find((p) => p.name === item.libraryName);
    if (!current) throw Error('não achei na Biblioteca: ' + item.libraryName);
    if (current.assets.length) return 'já tinha foto';
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { updatedAt, ...rest } = current;
    const [r, body] = await read(await post('/api/records/products', { ...rest, assets }));
    if (!r.ok) throw Error('atualização: ' + r.status + ' ' + body.error);
    return 'foto adicionada';
  }

  const items = await (await fetch(`${LOCAL}/import.json`)).json();
  const progress = (window.canvaImport = { done: 0, total: items.length, results: {}, failed: [] });
  for (const item of items) {
    try {
      const result = await importOne(item);
      progress.results[result] = (progress.results[result] || 0) + 1;
    } catch (e) {
      progress.failed.push((item.name || item.libraryName) + ': ' + e.message);
    }
    progress.done++;
  }
  console.log('Importação do Canva concluída', progress);
})();
