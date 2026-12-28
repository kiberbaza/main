/**
 * Centralized, extensible synonym & alias dictionary for KiberBAZA search.
 * Built strictly from real corpus content. Easily editable without touching search logic.
 *
 * Weights:
 * - direct (0.94): true aliases, Cyrillic/Latin transliterations, exact abbreviations
 * - alt    (0.78): equivalent everyday phrasing for the same action/problem
 * - related(0.42): related concepts that help recall without overpowering direct matches
 */

export interface SynonymGroup {
  id: string;
  canonical: string;
  isEntity?: boolean;
  /** Exact aliases & transliterations (weight 0.94) */
  direct: string[];
  /** Alternative common phrasings (weight 0.78) */
  alt?: string[];
  /** Related concepts (weight 0.42, one-way recall boost) */
  related?: string[];
}

export const SYNONYM_WEIGHTS = {
  direct: 0.94,
  alt: 0.78,
  related: 0.42
} as const;

export const SYNONYM_DICTIONARY: SynonymGroup[] = [
  // =========================================================================
  // PROGRAMS & TOOLS (Entities)
  // =========================================================================
  {
    id: 'roblox',
    canonical: 'Roblox Studio',
    isEntity: true,
    direct: ['roblox', 'roblox studio', 'robloxstudio', 'роблокс', 'роблокс студио', 'роблоксстудио']
  },
  {
    id: 'unity',
    canonical: 'Unity',
    isEntity: true,
    direct: ['unity', 'юнити', 'unity3d'],
    related: ['unity hub', 'юнити хаб', 'c#']
  },
  {
    id: 'unreal',
    canonical: 'Unreal Engine 4',
    isEntity: true,
    direct: ['unreal', 'unreal engine', 'unreal engine 4', 'ue4', 'анриал', 'анриал энджин'],
    related: ['epic games']
  },
  {
    id: 'kodu',
    canonical: 'Kodu Game Lab',
    isEntity: true,
    direct: ['kodu', 'kodu game lab', 'коду', 'коду гейм лаб']
  },
  {
    id: 'blender',
    canonical: 'Blender',
    isEntity: true,
    direct: ['blender', 'блендер'],
    related: ['3d']
  },
  {
    id: 'photoshop',
    canonical: 'Adobe Photoshop',
    isEntity: true,
    direct: ['photoshop', 'adobe photoshop', 'фотошоп', 'адоб фотошоп', 'фш']
  },
  {
    id: 'aftereffects',
    canonical: 'Adobe After Effects',
    isEntity: true,
    direct: ['after effects', 'adobe after effects', 'афтер эффектс', 'афтер эфектс', 'ае']
  },
  {
    id: 'aseprite',
    canonical: 'Aseprite',
    isEntity: true,
    direct: ['aseprite', 'асепрайт', 'эйспрайт', 'пиксель арт']
  },
  {
    id: 'figma',
    canonical: 'Figma',
    isEntity: true,
    direct: ['figma', 'фигма']
  },
  {
    id: 'python',
    canonical: 'Python',
    isEntity: true,
    direct: ['python', 'питон', 'пайтон'],
    related: ['pycharm', 'jupyter', 'pip']
  },
  {
    id: 'pycharm',
    canonical: 'PyCharm',
    isEntity: true,
    direct: ['pycharm', 'пайчарм', 'пичарм']
  },
  {
    id: 'jupyter',
    canonical: 'Jupyter Notebook',
    isEntity: true,
    direct: ['jupyter', 'jupyter notebook', 'юпитер', 'джупитер', 'юпитер ноутбук']
  },
  {
    id: 'vscode',
    canonical: 'Visual Studio Code',
    isEntity: true,
    direct: ['visual studio code', 'vs code', 'vscode', 'вс код', 'вскод']
  },
  {
    id: 'office',
    canonical: 'Microsoft Office',
    isEntity: true,
    direct: ['microsoft office', 'ms office', 'office', 'офис', 'майкрософт офис'],
    related: ['word', 'excel', 'powerpoint']
  },
  {
    id: 'yandex_browser',
    canonical: 'Яндекс Браузер',
    isEntity: true,
    direct: ['яндекс браузер', 'yandex browser', 'яндексбраузер']
  },
  {
    id: 'zapret',
    canonical: 'Zapret 2',
    isEntity: true,
    direct: ['zapret', 'zapret2', 'zapret 2', 'zapret-2', 'запрет', 'запрет2', 'запрет 2', 'запрет-2'],
    related: ['blockcheck', 'hosts', 'пресеты']
  },
  {
    id: 'blockcheck',
    canonical: 'BlockCheck',
    isEntity: true,
    direct: ['blockcheck', 'block check', 'блокчек', 'блок чек'],
    related: ['zapret']
  },
  {
    id: 'vpn',
    canonical: 'VPN',
    isEntity: true,
    direct: ['vpn', 'впн'],
    related: ['wireguard', 'amnezia', 'happ', 'clash', 'wiresock']
  },
  {
    id: 'wireguard',
    canonical: 'WireGuard',
    isEntity: true,
    direct: ['wireguard', 'вайргард', 'вайергард', 'wg']
  },
  {
    id: 'amnezia',
    canonical: 'AmneziaVPN',
    isEntity: true,
    direct: ['amnezia', 'amneziavpn', 'amneziawg', 'амнезия', 'амнезиявпн', 'амнезиявг']
  },
  {
    id: 'wiresock',
    canonical: 'WireSock Secure Connect',
    isEntity: true,
    direct: ['wiresock', 'вайрсок', 'вайерсок']
  },
  {
    id: 'happ',
    canonical: 'HAPP',
    isEntity: true,
    direct: ['happ', 'хапп', 'хэпп']
  },
  {
    id: 'clash',
    canonical: 'Clash Verge Rev',
    isEntity: true,
    direct: ['clash', 'clash verge', 'clash verge rev', 'клэш', 'клаш']
  },
  {
    id: 'dns',
    canonical: 'DNS',
    isEntity: true,
    direct: ['dns', 'днс', 'doh', 'dot'],
    related: ['hosts', 'ip']
  },
  {
    id: 'hosts',
    canonical: 'hosts',
    isEntity: true,
    direct: ['hosts', 'хостс', 'файл hosts']
  },
  {
    id: 'telegram',
    canonical: 'Telegram',
    isEntity: true,
    direct: ['telegram', 'телеграм', 'телеграмм', 'телега', 'тг', 'tg']
  },
  {
    id: 'veyon',
    canonical: 'Veyon',
    isEntity: true,
    direct: ['veyon', 'вейон', 'вейон мастер', 'veyon master'],
    alt: ['удалённое управление', 'управление компьютерами'],
    related: ['компьютеры учеников']
  },
  {
    id: 'everything',
    canonical: 'Everything',
    isEntity: true,
    direct: ['everything', 'эврисинг', 'эвриснг']
  },
  {
    id: 'sharex',
    canonical: 'ShareX',
    isEntity: true,
    direct: ['sharex', 'шарекс', 'шейрикс'],
    related: ['скриншот', 'запись экрана']
  },
  {
    id: 'unigetui',
    canonical: 'UniGetUI',
    isEntity: true,
    direct: ['unigetui', 'uniget', 'wingetui', 'юнигет']
  },
  {
    id: 'autohotkey',
    canonical: 'AutoHotkey',
    isEntity: true,
    direct: ['autohotkey', 'ahk', 'автохоткей']
  },
  {
    id: 'powertoys',
    canonical: 'Microsoft PowerToys',
    isEntity: true,
    direct: ['powertoys', 'microsoft powertoys', 'павертойс', 'пауэртойс']
  },
  {
    id: 'crystaldiskinfo',
    canonical: 'CrystalDiskInfo',
    isEntity: true,
    direct: ['crystaldiskinfo', 'crystaldisk', 'кристалдиск']
  },
  {
    id: 'autoruns',
    canonical: 'Autoruns',
    isEntity: true,
    direct: ['autoruns', 'авторанс'],
    related: ['автозагрузка']
  },
  {
    id: 'bcuninstaller',
    canonical: 'BCUninstaller',
    isEntity: true,
    direct: ['bcuninstaller', 'bulk crap uninstaller', 'бкунинсталлер']
  },
  {
    id: 'windirstat',
    canonical: 'WinDirStat',
    isEntity: true,
    direct: ['windirstat', 'виндирстат', 'wiztree', 'визтри']
  },
  {
    id: 'windows',
    canonical: 'Windows',
    isEntity: true,
    direct: ['windows', 'виндовс', 'винда', 'виндоус', 'win']
  },
  {
    id: 'powershell',
    canonical: 'PowerShell',
    isEntity: true,
    direct: ['powershell', 'power shell', 'повершелл', 'пауэршелл', 'повершел', 'ps1'],
    related: ['cmd', 'терминал']
  },
  {
    id: 'cmd',
    canonical: 'CMD',
    isEntity: true,
    direct: ['cmd', 'командная строка', 'консоль', 'терминал']
  },
  {
    id: 'wifi',
    canonical: 'Wi-Fi',
    isEntity: true,
    direct: ['wi-fi', 'wifi', 'вайфай', 'вай фай', 'вай-фай'],
    related: ['интернет', 'сеть']
  },
  {
    id: 'visualcpp',
    canonical: 'Visual C++',
    isEntity: true,
    direct: ['visual c++', 'vc++', 'vcredist', 'c++ redistributable'],
    related: ['dll', 'vcruntime140.dll', 'msvcp140.dll']
  },
  {
    id: 'dotnet',
    canonical: '.NET',
    isEntity: true,
    direct: ['.net', '.net framework', 'dotnet', 'дотнет']
  },
  {
    id: 'directx',
    canonical: 'DirectX',
    isEntity: true,
    direct: ['directx', 'директикс', 'dx']
  },
  {
    id: 'scratch',
    canonical: 'Scratch',
    isEntity: true,
    direct: ['scratch', 'скретч', 'скрэтч']
  },
  {
    id: 'ai',
    canonical: 'Нейросети',
    isEntity: true,
    direct: ['нейросети', 'нейросеть', 'chatgpt', 'чатгпт', 'ии', 'ai', 'qwen', 'deepseek', 'claude', 'gemini']
  },
  {
    id: 'otchety',
    canonical: 'KiberБАЗА | Отчеты',
    isEntity: true,
    direct: ['отчеты', 'отчёты', 'kiberbaza отчеты', 'отчет родителям']
  },
  {
    id: 'doktor',
    canonical: 'KiberБАЗА | Доктор',
    isEntity: true,
    direct: ['доктор', 'kiberbaza доктор', 'мастер диагностики']
  },
  {
    id: 'arena',
    canonical: 'KiberБАЗА | Арена',
    isEntity: true,
    direct: ['арена', 'kiberbaza арена', 'барабан', 'кибероны']
  },

  // =========================================================================
  // ACTIONS (Non-entity intents)
  // =========================================================================
  {
    id: 'act_download',
    canonical: 'скачать',
    direct: ['скачать', 'загрузить', 'скачивание', 'загрузка'],
    related: ['установить', 'официальный сайт']
  },
  {
    id: 'act_install',
    canonical: 'установить',
    direct: ['установить', 'установка', 'инсталляция', 'поставить'],
    alt: ['установил', 'устанавливать', 'установщик']
  },
  {
    id: 'act_configure',
    canonical: 'настроить',
    direct: ['настроить', 'настройка', 'конфигурация', 'параметры'],
    alt: ['настройки', 'подключить', 'подключение']
  },
  {
    id: 'act_remove',
    canonical: 'удалить',
    direct: ['удалить', 'удаление', 'деинсталлировать', 'снести'],
    alt: ['очистить', 'очистка', 'освободить']
  },
  {
    id: 'act_update',
    canonical: 'обновить',
    direct: ['обновить', 'обновление', 'апдейт']
  },
  {
    id: 'act_fix',
    canonical: 'исправить',
    direct: ['исправить', 'починить', 'устранить', 'решить'],
    alt: ['решение', 'восстановить', 'восстановление']
  },
  {
    id: 'act_check',
    canonical: 'проверить',
    direct: ['проверить', 'проверка', 'диагностика', 'протестировать', 'тестирование']
  },
  {
    id: 'act_speedup',
    canonical: 'оптимизация',
    direct: ['ускорить', 'оптимизация', 'оптимизировать', 'производительность', 'быстродействие'],
    alt: ['тормозит', 'слабый ноутбук', 'медленно']
  },

  // =========================================================================
  // PROBLEMS & HARDWARE DOMAINS
  // =========================================================================
  {
    id: 'prob_broken',
    canonical: 'не работает',
    direct: ['не работает', 'перестало работать', 'перестал работать', 'сломалось', 'сломался'],
    alt: ['ошибка', 'сбой', 'проблема']
  },
  {
    id: 'prob_launch',
    canonical: 'не запускается',
    direct: ['не запускается', 'не открывается', 'не стартует', 'не включается'],
    alt: ['вылетает', 'сразу закрывается', 'аварийное завершение']
  },
  {
    id: 'prob_slow',
    canonical: 'тормозит',
    direct: ['тормозит', 'лагает', 'зависает', 'медленно работает', 'виснет', 'тупит'],
    related: ['оптимизация', 'производительность', 'слабых ноутбуков', 'автозагрузка']
  },
  {
    id: 'prob_audio',
    canonical: 'звук',
    direct: ['звук', 'аудио', 'нет звука', 'пропал звук', 'не слышно'],
    alt: ['наушники', 'колонки', 'микрофон', 'динамики']
  },
  {
    id: 'prob_projector',
    canonical: 'проектор',
    direct: ['проектор', 'второй монитор', 'дублирование экрана', 'вывести экран'],
    alt: ['монитор', 'hdmi', 'демонстрация экрана']
  },
  {
    id: 'prob_disk',
    canonical: 'диск C',
    direct: ['диск c', 'диск с', 'диске c', 'диске с', 'закончилось место', 'мало места', 'освободить место', 'очистка диска'],
    alt: ['временные файлы', 'кэш', 'большие файлы']
  },
  {
    id: 'prob_ram',
    canonical: 'оперативная память',
    direct: ['оперативная память', 'озу', 'ram', 'файл подкачки', 'не хватает памяти']
  },
  {
    id: 'prob_internet',
    canonical: 'интернет',
    direct: ['интернет', 'нет интернета', 'пропал интернет', 'нет подключения', 'не открывается сайт'],
    related: ['wi-fi', 'сеть', 'dns']
  },
  {
    id: 'domain_class_control',
    canonical: 'удалённое управление',
    direct: ['удалённое управление', 'управление компьютерами', 'управлять компьютерами', 'компьютеры учеников'],
    related: ['veyon']
  },
  {
    id: 'domain_tutor_prep',
    canonical: 'подготовка к занятию',
    direct: ['подготовка к занятию', 'подготовиться к занятию', 'подготовка к уроку', 'чек-лист'],
    alt: ['компьютер тьютора', 'компьютеры учеников', 'учебный модуль']
  },
  {
    id: 'domain_new_tutor',
    canonical: 'Новому тьютору',
    direct: ['новый тьютор', 'новому тьютору', 'начинающему тьютору', 'первый урок']
  }
];

export interface SynonymLookup {
  termToExpansions: Map<string, { term: string; weight: number; groupId: string }[]>;
  entityTerms: Set<string>;
  canonicalByGroup: Map<string, string>;
  allAliases: string[];
}

export function buildSynonymLookup(normalizeTerm: (s: string) => string): SynonymLookup {
  const termToExpansions = new Map<string, { term: string; weight: number; groupId: string }[]>();
  const entityTerms = new Set<string>();
  const canonicalByGroup = new Map<string, string>();
  const allAliases: string[] = [];

  const addLink = (from: string, to: string, weight: number, groupId: string) => {
    if (!from || !to || from === to) return;
    const list = termToExpansions.get(from) || [];
    const existing = list.find((it) => it.term === to);
    if (existing) {
      if (weight > existing.weight) existing.weight = weight;
    } else {
      list.push({ term: to, weight, groupId });
      termToExpansions.set(from, list);
    }
  };

  for (const group of SYNONYM_DICTIONARY) {
    canonicalByGroup.set(group.id, group.canonical);

    const directNorm = group.direct.map(normalizeTerm).filter(Boolean);
    const altNorm = (group.alt || []).map(normalizeTerm).filter(Boolean);
    const relNorm = (group.related || []).map(normalizeTerm).filter(Boolean);

    for (const raw of group.direct) {
      if (!allAliases.includes(raw)) allAliases.push(raw);
    }

    if (group.isEntity) {
      for (const d of directNorm) entityTerms.add(d);
    }

    // Direct <-> Direct
    for (const a of directNorm) {
      for (const b of directNorm) addLink(a, b, SYNONYM_WEIGHTS.direct, group.id);
      for (const b of altNorm) addLink(a, b, SYNONYM_WEIGHTS.alt, group.id);
      for (const b of relNorm) addLink(a, b, SYNONYM_WEIGHTS.related, group.id);
    }

    // Alt <-> Direct & Alt
    for (const a of altNorm) {
      for (const b of directNorm) addLink(a, b, SYNONYM_WEIGHTS.alt, group.id);
      for (const b of altNorm) addLink(a, b, SYNONYM_WEIGHTS.alt, group.id);
      for (const b of relNorm) addLink(a, b, SYNONYM_WEIGHTS.related, group.id);
    }
  }

  return { termToExpansions, entityTerms, canonicalByGroup, allAliases };
}
