/* Страница организатора: просмотр результатов и выгрузка в Excel. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var data = null, password = '', autoTimer = null, sortKey = 'Процент', sortDir = -1;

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

  var COLS = ['ФИО', 'Район', 'Школа', 'Класс', 'Предмет', 'Язык', 'Правильно', 'Неправильно', 'Без ответа', 'Процент', 'Статус', 'Начало', 'Последнее сохранение', 'Уходы со страницы'];
  function render() {
    var rows = filtered();
    var done = rows.filter(function (r) { return r['Статус'] !== 'идёт тест'; }).length;
    var avg = rows.length ? rows.reduce(function (s, r) { return s + (Number(r['Процент']) || 0); }, 0) / rows.length : 0;
    $('stats').innerHTML = [
      ['Участников', rows.length], ['Сейчас пишут', rows.length - done], ['Закончили', done],
      ['Средний %', avg.toFixed(1)], ['Работ 2 тура', data.uploads.length]
    ].map(function (s) { return '<div class="stat">' + s[0] + '<b>' + s[1] + '</b></div>'; }).join('');

    var h = '<thead><tr><th>№</th>' + COLS.map(function (c) {
      return '<th data-k="' + c + '">' + c + (sortKey === c ? (sortDir > 0 ? ' ▲' : ' ▼') : '') + '</th>';
    }).join('') + '</tr></thead><tbody>';
    rows.forEach(function (r, i) {
      var st = r['Статус'], cls = st === 'завершён' ? 'st-ok' : st === 'идёт тест' ? 'st-run' : 'st-late';
      h += '<tr><td class="num">' + (i + 1) + '</td>' + COLS.map(function (c) {
        var v = r[c];
        if (c === 'Начало' || c === 'Последнее сохранение') return '<td>' + fmtTime(v) + '</td>';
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
    $('t2').innerHTML = '<thead><tr><th>Время</th><th>ФИО</th><th>Район</th><th>Школа</th><th>Класс</th><th>Предмет</th><th>Язык</th><th>Файл</th><th>КБ</th></tr></thead><tbody>' +
      u.map(function (r) {
        return '<tr><td>' + fmtTime(r['Время загрузки']) + '</td><td>' + esc(r['ФИО']) + '</td><td>' + esc(r['Район']) + '</td><td>' + esc(r['Школа']) +
          '</td><td>' + esc(r['Класс']) + '</td><td>' + esc(r['Предмет']) + '</td><td>' + esc(r['Язык']) + '</td><td>' +
          (r['Ссылка'] ? '<a href="' + esc(r['Ссылка']) + '" target="_blank" rel="noopener">' + esc(r['Файл']) + '</a>' : esc(r['Файл'])) +
          '</td><td class="num">' + esc(r['Размер, КБ']) + '</td></tr>';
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
        String(a['Язык']).localeCompare(String(b['Язык'])) || (b['Процент'] - a['Процент']);
    });
    var wb = XLSX.utils.book_new();

    // Лист 1: итоги 1 тура
    var head = ['№', 'ФИО', 'Район', 'Школа', 'Класс', 'Предмет', 'Язык', 'Правильно', 'Неправильно', 'Без ответа', 'Всего вопросов', 'Процент', 'Статус', 'Начало', 'Последнее сохранение', 'Уходы со страницы'];
    var aoa = [head].concat(all.map(function (r, i) {
      return [i + 1, r['ФИО'], r['Район'], r['Школа'], Number(r['Класс']), r['Предмет'], r['Язык'], r['Правильно'], r['Неправильно'],
        r['Без ответа'], r['Всего'], (Number(r['Процент']) || 0) / 100, r['Статус'], fmtTime(r['Начало']), fmtTime(r['Последнее сохранение']), r['Уходы со страницы']];
    }));
    var ws = XLSX.utils.aoa_to_sheet(aoa);
    for (var i = 1; i < aoa.length; i++) { var c = ws[XLSX.utils.encode_cell({ r: i, c: 11 })]; if (c) c.z = '0.0%'; }
    ws['!cols'] = [5, 32, 18, 28, 7, 14, 6, 11, 13, 11, 10, 10, 13, 10, 12, 10].map(function (w) { return { wch: w }; });
    ws['!autofilter'] = { ref: 'A1:P' + aoa.length };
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
    var ua = [['Время загрузки', 'ФИО', 'Район', 'Школа', 'Класс', 'Предмет', 'Язык', 'Файл', 'Ссылка', 'Размер, КБ']].concat(
      data.uploads.map(function (r) {
        return [fmtTime(r['Время загрузки']), r['ФИО'], r['Район'], r['Школа'], Number(r['Класс']), r['Предмет'], r['Язык'], r['Файл'], r['Ссылка'], r['Размер, КБ']];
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
})();
