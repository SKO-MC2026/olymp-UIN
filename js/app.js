/* Олимпиада: регистрация → 1 тур (тест) → 2 тур (загрузка PDF). */
(function () {
  'use strict';
  var CFG = window.OLYMP_CONFIG || {};
  // ?preview — предпросмотр для организатора: по паролю, в любое время, ничего не записывается
  var PREVIEW = /[?&]preview(=|&|$)/.test(location.search);
  var PREVIEW_JURY = /[?&]preview=jury/.test(location.search); // из jury.html: вход по ФИО и паролю жюри
  // олимпиада — только на компьютере или ноутбуке (телефоны и планшеты не пускаем)
  var MOBILE = (function () {
    var ua = navigator.userAgent || '';
    if (/Android|iPhone|iPad|iPod|Mobile|Tablet|Silk|Kindle|Opera Mini|IEMobile/i.test(ua)) return true;
    if (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) return true; // iPad «как компьютер»
    try { return matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches; } catch (e) { return false; }
  })();
  var STORE_KEY = PREVIEW ? 'olymp.preview' : 'olymp.v1';
  var SUBJ = { math: 'Математика', physics: 'Физика', informatics: 'Информатика',
    chemistry: 'Химия', biology: 'Биология', geography: 'География' };
  var LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

  // ---------------------------------------------------------------- тексты
  var T = {
    rus: {
      change: 'Сменить участника', t1title: '1 тур — Тестирование', t2title: '2 тур — Письменная работа',
      start: 'Начать тест', resume: 'Продолжить тест', goT2: 'Перейти ко 2 туру',
      prev: '← Назад', next: 'Далее →', finish: 'Завершить тест', toMain: 'На главную',
      left: 'Осталось', q: 'Вопрос {n} из {t}', answered: 'Зелёным — есть ответ',
      startsIn: 'Начнётся в {t} (через {d})', opensIn: 'Откроется в {t} (через {d})',
      openNow: 'Тест открыт до {t}', t1closed: 'Время 1 тура закончилось', t1done: 'Тест сдан ✓',
      t2openNow: 'Задание открыто до {t}, приём PDF до {u}', t2closedS: 'Приём работ закрыт',
      t2uploadOnly: 'Задание закрыто. Загрузите скан PDF до {t}',
      t2ended: 'Время 2 тура закончилось — задание закрыто. Отсканируйте свои листы и загрузите PDF ниже до {t}.',
      upUntil: 'Приём PDF до {t}',
      t2locked: '2 тур откроется после завершения 1 тура. Сначала завершите тест.',
      t2lockedS: 'Откроется после завершения 1 тура', t2ready: 'Можно переходить ко 2 туру',
      t2left: 'До конца 2 тура', upLeft: 'Приём PDF',
      t2finish: 'Завершить работу',
      confirmT2: 'Завершить письменную работу?\nЗадание закроется, и открыть его снова будет нельзя.',
      yesT2: 'Да, завершить',
      t2doneMsg: 'Письменная работа завершена ✓ Сдайте бланки ответов наблюдателю для сканирования и загрузки (приём PDF до {t}).',
      warnTitle: '⏰ Внимание!', warn: 'До конца осталось {m} мин.', warnT2: 'До конца 2 тура осталось {m} мин. Заканчивайте работу и готовьте листы к сканированию.',
      okBtn: 'Понятно',
      rules1: [
        'Тест состоит из {n} вопросов, у каждого один правильный ответ.',
        'Время выполнения: {m} минут. Начало – {a}, завершение – {b}.',
        'Можно возвращаться к любому вопросу и менять ответ до окончания времени.',
        'Когда время закончится, тест завершится автоматически. На экране будет отображен таймер обратного отсчета.',
        'Не закрывайте и не обновляйте страницу и не переключайтесь на другие вкладки – все эти действия фиксируются.'
      ],
      rules2: [
        'Время выполнения: {d}. Начало – {a}, завершение – {b}.',
        'Выполнять на Бланках ответов ручкой с синей пастой.',
        'Бланки ответов обязательно заполнить (ФИ, предмет, класс), пронумеровать и сдать наблюдателю для сканирования и загрузки работы.'
      ],
      uploadTitle: 'Загрузка работы (PDF)',
      uploadRules: ['Один PDF-файл со всеми листами, не больше {mb} МБ.', 'Если загрузили не тот файл — загрузите заново, учитывается последний.'],
      choose: 'Выбрать PDF-файл', upload: 'Загрузить', uploading: 'Загрузка… не закрывайте страницу',
      uploaded: 'Файл загружен ✓', notPdf: 'Нужен файл в формате PDF', tooBig: 'Файл слишком большой (максимум {mb} МБ)',
      upErr: 'Не удалось загрузить. Проверьте интернет и попробуйте ещё раз.', myFiles: 'Загруженные файлы:',
      openTask: 'Открыть задание в новой вкладке ↗', taskMissing: 'Задание для вашего класса пока не найдено. Обратитесь к организатору.',
      closed: 'Приём работ 2 тура закрыт.', waitT2: 'Задание откроется в {t}. Осталось {d}',
      saving: 'Сохранение…', saved: 'Сохранено ✓', saveErr: 'Нет связи — ответы сохранятся, как только появится интернет',
      confirmFinish: 'Завершить тест?\nБез ответа: {n}.\nПосле завершения изменить ответы будет нельзя.',
      confirmFinishAll: 'Завершить тест?\nПосле завершения изменить ответы будет нельзя.',
      yesFinish: 'Да, завершить', backToTest: 'Вернуться к тесту',
      doneTitle: 'Тест завершён', doneText: 'Ваши ответы сохранены. Ожидайте начала 2 тура.',
      timeOverTitle: 'Время вышло', timeOverText: 'Тест закрыт. Все ответы, которые вы успели отметить, сохранены.',
      score: 'Результат: {c} из {t} ({p}%)',
      shieldFs: 'Тест идёт в полноэкранном режиме. Выход из него фиксируется как нарушение.',
      shieldFsBtn: 'Вернуться к тесту (полный экран)',
      shieldBack: 'Вы ушли со страницы теста (или нажали Win / PrintScreen). Это фиксируется как нарушение.',
      shieldBtn: 'Вернуться к тесту',
      shieldBack2: 'Вы ушли со страницы задания (или нажали Win / PrintScreen). Это фиксируется как нарушение.',
      shieldFs2: 'Задание открыто в полноэкранном режиме. Выход из него фиксируется как нарушение.',
      shieldBtn2: 'Вернуться к заданию', shieldFsBtn2: 'Вернуться к заданию (полный экран)',
      leaveWarn: 'Вы покинули страницу теста. Это фиксируется!', noCopy: 'Копирование запрещено',
      confirmChange: 'Выйти и зарегистрировать другого участника на этом компьютере?', yes: 'Да', no: 'Отмена',
      errNet: 'Нет связи с сервером. Проверьте интернет и попробуйте снова.',
      errNoTest: 'Тест для выбранного класса, предмета и языка не найден. Обратитесь к организатору.',
      errNotStarted: 'Тест ещё не начался.', errFinished: 'Время 1 тура уже закончилось.',
      errUnsaved: 'Не удалось отправить ответы. Не закрывайте страницу — пробуем ещё раз…',
      pending: '⚠ Ответы ещё не дошли до сервера (нет связи). Не закрывайте страницу и не выключайте компьютер — отправка повторяется автоматически. Сообщите наблюдателю.',
      pendingOk: 'Ответы отправлены ✓', retrying: 'Нет связи с сервером — пробуем снова…',
      fillAll: 'Заполните все поля', h: 'ч', m: 'мин', s: 'с'
    },
    kaz: {
      change: 'Қатысушыны ауыстыру', t1title: '1-тур — Тестілеу', t2title: '2-тур — Жазбаша жұмыс',
      start: 'Тестті бастау', resume: 'Тестті жалғастыру', goT2: '2-турға өту',
      prev: '← Артқа', next: 'Келесі →', finish: 'Тестті аяқтау', toMain: 'Басты бетке',
      left: 'Қалды', q: 'Сұрақ {n} / {t}', answered: 'Жасыл — жауап берілген',
      startsIn: '{t}-де басталады ({d} кейін)', opensIn: '{t}-де ашылады ({d} кейін)',
      openNow: 'Тест {t}-ге дейін ашық', t1closed: '1-тур уақыты аяқталды', t1done: 'Тест тапсырылды ✓',
      t2openNow: 'Тапсырма {t}-ге дейін ашық, PDF {u}-ге дейін қабылданады', t2closedS: 'Жұмыс қабылдау жабылды',
      t2uploadOnly: 'Тапсырма жабылды. PDF сканды {t}-ге дейін жүктеңіз',
      t2ended: '2-тур уақыты аяқталды — тапсырма жабылды. Парақтарыңызды сканерлеп, PDF файлды төменге {t}-ге дейін жүктеңіз.',
      upUntil: 'PDF {t}-ге дейін қабылданады',
      t2locked: '2-тур 1-тур аяқталғаннан кейін ашылады. Алдымен тестті аяқтаңыз.',
      t2lockedS: '1-тур аяқталғаннан кейін ашылады', t2ready: '2-турға өтуге болады',
      t2left: '2-тур аяқталуына', upLeft: 'PDF қабылдау',
      t2finish: 'Жұмысты аяқтау',
      confirmT2: 'Жазбаша жұмысты аяқтайсыз ба?\nТапсырма жабылады және оны қайта ашу мүмкін болмайды.',
      yesT2: 'Иә, аяқтау',
      t2doneMsg: 'Жазбаша жұмыс аяқталды ✓ Жауап парақтарын сканерлеп жүктеу үшін бақылаушыға тапсырыңыз (PDF {t}-ге дейін қабылданады).',
      warnTitle: '⏰ Назар аударыңыз!', warn: 'Аяқталуына {m} минут қалды.', warnT2: '2-тур аяқталуына {m} минут қалды. Жұмысты аяқтап, парақтарды сканерлеуге дайындаңыз.',
      okBtn: 'Түсінікті',
      rules1: [
        'Тест {n} сұрақтан тұрады, әр сұрақтың бір ғана дұрыс жауабы бар.',
        'Орындау уақыты: {m} минут. Басталуы – {a}, аяқталуы – {b}.',
        'Уақыт аяқталғанға дейін кез келген сұраққа қайта оралып, жауапты өзгертуге болады.',
        'Уақыт аяқталғанда тест автоматты түрде аяқталады. Экранда кері санақ таймері көрсетіледі.',
        'Бетті жаппаңыз, жаңартпаңыз және басқа беттерге ауыспаңыз – бұл әрекеттердің барлығы тіркеледі.'
      ],
      rules2: [
        'Орындау уақыты: {d}. Басталуы – {a}, аяқталуы – {b}.',
        'Жұмысты Жауап парақтарына көк сиялы қаламмен орындаңыз.',
        'Жауап парақтарын міндетті түрде толтырыңыз (аты-жөні, пәні, сыныбы), нөмірлеңіз және жұмысты сканерлеп жүктеу үшін бақылаушыға тапсырыңыз.'
      ],
      uploadTitle: 'Жұмысты жүктеу (PDF)',
      uploadRules: ['Барлық парақтар бір PDF файлда, көлемі {mb} МБ-тан аспауы керек.', 'Қате файл жүктесеңіз — қайта жүктеңіз, соңғысы есептеледі.'],
      choose: 'PDF файлды таңдау', upload: 'Жүктеу', uploading: 'Жүктелуде… бетті жаппаңыз',
      uploaded: 'Файл жүктелді ✓', notPdf: 'Файл PDF форматында болуы керек', tooBig: 'Файл тым үлкен (ең көбі {mb} МБ)',
      upErr: 'Жүктеу мүмкін болмады. Интернетті тексеріп, қайталап көріңіз.', myFiles: 'Жүктелген файлдар:',
      openTask: 'Тапсырманы жаңа бетте ашу ↗', taskMissing: 'Сіздің сыныпқа тапсырма әлі табылмады. Ұйымдастырушыға хабарласыңыз.',
      closed: '2-тур жұмыстарын қабылдау жабылды.', waitT2: 'Тапсырма {t}-де ашылады. Қалды: {d}',
      saving: 'Сақталуда…', saved: 'Сақталды ✓', saveErr: 'Байланыс жоқ — интернет пайда болғанда жауаптар сақталады',
      confirmFinish: 'Тестті аяқтайсыз ба?\nЖауапсыз: {n}.\nАяқтағаннан кейін жауаптарды өзгерту мүмкін емес.',
      confirmFinishAll: 'Тестті аяқтайсыз ба?\nАяқтағаннан кейін жауаптарды өзгерту мүмкін емес.',
      yesFinish: 'Иә, аяқтау', backToTest: 'Тестке оралу',
      doneTitle: 'Тест аяқталды', doneText: 'Жауаптарыңыз сақталды. 2-турдың басталуын күтіңіз.',
      timeOverTitle: 'Уақыт бітті', timeOverText: 'Тест жабылды. Үлгерген барлық жауаптарыңыз сақталды.',
      score: 'Нәтиже: {t} сұрақтың {c} дұрыс ({p}%)',
      shieldFs: 'Тест толық экран режимінде өтеді. Одан шығу бұзушылық ретінде тіркеледі.',
      shieldFsBtn: 'Тестке оралу (толық экран)',
      shieldBack: 'Сіз тест бетінен шықтыңыз (немесе Win / PrintScreen бастыңыз). Бұл бұзушылық ретінде тіркеледі.',
      shieldBtn: 'Тестке оралу',
      shieldBack2: 'Сіз тапсырма бетінен шықтыңыз (немесе Win / PrintScreen бастыңыз). Бұл бұзушылық ретінде тіркеледі.',
      shieldFs2: 'Тапсырма толық экран режимінде ашылған. Одан шығу бұзушылық ретінде тіркеледі.',
      shieldBtn2: 'Тапсырмаға оралу', shieldFsBtn2: 'Тапсырмаға оралу (толық экран)',
      leaveWarn: 'Сіз тест бетінен шықтыңыз. Бұл тіркеледі!', noCopy: 'Көшіруге тыйым салынған',
      confirmChange: 'Шығып, осы компьютерде басқа қатысушыны тіркейсіз бе?', yes: 'Иә', no: 'Болдырмау',
      errNet: 'Сервермен байланыс жоқ. Интернетті тексеріп, қайталап көріңіз.',
      errNoTest: 'Таңдалған сынып, пән және тіл бойынша тест табылмады. Ұйымдастырушыға хабарласыңыз.',
      errNotStarted: 'Тест әлі басталған жоқ.', errFinished: '1-тур уақыты аяқталып қалды.',
      errUnsaved: 'Жауаптарды жіберу мүмкін болмады. Бетті жаппаңыз — қайталап жатырмыз…',
      pending: '⚠ Жауаптар серверге әлі жеткен жоқ (байланыс жоқ). Бетті жаппаңыз және компьютерді өшірмеңіз — жіберу автоматты түрде қайталанады. Бақылаушыға хабарлаңыз.',
      pendingOk: 'Жауаптар жіберілді ✓', retrying: 'Сервермен байланыс жоқ — қайталап жатырмыз…',
      fillAll: 'Барлық өрістерді толтырыңыз', h: 'сағ', m: 'мин', s: 'с'
    }
  };

  // ---------------------------------------------------------------- состояние
  var S = load() || {};
  var config = null;
  var test = null;          // { questions: [...], byN: {} }
  var cur = 0;              // индекс в порядке показа
  var dirty = false, saving = false, saveTimer = null, tickTimer = null, finishing = false;

  function load() { try { return JSON.parse(localStorage.getItem(STORE_KEY)); } catch (e) { return null; } }
  function persist() { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { } }
  function lang() { return (S.profile && S.profile.lang) || 'rus'; }
  function t(key, vars) {
    var s = (T[lang()] || T.rus)[key];
    if (typeof s === 'string' && vars) s = s.replace(/\{(\w+)\}/g, function (_, k) { return vars[k] != null ? vars[k] : ''; });
    return s;
  }
  var $ = function (id) { return document.getElementById(id); };

  function show(name) {
    ['mobile', 'closed', 'register', 'lobby', 'test', 'done', 'tour2'].forEach(function (n) { $('scr-' + n).hidden = n !== name; });
    $('timerBox').hidden = name !== 'test';
    if (name !== 'test') $('shield').hidden = true;
    if (name !== 'test' && name !== 'tour2' && typeof exitFull === 'function') exitFull();
    if (name !== 'tour2') clearInterval(tour2.timer);
    document.body.classList.toggle('in-test', name === 'test');
    window.scrollTo(0, 0);
  }
  function loading(on) { $('loading').hidden = !on; }
  function toast(msg, ms) {
    var el = $('toast'); el.textContent = msg; el.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(function () { el.hidden = true; }, ms || 3000);
  }
  function confirmBox(text, yes, no) {
    return new Promise(function (resolve) {
      $('modalText').textContent = text; $('modalYes').textContent = yes; $('modalNo').textContent = no;
      $('modalNo').hidden = false; $('modal').querySelector('.modal-box').classList.remove('alert-box');
      $('modal').hidden = false;
      $('modalYes').onclick = function () { $('modal').hidden = true; resolve(true); };
      $('modalNo').onclick = function () { $('modal').hidden = true; resolve(false); };
    });
  }
  function alertBox(text) {
    $('modalText').textContent = text; $('modalYes').textContent = t('okBtn');
    $('modalNo').hidden = true; $('modal').querySelector('.modal-box').classList.add('alert-box');
    $('modal').hidden = false;
    $('modalYes').onclick = function () {
      $('modal').hidden = true; $('modalNo').hidden = false;
      $('modal').querySelector('.modal-box').classList.remove('alert-box');
    };
  }
  // звук: браузер разрешает его только после клика пользователя — готовим заранее
  var audioCtx = null;
  function unlockAudio() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
    } catch (e) { }
  }
  document.addEventListener('click', unlockAudio, true);
  document.addEventListener('keydown', unlockAudio, true);
  function beep() {
    unlockAudio(); if (!audioCtx) return;
    var t0 = audioCtx.currentTime;
    [0, 0.45, 0.9].forEach(function (d) {
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = 'sine'; o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, t0 + d);
      g.gain.exponentialRampToValueAtTime(0.5, t0 + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.35);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t0 + d); o.stop(t0 + d + 0.4);
    });
  }
  function warnTime(key, ms) { // ms — сколько осталось
    beep();
    alertBox(t('warnTitle') + '\n' + t(key, { m: Math.max(1, Math.ceil(ms / 60000)) }));
  }
  var WARN_MS = 10 * 60000;

  // «60 минут / 1 час», «90 минут»
  function t2dur(ms) {
    var m = Math.round(ms / 60000), h = m / 60, kz = lang() === 'kaz';
    if (m <= 0) return '';
    if (m % 60) return m + ' минут';
    return m + ' минут / ' + h + (kz ? ' сағат' : h === 1 ? ' час' : h < 5 ? ' часа' : ' часов');
  }
  // после регистрации инструкция — на языке, который ученик выбрал
  function rulesOne(key, fill) {
    return t(key).map(function (r) { return '<li>' + esc(fill(r)) + '</li>'; }).join('');
  }

  function applyTexts() {
    document.querySelectorAll('[data-t]').forEach(function (el) {
      var v = t(el.getAttribute('data-t')); if (typeof v === 'string') el.textContent = v;
    });
    $('brand').textContent = lang() === 'kaz' ? (CFG.TITLE_KZ || CFG.TITLE_RU) : CFG.TITLE_RU;
    document.documentElement.lang = lang() === 'kaz' ? 'kk' : 'ru';
  }
  function hhmm(ms) {
    var d = new Date(ms);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function dur(ms) {
    ms = Math.max(0, ms); var s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
    if (h) return h + ' ' + t('h') + ' ' + m + ' ' + t('m');
    if (m) return m + ' ' + t('m') + ' ' + (s % 60) + ' ' + t('s');
    return (s % 60) + ' ' + t('s');
  }
  function clock(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }
  function clockLong(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600);
    return (h ? h + ':' + String(Math.floor(s % 3600 / 60)).padStart(2, '0') : String(Math.floor(s / 60)).padStart(2, '0')) +
      ':' + String(s % 60).padStart(2, '0');
  }
  function rnd(n) {
    var a = new Uint32Array(1); (window.crypto || window.msCrypto).getRandomValues(a); return a[0] % n;
  }
  function shuffle(arr) {
    arr = arr.slice();
    for (var i = arr.length - 1; i > 0; i--) { var j = rnd(i + 1); var x = arr[i]; arr[i] = arr[j]; arr[j] = x; }
    return arr;
  }

  // ---------------------------------------------------------------- старт
  async function init() {
    $('demoBadge').hidden = !API.isDemo && !PREVIEW;
    if (PREVIEW) setupPreviewForm();
    applyTexts();
    if (MOBILE && !PREVIEW) { loading(false); show('mobile'); return; }
    loading(true);
    // нет связи — не сдаёмся: повторяем, пока сервер не ответит
    for (var att = 0; !config; att++) {
      try { config = await API.call('config'); }
      catch (e) {
        if (att === 0) toast(T.kaz.retrying + ' / ' + T.rus.retrying, 6000);
        await new Promise(function (r) { setTimeout(r, Math.min(15000, 3000 + att * 2000)); });
      }
    }
    loading(false);
    if (S.attempt && S.attempt.pending) flushPending();
    if (PREVIEW) {
      if (!S.profile || !S.preview) { S = {}; show('register'); return; }
      config.windows = S.pwin;
    } else if (config.windows && config.windows.open && API.now() < config.windows.open) { closedScreen(); return; }
    fillDistricts();
    if (!S.profile) { show('register'); return; }
    if (S.attempt && !S.attempt.finished) { startTest(true); return; }
    lobby();
  }

  // ---------------------------------------------------------------- предпросмотр организатора
  function setupPreviewForm() {
    var f = $('regForm');
    $('demoBadge').textContent = 'ПРЕДПРОСМОТР';
    [f.fio, f.district, f.school].forEach(function (el) { el.closest('label').hidden = true; });
    f.fio.value = 'Предпросмотр'; f.district.value = '-'; f.school.value = '-';
    $('pwWrap').hidden = false;
    if (!PREVIEW_JURY) { // организатор — как раньше: только пароль, все предметы
      $('scr-register').querySelector('h1').innerHTML = 'Предпросмотр теста <span class="sub">Только для организатора · ответы никуда не записываются</span>';
      $('jfioWrap').hidden = true; $('btnPvLogin').hidden = true; $('pwLabel').textContent = 'Пароль организатора';
      return;
    }
    $('scr-register').querySelector('h1').innerHTML = 'Предпросмотр теста <span class="sub">Для жюри · только свой предмет · ответы никуда не записываются</span>';
    // пока не вошли — класс, предмет и язык выбрать нельзя
    if (!pvAuth) {
      [f.cls, f.subject, f.lang].forEach(function (el) { el.disabled = true; });
      f.querySelector('button[type=submit]').hidden = true;
    } else { f.jfio.value = pvAuth.fio; }
    if (!setupPreviewForm.done) { setupPreviewForm.done = true; previewAuthUi(); }
  }
  var pvAuth = null; // { fio, password, subjects, classes, lang }
  function previewAuthUi() {
    var f = $('regForm');
    async function login() {
      var fio = f.jfio.value.replace(/\s+/g, ' ').trim(), pw = f.pw.value.trim();
      if (!pw) { showRegError('Введите пароль'); return; }
      loading(true);
      var res;
      try { res = await API.call('preview', { fio: fio, password: pw, check: true }); }
      catch (e) { loading(false); showRegError(T.rus.errNet); return; }
      loading(false);
      if (!res.ok) { showRegError(fio ? 'Неверное ФИО или пароль жюри' : 'Неверный пароль организатора'); return; }
      showRegError('');
      pvAuth = { fio: fio, password: pw };
      // в списке предметов — только свой; класс и язык — любые
      [].forEach.call(f.subject.options, function (o) { if (o.value) o.hidden = o.disabled = res.subjects.indexOf(o.value) < 0; });
      [f.cls, f.subject, f.lang].forEach(function (el) {
        el.disabled = false;
        var ok = [].filter.call(el.options, function (o) { return o.value && !o.disabled; });
        if (!el.value || el.selectedOptions[0].disabled) el.value = ok.length === 1 ? ok[0].value : '';
      });
      $('pvWho').textContent = res.admin ? '✔ Организатор — доступны все предметы' :
        '✔ ' + res.fio + ' — доступно: ' + res.subjects.map(function (s) { return SUBJ[s]; }).join(', ');
      $('pvWho').hidden = false;
      f.jfio.disabled = f.pw.disabled = true; $('btnPvLogin').hidden = true;
      f.querySelector('button[type=submit]').hidden = false;
    }
    $('btnPvLogin').addEventListener('click', login);
    f.pw.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); login(); } });
    // подсказки ФИО жюри
    var inp = f.jfio, list = $('pvList'), items = [], active = -1, timer = null, seq = 0, all = null;
    API.call('juryFind', { all: true }).then(function (r) { if (r && r.ok) all = r.items; }).catch(function () { });
    function close() { list.hidden = true; active = -1; }
    function draw() {
      list.innerHTML = items.length ? items.map(function (j, i) {
        return '<li role="option" data-i="' + i + '"' + (i === active ? ' class="active"' : '') + '><div class="s-name">' + esc(j.fio) +
          '</div><div class="s-meta">' + esc(j.subjects) + '</div></li>';
      }).join('') : '<li class="s-none">Нет в списке жюри</li>';
      list.hidden = false;
    }
    function pick(i) { if (!items[i]) return; inp.value = items[i].fio; close(); f.pw.focus(); }
    inp.addEventListener('input', function () {
      clearTimeout(timer); var q = inp.value.trim();
      if (!q) { seq++; close(); return; }
      if (all) { items = localFind(all, q, 12); active = items.length ? 0 : -1; draw(); return; }
      timer = setTimeout(async function () {
        var my = ++seq, res;
        try { res = await API.call('juryFind', { q: q }); } catch (e) { return; }
        if (my !== seq || !res.ok) return;
        items = res.items || []; active = items.length ? 0 : -1; draw();
      }, 250);
    });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') e.preventDefault();
      if (list.hidden || !items.length) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; draw(); }
      else if (e.key === 'Enter') pick(active < 0 ? 0 : active);
      else if (e.key === 'Escape') close();
    });
    list.addEventListener('mousedown', function (e) {
      e.preventDefault(); var li = e.target.closest('li[data-i]'); if (li) pick(Number(li.getAttribute('data-i')));
    });
    inp.addEventListener('blur', function () { setTimeout(close, 150); });
  }
  async function previewLogin(p) {
    if (!PREVIEW_JURY) pvAuth = { fio: '', password: $('regForm').pw.value };
    if (!pvAuth) { showRegError('Сначала войдите'); return; }
    loading(true);
    var res;
    try { res = await API.call('preview', { fio: pvAuth.fio, password: pvAuth.password, profile: p }); }
    catch (e) { loading(false); showRegError(T.rus.errNet); return; }
    loading(false);
    if (!res.ok) {
      showRegError(res.error === 'password' ? (PREVIEW_JURY ? 'Неверное ФИО или пароль' : 'Неверный пароль организатора') : res.error === 'subject' ? 'Этот предмет / класс / язык вам недоступен' : T.rus.errNet);
      return;
    }
    if (res.noTest && !res.taskUrl) { showRegError(T.rus.errNoTest); return; }
    // своё «время туров», начиная с этой минуты (длительности — как в настройках)
    var real = config.windows, n = API.now(), m = (res.minutes || 30) * 60000;
    var t2len = real.t2end - real.t2start || 3600000, uplen = real.t2upload - real.t2end || 600000;
    S = { profile: p, preview: res, pwin: { date: 'предпросмотр', open: 0, t1start: n - 1000, t1end: n + m,
      t2start: n - 1000, t2end: n + t2len, t2upload: n + t2len + uplen } };
    persist();
    config.windows = S.pwin;
    applyTexts(); lobby();
  }

  // ---------------------------------------------------------------- сайт ещё закрыт
  var MONTHS_RU = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  var MONTHS_KZ = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];
  function closedScreen() {
    var w = config.windows, d = new Date(w.open);
    $('openDateRu').textContent = d.getDate() + ' ' + MONTHS_RU[d.getMonth()] + ' ' + d.getFullYear() + ' в ' + hhmm(w.open);
    $('openDateKz').textContent = d.getFullYear() + ' жылғы ' + d.getDate() + ' ' + MONTHS_KZ[d.getMonth()] + ', ' + hhmm(w.open) + '-де';
    $('openTours').innerHTML = '1 тур / 1-тур: ' + hhmm(w.t1start) + '–' + hhmm(w.t1end) +
      ' &nbsp;·&nbsp; 2 тур / 2-тур: ' + hhmm(w.t2start) + '–' + hhmm(w.t2end);
    show('closed');
    var pad = function (x) { return String(x).padStart(2, '0'); };
    var upd = function () {
      var left = Math.max(0, w.open - API.now()), s = Math.floor(left / 1000);
      $('cdD').textContent = Math.floor(s / 86400);
      $('cdH').textContent = pad(Math.floor(s % 86400 / 3600));
      $('cdM').textContent = pad(Math.floor(s % 3600 / 60));
      $('cdS').textContent = pad(s % 60);
      if (left <= 0) { clearInterval(tickTimer); setTimeout(function () { location.reload(); }, 1500 + Math.random() * 4000); }
    };
    upd(); clearInterval(tickTimer); tickTimer = setInterval(upd, 1000);
  }

  // ---------------------------------------------------------------- регистрация
  function fillDistricts() {
    var list = (config && config.districts) || [];
    $('districtList').innerHTML = list.map(function (d) { return '<option value="' + esc(d.district) + '">'; }).join('');
    var f = $('regForm');
    f.district.addEventListener('input', function () {
      var d = list.filter(function (x) { return x.district === f.district.value; })[0];
      $('schoolList').innerHTML = d ? d.schools.map(function (s) { return '<option value="' + esc(s) + '">'; }).join('') : '';
    });
  }
  // поиск по ФИО в списке участников → автозаполнение (поля можно исправить вручную)
  // поиск по началу слов ФИО в уже загруженном списке — мгновенно, без запроса к серверу
  function nameNorm(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/ё/g, 'е').replace(/[^0-9a-zа-яәғқңөұүһі ]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function localFind(list, q, max) {
    var words = nameNorm(q).split(' ').filter(Boolean);
    if (!words.length) return [];
    var out = [];
    for (var i = 0; i < list.length && out.length < max; i++) {
      var n = ' ' + (list[i]._n || (list[i]._n = nameNorm(list[i].fio)));
      if (words.every(function (w) { return n.indexOf(' ' + w) >= 0; })) out.push(list[i]);
    }
    return out;
  }
  (function fioSearch() {
    var f = $('regForm'), inp = f.fio, list = $('fioList'), hint = $('fioHint');
    var items = [], active = -1, timer = null, seq = 0, cache = {};
    function norm(s) { return String(s).toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim(); }
    function close() { list.hidden = true; inp.setAttribute('aria-expanded', 'false'); active = -1; }
    function render(q) {
      if (!items.length) {
        list.innerHTML = '<li class="s-none">Тізімде жоқ — өрістерді өзіңіз толтырыңыз<br>Нет в списке — заполните поля вручную</li>';
      } else {
        list.innerHTML = items.map(function (p, i) {
          var meta = [p.school, p.district, p.cls ? p.cls + ' кл.' : '', p.subject ? SUBJ[p.subject] : '',
            p.lang ? (p.lang === 'kaz' ? 'каз' : 'рус') : ''].filter(Boolean).join(' · ');
          return '<li role="option" data-i="' + i + '"' + (i === active ? ' class="active"' : '') + '>' +
            '<div class="s-name">' + esc(p.fio) + '</div><div class="s-meta">' + esc(meta) + '</div></li>';
        }).join('');
      }
      list.hidden = false; inp.setAttribute('aria-expanded', 'true');
    }
    function setField(el, v) {
      el.value = v || ''; el.classList.toggle('autofilled', !!v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
    function pick(i) {
      var p = items[i]; if (!p) return;
      inp.value = p.fio;
      setField(f.district, p.district); setField(f.school, p.school); setField(f.cls, p.cls);
      setField(f.subject, p.subject); setField(f.lang, p.lang);
      close();
      hint.textContent = 'Деректер тізімнен толтырылды. Тексеріңіз; қате болса — түзетіңіз. / ' +
        'Данные заполнены из списка. Проверьте; если что-то неверно — исправьте.';
      hint.hidden = false;
      var next = [f.cls, f.subject, f.lang].filter(function (el) { return !el.value; })[0];
      if (next) next.focus();
    }
    async function search(q) {
      var my = ++seq, key = norm(q);
      if (config && config.people) { // список уже загружен — ищем сразу
        items = localFind(config.people, q, 15); active = items.length ? 0 : -1;
        render(q); return;
      }
      var res = cache[key];
      if (!res) {
        try { res = await API.call('find', { q: q }, { tries: 2 }); } catch (e) { return; }
        if (!res || !res.ok) return;
        cache[key] = res;
      }
      if (my !== seq || norm(inp.value) !== key) return;
      items = res.items || []; active = items.length ? 0 : -1;
      render(q);
    }
    inp.addEventListener('input', function () {
      hint.hidden = true;
      clearTimeout(timer);
      var q = inp.value;
      if (norm(q).replace(/ /g, '').length < 1) { seq++; close(); return; }
      if (config && config.people) search(q); else timer = setTimeout(function () { search(q); }, 300);
    });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (list.hidden || !items.length)) {
        // Enter в поле ФИО не отправляет форму — сначала показываем список
        e.preventDefault(); clearTimeout(timer);
        if (norm(inp.value).replace(/ /g, '').length >= 1) search(inp.value);
        return;
      }
      if (list.hidden || !items.length) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        render(inp.value);
      } else if (e.key === 'Enter') { e.preventDefault(); pick(active < 0 ? 0 : active); }
      else if (e.key === 'Escape') close();
    });
    list.addEventListener('mousedown', function (e) {
      e.preventDefault(); // не терять фокус до выбора
      var li = e.target.closest('li[data-i]'); if (li) pick(Number(li.getAttribute('data-i')));
    });
    inp.addEventListener('blur', function () { setTimeout(close, 150); });
    ['district', 'school', 'cls', 'subject', 'lang'].forEach(function (n) {
      f[n].addEventListener('change', function () { f[n].classList.remove('autofilled'); });
      f[n].addEventListener('keydown', function () { f[n].classList.remove('autofilled'); });
    });
  })();

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function showRegError(msg) { var e = $('regError'); e.textContent = msg; e.hidden = !msg; }

  $('regForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var f = ev.target;
    var p = {
      fio: f.fio.value.replace(/\s+/g, ' ').trim(), district: f.district.value.trim(), school: f.school.value.trim(),
      cls: f.cls.value, subject: f.subject.value, lang: f.lang.value
    };
    if (!p.fio || !p.district || !p.school || !p.cls || !p.subject || !p.lang) {
      showRegError(T.kaz.fillAll + ' / ' + T.rus.fillAll); return;
    }
    var avail = (config && config.available) || [];
    if (avail.length && !avail.some(function (a) { return a.cls === p.cls && a.subject === p.subject && a.lang === p.lang; })) {
      showRegError(T[p.lang].errNoTest); return;
    }
    showRegError('');
    if (PREVIEW) { previewLogin(p); return; }
    S = { profile: p }; persist();
    applyTexts();
    lobby();
  });

  // ---------------------------------------------------------------- главная
  function lobby() {
    applyTexts();
    var p = S.profile, w = config.windows;
    $('pName').textContent = p.fio;
    $('pMeta').textContent = p.cls + (lang() === 'kaz' ? ' сынып' : ' класс') + ' · ' + SUBJ[p.subject] + ' · ' +
      (p.lang === 'kaz' ? 'қазақ тілі' : 'русский язык') + ' · ' + p.school + ', ' + p.district;
    $('t1time').textContent = hhmm(w.t1start) + '–' + hhmm(w.t1end);
    $('t2time').textContent = hhmm(w.t2start) + '–' + hhmm(w.t2end);
    $('t1rules').innerHTML = rulesOne('rules1', function (r) {
      return r.replace('{n}', 20).replace('{a}', hhmm(w.t1start)).replace('{b}', hhmm(w.t1end)).replace('{m}', config.minutes || 30);
    });
    $('t2rules').innerHTML = rulesOne('rules2', function (r) {
      return r.replace('{a}', hhmm(w.t2start)).replace('{b}', hhmm(w.t2end)).replace('{c}', hhmm(w.t2upload)).replace('{d}', t2dur(w.t2end - w.t2start));
    });
    show('lobby');
    lobbyTick();
    clearInterval(tickTimer); tickTimer = setInterval(lobbyTick, 1000);
  }

  function lobbyTick() {
    if ($('scr-lobby').hidden) return;
    var w = config.windows, n = API.now(), a = S.attempt;
    var b1 = $('btnStart'), s1 = $('t1status');
    s1.className = 'hint';
    if (a && a.finished) { b1.disabled = true; b1.textContent = t('start'); s1.textContent = t('t1done'); s1.className = 'hint ok'; }
    else if (n < w.t1start) { b1.disabled = true; b1.textContent = t('start'); s1.textContent = t('startsIn', { t: hhmm(w.t1start), d: dur(w.t1start - n) }); }
    else if (n < w.t1end || (a && n < a.deadline)) { b1.disabled = false; b1.textContent = a ? t('resume') : t('start'); s1.textContent = t('openNow', { t: hhmm(a ? a.deadline : w.t1end) }); }
    else { b1.disabled = true; b1.textContent = t('start'); s1.textContent = t('t1closed'); }

    var b2 = $('btnTour2'), s2 = $('t2status');
    // 2 тур доступен только после завершения 1 тура (сдал тест, вышло его время или 1 тур закончился у всех)
    var done1 = PREVIEW || (a && a.finished) || (a && a.deadline && n > a.deadline + 60000) || n > w.t1end + 60000;
    s2.className = 'hint';
    if (!done1 && n <= w.t2upload) { b2.disabled = true; s2.textContent = t('t2lockedS'); }
    else if (n < w.t2start) { b2.disabled = false; s2.className = 'hint ok'; s2.textContent = t('t2ready') + ' · ' + t('opensIn', { t: hhmm(w.t2start), d: dur(w.t2start - n) }); }
    else if (n <= w.t2end) { b2.disabled = false; s2.textContent = t('t2openNow', { t: hhmm(w.t2end), u: hhmm(w.t2upload) }); }
    else if (n <= w.t2upload) { b2.disabled = false; s2.textContent = t('t2uploadOnly', { t: hhmm(w.t2upload) }); }
    else { b2.disabled = true; s2.textContent = t('t2closedS'); }
  }

  $('btnChange').addEventListener('click', async function () {
    if (!PREVIEW && S.attempt && !S.attempt.finished && API.now() < (S.attempt.deadline || 0)) {
      // во время теста менять участника нельзя
      toast(t('openNow', { t: hhmm(S.attempt.deadline) })); return;
    }
    if (await confirmBox(t('confirmChange'), t('yes'), t('no'))) {
      S = {}; persist(); clearInterval(tickTimer);
      $('regForm').reset(); if (PREVIEW) setupPreviewForm(); applyTexts(); show('register');
    }
  });
  $('btnStart').addEventListener('click', function () { enterFull(); startTest(false); });
  $('btnTour2').addEventListener('click', function () { enterFull(); tour2(); });
  $('btnDoneBack').addEventListener('click', lobby);
  $('btnT2Back').addEventListener('click', function () { clearInterval(tour2.timer); lobby(); });
  $('btnT2Finish').addEventListener('click', async function () {
    if (!(await confirmBox(t('confirmT2'), t('yesT2'), t('no')))) return;
    S.t2done = true; persist();
    closeTask();
    t2send(true);
    exitFull(); $('shield').hidden = true;
    tour2Refresh();
  });

  // ---------------------------------------------------------------- 1 тур
  async function startTest(resume) {
    clearInterval(tickTimer);
    loading(true);
    var res;
    try {
      res = PREVIEW ? previewStart() : await API.call('start', { profile: S.profile, id: S.attempt && S.attempt.id }, { tries: 6 });
    } catch (e) {
      // в 10:00 сервер может быть перегружен — повторяем сами ещё несколько раз
      startTest.fails = (startTest.fails || 0) + 1;
      if (startTest.fails <= 5) {
        toast(t('retrying'), 4000);
        setTimeout(function () { startTest(resume); }, 3000 + Math.random() * 4000);
        return;
      }
      startTest.fails = 0;
      loading(false); toast(t('errNet'), 5000); lobby(); return;
    }
    startTest.fails = 0;
    loading(false);
    if (!res.ok) {
      var msg = { not_started: 'errNotStarted', finished: 'errFinished', no_test: 'errNoTest' }[res.error] || 'errNet';
      if (res.windows) config.windows = res.windows;
      toast(t(msg), 5000); lobby(); return;
    }
    var a = S.attempt && S.attempt.id === res.id ? S.attempt : { id: res.id, answers: {}, leaves: 0 };
    a.deadline = res.deadline;
    if (res.finished) { a.finished = true; S.attempt = a; persist(); doneScreen(true); return; }
    test = { questions: res.questions, byN: {} };
    res.questions.forEach(function (q) { test.byN[q.n] = q; });
    // свой порядок вопросов и вариантов для каждого участника (сохраняется при обновлении страницы)
    if (!a.order || a.order.length !== res.questions.length || !a.order.every(function (n) { return test.byN[n]; })) {
      a.order = shuffle(res.questions.map(function (q) { return q.n; }));
      a.opt = {};
      res.questions.forEach(function (q) {
        var idx = q.options.map(function (_, i) { return i; });
        a.opt[q.n] = q.fixedOrder ? idx : shuffle(idx);
      });
    }
    // ответы с сервера (например, если ученик пересел за другой компьютер)
    Object.keys(res.answers || {}).forEach(function (k) { if (a.answers[k] == null) a.answers[k] = res.answers[k]; });
    a.cur = a.cur || 0;
    S.attempt = a; persist();
    cur = Math.min(a.cur, a.order.length - 1);
    show('test');
    // водяной знак с ФИО — виден на любом фото/скриншоте экрана
    fillWatermark('watermark');
    if (FS_OK && !isFull()) setTimeout(function () { if (!isFull()) shieldOn(false); }, 600);
    buildNav();
    renderQ();
    tick();
    clearInterval(tickTimer); tickTimer = setInterval(tick, 500);
    clearInterval(saveTimer); saveTimer = setInterval(function () { if (dirty) save(false); }, 20000);
    // сразу отправляем ответы — в т.ч. те, что не успели уйти до обновления страницы
    dirty = true; save(false);
  }

  function buildNav() {
    var nav = $('qnav'); nav.innerHTML = '';
    S.attempt.order.forEach(function (n, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = i + 1;
      b.addEventListener('click', function () { go(i); });
      nav.appendChild(b);
    });
    var lg = document.createElement('div'); lg.className = 'legend'; lg.textContent = t('answered');
    nav.appendChild(lg);
    updateNav();
  }
  function updateNav() {
    var a = S.attempt;
    Array.prototype.forEach.call($('qnav').querySelectorAll('button'), function (b, i) {
      b.classList.toggle('answered', a.answers[a.order[i]] != null);
      b.classList.toggle('current', i === cur);
      if (PREVIEW) { // предпросмотр: сразу видно, верно ли отвечено
        var q = test.byN[a.order[i]], v = a.answers[a.order[i]], on = showKey() && q && q.answer != null && v != null;
        b.classList.toggle('k-ok', on && v === q.answer);
        b.classList.toggle('k-bad', on && v !== q.answer);
      }
    });
  }
  function go(i) {
    cur = Math.max(0, Math.min(S.attempt.order.length - 1, i));
    S.attempt.cur = cur; persist();
    renderQ();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function renderQ() {
    var a = S.attempt, n = a.order[cur], q = test.byN[n];
    $('qNum').textContent = t('q', { n: cur + 1, t: a.order.length });
    $('qStem').innerHTML = q.stem;
    var box = $('qOptions'); box.innerHTML = '';
    a.opt[n].forEach(function (orig, pos) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'opt' + (a.answers[n] === orig ? ' selected' : '');
      if (PREVIEW && showKey() && q.answer != null) { // предпросмотр: правильный — зелёный, неверно выбранный — красный
        if (orig === q.answer) b.className += ' key';
        else if (a.answers[n] === orig) b.className += ' wrong';
      }
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', a.answers[n] === orig);
      // если варианты нарисованы на картинке — показываем исходные буквы
      b.innerHTML = '<span class="letter">' + LETTERS[pos] + '</span><span class="otext">' + (q.fixedOrder ? '' : q.options[orig]) + '</span>';
      b.addEventListener('click', function () { choose(n, orig); });
      box.appendChild(b);
    });
    if (PREVIEW) keyBar(q, n);
    $('btnPrev').disabled = cur === 0;
    var last = cur === a.order.length - 1;
    $('btnNext').hidden = last; $('btnFinish').hidden = !last;
    updateNav();
  }
  // ---- предпросмотр: ключи ответов (только для организатора и жюри — в тесте ученика ключей нет)
  function showKey() { return S.showKey !== false; }
  function keyBar(q, n) {
    var bar = $('keyBar');
    if (!bar) {
      bar = document.createElement('div'); bar.id = 'keyBar'; bar.className = 'key-bar';
      $('qOptions').parentNode.insertBefore(bar, $('qOptions').nextSibling);
    }
    if (q.answer == null) { bar.innerHTML = '<span>Ключ для этого вопроса не задан</span>'; return; }
    var a = S.attempt, pos = a.opt[n].indexOf(q.answer), v = a.answers[n];
    var verdict = v == null ? '' : v === q.answer ? ' <b class="k-ok-t">✓ Ответ верный</b>' : ' <b class="k-bad-t">✗ Ответ неверный</b>';
    bar.innerHTML = '<label><input type="checkbox" id="keyToggle"' + (showKey() ? ' checked' : '') + '> Показывать правильные ответы</label>' +
      (showKey() ? '<span>Правильный ответ: <b>' + LETTERS[pos] + '</b>' + verdict + '</span>' : '');
    $('keyToggle').addEventListener('change', function () { S.showKey = this.checked; persist(); renderQ(); });
  }
  function choose(n, orig) {
    var a = S.attempt;
    a.answers[n] = orig; persist();
    renderQ();
    dirty = true;
    setSaveState('saving');
    clearTimeout(choose._t); choose._t = setTimeout(function () { save(false); }, 1500);
  }
  $('btnPrev').addEventListener('click', function () { go(cur - 1); });
  $('btnNext').addEventListener('click', function () { go(cur + 1); });
  $('btnFinish').addEventListener('click', async function () {
    var a = S.attempt, empty = a.order.filter(function (n) { return a.answers[n] == null; }).length;
    var ok = await confirmBox(empty ? t('confirmFinish', { n: empty }) : t('confirmFinishAll'), t('yesFinish'), t('backToTest'));
    if (ok) finish(false);
  });

  function setSaveState(s) {
    var el = $('saveState');
    el.className = 'save-state' + (s === 'saved' ? ' ok' : s === 'err' ? ' err' : '');
    el.textContent = s === 'saving' ? t('saving') : s === 'saved' ? t('saved') : s === 'err' ? t('saveErr') : '';
  }

  function previewStart() {
    var pv = S.preview, a = S.attempt;
    if (!pv.questions) return { ok: false, error: 'no_test' };
    return { ok: true, id: 'preview', deadline: a && a.deadline || API.now() + (pv.minutes || 30) * 60000,
      finished: !!(a && a.finished), answers: {}, questions: pv.questions };
  }
  async function save(final) {
    var a = S.attempt;
    if (!a || (saving && !final)) return null;
    if (PREVIEW) { // ничего не отправляем; в конце считаем результат по ключам
      dirty = false; setSaveState('saved');
      if (!final) return { ok: true };
      var qs = S.preview.questions, c = 0;
      qs.forEach(function (q) { if (a.answers[q.n] === q.answer) c++; });
      return { ok: true, finished: true, score: { correct: c, total: qs.length, percent: Math.round(c / qs.length * 1000) / 10 } };
    }
    saving = true; dirty = false;
    setSaveState('saving');
    try {
      var res = await API.call('save', { id: a.id, answers: a.answers, final: !!final, leaves: a.leaves || 0, order: a.order.join(',') }, { tries: final ? 6 : 3 });
      saving = false;
      if (res.ok) { setSaveState('saved'); return res; }
      if (res.error === 'time_over') { finish(true); return res; }
      dirty = true; setSaveState('err'); return res;
    } catch (e) {
      saving = false; dirty = true; setSaveState('err'); return null;
    }
  }

  async function finish(timeOver) {
    if (finishing) return; finishing = true;
    clearInterval(tickTimer); clearInterval(saveTimer);
    loading(true);
    var res = null;
    for (var i = 0; i < 2 && !(res && res.ok); i++) {
      res = await save(true);
      if (!(res && res.ok) && i === 0) { toast(t('errUnsaved'), 4000); await new Promise(function (r) { setTimeout(r, 3000); }); }
    }
    loading(false);
    finishing = false;
    // ответы уже заблокированы; если не дошли — хранятся в браузере и отправляются в фоне
    S.attempt.finished = true; S.attempt.score = res && res.score;
    S.attempt.pending = !(res && res.ok);
    persist();
    doneScreen(timeOver);
    if (S.attempt.pending) flushPending();
  }

  // повторная отправка итоговых ответов, пока сервер их не примет
  function flushPending() {
    clearTimeout(flushPending.t);
    var a = S.attempt;
    if (!a || !a.pending || PREVIEW) { $('donePending').hidden = true; return; }
    $('donePending').textContent = t('pending'); $('donePending').hidden = false;
    API.call('save', { id: a.id, answers: a.answers, final: true, leaves: a.leaves || 0, order: (a.order || []).join(',') }, { tries: 2 })
      .then(function (res) {
        if (res && (res.ok || res.error === 'not_found')) {
          a.pending = false; if (res.score) a.score = res.score; persist();
          $('donePending').hidden = true; toast(t('pendingOk'), 4000);
        } else flushPending.t = setTimeout(flushPending, 10000);
      })
      .catch(function () { flushPending.t = setTimeout(flushPending, 10000); });
  }

  function doneScreen(timeOver) {
    clearInterval(tickTimer); clearInterval(saveTimer);
    applyTexts();
    $('doneTitle').textContent = timeOver ? t('timeOverTitle') : t('doneTitle');
    $('doneText').textContent = timeOver ? t('timeOverText') : t('doneText');
    var sc = S.attempt && S.attempt.score;
    $('doneScore').hidden = !sc;
    if (sc) $('doneScore').textContent = t('score', { c: sc.correct, t: sc.total, p: sc.percent });
    $('donePending').textContent = t('pending');
    $('donePending').hidden = !(S.attempt && S.attempt.pending);
    show('done');
  }

  function tick() {
    var a = S.attempt; if (!a || a.finished) return;
    var left = a.deadline - API.now();
    $('timerLabel').textContent = t('left');
    $('timer').textContent = clock(left);
    $('timerBox').className = 'timer' + (left < 60000 ? ' crit' : left <= WARN_MS ? ' warn' : '');
    if (left <= 0) { finish(true); return; }
    if (!a.warned && left <= WARN_MS) { a.warned = true; persist(); warnTime('warn', left); }
  }

  // ---------------------------------------------------------------- защита от копирования
  function inTest() { return !$('scr-test').hidden; }
  function inTask() { return !$('scr-tour2').hidden && !$('t2open').hidden; }
  function inGuard() { return inTest() || inTask(); }
  function fillWatermark(id) {
    var wm = esc(S.profile.fio + ' · ' + S.profile.school);
    $(id).innerHTML = new Array(40).join('<span>' + wm + '</span>');
  }
  ['copy', 'cut', 'paste', 'contextmenu', 'selectstart', 'dragstart'].forEach(function (ev) {
    document.addEventListener(ev, function (e) {
      if (!inGuard()) return;
      e.preventDefault();
      if (ev === 'copy' || ev === 'cut' || ev === 'contextmenu') toast(t('noCopy'), 1500);
    });
  });
  document.addEventListener('keydown', function (e) {
    if (!inGuard()) return;
    var k = (e.key || '').toLowerCase();
    if ((e.ctrlKey || e.metaKey) && ['c', 'x', 'a', 'p', 's', 'u', 'v'].indexOf(k) >= 0 ||
        k === 'f12' || k === 'printscreen' || ((e.ctrlKey || e.metaKey) && e.shiftKey && ['i', 'j', 'c'].indexOf(k) >= 0)) {
      e.preventDefault(); toast(t('noCopy'), 1500);
      if (k === 'printscreen' && navigator.clipboard) { try { navigator.clipboard.writeText(''); } catch (x) { } }
    }
  });
  document.addEventListener('keyup', function (e) {
    if (!inGuard()) return;
    var k = (e.key || '').toLowerCase();
    if (k === 'printscreen') {
      if (navigator.clipboard) { try { navigator.clipboard.writeText(''); } catch (x) { } }
      shieldOn(true);
    }
  });

  // ---------------------------------------------------------------- полный экран и защита от скриншотов
  var FS_OK = document.fullscreenEnabled !== false &&
    !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
  function isFull() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  function enterFull() {
    if (!FS_OK || isFull()) return;
    var el = document.documentElement;
    // если браузер не даёт полный экран — не блокируем ученика, тест идёт в обычном окне
    var fail = function () { FS_OK = false; if (inGuard() && !$('shield').hidden && document.hasFocus()) $('shield').hidden = true; };
    try {
      var p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen();
      if (p && p.catch) p.catch(fail);
    } catch (e) { fail(); }
  }
  function exitFull() {
    if (!isFull()) return;
    try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) { }
  }
  function countLeave() {
    var n = Date.now();
    if (inTask()) { // 2 тур: свой счётчик, отправляем на сервер
      if (countLeave.last && n - countLeave.last < 1500) return;
      countLeave.last = n;
      S.t2leaves = (S.t2leaves || 0) + 1; persist(); t2send(false);
      return;
    }
    if (!S.attempt || S.attempt.finished) return;
    if (countLeave.last && n - countLeave.last < 1500) return; // одно нарушение — один раз
    countLeave.last = n;
    S.attempt.leaves = (S.attempt.leaves || 0) + 1; persist(); dirty = true;
  }
  // уходы во 2 туре и «Завершить работу» — на сервер (лист «Результаты_1_тур»)
  function t2send(finish) {
    if (PREVIEW) return;
    clearTimeout(t2send.timer);
    var go = function () {
      API.call('t2save', { profile: S.profile, leaves: S.t2leaves || 0, finish: !!(finish || S.t2done) }, { tries: 3 }).catch(function () { });
    };
    if (finish) go(); else t2send.timer = setTimeout(go, 2000);
  }
  // экран-заглушка: закрывает вопросы, когда ученик уходит со страницы, нажимает Win / PrintScreen
  // или выходит из полноэкранного режима — так на скриншоте вопросов не будет
  function shieldOn(leave) {
    if (!inGuard()) return;
    if (leave) countLeave();
    var needFs = FS_OK && !isFull();
    var sfx = inTask() ? '2' : '';
    $('shieldText').textContent = t((needFs ? 'shieldFs' : 'shieldBack') + sfx);
    $('btnShield').textContent = t((needFs ? 'shieldFsBtn' : 'shieldBtn') + sfx);
    $('shield').hidden = false;
  }
  function shieldOff() {
    if (FS_OK && !isFull()) { shieldOn(false); return; }
    $('shield').hidden = true;
    if (inTest()) tick();
  }
  $('btnShield').addEventListener('click', function () {
    enterFull();
    setTimeout(function () {
      if (FS_OK && !isFull()) FS_OK = false; // браузер не поддерживает полный экран — не блокируем
      shieldOff();
    }, 1000);
  });
  window.addEventListener('blur', function () {
    if (inTest()) { shieldOn(true); return; }
    // во 2 туре клик по документу задания (iframe) — тоже «blur», это не уход со страницы
    if (inTask()) setTimeout(function () { if (document.activeElement !== $('taskFrame') && !document.hasFocus()) shieldOn(true); }, 0);
  });
  window.addEventListener('focus', function () { if (inGuard() && !$('shield').hidden) toast(t('leaveWarn'), 4000); });
  document.addEventListener('visibilitychange', function () {
    if (inTask()) { if (document.hidden) shieldOn(true); return; }
    if (!inTest() || !S.attempt) return;
    if (document.hidden) shieldOn(true); else tick();
  });
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(function (ev) {
    document.addEventListener(ev, function () {
      if (!inGuard()) return;
      if (!isFull()) shieldOn(true); else if (document.hasFocus()) $('shield').hidden = true;
    });
  });
  // клавиша Windows (Win+Shift+S — «Ножницы»): сразу прячем вопросы
  document.addEventListener('keydown', function (e) {
    if (inGuard() && (e.key === 'Meta' || e.key === 'OS' || e.metaKey)) shieldOn(true);
  }, true);
  window.addEventListener('beforeunload', function (e) {
    if (inTest() && dirty) { e.preventDefault(); e.returnValue = ''; }
  });
  window.addEventListener('online', function () {
    if (inTest() && dirty) save(false);
    if (S.attempt && S.attempt.pending) flushPending();
  });
  window.addEventListener('beforeunload', function (e) {
    if (S.attempt && S.attempt.pending) { e.preventDefault(); e.returnValue = ''; }
  });

  // ---------------------------------------------------------------- 2 тур
  async function tour2() {
    clearInterval(tickTimer);
    applyTexts();
    show('tour2');
    $('uploadRules').innerHTML = rulesOne('uploadRules', function (r) { return r.replace('{mb}', CFG.MAX_PDF_MB || 20); });
    await tour2Refresh();
  }
  function previewTour2() {
    var w = config.windows, n = API.now(), pv = S.preview;
    var st = n <= w.t2end ? 'open' : n <= w.t2upload ? 'upload' : 'closed';
    return { ok: true, windows: w, state: st, uploads: [], taskUrl: pv.taskUrl, taskName: pv.taskName, taskMissing: !pv.taskUrl };
  }
  async function tour2Refresh() {
    loading(true);
    var res;
    try { res = PREVIEW ? previewTour2() : await API.call('tour2', { profile: S.profile }); }
    catch (e) { loading(false); toast(t('errNet'), 5000); return; }
    loading(false);
    if (!res.ok) { toast(t('errNet'), 5000); return; }
    config.windows = res.windows || config.windows;
    var w = config.windows;
    // если часы сервера чуть отстали — всё равно закрываем задание по нашему таймеру
    if (res.state === 'open' && API.now() > w.t2end) res.state = 'upload';
    // ученик нажал «Завершить работу» — задание больше не показываем
    if (S.t2done && (res.state === 'open' || res.state === 'upload')) res.state = 'done';
    if (res.state === 'done') S.t2done = true;
    $('btnT2Finish').hidden = res.state !== 'open';
    $('btnT2Back').hidden = res.state === 'open';
    $('t2locked').hidden = res.state !== 'tour1';
    $('t2wait').hidden = res.state !== 'wait';
    $('t2open').hidden = res.state !== 'open';
    $('t2ended').hidden = res.state !== 'upload' && res.state !== 'done';
    $('t2ended').textContent = t(res.state === 'done' ? 't2doneMsg' : 't2ended', { t: hhmm(w.t2upload) });
    $('t2closed').hidden = res.state !== 'closed';
    $('uploadCard').hidden = res.state !== 'open' && res.state !== 'upload' && res.state !== 'done';
    $('upDeadline').textContent = t('upUntil', { t: hhmm(w.t2upload) });
    if (res.state !== 'open') closeTask();
    clearInterval(tour2.timer);
    $('timerBox').hidden = true;
    if (res.state === 'wait') {
      var upd = function () {
        var left = w.t2start - API.now();
        $('t2countdown').textContent = t('waitT2', { t: hhmm(w.t2start), d: dur(left) });
        if (left <= 0) { clearInterval(tour2.timer); tour2Refresh(); }
      };
      upd(); tour2.timer = setInterval(upd, 1000);
    }
    if (res.state === 'open') {
      $('taskMissing').hidden = !res.taskMissing;
      $('taskFrame').hidden = !!res.taskMissing;
      if (res.taskUrl && $('taskFrame').getAttribute('src') !== res.taskUrl) $('taskFrame').src = res.taskUrl;
      $('taskName').textContent = res.taskName || '';
      // как в 1 туре: полный экран, водяной знак, уходы фиксируются
      fillWatermark('watermark2');
      if (FS_OK && !isFull()) setTimeout(function () { if (inTask() && !isFull()) shieldOn(false); }, 600);
    }
    if (res.state === 'open' || res.state === 'upload' || res.state === 'done') {
      if (res.state === 'done') res.state = 'upload';
      // в конце тура закрыть задание, в конце приёма — закрыть загрузку
      var stage = res.state;
      var t2tick = function () {
        var n = API.now();
        // таймер вверху: до конца 2 тура, потом — до конца приёма PDF
        var end = stage === 'open' ? w.t2end : w.t2upload, left = end - n;
        $('timerLabel').textContent = stage === 'open' ? t('t2left') : t('upLeft');
        $('timer').textContent = clockLong(left);
        $('timerBox').className = 'timer' + (left < 60000 ? ' crit' : left <= WARN_MS ? ' warn' : '');
        $('timerBox').hidden = false;
        var wk = 'w2|' + w.t2end;
        if (stage === 'open' && left > 0 && left <= WARN_MS && S.t2warned !== wk) { S.t2warned = wk; persist(); warnTime('warnT2', left); }
        if (stage === 'open' && n > w.t2end) {
          // закрываем задание сразу, даже если нет интернета
          clearInterval(tour2.timer);
          $('t2open').hidden = true; $('taskFrame').src = 'about:blank';
          $('t2ended').textContent = t('t2ended', { t: hhmm(w.t2upload) }); $('t2ended').hidden = false;
          tour2Refresh();
        } else if (n > w.t2upload + 30000) { clearInterval(tour2.timer); tour2Refresh(); }
      };
      t2tick(); tour2.timer = setInterval(t2tick, 1000);
    }
    showUploads(res.uploads);
  }
  function closeTask() {
    // задание убираем со страницы полностью
    $('t2open').hidden = true;
    $('taskFrame').removeAttribute('src'); $('taskFrame').src = 'about:blank';
    $('taskName').textContent = '';
    $('btnT2Finish').hidden = true; $('btnT2Back').hidden = false;
  }
  function showUploads(list) {
    list = list || [];
    $('upList').innerHTML = list.length ? '<li style="list-style:none;margin-left:-20px;color:inherit">' + esc(t('myFiles')) + '</li>' +
      list.map(function (u) { return '<li>' + hhmm(u.time) + ' — ' + esc(u.name) + '</li>'; }).join('') : '';
  }
  $('pdfInput').addEventListener('change', function () {
    var f = this.files[0], msg = $('upMsg');
    msg.className = ''; msg.textContent = '';
    $('btnUpload').disabled = true; $('pdfName').textContent = f ? f.name + ' (' + (f.size / 1048576).toFixed(1) + ' МБ)' : '';
    if (!f) return;
    if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') { msg.className = 'error'; msg.textContent = t('notPdf'); return; }
    if (f.size > (CFG.MAX_PDF_MB || 20) * 1048576) { msg.className = 'error'; msg.textContent = t('tooBig', { mb: CFG.MAX_PDF_MB || 20 }); return; }
    $('btnUpload').disabled = false;
  });
  $('btnUpload').addEventListener('click', async function () {
    var f = $('pdfInput').files[0]; if (!f) return;
    if (PREVIEW) { $('upMsg').className = 'hint ok'; $('upMsg').textContent = 'Предпросмотр: так ученик загружает PDF (файл не сохранён).'; return; }
    var msg = $('upMsg'), btn = this;
    btn.disabled = true; $('upProgress').hidden = false; msg.className = ''; msg.textContent = t('uploading');
    try {
      var b64 = await new Promise(function (resolve, reject) {
        var r = new FileReader();
        r.onload = function () { resolve(String(r.result).split(',')[1]); };
        r.onerror = reject; r.readAsDataURL(f);
      });
      var head = atob(b64.slice(0, 8)).slice(0, 5);
      if (head !== '%PDF-') throw { code: 'not_pdf' };
      var res = await API.call('upload', { profile: S.profile, id: S.attempt && S.attempt.id, filename: f.name, data: b64 }, { tries: 3 });
      if (!res.ok) throw { code: res.error };
      msg.className = 'hint ok'; msg.textContent = t('uploaded');
      $('pdfInput').value = ''; $('pdfName').textContent = '';
      showUploads(res.uploads);
    } catch (e) {
      msg.className = 'error';
      msg.textContent = e && e.code === 'not_pdf' ? t('notPdf') : e && e.code === 'too_big' ? t('tooBig', { mb: CFG.MAX_PDF_MB || 20 }) :
        e && e.code === 'closed' ? t('closed') : t('upErr');
      btn.disabled = false;
    } finally {
      $('upProgress').hidden = true;
    }
  });

  init();
})();
