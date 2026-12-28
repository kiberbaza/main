/**
 * Technical-safe query & document normalization, lightweight Russian stemmer,
 * and bidirectional RU <-> EN keyboard layout converter.
 *
 * Preserves critical technical distinctions:
 * - C vs C++ vs C#
 * - .NET vs plain word "net"
 * - Python 2 vs Python 3
 * - Windows 10 vs Windows 11
 * - Exact hex codes (0xc000007b), DLL/EXE filenames (VCRUNTIME140.dll), versions (2020.3.27f1)
 */

const EN_TO_RU_CHAR: Record<string, string> = {
  q: 'й', w: 'ц', e: 'у', r: 'к', t: 'е', y: 'н', u: 'г', i: 'ш', o: 'щ', p: 'з',
  '[': 'х', ']': 'ъ', a: 'ф', s: 'ы', d: 'в', f: 'а', g: 'п', h: 'р', j: 'о', k: 'л',
  l: 'д', ';': 'ж', "'": 'э', z: 'я', x: 'ч', c: 'с', v: 'м', b: 'и', n: 'т', m: 'ь',
  ',': 'б', '.': 'ю', '`': 'е'
};

const RU_TO_EN_CHAR: Record<string, string> = {
  й: 'q', ц: 'w', у: 'e', к: 'r', е: 't', ё: '`', н: 'y', г: 'u', ш: 'i', щ: 'o', з: 'p',
  х: '[', ъ: ']', ф: 'a', ы: 's', в: 'd', а: 'f', п: 'g', р: 'h', о: 'j', л: 'k', д: 'l',
  ж: ';', э: "'", я: 'z', ч: 'x', с: 'c', м: 'v', и: 'b', т: 'n', ь: 'm', б: ',', ю: '.'
};

export const NEGATION_WORDS = new Set([
  'не', 'нет', 'без', 'пропал', 'пропала', 'пропали', 'пропало',
  'перестал', 'перестала', 'перестало', 'перестали', 'невозможно', 'исчез', 'исчезла'
]);

export const FILLER_WORDS = new Set([
  'в', 'на', 'и', 'с', 'со', 'по', 'для', 'как', 'что', 'если', 'или', 'при', 'из',
  'у', 'к', 'ко', 'о', 'об', 'от', 'до', 'за', 'над', 'под', 'про', 'через', 'а', 'но',
  'же', 'ли', 'бы', 'мне', 'меня', 'мой', 'моя', 'мое', 'мои', 'у', 'это', 'этот', 'эта',
  'делать', 'сделать', 'где', 'почему', 'зачем', 'когда', 'можно', 'нужно', 'надо', 'тут', 'там'
]);

export interface TokenInfo {
  raw: string;
  norm: string;
  stem: string;
  isTech: boolean;
  isNegation: boolean;
  isFiller: boolean;
}

export function normalizeBase(str: string): string {
  return String(str || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»„“"']/g, ' ')
    .replace(/[—–]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isTechnicalToken(tok: string): boolean {
  if (!tok) return false;
  if (tok === 'c++' || tok === 'c#' || tok === '.net' || tok === 'vc++') return true;
  if (/^0x[0-9a-f]{4,}$/i.test(tok)) return true;
  if (/^[\w.-]+\.(dll|exe|bat|ps1|msi|sys|ini|json|cfg)$/i.test(tok)) return true;
  if (/^\d+\.\d+(\.\d+)*[a-z0-9]*$/i.test(tok)) return true; // versions like 2020.3.27f1, 3.12
  if (/^\/[a-z0-9_-]{2,}$/i.test(tok)) return true; // CMD flags like /scannow, /flushdns
  if (/^[a-z]{2,}\d+[a-z0-9]*$/i.test(tok) && tok.length <= 5) return true; // ue4, dx11
  return false;
}

// Lightweight, deterministic Russian stemmer (safe against over-stemming short/technical words)
const RU_SUFFIXES = [
  'ироваться', 'ирование', 'ирования', 'ировать',
  'ываться', 'иваться', 'оваться', 'еваться',
  'иванием', 'ованием', 'ением', 'анием',
  'остями', 'остью', 'ением', 'аниям', 'аниях', 'аниями',
  'уется', 'яется', 'ается', 'ится', 'ется', 'ются', 'ятся',
  'аться', 'яться', 'иться', 'еться', 'оться', 'уться',
  'ают', 'яют', 'иют', 'еют', 'оют',
  'иями', 'иях', 'иям', 'ием',
  'ами', 'ями', 'ого', 'его', 'ому', 'ему', 'ыми', 'ими',
  'ать', 'ять', 'ить', 'еть', 'оть', 'уть',
  'ние', 'ния', 'нию', 'нии', 'ний',
  'ость', 'ости', 'ести',
  'овка', 'овки', 'овку', 'овке', 'овкой',
  'атор', 'итор', 'щик', 'чик',
  'ов', 'ев', 'ей', 'ам', 'ям', 'ах', 'ях', 'ом', 'ем', 'ой', 'ую', 'юю', 'ий', 'ый', 'ая', 'яя', 'ое', 'ее', 'ые', 'ие',
  'ия', 'ию', 'ии', 'ья', 'ье', 'ью', 'ьи',
  'ка', 'ки', 'ку', 'ке', 'ок', 'ек',
  'ал', 'ял', 'ил', 'ел', 'ол', 'ул',
  'а', 'я', 'у', 'ю', 'е', 'и', 'ы', 'о', 'ь'
];

export function stemRussianWord(word: string): string {
  if (!word || word.length <= 3) return word;
  if (!/^[а-я]+$/.test(word)) return word;
  // Never stem negation words
  if (NEGATION_WORDS.has(word)) return word;

  for (const suf of RU_SUFFIXES) {
    if (word.endsWith(suf)) {
      const candidate = word.slice(0, word.length - suf.length);
      if (candidate.length >= 3) {
        return candidate;
      }
    }
  }
  return word;
}

/**
 * Tokenize text while strictly preserving technical constructs:
 * c++, c#, .net, 0x..., *.dll/*.exe, version numbers, /scannow, wi-fi, etc.
 */
export function tokenizeText(input: string): TokenInfo[] {
  const norm = normalizeBase(input);
  if (!norm) return [];

  // Match technical compounds first, then normal words/numbers
  const tokenRegex =
    /(?:c\+\+|c#|vc\+\+|\.net\b|0x[0-9a-f]{4,}\b|[\w.-]+\.(?:dll|exe|bat|ps1|msi|sys)\b|\d+\.\d+(?:\.\d+)*[a-z0-9]*|\/[a-z0-9_-]{2,}|[a-zа-я0-9]+(?:-[a-zа-я0-9]+)*)/gi;

  const tokens: TokenInfo[] = [];
  const matches = norm.match(tokenRegex) || [];

  for (const rawMatch of matches) {
    const t = rawMatch.toLowerCase();
    const isTech = isTechnicalToken(t);

    if (isTech) {
      tokens.push({
        raw: t,
        norm: t,
        stem: t,
        isTech: true,
        isNegation: false,
        isFiller: false
      });
      // Also emit clean command word for /scannow -> scannow
      if (t.startsWith('/') && t.length > 2) {
        const bare = t.slice(1);
        tokens.push({
          raw: bare,
          norm: bare,
          stem: bare,
          isTech: true,
          isNegation: false,
          isFiller: false
        });
      }
      continue;
    }

    // Handle hyphenated words like "wi-fi" or "zapret-2" or "онлайн-комнаты"
    if (t.includes('-')) {
      const joined = t.replace(/-/g, '');
      const parts = t.split('-').filter(Boolean);
      tokens.push({
        raw: t,
        norm: t,
        stem: stemRussianWord(t),
        isTech: false,
        isNegation: false,
        isFiller: false
      });
      if (joined !== t && joined.length >= 2) {
        tokens.push({
          raw: joined,
          norm: joined,
          stem: stemRussianWord(joined),
          isTech: false,
          isNegation: false,
          isFiller: false
        });
      }
      for (const p of parts) {
        if (p.length >= 1) {
          tokens.push({
            raw: p,
            norm: p,
            stem: stemRussianWord(p),
            isTech: isTechnicalToken(p),
            isNegation: NEGATION_WORDS.has(p),
            isFiller: FILLER_WORDS.has(p)
          });
        }
      }
      continue;
    }

    // Handle alpha+digit compounds like "zapret2" -> emit both "zapret2" and ("zapret", "2")
    const alphaDigit = /^([a-zа-я]{3,})(\d{1,2})$/i.exec(t);
    if (alphaDigit) {
      const base = alphaDigit[1];
      const num = alphaDigit[2];
      tokens.push({
        raw: t,
        norm: t,
        stem: t,
        isTech: false,
        isNegation: false,
        isFiller: false
      });
      tokens.push({
        raw: base,
        norm: base,
        stem: stemRussianWord(base),
        isTech: false,
        isNegation: false,
        isFiller: false
      });
      tokens.push({
        raw: num,
        norm: num,
        stem: num,
        isTech: false,
        isNegation: false,
        isFiller: false
      });
      continue;
    }

    const isNeg = NEGATION_WORDS.has(t);
    const isFil = !isNeg && FILLER_WORDS.has(t);
    tokens.push({
      raw: t,
      norm: t,
      stem: stemRussianWord(t),
      isTech: false,
      isNegation: isNeg,
      isFiller: isFil
    });
  }

  return tokens;
}

/**
 * Bidirectional keyboard layout conversion:
 * - EN -> RU ("ghjuhfvvf" -> "программа", "bynthytn" -> "интернет")
 * - RU -> EN ("кщидщч" -> "roblox", "яфзкуе" -> "zapret", "гтшен" -> "unity", "знерщт" -> "python")
 */
export function convertWordLayout(word: string): string | null {
  const lower = word.toLowerCase();
  if (!lower || isTechnicalToken(lower)) return null;

  const hasLatin = /[a-z]/.test(lower);
  const hasCyr = /[а-яё]/.test(lower);

  if (hasLatin && !hasCyr) {
    let out = '';
    for (const ch of lower) out += EN_TO_RU_CHAR[ch] ?? ch;
    return out !== lower ? out : null;
  }

  if (hasCyr && !hasLatin) {
    let out = '';
    for (const ch of lower) out += RU_TO_EN_CHAR[ch] ?? ch;
    return out !== lower ? out : null;
  }

  return null;
}

export function convertQueryLayout(query: string): string | null {
  const words = query.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  let anyChanged = false;
  const converted = words.map((w) => {
    const c = convertWordLayout(w);
    if (c) {
      anyChanged = true;
      return c;
    }
    return w;
  });
  return anyChanged ? converted.join(' ') : null;
}

/**
 * Convert only words in a mixed query that have no match in vocabulary,
 * e.g. "яфзкуе скачать" -> "zapret скачать", "как установить кщидщч" -> "как установить roblox"
 */
export function convertMixedQueryLayout(
  query: string,
  hasInVocab: (word: string) => boolean
): string | null {
  const words = query.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;

  let changed = false;
  const out = words.map((w) => {
    const clean = normalizeBase(w);
    if (!clean || isTechnicalToken(clean) || hasInVocab(clean) || hasInVocab(stemRussianWord(clean))) {
      return w;
    }
    const alt = convertWordLayout(clean);
    if (alt && (hasInVocab(alt) || hasInVocab(stemRussianWord(alt)))) {
      changed = true;
      return alt;
    }
    return w;
  });

  return changed ? out.join(' ') : null;
}
