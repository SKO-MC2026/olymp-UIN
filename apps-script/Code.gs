/**
 * Сервер олимпиады «У истоков наук» — Google Apps Script.
 * Хранит результаты в Google Таблице, тесты и сканы 2-го тура — в папке Google Диска.
 *
 * Установка: см. README.md (раздел «Шаг 2»). Коротко:
 *   1) создать Google Таблицу → Расширения → Apps Script → вставить этот файл;
 *   2) выполнить функцию setup() один раз;
 *   3) загрузить JSON-тесты в папку «Олимпиада/Тесты_1_тур», задания 2-го тура — в «Олимпиада/Тур2_задания»;
 *   4) Развернуть → Новое развертывание → Веб-приложение (запуск от моего имени, доступ: все).
 */

var SH_SETTINGS = 'Настройки';
var SH_RESULTS = 'Результаты_1_тур';
var SH_TOUR2 = 'Тур_2_работы';
var SH_LISTS = 'Списки';
var SH_PEOPLE = 'Участники';
var SH_LOAD = 'Нагрузочный_тест';
var SH_JURY = 'Жюри';
var JURY_HEADERS = ['ФИО', 'Предмет', 'Пароль', 'Класс (необязательно)', 'Язык (необязательно)', 'Отправлено'];
var PEOPLE_HEADERS = ['ФИО', 'Район', 'Школа', 'Класс', 'Предмет (необязательно)', 'Язык (необязательно)',
  'Команда (необязательно)'];

var RESULT_HEADERS = ['ID', 'ФИО', 'Район', 'Школа', 'Класс', 'Предмет', 'Язык',
  'Начало', 'Последнее сохранение', 'Срок', 'Статус', 'Правильно', 'Неправильно', 'Без ответа',
  'Всего', 'Процент', 'Уходы со страницы', 'Ответы (JSON)', 'Ключ', 'Порядок вопросов', 'Баллы 2 тура',
  'Уходы 2 тура', 'Тур 2 завершён'];
var COL = {};
RESULT_HEADERS.forEach(function (h, i) { COL[h] = i + 1; });

var TOUR2_HEADERS = ['Время загрузки', 'ID', 'ФИО', 'Район', 'Школа', 'Класс', 'Предмет', 'Язык',
  'Файл', 'Ссылка', 'Размер, КБ', 'Баллы', 'Жюри'];

var DEFAULT_SETTINGS = [
  ['Дата', '', 'ГГГГ-ММ-ДД. Пусто = каждый день (удобно для репетиции)'],
  ['Открытие_сайта', '08:00', 'В день олимпиады с этого времени открывается регистрация (до этого — обратный отсчёт)'],
  ['Тур1_начало', '10:00', 'С этого времени можно начать тест'],
  ['Тур1_конец', '10:30', 'В это время тест закрывается у всех'],
  ['Тур1_минут', '30', 'Длительность теста для одного ученика'],
  ['Тур2_начало', '10:45', 'С этого времени открывается задание 2-го тура'],
  ['Тур2_конец', '11:45', 'Окончание 2-го тура'],
  ['Тур2_загрузка_до', '11:55', 'До этого времени принимаются PDF (время на сканирование)'],
  ['Показывать_результат', 'нет', 'да / нет — показывать ученику баллы после теста'],
  ['Пароль_админа', 'olymp2026', 'Пароль для страницы admin.html — ОБЯЗАТЕЛЬНО поменяйте'],
  ['ID_папки', '', 'Заполняется автоматически функцией setup()'],
  ['Нагрузочный_тест', 'нет', 'да — разрешить проверку нагрузки (tools/load_test.py). Пишет только в лист «Нагрузочный_тест». После проверки — «нет»'],
];

var SUBJECT_NAMES = {
  math: { rus: 'Математика', kaz: 'Математика' },
  physics: { rus: 'Физика', kaz: 'Физика' },
  informatics: { rus: 'Информатика', kaz: 'Информатика' },
  chemistry: { rus: 'Химия', kaz: 'Химия' },
  biology: { rus: 'Биология', kaz: 'Биология' },
  geography: { rus: 'География', kaz: 'География' }
};

/** Предмет по тексту: «Физика», «информатика», «9_chemistry_kaz» → код предмета или ''. */
function subjectFromText_(s) {
  var n = String(s || '').toLowerCase();
  if (/информ|inform/.test(n)) return 'informatics';
  if (/матем|math/.test(n)) return 'math';
  if (/физ|phys/.test(n)) return 'physics';
  if (/хим|chem/.test(n)) return 'chemistry';
  if (/биол|билог|bio/.test(n)) return 'biology';
  if (/геогр|geo/.test(n)) return 'geography';
  return '';
}

// ------------------------------------------------------------------ установка
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  resetRowCounters_();
  ss.setSpreadsheetTimeZone('Asia/Almaty');

  var st = ss.getSheetByName(SH_SETTINGS) || ss.insertSheet(SH_SETTINGS);
  if (st.getLastRow() < 2) {
    st.getRange(1, 1, 1, 3).setValues([['Параметр', 'Значение', 'Пояснение']]).setFontWeight('bold');
    st.getRange(2, 1, DEFAULT_SETTINGS.length, 3).setNumberFormat('@').setValues(DEFAULT_SETTINGS);
    st.setColumnWidth(1, 200); st.setColumnWidth(2, 160); st.setColumnWidth(3, 480);
  } else {
    // добавить новые параметры, которых ещё нет в таблице
    var have = st.getRange(2, 1, st.getLastRow() - 1, 1).getValues().map(function (r) { return r[0]; });
    DEFAULT_SETTINGS.forEach(function (row) {
      if (have.indexOf(row[0]) < 0) st.getRange(st.getLastRow() + 1, 1, 1, 3).setNumberFormat('@').setValues([row]);
    });
    _settings = null;
  }

  var rs = ss.getSheetByName(SH_RESULTS) || ss.insertSheet(SH_RESULTS);
  if (rs.getLastRow() < 1) {
    rs.getRange(1, 1, 1, RESULT_HEADERS.length).setValues([RESULT_HEADERS]).setFontWeight('bold');
    rs.setFrozenRows(1);
  } else {
    // новые столбцы в конце: «Баллы 2 тура», «Уходы 2 тура», «Тур 2 завершён»
    var head = rs.getRange(1, 1, 1, RESULT_HEADERS.length).getValues()[0];
    RESULT_HEADERS.forEach(function (h, i) {
      if (head[i] !== h) rs.getRange(1, i + 1).setValue(h).setFontWeight('bold').setBackground('#fff4c2');
    });
  }
  var t2 = ss.getSheetByName(SH_TOUR2) || ss.insertSheet(SH_TOUR2);
  if (t2.getLastRow() < 1) {
    t2.getRange(1, 1, 1, TOUR2_HEADERS.length).setValues([TOUR2_HEADERS]).setFontWeight('bold');
    t2.setFrozenRows(1);
  } else if (t2.getRange(1, 12).getValue() !== 'Баллы') {
    // новые столбцы: оценка жюри и кто оценил
    t2.getRange(1, 12, 1, 2).setValues([['Баллы', 'Жюри']]).setFontWeight('bold').setBackground('#fff4c2');
  }
  var jr = ss.getSheetByName(SH_JURY) || ss.insertSheet(SH_JURY);
  if (jr.getLastRow() < 1) {
    jr.getRange(1, 1, 1, JURY_HEADERS.length).setValues([JURY_HEADERS]).setFontWeight('bold');
    jr.getRange(2, 1, 1, 5).setValues([['Пример Жюри Иванович', 'Математика', 'mat-2026', '', '']]);
    jr.getRange('C:C').setNumberFormat('@');
    jr.setFrozenRows(1); jr.setColumnWidth(1, 280); jr.setColumnWidth(2, 200); jr.setColumnWidth(6, 160);
  }
  var ls = ss.getSheetByName(SH_LISTS) || ss.insertSheet(SH_LISTS);
  if (ls.getLastRow() < 1) {
    ls.getRange(1, 1, 1, 2).setValues([['Район', 'Школа (необязательно)']]).setFontWeight('bold');
  }
  var pp = peopleSheet_() || ss.insertSheet(SH_PEOPLE);
  if (pp.getLastRow() < 1) {
    pp.getRange(1, 1, 1, PEOPLE_HEADERS.length).setValues([PEOPLE_HEADERS]).setFontWeight('bold');
    pp.setFrozenRows(1); pp.setColumnWidth(1, 300); pp.setColumnWidth(3, 260);
  } else if (!String(pp.getRange(1, 7).getValue()).trim()) {
    // столбец G: команда, если она не совпадает с языком теста (например, пишет на казахском, а команда русская)
    pp.getRange(1, 7).setValue('Команда (необязательно)').setFontWeight('bold').setBackground('#fff4c2');
    pp.setColumnWidth(7, 240);
  }

  // папки на Диске
  var folderId = getSetting_('ID_папки');
  var root;
  try { root = folderId ? DriveApp.getFolderById(folderId) : null; } catch (e) { root = null; }
  if (!root) {
    root = DriveApp.createFolder('Олимпиада — У истоков наук');
    setSetting_('ID_папки', root.getId());
  }
  ['Тесты_1_тур', 'Тур2_задания', 'Тур2_работы_учеников'].forEach(function (n) { subFolder_(root, n); });
  var del = ss.getSheetByName('Лист1') || ss.getSheetByName('Sheet1');
  if (del && ss.getSheets().length > 1) ss.deleteSheet(del);
  Logger.log('Готово. Папка: ' + root.getUrl());
}

/** Проверка теста: ключи ответов в пределах вариантов, номера вопросов не повторяются. Возвращает список ошибок. */
function validateTest_(t) {
  var errs = [], seen = {};
  if (!t || !t.questions || !t.questions.length) return ['нет вопросов'];
  t.questions.forEach(function (q, i) {
    var id = 'вопрос ' + (q.n != null ? q.n : '#' + (i + 1));
    if (q.n == null) errs.push(id + ': нет номера');
    else if (seen[q.n]) errs.push(id + ': номер повторяется'); else seen[q.n] = 1;
    if (!q.options || q.options.length < 2) errs.push(id + ': меньше 2 вариантов');
    if (typeof q.answer !== 'number' || q.answer < 0 || !q.options || q.answer >= q.options.length) errs.push(id + ': неверный ключ ответа');
  });
  if (t.questions.length !== 20) errs.push('вопросов ' + t.questions.length + ' (ожидалось 20)');
  return errs;
}

/** Проверка: какие тесты и задания найдены на Диске. Запустите после загрузки файлов. */
function checkFiles() {
  var root = rootFolder_();
  var it = subFolder_(root, 'Тесты_1_тур').getFiles(), n = 0, bad = 0, names = [];
  while (it.hasNext()) {
    var f = it.next();
    try {
      var t = JSON.parse(f.getBlob().getDataAsString('UTF-8'));
      var errs = validateTest_(t);
      Logger.log('Тест ' + f.getName() + ': ' + t.questions.length + ' вопросов' + (errs.length ? '  ⚠ ' + errs.join('; ') : '  ✓'));
      if (errs.length) bad++;
      names.push('t:' + f.getName());
      n++;
    } catch (e) { bad++; Logger.log('ОШИБКА в ' + f.getName() + ': ' + e); }
  }
  CacheService.getScriptCache().removeAll(names); // заменённые файлы — без старого кэша
  Logger.log('Тестов найдено: ' + n + (bad ? ', С ОШИБКАМИ: ' + bad : ', ошибок нет'));
  var it2 = subFolder_(root, 'Тур2_задания').getFiles();
  while (it2.hasNext()) {
    var g = it2.next();
    var p = parseTaskName_(g.getName());
    Logger.log('Задание 2 тура ' + g.getName() + ' → ' + (p ? p.cls + ' ' + p.subject + ' ' + p.lang : 'НЕ РАСПОЗНАНО (имя файла)'));
  }
  CacheService.getScriptCache().removeAll(['people', 'available', 'tasks', 'lists']);
  var ppl = people_(), psh = peopleSheet_();
  Logger.log('Лист со списком: ' + (psh ? '«' + psh.getName() + '»' : 'НЕ НАЙДЕН — создайте лист «Участники», в A1 напишите «ФИО»'));
  Logger.log('Участников в списке: ' + ppl.length +
    (ppl.length ? ' (например: ' + ppl[0].fio + ', ' + ppl[0].school + ', ' + ppl[0].cls + ' класс)' : ''));
}

/**
 * Запустите в день олимпиады около 9:45: заранее загружает все тесты и список участников в кэш,
 * чтобы в 10:00 вопросы открывались у всех быстро.
 */
function warmUp() {
  resetRowCounters_(); // если строки репетиции удалили вручную — начнём сразу под последней строкой
  var cache = CacheService.getScriptCache();
  cache.removeAll(['people', 'available', 'tasks', 'lists']);
  var tasks = taskIndex_();
  cache.removeAll(Object.keys(tasks).map(function (k) { return 'shared:' + tasks[k].id; }));
  var list = availableTests_(), ok = 0;
  list.forEach(function (a) {
    cache.remove('t:' + a.cls + '_' + a.subject + '_' + a.lang + '.json');
    if (loadTest_(a.cls, a.subject, a.lang)) ok++;
  });
  Logger.log('В кэш загружено тестов: ' + ok + ' из ' + list.length + '; заданий 2 тура: ' + Object.keys(tasks).length +
    '; участников: ' + people_().length);
}

/** Пересчитать баллы 1 тура у всех по сохранённым ответам (например, после исправления ключа в тесте). */
function recalcAll() {
  var cache = CacheService.getScriptCache();
  availableTests_().forEach(function (a) { cache.remove('t:' + a.cls + '_' + a.subject + '_' + a.lang + '.json'); });
  var sh = sheet_(SH_RESULTS);
  if (sh.getLastRow() < 2) { Logger.log('Нет результатов'); return; }
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var rng = sh.getRange(2, 1, sh.getLastRow() - 1, RESULT_HEADERS.length), vals = rng.getValues(), tests = {}, changed = 0;
    vals.forEach(function (v) {
      var g = function (h) { return v[COL[h] - 1]; };
      var code = subjectCode_(g('Предмет')), lang = g('Язык') === 'каз' ? 'kaz' : 'rus', tk = g('Класс') + '_' + code + '_' + lang;
      if (!(tk in tests)) tests[tk] = loadTest_(String(g('Класс')), code, lang);
      var t = tests[tk]; if (!t) return;
      var ans = {}; try { ans = JSON.parse(g('Ответы (JSON)') || '{}'); } catch (e) { }
      var sc = score_(t, sanitizeAnswers_(ans, t));
      if (sc.correct !== g('Правильно')) changed++;
      v[COL['Правильно'] - 1] = sc.correct; v[COL['Неправильно'] - 1] = sc.wrong; v[COL['Без ответа'] - 1] = sc.empty;
      v[COL['Всего'] - 1] = sc.total; v[COL['Процент'] - 1] = sc.percent;
    });
    rng.setValues(vals);
  } finally { lock.releaseLock(); }
  Logger.log('Пересчитано строк: ' + vals.length + ', изменилось: ' + changed);
}

// ------------------------------------------------------------------ веб-API
function doGet(e) {
  return json_({ ok: true, service: 'olympiad', now: Date.now() });
}

function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'bad_request' }); }
  try {
    var fn = {
      config: apiConfig_, start: apiStart_, save: apiSave_,
      tour2: apiTour2_, t2save: apiT2Save_, ltReport: apiLtReport_, upload: apiUpload_, admin: apiAdmin_, find: apiFind_, preview: apiPreview_,
      jury: apiJury_, juryFind: apiJuryFind_
    }[req.action];
    if (!fn) return json_({ ok: false, error: 'unknown_action' });
    var res = fn(req);
    res.now = Date.now();
    return json_(res);
  } catch (err) {
    return json_({ ok: false, error: 'server', message: String(err && err.message || err), now: Date.now() });
  }
}

function apiConfig_(req) {
  var w = windows_();
  var res = {
    ok: true, windows: w, minutes: Number(getSetting_('Тур1_минут') || 30),
    available: availableTests_(), districts: lists_()
  };
  // весь список участников сразу — поиск по ФИО в браузере работает мгновенно (только после открытия сайта)
  if (Date.now() >= w.open) {
    res.people = people_().map(function (p) {
      return { fio: p.fio, district: p.district, school: p.school, cls: p.cls, subject: p.subject, lang: p.lang };
    });
  }
  return res;
}

/** Начать (или продолжить) тест. */
function apiStart_(req) {
  var p = cleanProfile_(req.profile);
  if (!p) return { ok: false, error: 'profile' };
  if (req.lt && !ltOn_()) return { ok: false, error: 'lt_off' };
  var lt = !!req.lt;
  var w = windows_(), now = Date.now();
  if (lt) w = Object.assign({}, w, { t1start: now - 1000, t1end: now + 24 * 3600000 }); // нагрузочный тест — без расписания
  if (now < w.t1start) return { ok: false, error: 'not_started', windows: w };

  var test = loadTest_(p.cls, p.subject, p.lang);
  if (!test) return { ok: false, error: 'no_test' };

  var sh = lt ? loadSheet_() : sheet_(SH_RESULTS);
  var key = personKey_(p);
  var row = findRow_(sh, COL['Ключ'], key);
  var rec;
  if (row) {
    rec = readRow_(sh, row);
  } else {
    if (now >= w.t1end) return { ok: false, error: 'finished', windows: w };
    // Без общей очереди (раньше 150 учеников ждали друг друга до 2 минут). Повторный запрос того же ученика
    // (двойной клик, повтор после обрыва) не создаёт вторую строку: «заявка» на ключ в кэше, побеждает одна.
    var cache = CacheService.getScriptCache(), ck = 'claim:' + sh.getSheetId() + ':' + key; // id листа: после очистки теста старые заявки не мешают
    var claim = cache.get(ck), id = null;
    if (!claim) {
      var mine = newId_();
      cache.put(ck, mine, 21600);
      Utilities.sleep(300);
      claim = cache.get(ck) || mine;
      if (claim === mine) id = mine;
    }
    if (!id) { // строку создаёт другой запрос этого же ученика — ждём её
      for (var t = 0; t < 16 && !row; t++) { Utilities.sleep(600); row = findRow_(sh, COL['ID'], claim) || findRow_(sh, COL['Ключ'], key); }
      if (!row) { cache.remove(ck); return { ok: false, error: 'server', message: 'busy' }; } // браузер повторит
      rec = readRow_(sh, row);
    } else {
        var minutes = Number(getSetting_('Тур1_минут') || 30);
        var deadline = Math.min(now + minutes * 60000, w.t1end);
        var vals = new Array(RESULT_HEADERS.length).fill('');
        vals[COL['ID'] - 1] = id;
        vals[COL['ФИО'] - 1] = p.fio; vals[COL['Район'] - 1] = p.district; vals[COL['Школа'] - 1] = p.school;
        vals[COL['Класс'] - 1] = p.cls; vals[COL['Предмет'] - 1] = subjectName_(p.subject, 'rus');
        vals[COL['Язык'] - 1] = p.lang === 'kaz' ? 'каз' : 'рус';
        vals[COL['Начало'] - 1] = new Date(now); vals[COL['Срок'] - 1] = new Date(deadline);
        vals[COL['Статус'] - 1] = 'идёт тест';
        vals[COL['Всего'] - 1] = test.questions.length;
        vals[COL['Правильно'] - 1] = 0; vals[COL['Неправильно'] - 1] = 0;
        vals[COL['Без ответа'] - 1] = test.questions.length; vals[COL['Процент'] - 1] = 0;
        vals[COL['Уходы со страницы'] - 1] = 0;
        vals[COL['Ответы (JSON)'] - 1] = '{}';
        vals[COL['Ключ'] - 1] = key;
        // appendRow из многих запросов сразу теряет строки (проверено нагрузочным тестом) — номер строки выдаём
        // под коротким замком, а пишем параллельно, каждый в свою строку
        sh.getRange(allocRow_(sh), 1, 1, RESULT_HEADERS.length).setValues([vals]);
        SpreadsheetApp.flush();
        rec = { id: id, deadline: deadline, status: 'идёт тест', answers: {} };
    }
  }
  var finished = rec.status === 'завершён' || now > rec.deadline + 60000;
  return {
    ok: true, id: rec.id, deadline: rec.deadline, finished: finished,
    answers: rec.answers, profile: p,
    questions: finished ? [] : publicQuestions_(test)
  };
}

/** Автосохранение и завершение. answers = { "номер вопроса": индекс исходного варианта } */
function apiSave_(req) {
  if (req.lt && !ltOn_()) return { ok: false, error: 'lt_off' };
  var sh = req.lt ? loadSheet_() : sheet_(SH_RESULTS);
  var row = findRow_(sh, COL['ID'], String(req.id || ''));
  if (!row) return { ok: false, error: 'not_found' };
  var rec = readRow_(sh, row);
  var now = Date.now();
  var late = now > rec.deadline + 60000; // минута запаса на сеть
  if (rec.status === 'завершён') return { ok: true, finished: true, late: true };
  if (late && !req.final) return { ok: false, error: 'time_over', finished: true };
  // итоговые ответы, которые не дошли вовремя из-за связи (браузер заблокировал их в момент окончания
  // времени и повторяет отправку), принимаем ещё 20 минут; позже — засчитываем последнее автосохранение
  var acceptLate = req.final && now <= rec.deadline + 20 * 60000;

  var test = loadTest_(rec.cls, rec.subjectCode, rec.lang);
  var answers = (late && !acceptLate) ? rec.answers : sanitizeAnswers_(req.answers, test);
  var sc = score_(test, answers);
  // Без общей очереди: каждый пишет только в свою строку и только свои столбцы.
  // Итог помечаем в кэше заранее, чтобы запоздавшее автосохранение не затёрло итоговые ответы.
  var cache = CacheService.getScriptCache(), fk = 'fin:' + rec.id;
  var fin = req.final || late;
  if (fin) cache.put(fk, '1', 21600);
  else if (cache.get(fk)) return { ok: true, finished: true, late: true };
  var leaves = req.leaves != null ? Number(req.leaves) || 0 : sh.getRange(row, COL['Уходы со страницы']).getValue();
  sh.getRange(row, COL['Правильно'], 1, 7).setValues([[sc.correct, sc.wrong, sc.empty, sc.total, sc.percent, leaves, JSON.stringify(answers)]]);
  sh.getRange(row, COL['Последнее сохранение']).setValue(new Date(now));
  if (req.order) sh.getRange(row, COL['Порядок вопросов']).setValue(String(req.order).slice(0, 200));
  if (fin) sh.getRange(row, COL['Статус']).setValue('завершён');
  var res = { ok: true, finished: !!(req.final || late) };
  if (res.finished && String(getSetting_('Показывать_результат')).toLowerCase() === 'да') res.score = sc;
  return res;
}

/** Задание 2-го тура: ссылка на документ появляется только после начала тура. */
function apiTour2_(req) {
  var p = cleanProfile_(req.profile);
  if (!p) return { ok: false, error: 'profile' };
  if (req.lt) { // нагрузочный тест: та же работа сервера, но доступ к заданиям НЕ открываем
    if (!ltOn_()) return { ok: false, error: 'lt_off' };
    myUploads_(p);
    var lk = taskIndex_()[p.cls + '_' + p.subject + '_' + p.lang];
    return { ok: true, state: 'open', taskName: lk ? lk.name : '', taskMissing: !lk };
  }
  var w = windows_(), now = Date.now();
  var res = { ok: true, windows: w, uploads: myUploads_(p) };
  if (now < w.t2start) { res.state = 'wait'; return res; }
  // пока ученик не завершил 1 тур (и 1 тур ещё идёт) — 2 тур закрыт
  if (!tour1Done_(p, w, now)) { res.state = 'tour1'; return res; }
  // open — задание видно и можно загружать; upload — задание закрыто, только загрузка PDF; closed — всё закрыто
  res.state = now <= w.t2end ? 'open' : now <= w.t2upload ? 'upload' : 'closed';
  // ученик нажал «Завершить работу» — задание больше не открываем (даже на другом компьютере)
  if (res.state !== 'closed') {
    var sh = sheet_(SH_RESULTS), row = findRow_(sh, COL['Ключ'], personKey_(p));
    if (row && sh.getRange(row, COL['Тур 2 завершён']).getValue()) res.state = 'done';
  }
  if (res.state !== 'open') { if (res.state !== 'done') closeTaskSharing_(); return res; }
  // список заданий и открытие доступа — один раз на всех (кэш), а не на каждый запрос: 80 учеников в 10:45 не ждут Диск
  var tk = taskIndex_()[p.cls + '_' + p.subject + '_' + p.lang];
  if (tk) {
    var cache = CacheService.getScriptCache();
    if (!cache.get('shared:' + tk.id)) {
      try { DriveApp.getFileById(tk.id).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { }
      cache.put('shared:' + tk.id, '1', 21600);
    }
    res.taskUrl = 'https://drive.google.com/file/d/' + tk.id + '/preview';
    res.taskName = tk.name;
  } else {
    res.taskMissing = true;
  }
  return res;
}

// ------------------------------------------------------------------ нагрузочный тест
function ltOn_() {
  _settings = null; // читаем свежее значение: переключатель могли только что поменять
  return /^(да|yes|1)$/i.test(String(getSetting_('Нагрузочный_тест') || '').trim());
}
function loadSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(SH_LOAD);
  if (!sh) {
    var lock = LockService.getScriptLock(); lock.waitLock(28000);
    try {
      sh = ss.getSheetByName(SH_LOAD);
      if (!sh) {
        sh = ss.insertSheet(SH_LOAD);
        sh.getRange(1, 1, 1, RESULT_HEADERS.length).setValues([RESULT_HEADERS]).setFontWeight('bold');
        sh.setFrozenRows(1); SpreadsheetApp.flush();
      }
    } finally { lock.releaseLock(); }
  }
  return sh;
}
/**
 * Итог нагрузочного теста: сколько строк, дубли, статусы, сохранённые ответы (для сверки) и проверка баллов.
 * clear: true — удалить лист «Нагрузочный_тест».
 */
function apiLtReport_(req) {
  if (!ltOn_()) return { ok: false, error: 'lt_off' };
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(SH_LOAD);
  if (req.clear) { if (sh) ss.deleteSheet(sh); return { ok: true, cleared: true }; }
  if (!sh || sh.getLastRow() < 2) return { ok: true, rows: 0, items: {} };
  var vals = sh.getRange(2, 1, sh.getLastRow() - 1, RESULT_HEADERS.length).getValues();
  vals = vals.filter(function (v) { return v[0] !== ''; });
  var keys = {}, dups = 0, items = {}, bad = 0, tests = {};
  vals.forEach(function (v) {
    var g = function (h) { return v[COL[h] - 1]; };
    var k = g('Ключ'); if (keys[k]) dups++; keys[k] = 1;
    var ans = {}; try { ans = JSON.parse(g('Ответы (JSON)') || '{}'); } catch (e) { }
    var code = subjectCode_(g('Предмет')), lang = g('Язык') === 'каз' ? 'kaz' : 'rus', tk = g('Класс') + '_' + code + '_' + lang;
    if (!(tk in tests)) tests[tk] = loadTest_(String(g('Класс')), code, lang);
    var sc = tests[tk] ? score_(tests[tk], ans) : null;
    var okScore = !sc || sc.correct === Number(g('Правильно'));
    if (!okScore) bad++;
    items[String(g('ID'))] = { status: g('Статус'), answers: ans, correct: g('Правильно'), scoreOk: okScore };
  });
  return { ok: true, rows: vals.length, unique: Object.keys(keys).length, duplicates: dups, scoreMismatch: bad, items: items };
}

/** 2 тур: уходы со страницы и «Завершить работу». */
function apiT2Save_(req) {
  var p = cleanProfile_(req.profile);
  if (!p) return { ok: false, error: 'profile' };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = sheet_(SH_RESULTS), row = findRow_(sh, COL['Ключ'], personKey_(p));
    if (!row) return { ok: true, saved: false };
    var lv = Math.max(0, Math.min(1000, Number(req.leaves) || 0));
    var cell = sh.getRange(row, COL['Уходы 2 тура']);
    if (lv > (Number(cell.getValue()) || 0)) cell.setValue(lv);
    var fin = sh.getRange(row, COL['Тур 2 завершён']);
    if (req.finish && !fin.getValue()) fin.setValue(new Date());
  } finally { lock.releaseLock(); }
  return { ok: true, saved: true };
}

/** 1 тур для ученика закончен: сдал тест, вышло его время или закончилось время 1 тура у всех. */
function tour1Done_(p, w, now) {
  if (now > w.t1end + 60000) return true;
  var sh = sheet_(SH_RESULTS);
  var row = findRow_(sh, COL['Ключ'], personKey_(p));
  if (!row) return false;
  var rec = readRow_(sh, row);
  return rec.status === 'завершён' || now > rec.deadline + 60000;
}

/** После окончания 2-го тура закрываем доступ по ссылке к заданиям (владелец доступ сохраняет). */
function closeTaskSharing_() {
  var cache = CacheService.getScriptCache();
  var flag = 'tasks_closed_' + windows_().date;
  if (cache.get(flag)) return;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    if (cache.get(flag)) return;
    var it = subFolder_(rootFolder_(), 'Тур2_задания').getFiles(), flags = [];
    while (it.hasNext()) {
      var tf = it.next(); flags.push('shared:' + tf.getId());
      try { tf.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE); } catch (e) { }
    }
    cache.removeAll(flags);
    cache.put(flag, '1', 21600);
  } finally { lock.releaseLock(); }
}

/** Приём PDF-скана 2-го тура. */
function apiUpload_(req) {
  var p = cleanProfile_(req.profile);
  if (!p) return { ok: false, error: 'profile' };
  var w = windows_(), now = Date.now();
  if (now < w.t2start) return { ok: false, error: 'not_started' };
  if (now > w.t2upload + 60000) return { ok: false, error: 'closed' };
  if (!tour1Done_(p, w, now)) return { ok: false, error: 'tour1' };
  var b64 = String(req.data || '');
  if (!b64) return { ok: false, error: 'empty' };
  var bytes = Utilities.base64Decode(b64);
  if (bytes.length > 25 * 1024 * 1024) return { ok: false, error: 'too_big' };
  var head = String.fromCharCode.apply(null, bytes.slice(0, 5).map(function (b) { return b & 0xff; }));
  if (head !== '%PDF-') return { ok: false, error: 'not_pdf' };

  var root = rootFolder_();
  var base = subFolder_(root, 'Тур2_работы_учеников');
  var folder = subFolder_(base, p.cls + ' класс ' + subjectName_(p.subject, 'rus') + ' ' + (p.lang === 'kaz' ? 'каз' : 'рус'));
  var stamp = Utilities.formatDate(new Date(now), 'Asia/Almaty', 'HH-mm-ss');
  var name = (p.fio + ' — ' + p.school + ' — ' + stamp + '.pdf').replace(/[\\\/:*?"<>|]/g, '_');
  var file = folder.createFile(Utilities.newBlob(bytes, 'application/pdf', name));

  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    sheet_(SH_TOUR2).appendRow([new Date(now), String(req.id || ''), p.fio, p.district, p.school, p.cls,
      subjectName_(p.subject, 'rus'), p.lang === 'kaz' ? 'каз' : 'рус', name, file.getUrl(), Math.round(bytes.length / 1024)]);
  } finally { lock.releaseLock(); }
  return { ok: true, name: name, uploads: myUploads_(p) };
}

/** Данные для admin.html (выгрузка в Excel). */
/** Предпросмотр для организатора (по паролю): тест с ключами и задание 2 тура. Ничего не записывается. */
function apiPreview_(req) {
  var pw = String(req.password || '').trim(), j = null;
  var isAdmin = !normName_(req.fio) && pw === String(getSetting_('Пароль_админа'));
  if (!isAdmin) {
    // жюри: ФИО + личный пароль; видит только свой предмет (и класс/язык, если заданы на листе «Жюри»)
    var fio = normName_(req.fio);
    j = fio && pw ? juryList_().filter(function (x) { return normName_(x.fio) === fio && x.password === pw; })[0] : null;
    if (!j) return { ok: false, error: 'password' };
  }
  if (req.check) {
    return { ok: true, admin: isAdmin, fio: j ? j.fio : '', subjects: j ? j.subjects : Object.keys(SUBJECT_NAMES) };
  }
  var p = cleanProfile_(Object.assign({ fio: 'Организатор', district: '-', school: '-' }, req.profile || {}));
  if (!p) return { ok: false, error: 'profile' };
  if (j && j.subjects.indexOf(p.subject) < 0) { // жюри — только свой предмет (класс и язык любые)
    return { ok: false, error: 'subject' };
  }
  var test = loadTest_(p.cls, p.subject, p.lang);
  var res = { ok: true, minutes: Number(getSetting_('Тур1_минут') || 30) };
  if (test) {
    res.questions = test.questions.map(function (q) {
      return { n: q.n, stem: q.stem, options: q.options, fixedOrder: !!q.fixedOrder, answer: q.answer };
    });
  } else res.noTest = true;
  var f = findTaskFile_(p.cls, p.subject, p.lang);
  // доступ к файлу НЕ открываем: организатор — владелец и видит файл, если вошёл в свой Google-аккаунт
  if (f) { res.taskUrl = 'https://drive.google.com/file/d/' + f.getId() + '/preview'; res.taskName = f.getName(); }
  return res;
}

function apiAdmin_(req) {
  if (String(req.password || '') !== String(getSetting_('Пароль_админа'))) return { ok: false, error: 'password' };
  var sh = sheet_(SH_RESULTS);
  var vals = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, RESULT_HEADERS.length).getValues() : [];
  vals = vals.filter(function (v) { return v[0] !== ''; }); // строка, которую ученик только начал заполнять
  var now = Date.now();
  var tests = {};
  var teams = {}; // команда из списка участников (столбец G): ФИО|класс → команда
  people_().forEach(function (p) { if (p.team) teams[normName_(p.fio) + '|' + p.cls] = p.team; });
  var rows = vals.map(function (v) {
    var o = {};
    RESULT_HEADERS.forEach(function (h, i) { o[h] = v[i] instanceof Date ? v[i].getTime() : v[i]; });
    if (o['Статус'] !== 'завершён' && o['Срок'] && now > o['Срок'] + 60000) o['Статус'] = 'время вышло';
    // разбор по вопросам: + / - / пусто
    var code = subjectCode_(o['Предмет']), lang = o['Язык'] === 'каз' ? 'kaz' : 'rus';
    var tk = o['Класс'] + '_' + code + '_' + lang;
    if (!(tk in tests)) tests[tk] = loadTest_(String(o['Класс']), code, lang);
    var t = tests[tk], ans = {};
    try { ans = JSON.parse(o['Ответы (JSON)'] || '{}'); } catch (e) { }
    o.detail = t ? t.questions.map(function (q) {
      var a = ans[String(q.n)];
      return a == null ? '' : (Number(a) === q.answer ? '+' : '-');
    }) : [];
    delete o['Ответы (JSON)']; delete o['Ключ']; delete o['Порядок вопросов'];
    o.key = resultKey_(o);
    o['Команда'] = teamOf_(o, teams);
    return o;
  });
  var uploads = uploads_();
  uploads.forEach(function (u) { u['Команда'] = teamOf_(u, teams); });
  var jury = juryList_().map(function (j) {
    return { fio: j.fio, subjects: j.subjects.map(function (s) { return subjectName_(s, 'rus'); }).join(', '), sent: j.sent };
  });
  return { ok: true, results: rows, uploads: uploads, jury: jury, windows: windows_() };
}

// ------------------------------------------------------------------ жюри
/** Список жюри с листа «Жюри». */
function juryList_() {
  var sh = sheet_(SH_JURY);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, JURY_HEADERS.length).getDisplayValues().map(function (r, i) {
    var subjects = String(r[1]).split(/[,;\/]+/).map(subjectFromText_).filter(function (x) { return x; });
    var lng = normName_(r[4]);
    return {
      row: i + 2, fio: String(r[0]).replace(/\s+/g, ' ').trim(), subjects: subjects, password: String(r[2]).trim(),
      classes: (String(r[3]).match(/[789]/g) || []),
      lang: /^(каз|қаз|kaz)/.test(lng) ? 'каз' : /^(рус|орыс|rus)/.test(lng) ? 'рус' : '',
      sent: String(r[5]).trim()
    };
  }).filter(function (j) { return j.fio && j.password && j.subjects.length; });
}

/**
 * Команда ученика: район + язык. Язык берётся из столбца «Команда» списка участников, если он заполнен
 * («русский» / «казахский» или полное название команды), иначе — язык теста.
 */
function teamOf_(o, teams) {
  var d = String(o['Район'] || '—').replace(/\s+/g, ' ').trim();
  var t = teams[normName_(o['ФИО']) + '|' + String(o['Класс'])] || '';
  var n = normName_(t);
  if (/^(рус|орыс|rus)/.test(n) && n.length < 15) return d + ' (рус)';
  if (/^(каз|қаз|kaz)/.test(n) && n.length < 15) return d + ' (каз)';
  if (t) return t;
  return d + ' ' + (o['Язык'] === 'каз' ? '(каз)' : '(рус)');
}

function resultKey_(o) {
  return personKey_({ fio: o['ФИО'], school: o['Школа'], cls: o['Класс'], subject: subjectCode_(o['Предмет']), lang: o['Язык'] === 'каз' ? 'kaz' : 'rus' });
}

function uploads_() {
  var t2 = sheet_(SH_TOUR2);
  if (t2.getLastRow() < 2) return [];
  return t2.getRange(2, 1, t2.getLastRow() - 1, TOUR2_HEADERS.length).getValues().map(function (v, i) {
    var o = { row: i + 2 }; TOUR2_HEADERS.forEach(function (h, k) { o[h] = v[k] instanceof Date ? v[k].getTime() : v[k]; });
    o.key = resultKey_(o);
    return o;
  });
}

/** Ученик (строка результата или работы) относится к этому члену жюри? */
function juryOwns_(j, o) {
  return j.subjects.indexOf(subjectCode_(o['Предмет'])) >= 0 &&
    (!j.classes.length || j.classes.indexOf(String(o['Класс'])) >= 0) &&
    (!j.lang || j.lang === o['Язык']);
}

/** Подсказки ФИО на странице входа жюри (только ФИО и предмет, без паролей). */
function apiJuryFind_(req) {
  var q = normName_(req.q).slice(0, 60);
  if (!q && !req.all) return { ok: true, items: [] };
  var words = q ? q.split(' ') : [];
  var items = juryList_().filter(function (j) {
    var n = ' ' + normName_(j.fio);
    return words.every(function (w) { return n.indexOf(' ' + w) >= 0; });
  }).slice(0, req.all ? 500 : 12).map(function (j) {
    return { fio: j.fio, subjects: j.subjects.map(function (s) { return subjectName_(s, 'rus'); }).join(', ') };
  });
  return { ok: true, items: items };
}

/**
 * Страница жюри (jury.html). op: 'load' — данные своего предмета; 'save' — записать баллы 2 тура;
 * 'submit' — записать и отправить (после этого оценки менять нельзя, только организатор в таблице).
 */
function apiJury_(req) {
  var fio = normName_(req.fio), pw = String(req.password || '').trim();
  var j = juryList_().filter(function (x) { return normName_(x.fio) === fio && x.password === pw; })[0];
  if (!fio || !pw || !j) return { ok: false, error: 'password' };
  var op = req.op || 'load';

  if (op === 'save' || op === 'submit') {
    if (j.sent) return { ok: false, error: 'sent' };
    var scores = req.scores || {};
    var lock = LockService.getScriptLock();
    lock.waitLock(25000);
    try {
      var ups = uploads_(), t2 = sheet_(SH_TOUR2);
      var allowed = {};
      ups.forEach(function (u) { if (juryOwns_(j, u)) allowed[u.key] = true; });
      var clean = {};
      Object.keys(scores).forEach(function (k) {
        if (!allowed[k]) return;
        var v = String(scores[k] == null ? '' : scores[k]).replace(',', '.').trim();
        if (v === '') { clean[k] = ''; return; }
        var n = Number(v);
        if (isFinite(n) && n >= 0 && n <= 1000) clean[k] = Math.round(n * 100) / 100;
      });
      // в лист «Тур_2_работы» — у всех файлов ученика
      ups.forEach(function (u) {
        if (!(u.key in clean)) return;
        t2.getRange(u.row, 12, 1, 2).setValues([[clean[u.key], clean[u.key] === '' ? '' : j.fio]]);
      });
      // в лист «Результаты_1_тур» — столбец «Баллы 2 тура» (для итогов и командного зачёта)
      var rs = sheet_(SH_RESULTS);
      if (rs.getLastRow() > 1) {
        var vals = rs.getRange(2, 1, rs.getLastRow() - 1, RESULT_HEADERS.length).getValues();
        vals.forEach(function (v, i) {
          var o = {}; RESULT_HEADERS.forEach(function (h, k) { o[h] = v[k]; });
          var k = resultKey_(o);
          if (k in clean) rs.getRange(i + 2, COL['Баллы 2 тура']).setValue(clean[k]);
        });
      }
      if (op === 'submit') {
        j.sent = Utilities.formatDate(new Date(), 'Asia/Almaty', 'dd.MM.yyyy HH:mm');
        sheet_(SH_JURY).getRange(j.row, 6).setValue(j.sent);
      }
      SpreadsheetApp.flush();
    } finally { lock.releaseLock(); }
  }

  // данные своего предмета
  var a = apiAdmin_({ password: getSetting_('Пароль_админа') });
  var results = a.results.filter(function (o) { return juryOwns_(j, o); }).map(function (o) {
    return { key: o.key, 'ФИО': o['ФИО'], 'Район': o['Район'], 'Школа': o['Школа'], 'Класс': o['Класс'], 'Предмет': o['Предмет'],
      'Язык': o['Язык'], 'Статус': o['Статус'], 'Правильно': o['Правильно'], 'Неправильно': o['Неправильно'],
      'Без ответа': o['Без ответа'], 'Всего': o['Всего'], 'Процент': o['Процент'], 'Уходы со страницы': o['Уходы со страницы'] };
  });
  var uploads = a.uploads.filter(function (u) { return juryOwns_(j, u); }).map(function (u) {
    var o = {}; TOUR2_HEADERS.forEach(function (h) { o[h] = u[h]; }); o.key = u.key; return o;
  });
  return {
    ok: true, fio: j.fio, subjects: j.subjects.map(function (s) { return subjectName_(s, 'rus'); }),
    classes: j.classes, lang: j.lang, sent: j.sent, results: results, uploads: uploads
  };
}

// ------------------------------------------------------------------ тесты
function loadTest_(cls, subject, lang) {
  var name = cls + '_' + subject + '_' + lang + '.json';
  var cache = CacheService.getScriptCache();
  var parts = cache.get('t:' + name);
  if (parts) {
    var chunks = [];
    for (var i = 0; i < Number(parts); i++) chunks.push(cache.get('t:' + name + ':' + i));
    if (chunks.every(function (c) { return c != null; })) return JSON.parse(chunks.join(''));
  }
  var it = subFolder_(rootFolder_(), 'Тесты_1_тур').getFilesByName(name);
  if (!it.hasNext()) return null;
  var txt = it.next().getBlob().getDataAsString('UTF-8');
  var test = JSON.parse(txt);
  try { // кэш по кускам по 90 КБ на 6 часов (после замены файла — выполните checkFiles или warmUp)
    var size = 90000, n = Math.ceil(txt.length / size), obj = {};
    for (var j = 0; j < n; j++) obj['t:' + name + ':' + j] = txt.substr(j * size, size);
    obj['t:' + name] = String(n);
    cache.putAll(obj, 21600);
  } catch (e) { }
  return test;
}

function publicQuestions_(test) {
  return test.questions.map(function (q) {
    return { n: q.n, stem: q.stem, options: q.options, fixedOrder: !!q.fixedOrder };
  });
}

function sanitizeAnswers_(a, test) {
  var out = {};
  if (!a || typeof a !== 'object') return out;
  test.questions.forEach(function (q) {
    var v = a[String(q.n)];
    if (v != null && v !== '' && Number(v) >= 0 && Number(v) < q.options.length) out[String(q.n)] = Number(v);
  });
  return out;
}

function score_(test, answers) {
  var c = 0, w = 0, e = 0;
  test.questions.forEach(function (q) {
    var a = answers[String(q.n)];
    if (a == null) e++; else if (Number(a) === q.answer) c++; else w++;
  });
  var total = test.questions.length;
  return { correct: c, wrong: w, empty: e, total: total, percent: total ? Math.round(c / total * 1000) / 10 : 0 };
}

function availableTests_() {
  var cache = CacheService.getScriptCache();
  var c = cache.get('available');
  if (c) return JSON.parse(c);
  var it = subFolder_(rootFolder_(), 'Тесты_1_тур').getFiles(), list = [];
  while (it.hasNext()) {
    var m = it.next().getName().match(/^(\d+)_([a-z]+)_(kaz|rus)\.json$/);
    if (m) list.push({ cls: m[1], subject: m[2], lang: m[3] });
  }
  cache.put('available', JSON.stringify(list), 600);
  return list;
}

/** Задания 2 тура: «класс_предмет_язык» → {id, name}; кэш 6 часов. */
function taskIndex_() {
  var cache = CacheService.getScriptCache(), c = cache.get('tasks');
  if (c) return JSON.parse(c);
  var idx = {}, it = subFolder_(rootFolder_(), 'Тур2_задания').getFiles();
  while (it.hasNext()) {
    var f = it.next(), p = parseTaskName_(f.getName());
    if (p) idx[p.cls + '_' + p.subject + '_' + p.lang] = { id: f.getId(), name: f.getName() };
  }
  cache.put('tasks', JSON.stringify(idx), 21600);
  return idx;
}

function findTaskFile_(cls, subject, lang) {
  var it = subFolder_(rootFolder_(), 'Тур2_задания').getFiles();
  while (it.hasNext()) {
    var f = it.next(), p = parseTaskName_(f.getName());
    if (p && p.cls === String(cls) && p.subject === subject && p.lang === lang) return f;
  }
  return null;
}

/** «7 класс Физика РУС.docx», «8-сынып Физика КАЗ.pdf», «9_math_rus.pdf» → {cls, subject, lang} */
function parseTaskName_(name) {
  var n = name.toLowerCase();
  if (/ответ|жауап/.test(n)) return null;
  var m = n.match(/^(\d+)/); if (!m) return null;
  var subject = subjectFromText_(n) || null;
  var lang = /каз|kaz|қаз/.test(n) ? 'kaz' : /рус|rus/.test(n) ? 'rus' : null;
  if (!subject || !lang) return null;
  return { cls: m[1], subject: subject, lang: lang };
}

function myUploads_(p) {
  var sh = sheet_(SH_TOUR2);
  if (sh.getLastRow() < 2) return [];
  var vals = sh.getRange(2, 1, sh.getLastRow() - 1, TOUR2_HEADERS.length).getValues();
  var key = personKey_(p);
  return vals.filter(function (v) {
    return personKey_({ fio: v[2], school: v[4], cls: v[5], subject: subjectCode_(v[6]), lang: v[7] === 'каз' ? 'kaz' : 'rus' }) === key;
  }).map(function (v) { return { time: v[0] instanceof Date ? v[0].getTime() : v[0], name: v[8] }; });
}

// ------------------------------------------------------------------ вспомогательное
function windows_() {
  var tz = 'Asia/Almaty';
  var dv = getSetting_('Дата');
  var date = dv instanceof Date ? Utilities.formatDate(dv, tz, 'yyyy-MM-dd') : String(dv || '').trim();
  var m = date.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/); // 07.12.2026
  if (m) date = m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  var fixed = /^\d{4}-\d{2}-\d{2}$/.test(date);
  if (!fixed) date = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  function t(name, def) {
    var v = getSetting_(name);
    if (v instanceof Date) v = Utilities.formatDate(v, tz, 'HH:mm');
    v = String(v || def).trim();
    return Utilities.parseDate(date + ' ' + v, tz, 'yyyy-MM-dd HH:mm').getTime();
  }
  return {
    date: date,
    // до этого момента сайт закрыт (только если указана Дата); 0 — открыт всегда
    open: fixed ? Math.min(t('Открытие_сайта', '08:00'), t('Тур1_начало', '10:00')) : 0,
    t1start: t('Тур1_начало', '10:00'), t1end: t('Тур1_конец', '10:30'),
    t2start: t('Тур2_начало', '10:45'), t2end: t('Тур2_конец', '11:45'),
    t2upload: t('Тур2_загрузка_до', '11:55')
  };
}

function cleanProfile_(p) {
  if (!p) return null;
  var s = function (x, n) { return String(x == null ? '' : x).replace(/\s+/g, ' ').trim().slice(0, n || 150); };
  var o = {
    fio: s(p.fio), district: s(p.district), school: s(p.school),
    cls: s(p.cls, 2), subject: s(p.subject, 20), lang: s(p.lang, 3)
  };
  if (!o.fio || !o.district || !o.school) return null;
  if (['7', '8', '9'].indexOf(o.cls) < 0) return null;
  if (!SUBJECT_NAMES[o.subject]) return null;
  if (['kaz', 'rus'].indexOf(o.lang) < 0) return null;
  return o;
}

function personKey_(p) {
  return [p.fio, p.school, p.cls, p.subject, p.lang].map(function (x) {
    return String(x).toLowerCase().replace(/ё/g, 'е').replace(/[^0-9a-zа-яәғқңөұүһі]/g, '');
  }).join('|');
}

function subjectName_(code, lang) { return (SUBJECT_NAMES[code] || {})[lang] || code; }
function subjectCode_(name) {
  for (var k in SUBJECT_NAMES) if (SUBJECT_NAMES[k].rus === name || SUBJECT_NAMES[k].kaz === name || k === name) return k;
  return name;
}

function readRow_(sh, row) {
  var v = sh.getRange(row, 1, 1, RESULT_HEADERS.length).getValues()[0];
  var g = function (h) { return v[COL[h] - 1]; };
  var ans = {};
  try { ans = JSON.parse(g('Ответы (JSON)') || '{}'); } catch (e) { }
  var dl = g('Срок');
  return {
    id: String(g('ID')), cls: String(g('Класс')), subjectCode: subjectCode_(g('Предмет')),
    lang: g('Язык') === 'каз' ? 'kaz' : 'rus', status: g('Статус'),
    deadline: dl instanceof Date ? dl.getTime() : Number(dl), answers: ans
  };
}

function findRow_(sh, col, value) {
  if (sh.getLastRow() < 2) return 0;
  var f = sh.getRange(2, col, sh.getLastRow() - 1, 1).createTextFinder(value).matchEntireCell(true).findNext();
  return f ? f.getRow() : 0;
}

var _settings = null;
function getSetting_(name) {
  if (!_settings) {
    _settings = {};
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH_SETTINGS);
    if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(function (r) { _settings[r[0]] = r[1]; });
  }
  return _settings[name];
}

function setSetting_(name, value) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH_SETTINGS);
  var vals = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
  for (var i = 0; i < vals.length; i++) if (vals[i][0] === name) { sh.getRange(i + 2, 2).setValue(value); break; }
  _settings = null;
}

function lists_() {
  var cache = CacheService.getScriptCache(), c = cache.get('lists');
  if (c) return JSON.parse(c);
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH_LISTS);
  if (!sh || sh.getLastRow() < 2) return [];
  var out = {};
  sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(function (r) {
    var d = String(r[0]).trim(); if (!d) return;
    out[d] = out[d] || [];
    if (String(r[1]).trim()) out[d].push(String(r[1]).trim());
  });
  var res = Object.keys(out).map(function (d) { return { district: d, schools: out[d] }; });
  try { cache.put('lists', JSON.stringify(res), 600); } catch (e) { }
  return res;
}

// ------------------------------------------------------------------ список участников (поиск по ФИО)
function normName_(s) {
  return String(s == null ? '' : s).toLowerCase().replace(/ё/g, 'е').replace(/[^0-9a-zа-яәғқңөұүһі ]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

function people_() {
  var cache = CacheService.getScriptCache();
  var c = cache.get('people');
  if (c) return JSON.parse(c);
  var sh = peopleSheet_(), out = [];
  if (sh && sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 7).getDisplayValues().forEach(function (r) {
      var fio = String(r[0]).replace(/\s+/g, ' ').trim();
      if (!fio) return;
      var cls = (String(r[3]).match(/[789]/) || [''])[0];
      var subj = normName_(r[4]), lng = normName_(r[5]);
      out.push({
        fio: fio, district: String(r[1]).trim(), school: String(r[2]).trim(), cls: cls,
        subject: subjectFromText_(subj),
        lang: /^(каз|қаз|kaz|kz)/.test(lng) ? 'kaz' : /^(рус|орыс|rus|ru)/.test(lng) ? 'rus' : '',
        team: String(r[6] || '').replace(/\s+/g, ' ').trim()
      });
    });
  }
  // пустой список не запоминаем — чтобы вставленные строки сразу начали работать
  if (out.length) { try { cache.put('people', JSON.stringify(out), 300); } catch (e) { } }
  return out;
}

/** Лист со списком: «Участники» (без учёта пробелов/регистра) или любой лист, где в A1 написано «ФИО». */
function peopleSheet_() {
  var sheets = SpreadsheetApp.getActiveSpreadsheet().getSheets(), byHeader = null;
  for (var i = 0; i < sheets.length; i++) {
    var name = sheets[i].getName().trim().toLowerCase();
    if (name === SH_PEOPLE.toLowerCase()) return sheets[i];
    if (!byHeader && sheets[i].getLastRow() > 1 && [SH_RESULTS, SH_TOUR2].indexOf(sheets[i].getName()) < 0 &&
        /^ф\.?\s*и\.?\s*о?/i.test(String(sheets[i].getRange(1, 1).getDisplayValue()).trim())) byHeader = sheets[i];
  }
  return byHeader;
}

/** Поиск участника по части ФИО (с первой буквы), до 15 совпадений. */
function apiFind_(req) {
  if (Date.now() < windows_().open) return { ok: true, items: [], closed: true };
  var q = normName_(req.q).slice(0, 60);
  if (q.replace(/ /g, '').length < 1) return { ok: true, items: [], total: people_().length };
  var words = q.split(' ');
  var items = people_().filter(function (p) {
    var n = ' ' + normName_(p.fio);
    return words.every(function (w) { return n.indexOf(' ' + w) >= 0; });
  }).slice(0, 15).map(function (p) {
    return { fio: p.fio, district: p.district, school: p.school, cls: p.cls, subject: p.subject, lang: p.lang };
  });
  return { ok: true, items: items, total: people_().length };
}

function rootFolder_() {
  var id = getSetting_('ID_папки');
  if (!id) throw new Error('Сначала выполните setup()');
  return DriveApp.getFolderById(id);
}

function subFolder_(parent, name) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

/**
 * Номер свободной строки. Под замком — только счётчик в свойствах скрипта (доли секунды, без обращения к Таблице),
 * поэтому одновременные ученики не ждут друг друга и не пишут в одну строку. Таблицу трогаем лишь когда счётчика
 * ещё нет, кончились строки или строку уже кто-то занял (например, данные вставили вручную).
 */
function allocRow_(sh) {
  var props = PropertiesService.getScriptProperties(), k = 'next:' + sh.getSheetId(), km = 'max:' + sh.getSheetId();
  for (var attempt = 0; attempt < 3; attempt++) {
    var lock = LockService.getScriptLock(); lock.waitLock(28000);
    var n;
    try {
      n = Number(props.getProperty(k)) || 0;
      if (!n || attempt) n = Math.max(n, sh.getLastRow() + 1);
      var max = Number(props.getProperty(km)) || 0;
      if (n > max) {
        max = sh.getMaxRows();
        if (n > max) { sh.insertRowsAfter(max, 300); max += 300; }
        props.setProperty(km, String(max));
      }
      props.setProperty(k, String(n + 1));
    } finally { lock.releaseLock(); }
    if (sh.getRange(n, 1).getValue() === '') return n; // строка свободна
  }
  throw new Error('Не удалось найти свободную строку');
}

function resetRowCounters_() {
  var props = PropertiesService.getScriptProperties();
  Object.keys(props.getProperties()).forEach(function (k) { if (/^(next|max):/.test(k)) props.deleteProperty(k); });
}

/** ID работы: всегда начинается с буквы — иначе Таблица превращает «977637e6» в число и строку больше не найти. */
function newId_() { return 'r' + Utilities.getUuid().replace(/-/g, '').slice(0, 9); }

function sheet_(name) { return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name); }

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
