/* Связь с сервером (Google Apps Script) + демо-режим без сервера. */
(function () {
  var cfg = window.OLYMP_CONFIG || {};
  var offset = 0; // разница часов сервера и компьютера

  function now() { return Date.now() + offset; }

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  async function call(action, data, opts) {
    opts = opts || {};
    var payload = Object.assign({ action: action }, data || {});
    var tries = opts.tries || 4;
    var lastErr;
    for (var i = 0; i < tries; i++) {
      try {
        var res = cfg.API_URL ? await realCall(payload) : await Demo.handle(payload);
        if (res && res.now) offset = res.now - Date.now();
        if (res && res.ok === false && res.error === 'server' && i < tries - 1) {
          lastErr = new Error(res.message || 'server');
          await sleep(800 * Math.pow(2, i) + Math.random() * 700);
          continue;
        }
        return res;
      } catch (e) {
        lastErr = e;
        if (i < tries - 1) await sleep(800 * Math.pow(2, i) + Math.random() * 700);
      }
    }
    throw lastErr || new Error('network');
  }

  async function realCall(payload) {
    // text/plain — чтобы браузер не делал предварительный CORS-запрос
    // зависший запрос обрываем и повторяем (загрузка PDF — дольше)
    var ctl = window.AbortController ? new AbortController() : null;
    var to = ctl ? setTimeout(function () { ctl.abort(); }, payload.action === 'upload' ? 120000 : 35000) : null;
    try {
      var r = await fetch(cfg.API_URL, {
        method: 'POST', body: JSON.stringify(payload), redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: ctl ? ctl.signal : undefined
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally { if (to) clearTimeout(to); }
  }

  // ------------------------------------------------------------ ДЕМО
  var SUBJ = { math: 'Математика', physics: 'Физика', informatics: 'Информатика', chemistry: 'Химия', biology: 'Биология', geography: 'География' };
  var DEMO_PEOPLE = [
    { fio: 'Ахметова Айгерим Сериковна', district: 'Демо-район', school: 'Школа №1', cls: '8', subject: '', lang: 'kaz' },
    { fio: 'Иванов Иван Петрович', district: 'Демо-район', school: 'Школа №2', cls: '9', subject: 'physics', lang: 'rus' },
    { fio: 'Иванова Мария Сергеевна', district: 'Другой район', school: 'Гимназия №5', cls: '7', subject: '', lang: '' },
    { fio: 'Сериков Нурлан Ержанович', district: 'Демо-район', school: 'Школа №1', cls: '9', subject: 'math', lang: 'kaz' }
  ];
  var Demo = {
    key: 'olymp.demo.db',
    db: function () {
      try { return JSON.parse(localStorage.getItem(this.key)) || { results: {}, uploads: [] }; }
      catch (e) { return { results: {}, uploads: [] }; }
    },
    store: function (d) { try { localStorage.setItem(this.key, JSON.stringify(d)); } catch (e) { } },
    windows: function () {
      // в демо 1 тур идёт прямо сейчас (30 мин), 2 тур тоже открыт
      var base = Number(sessionStorage.getItem('olymp.demo.base')) || 0;
      if (!base) { base = Date.now() - 60000; try { sessionStorage.setItem('olymp.demo.base', base); } catch (e) { } }
      var open = Number(sessionStorage.getItem('olymp.demo.open')) || 0; // для проверки экрана «закрыто»
      if (sessionStorage.getItem('olymp.demo.real')) // расписание как в день олимпиады (для скриншотов инструкций)
        return { date: 'демо', open: open, t1start: base, t1end: base + 30 * 60000, t2start: base + 45 * 60000, t2end: base + 105 * 60000, t2upload: base + 115 * 60000 };
      return { date: 'демо', open: open, t1start: base, t1end: base + 30 * 60000, t2start: base, t2end: base + 90 * 60000, t2upload: base + 100 * 60000 };
    },
    test: function (p) {
      var qs = (window.DEMO_TEST || []).map(function (q, i) { return Object.assign({ n: i + 1 }, q); });
      return { questions: qs };
    },
    pkey: function (p) { return [p.fio, p.school, p.cls, p.subject, p.lang].join('|').toLowerCase(); },
    handle: async function (req) {
      await sleep(250);
      var w = this.windows(), t = Date.now(), d = this.db();
      var res;
      switch (req.action) {
        case 'config':
          res = { ok: true, windows: w, minutes: 30, districts: [
            { district: 'Демо-район', schools: ['Школа №1', 'Школа №2'] }],
            available: [7, 8, 9].reduce(function (a, c) {
              ['math', 'physics', 'informatics', 'chemistry', 'biology', 'geography'].forEach(function (s) { ['kaz', 'rus'].forEach(function (l) { a.push({ cls: String(c), subject: s, lang: l }); }); });
              return a;
            }, []) };
          if (!w.open || t >= w.open) res.people = DEMO_PEOPLE;
          break;
        case 'find': {
          var people = DEMO_PEOPLE;
          var nq = String(req.q || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
          var ws = nq.split(' ');
          res = { ok: true, items: nq.replace(/ /g, '').length < 1 ? [] : people.filter(function (p) {
            var n = ' ' + p.fio.toLowerCase().replace(/ё/g, 'е');
            return ws.every(function (w) { return n.indexOf(' ' + w) >= 0; });
          }) };
          break;
        }
        case 'start': {
          var k = this.pkey(req.profile), r = d.results[k];
          if (!r) {
            r = d.results[k] = { id: Math.random().toString(16).slice(2, 10), profile: req.profile, start: t,
              deadline: Math.min(t + 30 * 60000, w.t1end), answers: {}, status: 'идёт тест', leaves: 0 };
            this.store(d);
          }
          var fin = r.status === 'завершён' || t > r.deadline + 60000;
          var test = this.test(req.profile);
          res = { ok: true, id: r.id, deadline: r.deadline, finished: fin, answers: r.answers, profile: req.profile,
            questions: fin ? [] : test.questions.map(function (q) { return { n: q.n, stem: q.stem, options: q.options, fixedOrder: !!q.fixedOrder }; }) };
          break;
        }
        case 'save': {
          var rr = null;
          for (var kk in d.results) if (d.results[kk].id === req.id) rr = d.results[kk];
          if (!rr) { res = { ok: false, error: 'not_found' }; break; }
          if (rr.status === 'завершён') { res = { ok: true, finished: true }; break; }
          rr.answers = req.answers || {}; rr.leaves = req.leaves || 0; rr.saved = t;
          if (req.final) rr.status = 'завершён';
          this.store(d);
          res = { ok: true, finished: !!req.final };
          break;
        }
        case 'tour2': {
          var mine = d.uploads.filter(function (u) { return u.key === Demo.pkey(req.profile); });
          var st2 = t < w.t2start ? 'wait' : t <= w.t2end ? 'open' : t <= w.t2upload ? 'upload' : 'closed';
          var r1 = d.results[this.pkey(req.profile)];
          var done1 = t > w.t1end + 60000 || (r1 && (r1.status === 'завершён' || t > r1.deadline + 60000));
          if (st2 !== 'wait' && !done1) st2 = 'tour1';
          if ((st2 === 'open' || st2 === 'upload') && ((d.t2 || {})[this.pkey(req.profile)] || {}).done) st2 = 'done';
          res = { ok: true, windows: w, state: st2, uploads: mine };
          if (st2 === 'open') { res.taskUrl = 'demo-task.html'; res.taskName = 'Демо-задание.pdf'; }
          break;
        }
        case 't2save': {
          d.t2 = d.t2 || {};
          var t2k = this.pkey(req.profile), t2r = d.t2[t2k] = d.t2[t2k] || {};
          t2r.leaves = Math.max(t2r.leaves || 0, req.leaves || 0);
          if (req.finish && !t2r.done) t2r.done = t;
          this.store(d);
          res = { ok: true, saved: true };
          break;
        }
        case 'upload': {
          d.uploads.push({ key: this.pkey(req.profile), time: t, name: req.profile.fio + ' — ' + req.filename, profile: req.profile, size: Math.round(req.data.length * 0.75 / 1024) });
          this.store(d);
          res = { ok: true, uploads: d.uploads.filter(function (u) { return u.key === Demo.pkey(req.profile); }) };
          break;
        }
        case 'preview': {
          var pj = String(req.fio || '').trim().toLowerCase();
          if (req.password !== 'demo' || (pj && pj !== 'жюри демо')) { res = { ok: false, error: 'password' }; break; }
          var pSubs = pj ? ['math'] : Object.keys(SUBJ);
          if (req.check) { res = { ok: true, admin: !pj, fio: pj ? 'Жюри Демо' : '', subjects: pSubs, classes: [], lang: '' }; break; }
          if (pSubs.indexOf(req.profile.subject) < 0) { res = { ok: false, error: 'subject' }; break; }
          res = { ok: true, minutes: 30, questions: this.test(req.profile).questions,
            taskUrl: 'demo-task.html', taskName: 'Демо-задание.pdf' };
          break;
        }
        case 'admin': {
          if (req.password !== 'demo') { res = { ok: false, error: 'password' }; break; }
          var test2 = this.test({});
          var rows = Object.keys(d.results).map(function (key) {
            var x = d.results[key], c = 0, wr = 0, e = 0;
            var det = test2.questions.map(function (q) {
              var a = x.answers[q.n];
              if (a == null) { e++; return ''; }
              if (Number(a) === q.answer) { c++; return '+'; }
              wr++; return '-';
            });
            var st = x.status !== 'завершён' && !/^аннул/i.test(x.status) && t > x.deadline + 60000 ? 'время вышло' : x.status;
            var subj = SUBJ[x.profile.subject];
            return { key: key, 'Баллы 2 тура': (d.scores || {})[key] == null ? '' : d.scores[key], 'ID': x.id, 'ФИО': x.profile.fio, 'Район': x.profile.district, 'Школа': x.profile.school,
              'Класс': x.profile.cls, 'Предмет': subj, 'Язык': x.profile.lang === 'kaz' ? 'каз' : 'рус',
              'Начало': x.start, 'Последнее сохранение': x.saved || '', 'Срок': x.deadline, 'Статус': st,
              'Правильно': c, 'Неправильно': wr, 'Без ответа': e, 'Всего': det.length,
              'Процент': det.length ? Math.round(c / det.length * 1000) / 10 : 0, 'Уходы со страницы': x.leaves || 0,
              'Уходы 2 тура': ((d.t2 || {})[key] || {}).leaves || 0, 'Тур 2 завершён': ((d.t2 || {})[key] || {}).done || '', detail: det };
          });
          var ups = d.uploads.map(function (u) {
            var sc = (d.scores || {})[u.key];
            return { key: u.key, 'Время загрузки': u.time, 'ID': '', 'ФИО': u.profile.fio, 'Район': u.profile.district, 'Школа': u.profile.school,
              'Класс': u.profile.cls, 'Предмет': SUBJ[u.profile.subject], 'Язык': u.profile.lang === 'kaz' ? 'каз' : 'рус', 'Файл': u.name,
              'Ссылка': 'demo-task.html', 'Размер, КБ': u.size, 'Баллы': sc == null ? '' : sc, 'Жюри': sc == null || sc === '' ? '' : 'Жюри Демо',
              'Оценили': sc == null || sc === '' ? 0 : 1, 'Жюри всего': 2, 'Оценки': sc == null || sc === '' ? '' : 'Жюри Демо — ' + sc };
          });
          res = { ok: true, results: rows, uploads: ups, windows: w,
            jury: [{ fio: 'Жюри Демо', subjects: 'Математика', sent: d.jurySent || '' }] };
          break;
        }
        case 'juryFind': {
          var jq = req.all ? ' ' : String(req.q || '').toLowerCase().replace(/ё/g, 'е').trim();
          var jall = [{ fio: 'Жюри Демо', subjects: 'Математика' }, { fio: 'Ипова Ақмарал Сулейменовна', subjects: 'Биология' }, { fio: 'Иванова Ольга Федоровна', subjects: 'Биология' }];
          res = { ok: true, items: !jq ? [] : req.all ? jall : jall.filter(function (j) {
            var n = ' ' + j.fio.toLowerCase().replace(/ё/g, 'е');
            return jq.split(/\s+/).every(function (w) { return n.indexOf(' ' + w) >= 0; });
          }) };
          break;
        }
        case 'jury': {
          if (String(req.fio || '').trim().toLowerCase() !== 'жюри демо' || req.password !== 'demo') { res = { ok: false, error: 'password' }; break; }
          if (req.op === 'file') { // демо: вместо настоящего файла — короткий текст
            var demoTxt = 'Демо-файл: ' + req.id + '. В настоящей олимпиаде здесь откроется файл с Google Диска.';
            res = { ok: true, name: req.id + '.txt', mime: 'text/plain;charset=utf-8', data: btoa(unescape(encodeURIComponent(demoTxt))) }; break;
          }
          if (req.op !== 'load' && d.jurySent) { res = { ok: false, error: 'sent' }; break; }
          if (req.op === 'save' || req.op === 'submit') {
            d.scores = d.scores || {};
            Object.keys(req.scores || {}).forEach(function (k) { var v = String(req.scores[k]).replace(',', '.'); d.scores[k] = v === '' ? '' : Number(v); });
            if (req.op === 'submit') d.jurySent = new Date().toLocaleString('ru-RU').slice(0, 17);
            this.store(d);
          }
          var a = await this.handle({ action: 'admin', password: 'demo' });
          var mine = function (o) { return o['Предмет'] === 'Математика'; };
          var dfiles = [];
          ['7', '8', '9'].forEach(function (c) { ['kaz', 'rus'].forEach(function (l) {
            dfiles.push({ id: 'Задание_' + c + '_' + l, name: c + ' класс Математика ' + l + '.pdf', kind: 'task', cls: c, lang: l });
            dfiles.push({ id: 'Ответы_' + c + '_' + l, name: c + ' класс Ответы Математика ' + l + '.docx', kind: 'key', cls: c, lang: l });
          }); });
          res = { ok: true, fio: 'Жюри Демо', subjects: ['Математика'], classes: [], lang: '', sent: d.jurySent || '', max2: 10, files: dfiles,
            results: a.results.filter(mine), uploads: a.uploads.filter(mine).map(function (u) {
              u['Мои баллы'] = u['Баллы']; u['Оценили'] = u['Баллы'] === '' ? 0 : 1; u['Жюри всего'] = 1; return u;
            }) };
          break;
        }
        default: res = { ok: false, error: 'unknown_action' };
      }
      res.now = Date.now();
      return JSON.parse(JSON.stringify(res));
    }
  };

  window.API = { call: call, now: now, isDemo: !cfg.API_URL };
})();
