import fs from 'node:fs';
import { KiberSearchEngine } from '../src/search/engine.ts';
import { isSensitiveQuery } from '../src/search/history.ts';
import type { SearchIndexPayload } from '../src/search/types.ts';

interface TestCase {
  query: string;
  group: string;
  /** Slugs considered relevant matches (empty array = expected NO exact match in corpus) */
  expectedSlugs: string[];
  /** Optional expected anchorId on top hit */
  expectedAnchor?: string;
  /** Slugs that must NOT appear in confident top 3 */
  forbiddenTop3?: string[];
}

const TEST_CASES: TestCase[] = [
  // === 40 Mandatory Queries (Section 18) ===
  {
    query: 'zapret скачать',
    group: 'mandatory',
    expectedSlugs: ['zapret-2-presety-dns-hosts-telegram-i-blockcheck'],
    expectedAnchor: 'gde-skachat-zapret2-gui',
    forbiddenTop3: ['unity-2020-3-27f1-ustanovka-i-nastroyka']
  },
  {
    query: 'скачать запрет',
    group: 'mandatory',
    expectedSlugs: ['zapret-2-presety-dns-hosts-telegram-i-blockcheck'],
    expectedAnchor: 'gde-skachat-zapret2-gui'
  },
  {
    query: 'zapret2',
    group: 'mandatory',
    expectedSlugs: ['zapret-2-presety-dns-hosts-telegram-i-blockcheck', 'zapret']
  },
  {
    query: 'яфзкуе',
    group: 'mandatory',
    expectedSlugs: ['zapret-2-presety-dns-hosts-telegram-i-blockcheck', 'zapret']
  },
  {
    query: 'запрет 2 телеграм',
    group: 'mandatory',
    expectedSlugs: ['zapret-2-presety-dns-hosts-telegram-i-blockcheck'],
    expectedAnchor: 'telegram-proxy'
  },
  {
    query: 'zapret dns',
    group: 'mandatory',
    expectedSlugs: ['zapret-2-presety-dns-hosts-telegram-i-blockcheck', 'dns-vpn-i-zapret']
  },
  {
    query: 'блокчек',
    group: 'mandatory',
    expectedSlugs: ['zapret-2-presety-dns-hosts-telegram-i-blockcheck'],
    expectedAnchor: 'blockcheck'
  },
  {
    query: 'roblox',
    group: 'mandatory',
    expectedSlugs: ['roblox-studio-ustanovka-i-nastroyka', 'tipichnye-problemy-unity-roblox-studio-i-blender']
  },
  {
    query: 'кщидщч',
    group: 'mandatory',
    expectedSlugs: ['roblox-studio-ustanovka-i-nastroyka', 'tipichnye-problemy-unity-roblox-studio-i-blender']
  },
  {
    query: 'roblxo',
    group: 'mandatory',
    expectedSlugs: ['roblox-studio-ustanovka-i-nastroyka', 'tipichnye-problemy-unity-roblox-studio-i-blender']
  },
  {
    query: 'роблокс студио',
    group: 'mandatory',
    expectedSlugs: ['roblox-studio-ustanovka-i-nastroyka', 'tipichnye-problemy-unity-roblox-studio-i-blender']
  },
  {
    query: 'как установить роблокс',
    group: 'mandatory',
    expectedSlugs: ['roblox-studio-ustanovka-i-nastroyka']
  },
  {
    query: 'роблокс не запускается',
    group: 'mandatory',
    expectedSlugs: ['tipichnye-problemy-unity-roblox-studio-i-blender', 'programma-ne-otkryvaetsya-ili-srazu-zakryvaetsya']
  },
  {
    query: 'unity',
    group: 'mandatory',
    expectedSlugs: ['unity-2020-3-27f1-ustanovka-i-nastroyka', 'tipichnye-problemy-unity-roblox-studio-i-blender']
  },
  {
    query: 'юнити',
    group: 'mandatory',
    expectedSlugs: ['unity-2020-3-27f1-ustanovka-i-nastroyka', 'tipichnye-problemy-unity-roblox-studio-i-blender']
  },
  {
    query: 'гтшен',
    group: 'mandatory',
    expectedSlugs: ['unity-2020-3-27f1-ustanovka-i-nastroyka', 'tipichnye-problemy-unity-roblox-studio-i-blender']
  },
  {
    query: 'Unity 2020.3.27f1',
    group: 'mandatory',
    expectedSlugs: ['unity-2020-3-27f1-ustanovka-i-nastroyka']
  },
  {
    query: 'питон',
    group: 'mandatory',
    expectedSlugs: ['python-ustanovka-i-nastroyka']
  },
  {
    query: 'phyton',
    group: 'mandatory',
    expectedSlugs: ['python-ustanovka-i-nastroyka']
  },
  {
    query: 'блендер',
    group: 'mandatory',
    expectedSlugs: ['blender-ustanovka-i-nastroyka', 'tipichnye-problemy-unity-roblox-studio-i-blender']
  },
  {
    query: 'фотошоп',
    group: 'mandatory',
    expectedSlugs: ['adobe-photoshop-ustanovka-i-nastroyka']
  },
  {
    query: 'veyon',
    group: 'mandatory',
    expectedSlugs: ['veyon-ustanovka-i-nastroyka', 'veyon-ne-vidit-kompyutery-uchenikov']
  },
  {
    query: 'вейон',
    group: 'mandatory',
    expectedSlugs: ['veyon-ustanovka-i-nastroyka', 'veyon-ne-vidit-kompyutery-uchenikov']
  },
  {
    query: 'управление компьютерами учеников',
    group: 'mandatory',
    expectedSlugs: ['veyon-ustanovka-i-nastroyka', 'udalyonnoe-upravlenie', 'veyon-ne-vidit-kompyutery-uchenikov']
  },
  {
    query: 'не работает интернет',
    group: 'mandatory',
    expectedSlugs: ['wi-fi-podklyuchyon-no-interneta-net', 'problemy-s-internetom', 'ne-otkryvaetsya-sayt', 'internet-rabotaet-medlenno']
  },
  {
    query: 'нет звука',
    group: 'mandatory',
    expectedSlugs: ['net-zvuka-na-kompyutere', 'ne-rabotayut-naushniki-ili-mikrofon', 'zvuk-i-periferiya']
  },
  {
    query: 'не работает проектор',
    group: 'mandatory',
    expectedSlugs: ['ne-rabotaet-proektor-ili-vtoroy-monitor', 'nastroyka-proektora-i-demonstracii-ekrana']
  },
  {
    query: 'тормозит ноутбук',
    group: 'mandatory',
    expectedSlugs: ['optimizaciya-slabyh-noutbukov', 'kompyuter-rabotaet-medlenno', 'kompyuter-zavisaet-ili-ne-reagiruet']
  },
  {
    query: 'как ускорить компьютер',
    group: 'mandatory',
    expectedSlugs: ['optimizaciya-slabyh-noutbukov', 'optimizaciya-proizvoditelnosti', '04-nastroyka-i-optimizaciya-pk', 'kompyuter-rabotaet-medlenno']
  },
  {
    query: 'очистка диска C',
    group: 'mandatory',
    expectedSlugs: ['na-diske-c-zakonchilos-mesto', 'ochistka-vremennyh-faylov-i-kesha', 'udalenie-programm-i-osvobozhdenie-mesta']
  },
  {
    query: 'установка программ',
    group: 'mandatory',
    expectedSlugs: ['02-ustanovka-programm', 'massovaya-ustanovka-i-obnovlenie-programm', 'unigetui-ustanovka-i-obnovlenie-programm']
  },
  {
    query: 'не устанавливается программа',
    group: 'mandatory',
    expectedSlugs: ['oshibki-ustanovki-programm', 'ustanovshchik-ne-zapuskaetsya', 'ustanovka-zavisaet-ili-preryvaetsya', 'oshibka-dostupa-i-otsutstvie-prav-administratora'],
    forbiddenTop3: ['02-ustanovka-programm']
  },
  {
    query: 'подготовка к занятию',
    group: 'mandatory',
    expectedSlugs: ['06-podgotovka-k-zanyatiyam', 'podgotovka-rabochego-mesta-pered-zanyatiem', 'proverka-gotovnosti-kompyuterov-k-zanyatiyu', 'chek-list-pered-nachalom-zanyatiya']
  },
  {
    query: 'новый тьютор',
    group: 'mandatory',
    expectedSlugs: ['novomu-tyutoru']
  },
  {
    query: 'виндовс 11',
    group: 'mandatory',
    expectedSlugs: ['pervonachalnaya-nastroyka-windows-10-i-11', 'nastroyka-windows', 'problemy-s-windows']
  },
  {
    query: 'повершелл',
    group: 'mandatory',
    expectedSlugs: ['bezopasnye-powershell-komandy-dlya-optimizacii']
  },
  {
    query: 'Visual C++',
    group: 'mandatory',
    expectedSlugs: ['oshibki-dll-visual-c-net-i-directx']
  },
  {
    query: 'C#',
    group: 'mandatory',
    expectedSlugs: ['dokumentaciya-yazykov-programmirovaniya', 'unity-2020-3-27f1-ustanovka-i-nastroyka', 'dokumentaciya-igrovyh-dvizhkov-i-redaktorov']
  },
  {
    query: '0xc000007b',
    group: 'mandatory',
    expectedSlugs: [] // Not present in corpus — must honestly report no exact match!
  },
  {
    query: 'ipconfig',
    group: 'mandatory',
    expectedSlugs: ['instrumenty-diagnostiki-dostupa', 'nastroyka-ip-dns-i-dhcp', 'diagnostika-skorosti-pinga-i-poter-paketov', 'reshenie-problem-s-dns']
  },

  // === Additional Real-Corpus Quality, Typo, Layout, Negation, Technical & Edge Tests ===
  { query: 'roblox studoi', group: 'typo', expectedSlugs: ['roblox-studio-ustanovka-i-nastroyka'] },
  { query: 'windwos', group: 'typo', expectedSlugs: ['pervonachalnaya-nastroyka-windows-10-i-11', 'nastroyka-windows', 'problemy-s-windows'] },
  { query: 'фотошп', group: 'typo', expectedSlugs: ['adobe-photoshop-ustanovka-i-nastroyka'] },
  { query: 'блендр', group: 'typo', expectedSlugs: ['blender-ustanovka-i-nastroyka'] },
  { query: 'заперт', group: 'typo', expectedSlugs: ['zapret-2-presety-dns-hosts-telegram-i-blockcheck', 'zapret'] },
  { query: 'юнтии', group: 'typo', expectedSlugs: ['unity-2020-3-27f1-ustanovka-i-nastroyka'] },
  { query: 'veyno', group: 'typo', expectedSlugs: ['veyon-ustanovka-i-nastroyka'] },
  { query: 'фигмма', group: 'typo', expectedSlugs: ['graficheskie-i-multimediynye-redaktory'] },
  { query: 'знерщт', group: 'layout', expectedSlugs: ['python-ustanovka-i-nastroyka'] },
  { query: 'цштвщцы', group: 'layout', expectedSlugs: ['pervonachalnaya-nastroyka-windows-10-i-11', 'nastroyka-windows', 'problemy-s-windows'] },
  { query: 'ghjuhfvvf', group: 'layout', expectedSlugs: ['02-ustanovka-programm', '03-poleznye-programmy', 'programma-ne-otkryvaetsya-ili-srazu-zakryvaetsya'] },
  { query: 'bynthytn', group: 'layout', expectedSlugs: ['01-internet-i-dostup-k-servisam', 'problemy-s-internetom', 'wi-fi-podklyuchyon-no-interneta-net'] },
  { query: 'яфзкуе скачать', group: 'mixed-layout', expectedSlugs: ['zapret-2-presety-dns-hosts-telegram-i-blockcheck'], expectedAnchor: 'gde-skachat-zapret2-gui' },
  { query: 'VCRUNTIME140.dll', group: 'tech', expectedSlugs: ['oshibki-dll-visual-c-net-i-directx'] },
  { query: 'MSVCP140.dll', group: 'tech', expectedSlugs: ['oshibki-dll-visual-c-net-i-directx'] },
  { query: 'sfc /scannow', group: 'tech', expectedSlugs: ['vosstanovlenie-sistemnyh-faylov-sfc-i-dism'] },
  { query: 'DISM', group: 'tech', expectedSlugs: ['vosstanovlenie-sistemnyh-faylov-sfc-i-dism'] },
  { query: '.NET Framework', group: 'tech', expectedSlugs: ['oshibki-dll-visual-c-net-i-directx', 'kodu-game-lab-ustanovka-i-nastroyka', 'bcuninstaller-udalenie-nenuzhnyh-programm'] },
  { query: 'как вывести экран на проектор', group: 'conversational', expectedSlugs: ['nastroyka-proektora-i-demonstracii-ekrana', 'ne-rabotaet-proektor-ili-vtoroy-monitor'] },
  { query: 'не хватает памяти', group: 'conversational', expectedSlugs: ['operativnaya-pamyat-i-fayl-podkachki', 'na-diske-c-zakonchilos-mesto'] },
  { query: '0x80070005', group: 'missing', expectedSlugs: [] },
  { query: 'zxqwkjhgf12345', group: 'missing', expectedSlugs: [] }
];

const payload = JSON.parse(fs.readFileSync('public/data/search-index.json', 'utf8')) as SearchIndexPayload;
const tBuild0 = performance.now();
const engine = new KiberSearchEngine(payload);
const indexBuildMs = Math.round((performance.now() - tBuild0) * 100) / 100;

const oldBaseline = fs.existsSync('tests/baseline-old-search.json')
  ? JSON.parse(fs.readFileSync('tests/baseline-old-search.json', 'utf8'))
  : {};

let top1Pass = 0;
let top3Pass = 0;
let oldMandatoryTop1 = 0;
let oldMandatoryTop3 = 0;
let newMandatoryTop1 = 0;
let newMandatoryTop3 = 0;
let missingHandled = 0;
let irrelevantCount = 0;
let anchorMatches = 0;
let anchorTotal = 0;
const durations: number[] = [];
const failures: string[] = [];
const comparisonRows: string[] = [];

for (const tc of TEST_CASES) {
  const res = engine.search(tc.query);
  durations.push(res.durationMs);

  const top3 = res.primaryHits.slice(0, 3);
  const top1 = top3[0];

  if (tc.expectedSlugs.length === 0) {
    if (res.primaryHits.length === 0) {
      missingHandled++;
      top1Pass++;
      top3Pass++;
    } else {
      irrelevantCount++;
      failures.push(`[MISSING-EXPECTED] "${tc.query}" returned "${top1?.slug}" instead of empty`);
    }
  } else {
    const inTop1 = Boolean(top1 && tc.expectedSlugs.includes(top1.slug));
    const inTop3 = top3.some((h) => tc.expectedSlugs.includes(h.slug));
    const hasForbidden =
      Boolean(tc.forbiddenTop3) && top3.some((h) => tc.forbiddenTop3!.includes(h.slug));

    if (inTop1 && !hasForbidden) top1Pass++;
    if (inTop3 && !hasForbidden) top3Pass++;
    else {
      irrelevantCount++;
      failures.push(
        `[MISS] "${tc.query}" -> got [${top3.map((h) => `${h.slug}${h.anchorId ? '#' + h.anchorId : ''}`).join(', ')}], expected one of [${tc.expectedSlugs.join(', ')}]`
      );
    }

    if (tc.expectedAnchor) {
      anchorTotal++;
      if (top1?.anchorId === tc.expectedAnchor) anchorMatches++;
      else {
        failures.push(
          `[ANCHOR] "${tc.query}" -> got anchor "${top1?.anchorId || 'none'}", expected "${tc.expectedAnchor}"`
        );
      }
    }
  }

  if (tc.group === 'mandatory') {
    const oldArr: { slug: string; title: string }[] = oldBaseline[tc.query] || [];
    const oldTop = oldArr[0]?.title || '(пусто)';
    const newTop = top1
      ? `${top1.displayTitle}${top1.isSectionHit ? ` [${top1.articleTitle}]` : ''}`
      : '(нет точного совпадения)';
    comparisonRows.push(`${tc.query} | ${oldTop} | ${newTop}`);

    if (tc.expectedSlugs.length === 0) {
      if (oldArr.length === 0) { oldMandatoryTop1++; oldMandatoryTop3++; }
      if (res.primaryHits.length === 0) { newMandatoryTop1++; newMandatoryTop3++; }
    } else {
      const oldForbid = Boolean(tc.forbiddenTop3) && oldArr.slice(0, 3).some((h) => tc.forbiddenTop3!.includes(h.slug));
      if (oldArr[0] && tc.expectedSlugs.includes(oldArr[0].slug) && !oldForbid) oldMandatoryTop1++;
      if (oldArr.slice(0, 3).some((h) => tc.expectedSlugs.includes(h.slug)) && !oldForbid) oldMandatoryTop3++;
      const newForbid = Boolean(tc.forbiddenTop3) && top3.some((h) => tc.forbiddenTop3!.includes(h.slug));
      if (top1 && tc.expectedSlugs.includes(top1.slug) && !newForbid) newMandatoryTop1++;
      if (top3.some((h) => tc.expectedSlugs.includes(h.slug)) && !newForbid) newMandatoryTop3++;
    }
  }
}

// Edge-case & Security assertions
const emptyRes = engine.search('');
const longRes = engine.search('a '.repeat(200));
const xssRes = engine.search('<img src=x onerror=alert(1)>');
const secretChecks = [
  isSensitiveQuery('ghp_1234567890abcdef1234567890'),
  isSensitiveQuery('password=mysecret'),
  isSensitiveQuery('Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig'),
  !isSensitiveQuery('zapret скачать')
];

durations.sort((a, b) => a - b);
const avgMs = Math.round((durations.reduce((a, b) => a + b, 0) / durations.length) * 100) / 100;
const medianMs = durations[Math.floor(durations.length / 2)];
const p95Ms = durations[Math.min(durations.length - 1, Math.floor(durations.length * 0.95))];

console.log('=== KiberBAZA Search Quality & Benchmark Report ===');
console.log({
  indexBuildMs,
  totalQueries: TEST_CASES.length,
  top1Pass,
  top3Pass,
  mandatory40Before: { top1: oldMandatoryTop1, top3: oldMandatoryTop3 },
  mandatory40After: { top1: newMandatoryTop1, top3: newMandatoryTop3 },
  irrelevantCount,
  missingExpectedCount: TEST_CASES.filter((t) => t.expectedSlugs.length === 0).length,
  missingHandled,
  anchorMatches: `${anchorMatches}/${anchorTotal}`,
  avgMs,
  medianMs,
  p95Ms,
  edgeSafe: {
    emptyOk: emptyRes.primaryHits.length === 0,
    longOk: longRes.durationMs < 50,
    xssOk: xssRes.primaryHits.length === 0,
    secretFilterOk: secretChecks.every(Boolean)
  }
});

if (failures.length > 0) {
  console.log('\nFAILURES / TUNING OPPORTUNITIES:');
  for (const f of failures) console.log(' ', f);
}

console.log('\n=== OLD vs NEW TOP-1 COMPARISON (40 MANDATORY QUERIES) ===');
for (const row of comparisonRows) console.log(row);
