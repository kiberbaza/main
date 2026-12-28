/**
 * Lightweight rule-based conversational intent & negation analyzer.
 * Distinguishes negations ("установить Roblox" vs "не устанавливается Roblox")
 * and maps natural tutor problems to real KiberBAZA sections without inventing answers.
 */

import { normalizeBase } from './normalize.ts';

export type UserIntentKind =
  | 'general'
  | 'install'
  | 'download'
  | 'install_error'
  | 'launch_problem'
  | 'network_problem'
  | 'audio_problem'
  | 'projector_problem'
  | 'performance'
  | 'disk_cleanup'
  | 'class_management'
  | 'lesson_prep'
  | 'new_tutor'
  | 'configure'
  | 'diagnose';

export interface QueryIntent {
  primary: UserIntentKind;
  hasNegation: boolean;
  boostedSections: string[];
  boostedSubgroups: string[];
  penalizedSections: string[];
  extraHintTerms: string[];
}

export function analyzeQueryIntent(rawQuery: string): QueryIntent {
  const q = normalizeBase(rawQuery);
  const hasNegation =
    /(^|\s)(не|нет|без|пропал[аио]?|перестал[аио]?|исчез(ла|ли)?|невозможно)(\s|$)/i.test(q);

  const intent: QueryIntent = {
    primary: 'general',
    hasNegation,
    boostedSections: [],
    boostedSubgroups: [],
    penalizedSections: [],
    extraHintTerms: []
  };

  // 1. Negated installation ("не устанавливается программа", "ошибка установки")
  if (
    /(не\s+устанавлива|ошибк[аи]\s+установк|установщик\s+не|установка\s+зависа)/i.test(q)
  ) {
    intent.primary = 'install_error';
    intent.boostedSections.push('05-reshenie-tehnicheskih-problem');
    intent.boostedSubgroups.push('oshibki-ustanovki-programm');
    intent.penalizedSections.push('02-ustanovka-programm');
    return intent;
  }

  // 2. Program won't launch / crashes ("не запускается роблокс", "не открывается", "вылетает")
  if (
    /(не\s+запуска|не\s+открыва|вылетает|сразу\s+закрыва|черный\s+экран|белый\s+экран|dll|vcruntime|msvcp)/i.test(q) &&
    !/(сайт|страниц|интернет|wi-fi|wifi)/i.test(q)
  ) {
    intent.primary = 'launch_problem';
    intent.boostedSections.push('05-reshenie-tehnicheskih-problem');
    intent.boostedSubgroups.push('problemy-s-zapuskom-programm', 'oshibki-ustanovki-programm');
    intent.penalizedSections.push('02-ustanovka-programm');
    return intent;
  }

  // 3. Audio / Sound issues ("нет звука", "не работает звук", "пропал звук")
  if (/(звук|наушник|колонк|микрофон|динамик|не\s+слышно)/i.test(q) && (hasNegation || /проблем|ошибк|тихо|хрип/i.test(q))) {
    intent.primary = 'audio_problem';
    intent.boostedSections.push('05-reshenie-tehnicheskih-problem');
    intent.boostedSubgroups.push('zvuk-i-periferiya');
    return intent;
  }

  // 4. Projector / second screen ("не работает проектор", "вывести экран на проектор")
  if (/(проектор|второй\s+монитор|вывести\s+экран|демонстрац[июя]\s+экран)/i.test(q)) {
    intent.primary = 'projector_problem';
    if (hasNegation || /проблем|ошибк|нет\s+сигнал/i.test(q)) {
      intent.boostedSections.push('05-reshenie-tehnicheskih-problem');
      intent.boostedSubgroups.push('zvuk-i-periferiya');
    } else {
      intent.boostedSections.push('06-podgotovka-k-zanyatiyam');
      intent.boostedSubgroups.push('podgotovka-kompyutera-tyutora', 'zvuk-i-periferiya');
    }
    return intent;
  }

  // 5. Internet / Site access issues ("нет интернета", "не работает интернет", "не открывается сайт")
  if (
    /(нет\s+интернет|пропал\s+интернет|не\s+работает\s+интернет|не\s+открывается\s+сайт|нет\s+подключен|wi-fi.*нет)/i.test(q)
  ) {
    intent.primary = 'network_problem';
    intent.boostedSections.push('05-reshenie-tehnicheskih-problem', '01-internet-i-dostup-k-servisam');
    intent.boostedSubgroups.push('problemy-s-internetom', 'reshenie-problem-s-dostupom');
    return intent;
  }

  // 6. Disk space / Cleanup ("очистка диска C", "освободить место", "закончилось место")
  if (/(очистк[аи]\s+диск|диск[ае]?\s+[cс]\b|освободить\s+мест|закончилось\s+мест|мало\s+мест)/i.test(q)) {
    intent.primary = 'disk_cleanup';
    intent.boostedSections.push('03-poleznye-programmy', '04-nastroyka-i-optimizaciya-pk', '05-reshenie-tehnicheskih-problem');
    intent.boostedSubgroups.push('udalenie-programm-i-osvobozhdenie-mesta', 'optimizaciya-proizvoditelnosti', 'problemy-s-windows');
    intent.extraHintTerms.push('место', 'очистка', 'кэш');
    return intent;
  }

  // 7. Performance / Slow laptop / RAM ("тормозит ноутбук", "как ускорить компьютер", "не хватает памяти")
  if (/(тормозит|лагает|зависает|ускорить|слабый\s+ноутбук|медленно\s+работа|не\s+хватает\s+памят|оперативн)/i.test(q)) {
    intent.primary = 'performance';
    intent.boostedSections.push('04-nastroyka-i-optimizaciya-pk', '05-reshenie-tehnicheskih-problem');
    intent.boostedSubgroups.push('optimizaciya-proizvoditelnosti', 'problemy-s-windows');
    intent.extraHintTerms.push('оптимизация', 'производительность');
    return intent;
  }

  // 8. Class / student PC remote control ("управление компьютерами учеников")
  if (/(управлен[ияе]\s+компьютер|управлять\s+компьютер|удаленн\w*\s+управлен|следить\s+за\s+ученик)/i.test(q)) {
    intent.primary = 'class_management';
    intent.boostedSections.push('03-poleznye-programmy');
    intent.boostedSubgroups.push('udalyonnoe-upravlenie');
    intent.extraHintTerms.push('veyon');
    return intent;
  }

  // 9. New tutor ("новый тьютор", "новому тьютору")
  if (/(нов\w*\s+тьютор|с\s+чего\s+начать\s+тьютор)/i.test(q)) {
    intent.primary = 'new_tutor';
    intent.extraHintTerms.push('новому', 'тьютору');
    return intent;
  }

  // 10. Lesson / classroom preparation ("подготовка к занятию", "подготовить компьютер ученика")
  if (/(подготов\w*\s+(к\s+)?занят|подготов\w*\s+компьютер|подготов\w*\s+класс|чек-лист)/i.test(q)) {
    intent.primary = 'lesson_prep';
    intent.boostedSections.push('06-podgotovka-k-zanyatiyam');
    if (/ученик/i.test(q)) intent.boostedSubgroups.push('podgotovka-kompyuterov-uchenikov');
    if (/тьютор/i.test(q)) intent.boostedSubgroups.push('podgotovka-kompyutera-tyutora');
    return intent;
  }

  // 11. Download / Install (positive — NOT negated!)
  if (!hasNegation && /(скачать|где\s+скачать|загрузить)/i.test(q)) {
    intent.primary = 'download';
    intent.boostedSections.push('02-ustanovka-programm', '07-poleznye-resursy');
    intent.boostedSubgroups.push('oficialnye-sayty-programm');
    return intent;
  }

  if (!hasNegation && /(установи|установк|поставить|инсталл)/i.test(q)) {
    intent.primary = 'install';
    intent.boostedSections.push('02-ustanovka-programm');
    return intent;
  }

  // 12. Diagnostics / Check ("проверить dns", "диагностика")
  if (/(провер\w+|диагностик|тестиров)/i.test(q)) {
    intent.primary = 'diagnose';
    return intent;
  }

  // 13. Configure ("настроить", "настройка")
  if (/(настро\w+|подключ)/i.test(q)) {
    intent.primary = 'configure';
    return intent;
  }

  return intent;
}
