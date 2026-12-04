#!/usr/bin/env python3
"""
Нагрузочный тест сервера олимпиады: N «виртуальных учеников» одновременно проходят 1 тур
(открыть сайт → начать тест → отвечать с автосохранением → завершить) и открывают 2 тур.

Безопасно для настоящих данных: сервер пишет только в отдельный лист «Нагрузочный_тест»,
доступ к заданиям 2 тура НЕ открывается. Работает, только если в Google Таблице на листе
«Настройки» параметр «Нагрузочный_тест» = да. После проверки поставьте «нет».

Запуск (нужен только Python 3, без дополнительных библиотек):
    python tools/load_test.py                    # 150 учеников, старт в течение 10 секунд
    python tools/load_test.py -n 100 --ramp 0    # 100 учеников, все в одну секунду
    python tools/load_test.py --clear            # удалить лист «Нагрузочный_тест»

Адрес сервера берётся из js/config.js (или --url).
"""
import argparse
import json
import os
import random
import re
import statistics
import sys
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))


def api_url_from_config():
    path = os.path.join(HERE, '..', 'js', 'config.js')
    try:
        m = re.search(r"API_URL:\s*'([^']+)'", open(path, encoding='utf-8').read())
        return m.group(1) if m else ''
    except OSError:
        return ''


class Stats:
    def __init__(self):
        self.lock = threading.Lock()
        self.calls = {}  # action -> list of dict(ms, ok, tries, err)

    def add(self, action, ms, ok, tries, err=''):
        with self.lock:
            self.calls.setdefault(action, []).append({'ms': ms, 'ok': ok, 'tries': tries, 'err': err})


def post(url, payload, timeout):
    data = json.dumps(payload).encode('utf-8')
    req = urllib.request.Request(url, data=data, headers={'Content-Type': 'text/plain;charset=utf-8'})
    with urllib.request.urlopen(req, timeout=timeout) as r:  # 302 от Google → GET результата
        return json.loads(r.read().decode('utf-8'))


def call(url, stats, action, data, tries=4, timeout=35):
    """Как в браузере (js/api.js): повтор при сбое сети и ошибке 'server', пауза 0.8·2^i + случайно."""
    payload = dict(data, action=action)
    t0 = time.time()
    err = ''
    for i in range(tries):
        try:
            res = post(url, payload, timeout)
            if res.get('ok') is False and res.get('error') == 'server' and i < tries - 1:
                err = 'server: ' + str(res.get('message', ''))[:80]
                time.sleep(0.8 * 2 ** i + random.random() * 0.7)
                continue
            stats.add(action, (time.time() - t0) * 1000, bool(res.get('ok')), i + 1, '' if res.get('ok') else str(res.get('error')))
            return res
        except (urllib.error.URLError, TimeoutError, OSError, ValueError) as e:
            err = type(e).__name__ + ': ' + str(e)[:80]
            if i < tries - 1:
                time.sleep(0.8 * 2 ** i + random.random() * 0.7)
    stats.add(action, (time.time() - t0) * 1000, False, tries, err)
    return None


def student(i, args, url, stats, tests, results):
    rnd = random.Random(i)
    time.sleep(rnd.uniform(0, args.ramp))
    cls, subject, lang = rnd.choice(tests)
    profile = {'fio': 'Нагрузка Ученик %03d' % i, 'district': 'Тест-район', 'school': 'Тест-школа %d' % (i % 10),
               'cls': cls, 'subject': subject, 'lang': lang}
    rec = {'i': i, 'profile': profile, 'answers': {}, 'id': None, 'stage': 'config'}
    results[i] = rec
    call(url, stats, 'config', {})
    rec['stage'] = 'start'
    res = call(url, stats, 'start', {'profile': profile, 'lt': True}, tries=6)
    if not res or not res.get('ok'):
        rec['error'] = 'start: ' + str(res and res.get('error'))
        return
    rec['id'] = res['id']
    qs = res.get('questions') or []
    # ученик отвечает порциями, между ними — «думает»; каждая порция → автосохранение
    rnd.shuffle(qs)
    chunks = [qs[k::args.saves] for k in range(args.saves)]
    rec['stage'] = 'save'
    for ch in chunks:
        time.sleep(rnd.uniform(args.think / 2, args.think * 1.5))
        for q in ch:
            rec['answers'][str(q['n'])] = rnd.randrange(len(q['options']))
        call(url, stats, 'save', {'id': rec['id'], 'answers': rec['answers'], 'final': False, 'leaves': 0, 'lt': True}, tries=3)
    rec['stage'] = 'final'
    fin = None
    for _ in range(3):  # как finish() в браузере, потом фоновые повторы
        fin = call(url, stats, 'final', {'id': rec['id'], 'answers': rec['answers'], 'final': True, 'leaves': 0, 'lt': True}, tries=6) \
            if False else call_final(url, stats, rec)
        if fin and fin.get('ok'):
            break
        time.sleep(5)
    rec['finalOk'] = bool(fin and fin.get('ok'))
    rec['stage'] = 'tour2'
    call(url, stats, 'tour2', {'profile': profile, 'lt': True})
    rec['stage'] = 'done'


def call_final(url, stats, rec):
    payload = {'id': rec['id'], 'answers': rec['answers'], 'final': True, 'leaves': 0, 'lt': True}
    t0 = time.time()
    res = call(url, Stats(), 'save', payload, tries=6)
    stats.add('save (итог)', (time.time() - t0) * 1000, bool(res and res.get('ok')), 1, '' if res and res.get('ok') else str(res and res.get('error')))
    return res


def pct(vals, p):
    if not vals:
        return 0
    vals = sorted(vals)
    return vals[min(len(vals) - 1, int(round(p / 100 * (len(vals) - 1))))]


def main():
    ap = argparse.ArgumentParser(description='Нагрузочный тест сервера олимпиады')
    ap.add_argument('-n', type=int, default=150, help='сколько виртуальных учеников (по умолчанию 150)')
    ap.add_argument('--ramp', type=float, default=10, help='за сколько секунд все начнут (0 — одновременно)')
    ap.add_argument('--saves', type=int, default=4, help='сколько автосохранений на ученика до завершения')
    ap.add_argument('--think', type=float, default=8, help='средняя пауза между автосохранениями, с')
    ap.add_argument('--url', default='', help='адрес сервера (по умолчанию из js/config.js)')
    ap.add_argument('--clear', action='store_true', help='удалить лист «Нагрузочный_тест» и выйти')
    args = ap.parse_args()
    url = args.url or api_url_from_config()
    if not url:
        sys.exit('Нет адреса сервера: укажите --url или заполните API_URL в js/config.js')
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:
        pass
    stats = Stats()

    if args.clear:
        res = call(url, stats, 'ltReport', {'clear': True})
        print('Лист «Нагрузочный_тест» удалён.' if res and res.get('ok') else 'Не удалось: %s' % (res and res.get('error')))
        return

    cfg = call(url, stats, 'config', {})
    if not cfg or not cfg.get('ok'):
        sys.exit('Сервер не отвечает: %s' % cfg)
    probe = call(url, stats, 'ltReport', {})
    if not probe or probe.get('error') == 'lt_off':
        sys.exit('Нагрузочный тест выключен. В Google Таблице → «Настройки» → «Нагрузочный_тест» поставьте «да» '
                 '(если строки нет — выполните setup в Apps Script) и разверните новую версию кода.')
    if probe.get('rows'):
        print('Внимание: на листе «Нагрузочный_тест» уже %d строк от прошлого запуска (новые добавятся к ним).' % probe['rows'])
    tests = [(a['cls'], a['subject'], a['lang']) for a in cfg.get('available', [])]
    if not tests:
        sys.exit('На сервере нет тестов (config.available пуст)')
    stats = Stats()

    print('Старт: %d виртуальных учеников, вход в течение %g с, %d автосохранений, тестов на сервере: %d'
          % (args.n, args.ramp, args.saves, len(tests)))
    results = {}
    t0 = time.time()
    stop = threading.Event()

    def progress():
        while not stop.wait(5):
            st = {}
            for r in list(results.values()):
                st[r['stage']] = st.get(r['stage'], 0) + 1
            print('  %4.0f с: %s' % (time.time() - t0, ', '.join('%s %d' % kv for kv in sorted(st.items()))), flush=True)
    th = threading.Thread(target=progress, daemon=True)
    th.start()
    with ThreadPoolExecutor(max_workers=args.n) as ex:
        list(ex.map(lambda i: student(i, args, url, stats, tests, results), range(1, args.n + 1)))
    stop.set()
    total = time.time() - t0

    print('\n=== Время ответа сервера (с учётом повторов, как в браузере) ===')
    print('%-14s %6s %6s %8s %8s %8s %8s %9s' % ('запрос', 'всего', 'ошибок', 'медиана', '90%', 'макс', 'повторы', 'ошибки'))
    for action in ['config', 'start', 'save', 'save (итог)', 'tour2']:
        rows = stats.calls.get(action, [])
        if not rows:
            continue
        ms = [r['ms'] / 1000 for r in rows]
        bad = [r for r in rows if not r['ok']]
        retr = sum(r['tries'] - 1 for r in rows)
        errs = {}
        for r in bad:
            errs[r['err'][:30]] = errs.get(r['err'][:30], 0) + 1
        print('%-14s %6d %6d %7.1fс %7.1fс %7.1fс %8d  %s' % (action, len(rows), len(bad), statistics.median(ms), pct(ms, 90),
                                                          max(ms), retr, ', '.join('%s×%d' % kv for kv in errs.items())))

    started = [r for r in results.values() if r.get('id')]
    finished = [r for r in started if r.get('finalOk')]
    print('\nУчеников: %d · начали тест: %d · завершили (итог принят): %d · общее время: %.0f с'
          % (args.n, len(started), len(finished), total))

    rep = call(url, Stats(), 'ltReport', {}, tries=4, timeout=120)
    if rep and rep.get('ok'):
        items = rep.get('items', {})
        lost = mism = notfin = 0
        for r in started:
            it = items.get(r['id'])
            if not it:
                lost += 1
                continue
            if it['status'] != 'завершён':
                notfin += 1
            if {k: int(v) for k, v in it['answers'].items()} != {k: int(v) for k, v in r['answers'].items()}:
                mism += 1
        print('\n=== Проверка данных на сервере (лист «Нагрузочный_тест») ===')
        print('Строк: %d · уникальных учеников: %d · ДУБЛЕЙ: %d' % (rep['rows'], rep['unique'], rep['duplicates']))
        print('Ответы не совпали с отправленными: %d · не записан статус «завершён»: %d · строка не найдена: %d' % (mism, notfin, lost))
        print('Баллы посчитаны неправильно: %d' % rep['scoreMismatch'])
        okall = not (rep['duplicates'] or mism or notfin or lost or rep['scoreMismatch']) and len(finished) == args.n
        print('\nИТОГ: %s' % ('✅ сервер выдержал, данные целы' if okall else '⚠ есть проблемы — см. выше'))
    else:
        print('Не удалось получить отчёт с сервера: %s' % (rep and rep.get('error')))
    print('\nПосле проверки: python tools/load_test.py --clear  и  «Нагрузочный_тест» = нет')


if __name__ == '__main__':
    main()
