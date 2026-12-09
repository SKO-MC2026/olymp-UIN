/* Страница жюри: свой предмет — результаты 1 тура (просмотр) и оценка работ 2 тура. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var KEY = 'olymp.jury', cred = null, data = null, edits = {};

  $('demoBadge').hidden = !API.isDemo;
  $('demoHint').hidden = !API.isDemo;
  try { cred = JSON.parse(sessionStorage.getItem(KEY)); } catch (e) { }
  if (cred) request('load');

  $('loginForm').addEventListener('submit', function (e) {
    e.preventDefault();
    cred = { fio: e.target.fio.value.trim(), password: e.target.pw.value.trim() };
    request('load', true); // вход — записывается в «Журнал_жюри»
  });
  // ---------------------------------------------------------- поиск ФИО жюри (с первой буквы)
  (function () {
    var inp = $('loginForm').fio, list = $('juryList'), timer = null, items = [], active = -1, seq = 0, cache = {}, all = null;
    // весь список жюри один раз — дальше поиск мгновенный
    API.call('juryFind', { all: true }).then(function (r) { if (r && r.ok) all = r.items; }).catch(function () { });
    function nameNorm(s) {
      return String(s == null ? '' : s).toLowerCase().replace(/ё/g, 'е').replace(/[^0-9a-zа-яәғқңөұүһі ]/g, ' ').replace(/\s+/g, ' ').trim();
    }
    function localFind(q) {
      var words = nameNorm(q).split(' ').filter(Boolean);
      return all.filter(function (j) {
        var n = ' ' + nameNorm(j.fio);
        return words.every(function (w) { return n.indexOf(' ' + w) >= 0; });
      }).slice(0, 12);
    }
    function close() { list.hidden = true; inp.setAttribute('aria-expanded', 'false'); active = -1; }
    function draw() {
      if (!items.length) { list.innerHTML = '<li class="s-none">Не найдено — проверьте фамилию</li>'; }
      else list.innerHTML = items.map(function (j, i) {
        return '<li role="option" data-i="' + i + '" class="' + (i === active ? 'active' : '') + '"><div class="s-name">' + esc(j.fio) +
          '</div><div class="s-meta">' + esc(j.subjects) + '</div></li>';
      }).join('');
      list.hidden = false; inp.setAttribute('aria-expanded', 'true');
    }
    function pick(i) {
      var j = items[i]; if (!j) return;
      inp.value = j.fio; close();
      $('loginForm').pw.focus();
    }
    async function search(q) {
      var my = ++seq, key = q.toLowerCase();
      var res = cache[key];
      if (!res) {
        try { res = await API.call('juryFind', { q: q }); } catch (e) { return; }
        if (res.ok) cache[key] = res;
      }
      if (my !== seq || !res.ok) return;
      items = res.items || []; active = items.length ? 0 : -1; draw();
    }
    inp.addEventListener('input', function () {
      clearTimeout(timer);
      var q = inp.value.trim();
      if (!q) { seq++; close(); return; }
      if (all) { seq++; items = localFind(q); active = items.length ? 0 : -1; draw(); return; }
      timer = setTimeout(function () { search(q); }, 250);
    });
    inp.addEventListener('keydown', function (e) {
      if (list.hidden || !items.length) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); active = (active + 1) % items.length; draw(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); active = (active - 1 + items.length) % items.length; draw(); }
      else if (e.key === 'Enter') { e.preventDefault(); pick(active); }
      else if (e.key === 'Escape') close();
    });
    list.addEventListener('mousedown', function (e) {
      var li = e.target.closest('li[data-i]'); if (!li) return;
      e.preventDefault(); pick(Number(li.getAttribute('data-i')));
    });
    inp.addEventListener('blur', function () { setTimeout(close, 150); });
  })();

  $('btnLogout').addEventListener('click', function () {
    if (Object.keys(edits).length && !confirm('Есть несохранённые оценки. Всё равно выйти?')) return;
    try { sessionStorage.removeItem(KEY); } catch (e) { }
    location.reload();
  });

  async function request(op, login) {
    $('loading').hidden = false;
    var res;
    try {
      res = await API.call('jury', { fio: cred.fio, password: cred.password, op: op, login: !!login, scores: op === 'load' ? undefined : edits });
    } catch (e) { $('loading').hidden = true; alert('Нет связи с сервером. Оценки не сохранены — попробуйте ещё раз.'); return false; }
    $('loading').hidden = true;
    if (!res.ok) {
      if (res.error === 'password') {
        try { sessionStorage.removeItem(KEY); } catch (e) { }
        $('loginErr').textContent = 'Неверное ФИО или пароль';
        $('loginErr').hidden = false; $('login').hidden = false; $('panel').hidden = true;
      } else if (res.error === 'sent') {
        alert('Оценки уже отправлены, изменить их нельзя. Обратитесь к организатору.');
        edits = {}; request('load');
      } else alert('Ошибка: ' + (res.message || res.error));
      return false;
    }
    try { sessionStorage.setItem(KEY, JSON.stringify(cred)); } catch (e) { }
    if (op !== 'load') edits = {};
    data = res;
    $('login').hidden = true; $('panel').hidden = false; $('btnLogout').hidden = false;
    $('who').textContent = res.fio + ' · ' + res.subjects.join(', ') +
      (res.classes && res.classes.length ? ' · ' + res.classes.join(', ') + ' кл.' : '') + (res.lang ? ' · ' + res.lang : '');
    $('updated').textContent = 'Обновлено: ' + new Date().toLocaleTimeString('ru-RU');
    render();
    if (op === 'save') $('saveInfo').textContent = '✔ Сохранено в ' + new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) +
      ' · ' + $('saveInfo').textContent;
    return true;
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmtTime(ms) { return ms ? new Date(ms).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : ''; }
  function isAnn(r) { return /^\s*аннул/i.test(String(r['Статус'] || '')); } // аннулирован организатором
  function fmtSec(ms) { return ms ? new Date(ms).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : ''; }
  // сколько времени ученик потратил на тест: от «Начало» до последнего сохранения (не дольше своего срока)
  function spent(r) {
    var st = Number(r['Начало']) || 0; if (!st) return '';
    var end = r['Статус'] === 'идёт тест' ? API.now() : Number(r['Последнее сохранение']) || st;
    if (Number(r['Срок'])) end = Math.min(end, Number(r['Срок']));
    var s = Math.max(0, Math.round((end - st) / 1000)), m = Math.floor(s / 60);
    return (m ? m + ' мин ' : '') + (s % 60) + ' с';
  }
  function match(r) {
    var c = $('fCls').value, l = $('fLang').value, q = $('fText').value.toLowerCase().trim();
    return (!c || String(r['Класс']) === c) && (!l || r['Язык'] === l) &&
      (!q || (r['ФИО'] + ' ' + r['Школа'] + ' ' + r['Район']).toLowerCase().indexOf(q) >= 0);
  }
  function byClass(a, b) {
    return String(a['Класс']).localeCompare(String(b['Класс'])) || String(a['Язык']).localeCompare(String(b['Язык'])) ||
      String(a['ФИО']).localeCompare(String(b['ФИО']), 'ru');
  }

  // работы одного ученика (может быть несколько файлов) — одна строка, одна оценка
  function works() {
    var g = {}, list = [];
    data.uploads.forEach(function (u) {
      var w = g[u.key];
      if (!w) { w = g[u.key] = { key: u.key, r: u, files: [], score: '', avg: '', n: 0, of: 0 }; list.push(w); }
      w.files.push(u);
      var mine = 'Мои баллы' in u ? u['Мои баллы'] : u['Баллы'];
      if (mine !== '' && mine != null) w.score = mine;
      if (u['Баллы'] !== '' && u['Баллы'] != null) w.avg = Number(u['Баллы']);
      w.n = u['Оценили'] || 0; w.of = u['Жюри всего'] || 0;
    });
    return list.sort(function (a, b) { return byClass(a.r, b.r); });
  }

  function num(v) { var n = Number(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : 0; }
  function fmt(n) { return String(Math.round(n * 100) / 100).replace('.', ','); }

  // Результаты за 2 тура: 1 тур + средний балл жюри за 2 тур; сверху — больший общий балл
  function renderTotal() {
    var g = {}, list = [];
    function get(r) {
      var p = g[r.key];
      if (!p) { p = g[r.key] = { r: r, t1: null, t2: '', n: 0, of: 0 }; list.push(p); }
      return p;
    }
    data.results.forEach(function (r) { var p = get(r); p.t1 = Math.max(p.t1 == null ? 0 : p.t1, num(r['Правильно'])); if (isAnn(r)) p.ann = true; });
    works().forEach(function (w) { var p = get(w.r); p.t2 = w.avg; p.n = w.n; p.of = w.of; });
    list = list.filter(function (p) { return match(p.r); });
    list.forEach(function (p) { if (p.ann) { p.t1 = 0; p.t2 = 0; } p.total = (p.t1 || 0) + (p.t2 === '' ? 0 : p.t2); });
    list.sort(function (a, b) { return b.total - a.total || String(a.r['ФИО']).localeCompare(String(b.r['ФИО']), 'ru'); });
    $('tTotal').innerHTML = '<thead><tr><th>№</th><th>ФИО</th><th>Класс</th><th>Язык</th><th>Баллы 1 тура</th>' +
      '<th>Баллы 2 тура<br><span class="muted">среднее жюри</span></th><th>Оценили жюри</th><th>Общий балл</th></tr></thead><tbody>' +
      (list.length ? list.map(function (p, i) {
        return '<tr><td class="num">' + (i + 1) + '</td><td>' + esc(p.r['ФИО']) + (p.ann ? ' <span class="st-late">(аннулирован)</span>' : '') + '</td><td class="num">' + esc(p.r['Класс']) +
          '</td><td>' + esc(p.r['Язык']) + '</td><td class="num">' + (p.t1 == null ? '—' : fmt(p.t1)) + '</td><td class="num">' +
          (p.t2 === '' ? '—' : fmt(p.t2)) + '</td><td class="num">' + (p.of ? p.n + ' из ' + p.of : '—') +
          '</td><td class="num total"><b>' + fmt(p.total) + '</b></td></tr>';
      }).join('') : '<tr><td colspan="8" class="muted">Пока нет результатов</td></tr>') + '</tbody>';
  }

  // Задания и ответы 2 тура своего предмета: строки — класс и язык
  function renderFiles() {
    var files = data.files || [], rows = {}, keys = [];
    files.forEach(function (f) {
      var k = f.cls + '|' + f.lang;
      if (!rows[k]) { rows[k] = { cls: f.cls, lang: f.lang }; keys.push(k); }
      rows[k][f.kind] = f;
    });
    keys.sort();
    function btn(f, label) {
      return f ? '<button class="btn" data-fid="' + esc(f.id) + '" title="' + esc(f.name) + '">' + label + (/\.pdf$/i.test(f.name) ? ' (PDF)' : ' (Word)') + '</button>'
        : '<span class="muted">нет файла</span>';
    }
    $('tFiles').innerHTML = '<thead><tr><th>Класс</th><th>Язык</th><th>Задание</th><th>Ответы и критерии</th></tr></thead><tbody>' +
      (keys.length ? keys.map(function (k) {
        var r = rows[k];
        return '<tr><td class="num">' + esc(r.cls) + '</td><td>' + (r.lang === 'kaz' ? 'каз' : 'рус') + '</td><td>' + btn(r.task, '📄 Задание') +
          '</td><td>' + btn(r.key, '🔑 Ответы') + '</td></tr>';
      }).join('') : '<tr><td colspan="4" class="muted">Файлы ещё не загружены организатором</td></tr>') + '</tbody>';
  }
  $('tFiles').addEventListener('click', async function (e) {
    var b = e.target.closest('button[data-fid]'); if (!b) return;
    var f = (data.files || []).filter(function (x) { return x.id === b.getAttribute('data-fid'); })[0]; if (!f) return;
    var pdf = /\.pdf$/i.test(f.name), win = pdf ? window.open('', '_blank') : null; // окно открываем сразу — иначе браузер заблокирует
    if (win) win.document.write('<p style="font:16px sans-serif;padding:20px">Загрузка «' + esc(f.name) + '»…</p>');
    $('loading').hidden = false;
    var res;
    try { res = await API.call('jury', { fio: cred.fio, password: cred.password, op: 'file', id: f.id }); }
    catch (err) { res = { ok: false, error: 'net' }; }
    $('loading').hidden = true;
    if (!res.ok) { if (win) win.close(); alert(res.error === 'net' ? 'Нет связи с сервером. Попробуйте ещё раз.' : 'Не удалось открыть файл. Нажмите «Обновить» и попробуйте снова.'); return; }
    var bin = atob(res.data), arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    var url = URL.createObjectURL(new Blob([arr], { type: res.mime || 'application/octet-stream' }));
    if (win) win.location.href = url;
    else { var a = document.createElement('a'); a.href = url; a.download = res.name; document.body.appendChild(a); a.click(); a.remove(); }
    setTimeout(function () { URL.revokeObjectURL(url); }, 120000);
  });

  function render() {
    var sent = !!data.sent;
    renderFiles();
    renderTotal();
    var rows = data.results.filter(match).sort(byClass);
    $('t1').innerHTML = '<thead><tr><th>№</th><th>ФИО</th><th>Район</th><th>Школа</th><th>Класс</th><th>Язык</th><th>Правильно</th>' +
      '<th>Неправильно</th><th>Без ответа</th><th>Баллы 1 тура</th><th>Статус</th><th>Начало</th><th>Последнее сохранение</th>' +
      '<th>Затрачено</th><th>Уходы</th></tr></thead><tbody>' +
      (rows.length ? rows.map(function (r, i) {
        var st = r['Статус'], cls = st === 'завершён' ? 'st-ok' : st === 'идёт тест' ? 'st-run' : 'st-late';
        return '<tr><td class="num">' + (i + 1) + '</td><td>' + esc(r['ФИО']) + '</td><td>' + esc(r['Район']) + '</td><td>' + esc(r['Школа']) +
          '</td><td class="num">' + esc(r['Класс']) + '</td><td>' + esc(r['Язык']) + '</td><td class="num"><b>' + esc(r['Правильно']) +
          '</b> / ' + esc(r['Всего']) + '</td><td class="num">' + esc(r['Неправильно']) + '</td><td class="num">' + esc(r['Без ответа']) +
          '</td><td class="num"><b>' + (isAnn(r) ? 0 : esc(r['Правильно'])) + '</b></td><td class="' + cls + '">' + esc(st) + '</td><td class="num">' + fmtSec(r['Начало']) +
          '</td><td class="num">' + fmtSec(r['Последнее сохранение']) + '</td><td class="num">' + spent(r) + '</td><td class="num">' + esc(r['Уходы со страницы']) + '</td></tr>';
      }).join('') : '<tr><td colspan="15" class="muted">Пока нет результатов</td></tr>') + '</tbody>';

    var ws = works().filter(function (w) { return match(w.r); });
    var lv2 = {}; // уходы со страницы во 2 туре — из результатов ученика
    data.results.forEach(function (r) { lv2[r.key] = Math.max(lv2[r.key] || 0, Number(r['Уходы 2 тура']) || 0); });
    var all = works(), graded = all.filter(function (w) { return (w.key in edits ? edits[w.key] : w.score) !== ''; }).length;
    $('t2').innerHTML = '<thead><tr><th>№</th><th>ФИО</th><th>Район</th><th>Школа</th><th>Класс</th><th>Язык</th><th>Файл (PDF)</th><th>Загружен</th><th>Уходы во 2 туре</th><th>Мои баллы 2 тура<br><span class="muted">от 0 до ' + max2() + '</span></th></tr></thead><tbody>' +
      (ws.length ? ws.map(function (w, i) {
        var v = w.key in edits ? edits[w.key] : w.score;
        return '<tr><td class="num">' + (i + 1) + '</td><td>' + esc(w.r['ФИО']) + '</td><td>' + esc(w.r['Район']) + '</td><td>' + esc(w.r['Школа']) +
          '</td><td class="num">' + esc(w.r['Класс']) + '</td><td>' + esc(w.r['Язык']) + '</td><td class="files">' +
          w.files.map(function (f) {
            return f['Ссылка'] ? '<a href="' + esc(f['Ссылка']) + '" target="_blank" rel="noopener">📄 ' + esc(f['Файл']) + '</a>' : '📄 ' + esc(f['Файл']);
          }).join('') + '</td><td>' + w.files.map(function (f) { return fmtTime(f['Время загрузки']); }).join('<br>') +
          '</td><td class="num' + (lv2[w.key] ? ' st-late' : '') + '">' + (lv2[w.key] || 0) + '</td><td><input class="score' + (w.key in edits ? ' changed' : '') + '" type="number" min="0" max="' + max2() + '" step="0.5" inputmode="decimal" data-k="' +
          esc(w.key) + '" value="' + esc(v) + '"' + (sent ? ' disabled' : '') + '></td></tr>';
      }).join('') : '<tr><td colspan="10" class="muted">Пока нет загруженных работ</td></tr>') + '</tbody>';
    $('t2').querySelectorAll('input.score').forEach(function (inp) {
      inp.addEventListener('input', function () {
        var k = inp.getAttribute('data-k');
        edits[k] = inp.value.trim();
        inp.classList.add('changed');
        $('saveInfo').textContent = 'Есть несохранённые оценки';
      });
    });

    $('sentNote').hidden = !sent;
    $('sentNote').textContent = sent ? '✅ Оценки отправлены ' + data.sent + '. Изменить их может только организатор.' : '';
    $('actions').hidden = sent;
    if (!sent && !Object.keys(edits).length) $('saveInfo').textContent = 'Оценено работ: ' + graded + ' из ' + all.length;
  }

  function max2() { return data && data.max2 || 10; }
  function badInput() {
    var bad = [].slice.call($('t2').querySelectorAll('input.score')).filter(function (i) { return i.value !== '' && !i.checkValidity(); });
    if (bad.length) { bad[0].focus(); alert('Проверьте баллы: число от 0 до ' + max2() + ' (можно с половиной, например 7.5).'); return true; }
    return false;
  }

  $('btnSave').addEventListener('click', function () {
    if (badInput()) return;
    request('save');
  });
  $('btnSend').addEventListener('click', function () {
    if (badInput()) return;
    var all = works(), empty = all.filter(function (w) { return (w.key in edits ? edits[w.key] : w.score) === ''; }).length;
    var msg = (empty ? '⚠ Не оценено работ: ' + empty + ' из ' + all.length + '.\n\n' : '') +
      'Отправить оценки? После отправки изменить их будет нельзя.';
    if (!confirm(msg)) return;
    request('submit');
  });
  ['fCls', 'fLang'].forEach(function (id) { $(id).addEventListener('change', render); });
  $('fText').addEventListener('input', render);
  $('btnRefresh').addEventListener('click', function () {
    if (Object.keys(edits).length && !confirm('Есть несохранённые оценки — они пропадут. Обновить?')) return;
    edits = {}; request('load');
  });
  window.addEventListener('beforeunload', function (e) {
    if (Object.keys(edits).length) { e.preventDefault(); e.returnValue = ''; }
  });
})();
