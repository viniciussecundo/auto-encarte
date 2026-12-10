import { normalize } from './text.ts';
/**
 * Regras de KG ou CADA (abaixo do preço). A lista manda quando diz a unidade; sem ela, o tipo de
 * produto decide. Calibradas com as artes reais das lojas (ver scripts/parser.test.mjs).
 */
export const PACKAGED =
  /(feijao|farinha|acucar|creme|arroz|espaguete|macarrao|lava roupa|sabao|cafe|sal |sal$|fuba|leite em po|achocolatado|detergente|amaciante|racao|biscoito|bolacha|massa|oleo|margarina|manteiga|requeijao|iogurte|refrigerante|refri|cerveja|suco|agua|pote|frito|triturado|bolo)/;
/**
 * Itens normalmente vendidos a granel, por quilo: carnes, aves, peixes, hortifrúti e frios
 * fatiados. Só valem quando a lista não diz a embalagem nem "kg"/"un".
 */
const BY_WEIGHT = new RegExp(
  '\\b(' +
    [
      'picanha',
      'alcatra',
      'patinho',
      'acem',
      'peito bovino',
      'lombinho',
      'carne especial',
      'mocoto',
      'bucho',
      'rabada',
      'chispe',
      'xispe',
      'orelha',
      'garganta',
      'barriga',
      'picadinho',
      'copa lombo',
      'carre',
      'drumet',
      'salsicha',
      'pe de galinha',
      'pescoco',
      'passarinho',
      'strogonoff',
      'queijo minas',
      'queijo mussarela',
      'berinjela',
      'alho',
      'caqui',
      'coco seco',
      'coxao',
      'musculo',
      'cupim',
      'fraldinha',
      'maminha',
      'contra file',
      'contrafile',
      'file mignon',
      'costela',
      'paleta',
      'lagarto',
      'carne moida',
      'carne de sol',
      'charque',
      'carne seca',
      'bisteca',
      'lombo',
      'pernil',
      'panceta',
      'toucinho',
      'bacon',
      'linguica toscana',
      'linguica',
      'calabresa',
      'frango inteiro',
      'coxa',
      'sobrecoxa',
      'asa',
      'asinha',
      'peito de frango',
      'file de peito',
      'coracao',
      'moela',
      'figado',
      'tilapia',
      'peixe',
      'sardinha fresca',
      'camarao',
      'tomate',
      'batata',
      'cebola',
      'cenoura',
      'beterraba',
      'chuchu',
      'abobora',
      'abobrinha',
      'pepino',
      'pimentao',
      'mandioca',
      'aipim',
      'inhame',
      'banana',
      'maca',
      'laranja',
      'limao',
      'mamao',
      'melancia',
      'melao',
      'manga',
      'abacate',
      'pera',
      'goiaba',
      'maracuja',
      'tangerina',
      'mexerica',
      'ponkan',
      'abacaxi',
      'pessego',
      'ameixa',
      'kiwi',
      'mussarela',
      'mucarela',
      'queijo prato',
      'presunto',
      'mortadela',
      'salame',
      'apresuntado',
      'peito de peru',
      'pao frances',
      'pao de sal',
    ].join('|') +
    ')\\b',
);
/** Itens normalmente vendidos por unidade mesmo sendo hortifrúti (maço, pé, unidade). */
const BY_PIECE =
  /\b(alface|couve|cheiro verde|salsinha|cebolinha|coentro|repolho|brocolis|couve flor|rucula|agriao|espinafre|hortela|abacaxi|melancia inteira|coco verde|uva|morango|mamao papaia|papaia|ovo|ovos)\b/;

/**
 * Unidade dita na própria lista, sem adivinhar: "1kg", "500g", "2 kg" e "un/pct/cx/bdj" são
 * embalagem (CADA); "kg" solto, "o kg", "/kg", "quilo" e "granel" são preço por quilo (KG).
 * Sem nada disso, devolve null.
 */
export function unitHint(s: string): 'KG' | 'CADA' | null {
  const n = normalize(s).replace(/(\d),(\d)/g, '$1.$2');
  if (
    /\b(bdj|bandeja|un|und|unid|unidade|unidades|cada|pct|pacote|cx|caixa|fardo|lata|garrafa|kit|duzia|maco|cartela|pack|sache|tp)\b|\bpe\b(?! de)|\bc\s+\d+\b/.test(
      n,
    )
  )
    return 'CADA';
  // Número colado à medida: embalagem fechada (1kg, 2 kg, 500g, 1.5kg, 2l, 350ml).
  if (/\d\s*(kg|kgs|g|gr|grs|ml|l|lt|lts|litro|litros)\b/.test(n)) return 'CADA';
  if (/\b(kg|kgs|kilo|quilo|granel)\b/.test(n)) return PACKAGED.test(n) ? 'CADA' : 'KG';
  return null;
}
export function saleUnit(s: string) {
  const hint = unitHint(s);
  if (hint) return hint;
  const n = normalize(s);
  if (BY_PIECE.test(n)) return 'CADA';
  return BY_WEIGHT.test(n) && !PACKAGED.test(n) ? 'KG' : 'CADA';
}
