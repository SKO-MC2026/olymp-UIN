/* Страница организатора: просмотр результатов и выгрузка в Excel. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var data = null, password = '', autoTimer = null, sortKey = 'Итого', sortDir = -1;

  $('demoBadge').hidden = !API.isDemo;
  try { password = sessionStorage.getItem('olymp.admin.pw') || ''; } catch (e) { }
  if (password) loadData();

  $('loginForm').addEventListener('submit', function (e) {
    e.preventDefault();
    password = e.target.pw.value;
    loadData();
  });

  async function loadData() {
    $('loading').hidden = false;
    var res;
    try { res = await API.call('admin', { password: password }); }
    catch (e) { $('loading').hidden = true; alert('Нет связи с сервером'); return; }
    $('loading').hidden = true;
    if (!res.ok) {
      $('loginErr').textContent = res.error === 'password' ? 'Неверный пароль' : 'Ошибка: ' + (res.message || res.error);
      $('loginErr').hidden = false; $('login').hidden = false; $('panel').hidden = true;
      return;
    }
    try { sessionStorage.setItem('olymp.admin.pw', password); } catch (e) { }
    data = res;
    $('login').hidden = true; $('panel').hidden = false;
    $('updated').textContent = 'Обновлено: ' + new Date().toLocaleTimeString('ru-RU');
    render();
  }

  function fmtTime(ms) { return ms ? new Date(ms).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : ''; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function filtered() {
    var c = $('fCls').value, s = $('fSubj').value, l = $('fLang').value, q = $('fText').value.toLowerCase().trim();
    return data.results.filter(function (r) {
      return (!c || String(r['Класс']) === c) && (!s || r['Предмет'] === s) && (!l || r['Язык'] === l) &&
        (!q || (r['ФИО'] + ' ' + r['Школа'] + ' ' + r['Район']).toLowerCase().indexOf(q) >= 0);
    }).sort(function (a, b) {
      var x = a[sortKey], y = b[sortKey];
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * sortDir;
      return String(x).localeCompare(String(y), 'ru') * sortDir;
    });
  }

  var COLS = ['ФИО', 'Район', 'Школа', 'Класс', 'Предмет', 'Язык', 'Правильно', 'Неправильно', 'Без ответа', 'Баллы 1 тура', 'Баллы 2 тура', 'Итого', 'Статус', 'Начало', 'Последнее сохранение', 'Уходы со страницы', 'Уходы 2 тура', 'Тур 2 завершён'];
  function r2(n) { return Math.round(n * 100) / 100; }
  // «2 из 3»: красным — никто не оценил, жёлтым — оценили не все, зелёным — все
  function ofText(r) { return r['Жюри всего'] == null ? '' : (r['Оценили'] || 0) + ' из ' + r['Жюри всего']; }
  function ofCell(r) {
    var n = r['Оценили'] || 0, of = r['Жюри всего'];
    if (of == null) return '<td></td>';
    var cls = !of ? '' : n >= of ? 'st-ok' : n ? 'st-run' : 'st-late';
    return '<td class="num ' + cls + '"><b>' + esc(ofText(r)) + '</b></td>';
  }
  function fmtN(v) { return v === '' || v == null ? '' : String(r2(Number(v))).replace('.', ','); } // 9,33 — с запятой
  function num(v) { var n = Number(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : 0; }
  // личный балл = правильные ответы 1 тура + баллы 2 тура
  function nk(r) { return String(r['ФИО'] || '').toLowerCase().replace(/ё/g, 'е').replace(/[^0-9a-zа-яәғқңөұүһі]/g, '') + '|' + r['Класс']; }
  function addTotals() {
    // один ученик дважды (например, ошибся в школе или предмете при второй регистрации) — помечаем
    var cnt = {};
    data.results.forEach(function (r) { cnt[nk(r)] = (cnt[nk(r)] || 0) + 1; });
    data.results.forEach(function (r) { r._dup = cnt[nk(r)] > 1; });
    data.results.forEach(function (r) {
      r._ann = /^\s*аннул/i.test(String(r['Статус'] || '')); // результат аннулирован организатором — везде 0
      r['Баллы 1 тура'] = r._ann ? 0 : num(r['Правильно']);
      r['Баллы 2 тура'] = r._ann ? 0 : r['Баллы 2 тура'] === '' || r['Баллы 2 тура'] == null ? '' : num(r['Баллы 2 тура']);
      r['Итого'] = Math.round((r['Баллы 1 тура'] + num(r['Баллы 2 тура'])) * 100) / 100;
    });
  }
  // команда = район/город + язык обучения: «Акжарский район (рус)», «Акжарский район (каз)»
  function teamName(r) {
    if (r['Команда']) return String(r['Команда']).replace(/\s+русский$/i, ' (рус)').replace(/\s+казахский$/i, ' (каз)');
    return (String(r['Район'] || '—').replace(/\s+/g, ' ').trim() + ' ' + (r['Язык'] === 'каз' ? '(каз)' : '(рус)'));
  }
  // командный зачёт: сумма баллов участников команды
  function teams() {
    var g = {};
    // дубли одного ученика в команде считаем один раз — по лучшему результату
    var best = {};
    data.results.forEach(function (r) { var k = nk(r); if (!best[k] || num(r['Итого']) > num(best[k]['Итого'])) best[k] = r; });
    var people = data.results.filter(function (r) { return best[nk(r)] === r; });
    // кто загрузил работу 2 тура, но не писал тест, — тоже в команде (1 тур = 0)
    var have = {};
    people.forEach(function (r) { have[r.key] = true; });
    data.uploads.forEach(function (u) {
      if (!u.key || have[u.key]) return;
      have[u.key] = true;
      var b2 = u['Баллы'] === '' || u['Баллы'] == null ? '' : num(u['Баллы']);
      people.push({ 'Команда': u['Команда'], 'ФИО': u['ФИО'], 'Район': u['Район'], 'Предмет': u['Предмет'], 'Язык': u['Язык'], 'Правильно': 0, 'Процент': 0, 'Баллы 2 тура': b2, 'Итого': num(b2) });
    });
    people.forEach(function (r) {
      var k = teamName(r);
      var t = g[k] = g[k] || { name: k, n: 0, t1: 0, t2: 0, total: 0, pct: 0, members: [], rows: [] };
      t.rows.push(r);
      t.n++; t.t1 += num(r['Баллы 1 тура'] != null ? r['Баллы 1 тура'] : r['Правильно']); t.t2 += num(r['Баллы 2 тура']); t.total += r['Итого']; t.pct += r._ann ? 0 : num(r['Процент']);
      t.members.push(r['ФИО'] + ' (' + r['Предмет'] + ', ' + (r._ann ? 'аннулирован' : fmtN(r['Итого'])) + ')');
    });
    var list = Object.keys(g).map(function (k) { var t = g[k]; t.pct = Math.round(t.pct / t.n * 10) / 10; t.t1 = r2(t.t1); t.t2 = r2(t.t2); t.total = r2(t.total); return t; });
    list.sort(function (a, b) { return b.total - a.total || b.pct - a.pct || a.name.localeCompare(b.name, 'ru'); });
    // призовые места: одно 1-е, два 2-х, три 3-х; остальные команды без места.
    // Одинаковая сумма баллов — одинаковое место.
    list.forEach(function (t, i) {
      if (i && t.total === list[i - 1].total) { t.place = list[i - 1].place; return; }
      t.place = i < 1 ? 1 : i < 3 ? 2 : i < 6 ? 3 : '';
    });
    return list;
  }
  function renderTeams() {
    var list = teams();
    $('tTeam').innerHTML = '<thead><tr><th>Место</th><th>Команда</th><th>Участников</th><th>Баллы 1 тура</th><th>Баллы 2 тура<br><small>среднее жюри</small></th><th>Итого<br><small>макс. 180</small></th><th>Средний % теста</th><th>Состав</th></tr></thead><tbody>' +
      list.map(function (t) {
        var medal = t.place === 1 ? '🥇 ' : t.place === 2 ? '🥈 ' : t.place === 3 ? '🥉 ' : '';
        return '<tr><td class="num">' + (t.place ? medal + t.place : '—') + '</td><td><b>' + esc(t.name) + '</b></td>' +
          '<td class="num">' + t.n + '</td><td class="num">' + fmtN(t.t1) + '</td><td class="num">' + fmtN(t.t2) + '</td><td class="num"><b>' + fmtN(t.total) + '</b></td>' +
          '<td class="num">' + t.pct + '%</td><td class="members">' + esc(t.members.join('; ')) + '</td></tr>';
      }).join('') + '</tbody>';
  }
  function render() {
    addTotals();
    renderTeams();
    var rows = filtered();
    var done = rows.filter(function (r) { return r['Статус'] !== 'идёт тест'; }).length;
    var avg = rows.length ? rows.reduce(function (s, r) { return s + (Number(r['Баллы 1 тура']) || 0); }, 0) / rows.length : 0;
    $('stats').innerHTML = [
      ['Участников', rows.length], ['Сейчас пишут', rows.length - done], ['Закончили', done],
      ['Средний балл 1 тура', avg.toFixed(1)], ['Работ 2 тура', data.uploads.length],
      ['⚠ Возможные дубли', rows.filter(function (r) { return r._dup; }).length]
    ].map(function (s) { return '<div class="stat">' + s[0] + '<b>' + s[1] + '</b></div>'; }).join('');

    var h = '<thead><tr><th>№</th>' + COLS.map(function (c) {
      return '<th data-k="' + c + '">' + c + (sortKey === c ? (sortDir > 0 ? ' ▲' : ' ▼') : '') + '</th>';
    }).join('') + '</tr></thead><tbody>';
    rows.forEach(function (r, i) {
      var st = r['Статус'], cls = st === 'завершён' ? 'st-ok' : st === 'идёт тест' ? 'st-run' : 'st-late';
      h += '<tr><td class="num">' + (i + 1) + '</td>' + COLS.map(function (c) {
        var v = r[c];
        if (c === 'Начало' || c === 'Последнее сохранение' || c === 'Тур 2 завершён') return '<td>' + fmtTime(v) + '</td>';
        if (c === 'ФИО' && r._dup) return '<td class="st-late" title="Этот ученик есть в таблице дважды (ФИО и класс совпадают). Проверьте и удалите лишнюю строку в Google Таблице. В командном зачёте учитывается лучшая.">⚠ ' + esc(v) + '</td>';
        if (c === 'Статус') return '<td class="' + cls + '">' + esc(v) + '</td>';
        if (c === 'Процент') return '<td class="num"><span class="pct">' + v + '%</span><span class="bar" style="width:' + Math.round((v || 0) * 0.6) + 'px"></span></td>';
        return '<td' + (typeof v === 'number' ? ' class="num"' : '') + '>' + esc(v) + '</td>';
      }).join('') + '</tr>';
    });
    $('t1').innerHTML = h + '</tbody>';
    $('t1').querySelectorAll('th[data-k]').forEach(function (th) {
      th.onclick = function () { var k = th.getAttribute('data-k'); sortDir = sortKey === k ? -sortDir : -1; sortKey = k; render(); };
    });

    var u = data.uploads.slice().sort(function (a, b) { return b['Время загрузки'] - a['Время загрузки']; });
    var jury = data.jury || [];
    $('juryStatus').innerHTML = jury.length ? '<b>Жюри:</b> ' + jury.map(function (j) {
      return '<span class="jury-chip ' + (j.sent ? 'sent' : '') + '">' + (j.sent ? '✅ ' : '⏳ ') + esc(j.fio) + ' (' + esc(j.subjects) + ')' +
        (j.sent ? ' — отправлено ' + esc(j.sent) : '') + '</span>';
    }).join(' ') : 'Список жюри пуст — заполните лист «Жюри» в Google Таблице.';
    $('t2').innerHTML = '<thead><tr><th>Время</th><th>ФИО</th><th>Район</th><th>Школа</th><th>Класс</th><th>Предмет</th><th>Язык</th><th>Файл</th><th>КБ</th><th>Баллы<br><span class="muted">среднее</span></th><th>Оценили жюри</th><th>Оценки жюри</th></tr></thead><tbody>' +
      u.map(function (r) {
        return '<tr><td>' + fmtTime(r['Время загрузки']) + '</td><td>' + esc(r['ФИО']) + '</td><td>' + esc(r['Район']) + '</td><td>' + esc(r['Школа']) +
          '</td><td>' + esc(r['Класс']) + '</td><td>' + esc(r['Предмет']) + '</td><td>' + esc(r['Язык']) + '</td><td>' +
          (r['Ссылка'] ? '<a href="' + esc(r['Ссылка']) + '" target="_blank" rel="noopener">' + esc(r['Файл']) + '</a>' : esc(r['Файл'])) +
          '</td><td class="num">' + esc(r['Размер, КБ']) + '</td><td class="num"><b>' + esc(fmtN(r['Баллы'])) + '</b></td>' + ofCell(r) + '<td>' + esc(r['Оценки'] || r['Жюри']) + '</td></tr>';
      }).join('') + '</tbody>';
  }

  ['fCls', 'fSubj', 'fLang'].forEach(function (id) { $(id).addEventListener('change', render); });
  $('fText').addEventListener('input', render);
  $('btnRefresh').addEventListener('click', loadData);
  $('auto').addEventListener('change', function () {
    clearInterval(autoTimer);
    if (this.checked) autoTimer = setInterval(loadData, 30000);
  });

  // ------------------------------------------------------------ Excel
  $('btnExcel').addEventListener('click', function () {
    if (!window.XLSX) { alert('Библиотека Excel не загрузилась. Проверьте интернет.'); return; }
    var all = data.results.slice().sort(function (a, b) {
      return String(a['Класс']).localeCompare(String(b['Класс'])) || String(a['Предмет']).localeCompare(String(b['Предмет']), 'ru') ||
        String(a['Язык']).localeCompare(String(b['Язык'])) || (b['Итого'] - a['Итого']);
    });
    var wb = XLSX.utils.book_new();

    // Лист 1: итоги 1 тура
    var head = ['№', 'ФИО', 'Район', 'Школа', 'Класс', 'Предмет', 'Язык', 'Правильно', 'Неправильно', 'Без ответа', 'Всего вопросов', 'Баллы 1 тура', 'Статус', 'Начало', 'Последнее сохранение', 'Уходы со страницы', 'Баллы 2 тура', 'Итого'];
    var aoa = [head].concat(all.map(function (r, i) {
      return [i + 1, r['ФИО'], r['Район'], r['Школа'], Number(r['Класс']), r['Предмет'], r['Язык'], r['Правильно'], r['Неправильно'],
        r['Без ответа'], r['Всего'], r['Баллы 1 тура'], r['Статус'], fmtTime(r['Начало']), fmtTime(r['Последнее сохранение']), r['Уходы со страницы'],
        r['Баллы 2 тура'], r['Итого']];
    }));
    var ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [5, 32, 18, 28, 7, 14, 6, 11, 13, 11, 10, 10, 13, 10, 12, 10, 12, 8].map(function (w) { return { wch: w }; });
    ws['!autofilter'] = { ref: 'A1:R' + aoa.length };

    // Лист 0: командный зачёт (первым листом)
    var ta = [['Место', 'Команда', 'Участников', 'Баллы 1 тура', 'Баллы 2 тура', 'Итого', 'Средний % теста', 'Состав']]
      .concat(teams().map(function (t) { return [t.place, t.name, t.n, t.t1, t.t2, t.total, t.pct / 100, t.members.join('; ')]; }));
    var wsT = XLSX.utils.aoa_to_sheet(ta);
    for (var k = 1; k < ta.length; k++) { var cp = wsT[XLSX.utils.encode_cell({ r: k, c: 6 })]; if (cp) cp.z = '0.0%'; }
    wsT['!cols'] = [7, 38, 11, 12, 12, 9, 14, 120].map(function (w) { return { wch: w }; });
    XLSX.utils.book_append_sheet(wb, wsT, 'Командный зачёт');
    XLSX.utils.book_append_sheet(wb, ws, '1 тур — итоги');

    // Лист 2: по вопросам (+ / - / пусто), номера — как в исходном тесте
    var maxQ = all.reduce(function (m, r) { return Math.max(m, (r.detail || []).length); }, 0);
    var qHead = ['ФИО', 'Школа', 'Класс', 'Предмет', 'Язык'];
    for (var q = 1; q <= maxQ; q++) qHead.push(String(q));
    qHead.push('Итого');
    var qa = [qHead].concat(all.map(function (r) { return [r['ФИО'], r['Школа'], Number(r['Класс']), r['Предмет'], r['Язык']].concat(r.detail || []).concat([r['Правильно']]); }));
    var ws2 = XLSX.utils.aoa_to_sheet(qa);
    ws2['!cols'] = [{ wch: 30 }, { wch: 26 }, { wch: 6 }, { wch: 13 }, { wch: 6 }];
    XLSX.utils.book_append_sheet(wb, ws2, 'По вопросам');

    // Лист 3: сводка по классам и предметам
    var groups = {};
    all.forEach(function (r) {
      var k = r['Класс'] + '|' + r['Предмет'] + '|' + r['Язык'];
      var g = groups[k] = groups[k] || { n: 0, sum: 0, max: 0 };
      g.n++; g.sum += Number(r['Процент']) || 0; g.max = Math.max(g.max, Number(r['Процент']) || 0);
    });
    var sa = [['Класс', 'Предмет', 'Язык', 'Участников', 'Средний %', 'Лучший %']].concat(Object.keys(groups).sort().map(function (k) {
      var p = k.split('|'), g = groups[k];
      return [Number(p[0]), p[1], p[2], g.n, Math.round(g.sum / g.n * 10) / 10, g.max];
    }));
    var ws3 = XLSX.utils.aoa_to_sheet(sa);
    ws3['!cols'] = [{ wch: 7 }, { wch: 14 }, { wch: 6 }, { wch: 12 }, { wch: 10 }, { wch: 10 }];
    XLSX.utils.book_append_sheet(wb, ws3, 'Сводка');

    // Лист 4: 2 тур
    var ua = [['Время загрузки', 'ФИО', 'Район', 'Школа', 'Класс', 'Предмет', 'Язык', 'Файл', 'Ссылка', 'Размер, КБ', 'Баллы (среднее)', 'Оценили жюри', 'Оценки жюри']].concat(
      data.uploads.map(function (r) {
        return [fmtTime(r['Время загрузки']), r['ФИО'], r['Район'], r['Школа'], Number(r['Класс']), r['Предмет'], r['Язык'], r['Файл'], r['Ссылка'], r['Размер, КБ'], r['Баллы'], ofText(r), r['Оценки'] || r['Жюри']];
      }));
    var ws4 = XLSX.utils.aoa_to_sheet(ua);
    for (var j = 1; j < ua.length; j++) {
      var cell = ws4[XLSX.utils.encode_cell({ r: j, c: 8 })];
      if (cell && cell.v) cell.l = { Target: cell.v };
    }
    ws4['!cols'] = [{ wch: 10 }, { wch: 30 }, { wch: 18 }, { wch: 26 }, { wch: 6 }, { wch: 13 }, { wch: 6 }, { wch: 40 }, { wch: 50 }, { wch: 10 }];
    XLSX.utils.book_append_sheet(wb, ws4, '2 тур — работы');

    var d = new Date();
    XLSX.writeFile(wb, 'Олимпиада_результаты_' + d.toISOString().slice(0, 10) + '_' + String(d.getHours()).padStart(2, '0') + '-' + String(d.getMinutes()).padStart(2, '0') + '.xlsx');
  });
  // ------------------------------------------------------------ Протокол (Word, как в образце «ПРОТОКОЛ УИН 2026.docx»)
  var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  function xe(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var RPR = function (sz, bold) {
    return '<w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>' + (bold ? '<w:b/>' : '') +
      '<w:sz w:val="' + sz + '"/><w:szCs w:val="' + sz + '"/></w:rPr>';
  };
  function para(text, o) {
    o = o || {};
    return '<w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/>' + (o.jc ? '<w:jc w:val="' + o.jc + '"/>' : '') +
      RPR(o.sz || 28, o.bold) + '</w:pPr>' + (text === '' ? '' : '<w:r>' + RPR(o.sz || 28, o.bold) + '<w:t xml:space="preserve">' + xe(text) + '</w:t></w:r>') + '</w:p>';
  }
  function cell(text, w, o) {
    o = o || {};
    return '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' + (o.vm ? '<w:vMerge' + (o.vm === 'restart' ? ' w:val="restart"' : '') + '/>' : '') +
      '<w:vAlign w:val="center"/></w:tcPr>' + para(o.vm === 'continue' ? '' : text, { sz: 24, bold: o.bold, jc: o.jc || 'center' }) + '</w:tc>';
  }
  function protocolDate() {
    var m = String((data.windows && data.windows.date) || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    var d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date();
    return '«' + d.getDate() + '» ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear() + ' г.';
  }
  $('btnProtocol').addEventListener('click', async function () {
    if (!window.JSZip) { alert('Библиотека для Word не загрузилась. Проверьте интернет.'); return; }
    addTotals();
    var W = [779, 4036, 5245, 1275, 1296, 1269, 1226];
    // команды — по алфавиту (как в образце), место — по сумме баллов
    var list = teams().slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'ru'); });
    var rows = '<w:tr><w:trPr><w:tblHeader/></w:trPr>' + ['№ ком.', 'Команда', 'Ф.И. участника', 'Баллы 1 тура', 'Баллы 2 тура', 'ВСЕГО', 'Место']
      .map(function (h, i) { return cell(h, W[i], { bold: true }); }).join('') + '</w:tr>';
    list.forEach(function (t, ti) {
      var mem = t.rows.slice().sort(function (a, b) { return String(a['ФИО']).localeCompare(String(b['ФИО']), 'ru'); });
      if (!mem.length) mem = [{}];
      mem.forEach(function (r, i) {
        var vm = i === 0 ? (mem.length > 1 ? 'restart' : '') : 'continue';
        var b2 = r['Баллы 2 тура'] === '' || r['Баллы 2 тура'] == null ? '' : num(r['Баллы 2 тура']);
        rows += '<w:tr><w:trPr><w:cantSplit/></w:trPr>' +
          cell(ti + 1, W[0], { vm: vm }) + cell(t.name, W[1], { vm: vm, jc: 'left' }) +
          cell((r['ФИО'] || '') + (r._ann ? ' (аннулирован)' : ''), W[2], { jc: 'left' }) + cell(r['ФИО'] ? num(r['Баллы 1 тура'] != null ? r['Баллы 1 тура'] : r['Правильно']) : '', W[3]) + cell(fmtN(b2), W[4]) +
          cell(fmtN(t.total), W[5], { vm: vm, bold: true }) + cell(t.place, W[6], { vm: vm, bold: true }) + '</w:tr>';
      });
    });
    var B = '<w:top w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:left w:val="single" w:sz="4" w:space="0" w:color="000000"/>' +
      '<w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:right w:val="single" w:sz="4" w:space="0" w:color="000000"/>' +
      '<w:insideH w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="000000"/>';
    var table = '<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>' + B + '</w:tblBorders><w:tblLayout w:type="fixed"/>' +
      '<w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' +
      W.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join('') + '</w:tblGrid>' + rows + '</w:tbl>';
    var jury = (data.jury || []).map(function (j) { return para(j.fio + ' _____________', { sz: 28 }); }).join('');
    var body =
      para('ПРОТОКОЛ', { jc: 'center', bold: true }) +
      para('областного этапа олимпиады по предметам естественно-математического направления «У истоков наук…»', { jc: 'center', bold: true }) +
      para('для учащихся 7-9 классов', { jc: 'center', bold: true }) +
      para('', { jc: 'center', bold: true }) +
      para(protocolDate(), { jc: 'right', bold: true }) +
      para('') + table + para('') +
      para('Члены жюри:', { bold: true }) + jury;
    var doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<w:body>' + body + '<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>' +
      '<w:pgMar w:top="851" w:right="851" w:bottom="851" w:left="851" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>';
    var zip = new JSZip(), F = { createFolders: false };
    zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>', F);
    zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>', F);
    zip.file('word/document.xml', doc, F);
    var blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'Протокол_УИН_' + new Date().toISOString().slice(0, 10) + '.docx';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  });
})();
