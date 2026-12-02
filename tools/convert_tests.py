# -*- coding: utf-8 -*-
"""
Конвертер готовых тестов 1-го тура (docx / pdf + файлы ключей) в JSON для сайта.

Запуск (из папки olympiad-site):
    python tools/convert_tests.py "D:/Гульдана Е" tests_out

Для PDF нужен пакет pymupdf (pip install pymupdf).
Результат: по одному JSON-файлу на (класс, предмет, язык) + review.html для проверки.
"""
import sys, os, re, io, json, base64, zipfile, html
import xml.etree.ElementTree as ET

NS = {
    'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
    'm': 'http://schemas.openxmlformats.org/officeDocument/2006/math',
    'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
    'a': 'http://schemas.openxmlformats.org/drawingml/2006/main',
    'v': 'urn:schemas-microsoft-com:vml',
    'wp': 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing',
}
W = '{%s}' % NS['w']; M = '{%s}' % NS['m']; R = '{%s}' % NS['r']
A = '{%s}' % NS['a']; V = '{%s}' % NS['v']

SUBJECTS = {'Математика': 'math', 'Физика': 'physics', 'Информатика': 'informatics',
            'Химия': 'chemistry', 'Биология': 'biology', 'География': 'geography'}
LANGS = {'KAZ': 'kaz', 'RUS': 'rus'}

PH_OPEN, PH_CLOSE = '\ue000', '\ue001'
NUM_MARK = '\ue002'   # начало автонумерованного абзаца Word


class Stream:
    """Текст с «атомами» (формулы, картинки, код), которые нельзя разрезать."""
    def __init__(self):
        self.parts = []
        self.atoms = []

    def text(self, s):
        if s:
            self.parts.append(s)

    def atom(self, h):
        self.atoms.append(h)
        self.parts.append('%s%d%s' % (PH_OPEN, len(self.atoms) - 1, PH_CLOSE))

    def value(self):
        return ''.join(self.parts)


def render(s, atoms):
    """Кусок потока -> HTML."""
    s = s.replace(NUM_MARK, '')
    s = re.sub(r'[ \t\u00a0]+', ' ', s)
    s = re.sub(r' *\n *', '\n', s).strip()
    out = html.escape(s, quote=False)
    out = re.sub(r'\n+', '<br>', out)
    out = re.sub(PH_OPEN + r'(\d+)' + PH_CLOSE, lambda m: atoms[int(m.group(1))], out)
    return out.strip()


# ---------------------------------------------------------------- OMML -> MathML
def mtext(t):
    out = []
    for tok in re.findall(r'\d+(?:[.,]\d+)*|[A-Za-zА-Яа-яӘәҒғҚқҢңӨөҰұҮүІіҺһα-ωΑ-Ω]|\s+|.', t):
        if tok.isspace():
            continue
        e = html.escape(tok, quote=False)
        if re.match(r'\d', tok):
            out.append('<mn>%s</mn>' % e)
        elif re.match(r'[A-Za-zА-Яа-яӘәҒғҚқҢңӨөҰұҮүІіҺһα-ωΑ-Ω]', tok):
            out.append('<mi>%s</mi>' % e)
        else:
            out.append('<mo>%s</mo>' % e)
    return ''.join(out)


def child(el, tag):
    return el.find(M + tag)


def prop(el, ptag, name, default=None):
    p = el.find(M + ptag)
    if p is None:
        return default
    c = p.find(M + name)
    if c is None:
        return default
    return c.get(M + 'val', default)


def mrow(el):
    if el is None:
        return '<mrow></mrow>'
    return '<mrow>%s</mrow>' % omml_children(el)


def omml_children(el):
    return ''.join(omml(c) for c in el)


def omml(el):
    tag = el.tag.split('}')[1] if '}' in el.tag else el.tag
    ns = el.tag.split('}')[0][1:] if '}' in el.tag else ''
    if tag.endswith('Pr') or tag == 'ctrlPr':
        return ''
    if ns == NS['w']:
        if tag == 'r':
            return mtext(''.join(t.text or '' for t in el.iter(W + 't')))
        return omml_children(el)
    if tag == 'r':
        txt = ''.join(t.text or '' for t in el.iter(M + 't'))
        return mtext(txt)
    if tag in ('e', 'num', 'den', 'sup', 'sub', 'deg', 'fName', 'lim', 'oMath'):
        return mrow(el)
    if tag == 'f':
        if prop(el, 'fPr', 'type') == 'lin':
            return mrow(child(el, 'num')) + '<mo>/</mo>' + mrow(child(el, 'den'))
        return '<mfrac>%s%s</mfrac>' % (mrow(child(el, 'num')), mrow(child(el, 'den')))
    if tag == 'sSup':
        return '<msup>%s%s</msup>' % (mrow(child(el, 'e')), mrow(child(el, 'sup')))
    if tag == 'sSub':
        return '<msub>%s%s</msub>' % (mrow(child(el, 'e')), mrow(child(el, 'sub')))
    if tag == 'sSubSup':
        return '<msubsup>%s%s%s</msubsup>' % (mrow(child(el, 'e')), mrow(child(el, 'sub')), mrow(child(el, 'sup')))
    if tag == 'sPre':
        return '<mmultiscripts>%s<mprescripts/>%s%s</mmultiscripts>' % (
            mrow(child(el, 'e')), mrow(child(el, 'sub')), mrow(child(el, 'sup')))
    if tag == 'rad':
        deg = child(el, 'deg')
        hide = prop(el, 'radPr', 'degHide') in ('1', 'on', 'true')
        if hide or deg is None or not ''.join(deg.itertext()).strip():
            return '<msqrt>%s</msqrt>' % mrow(child(el, 'e'))
        return '<mroot>%s%s</mroot>' % (mrow(child(el, 'e')), mrow(deg))
    if tag == 'd':
        beg = prop(el, 'dPr', 'begChr', '(')
        end = prop(el, 'dPr', 'endChr', ')')
        sep = prop(el, 'dPr', 'sepChr', '|')
        es = el.findall(M + 'e')
        inner = ('<mo>%s</mo>' % html.escape(sep)).join(mrow(e) for e in es)
        b = '<mo fence="true">%s</mo>' % html.escape(beg) if beg else ''
        n = '<mo fence="true">%s</mo>' % html.escape(end) if end else ''
        return '<mrow>%s%s%s</mrow>' % (b, inner, n)
    if tag == 'nary':
        ch = prop(el, 'naryPr', 'chr', '∫')
        op = '<mo>%s</mo>' % html.escape(ch)
        sub, sup = child(el, 'sub'), child(el, 'sup')
        has_sub = sub is not None and ''.join(sub.itertext()).strip()
        has_sup = sup is not None and ''.join(sup.itertext()).strip()
        if has_sub and has_sup:
            op = '<munderover>%s%s%s</munderover>' % (op, mrow(sub), mrow(sup))
        elif has_sub:
            op = '<munder>%s%s</munder>' % (op, mrow(sub))
        elif has_sup:
            op = '<mover>%s%s</mover>' % (op, mrow(sup))
        return '<mrow>%s%s</mrow>' % (op, mrow(child(el, 'e')))
    if tag == 'func':
        return '<mrow>%s<mo>&#x2061;</mo>%s</mrow>' % (mrow(child(el, 'fName')), mrow(child(el, 'e')))
    if tag == 'limLow':
        return '<munder>%s%s</munder>' % (mrow(child(el, 'e')), mrow(child(el, 'lim')))
    if tag == 'limUpp':
        return '<mover>%s%s</mover>' % (mrow(child(el, 'e')), mrow(child(el, 'lim')))
    if tag == 'bar':
        pos = prop(el, 'barPr', 'pos', 'bot')
        if pos == 'top':
            return '<mover>%s<mo>‾</mo></mover>' % mrow(child(el, 'e'))
        return '<munder>%s<mo>_</mo></munder>' % mrow(child(el, 'e'))
    if tag == 'acc':
        ch = prop(el, 'accPr', 'chr', '\u0302')
        return '<mover accent="true">%s<mo>%s</mo></mover>' % (mrow(child(el, 'e')), html.escape(ch))
    if tag == 'groupChr':
        ch = prop(el, 'groupChrPr', 'chr', '⏟')
        return '<munder>%s<mo>%s</mo></munder>' % (mrow(child(el, 'e')), html.escape(ch))
    if tag in ('box', 'borderBox'):
        return mrow(child(el, 'e'))
    if tag == 'eqArr':
        return '<mtable>%s</mtable>' % ''.join(
            '<mtr><mtd>%s</mtd></mtr>' % mrow(e) for e in el.findall(M + 'e'))
    if tag == 'm':
        rows = []
        for mr in el.findall(M + 'mr'):
            rows.append('<mtr>%s</mtr>' % ''.join('<mtd>%s</mtd>' % mrow(e) for e in mr.findall(M + 'e')))
        return '<mtable>%s</mtable>' % ''.join(rows)
    return omml_children(el)


def is_plain_math(om):
    """oMath, в котором только обычный текст -> выводим как текст (там бывают варианты А) Ә) ...)."""
    for c in om:
        t = c.tag.split('}')[1]
        if t in ('r', 'oMathParaPr', 'ctrlPr'):
            continue
        return False
    return True


def math_plain_text(om):
    return ''.join(t.text or '' for t in om.iter(M + 't'))


# ---------------------------------------------------------------- DOCX
def docx_stream(path):
    z = zipfile.ZipFile(path)
    doc = ET.fromstring(z.read('word/document.xml'))
    rels = {}
    try:
        rx = ET.fromstring(z.read('word/_rels/document.xml.rels'))
        for rel in rx:
            rels[rel.get('Id')] = rel.get('Target')
    except KeyError:
        pass
    # форматы автонумерации Word: numId -> {уровень: (numFmt, lvlText)}
    num_fmt = {}
    try:
        nx = ET.fromstring(z.read('word/numbering.xml'))
        absd = {}
        for an in nx.findall(W + 'abstractNum'):
            lv = {}
            for l in an.findall(W + 'lvl'):
                f = l.find(W + 'numFmt'); tx = l.find(W + 'lvlText')
                lv[l.get(W + 'ilvl')] = (f.get(W + 'val') if f is not None else 'decimal',
                                         tx.get(W + 'val') if tx is not None else '%1.')
            absd[an.get(W + 'abstractNumId')] = lv
        for nm in nx.findall(W + 'num'):
            a = nm.find(W + 'abstractNumId')
            if a is not None:
                num_fmt[nm.get(W + 'numId')] = absd.get(a.get(W + 'val'), {})
    except KeyError:
        pass
    letter_count = {}
    root_stream = Stream()
    cur = [root_stream]

    class _Proxy:  # пишет в текущий поток (основной или ячейка таблицы)
        def text(self, s): cur[0].text(s)
        def atom(self, h): cur[0].atom(h)
    st = _Proxy()

    def image(rid):
        target = rels.get(rid)
        if not target:
            return
        p = 'word/' + target.lstrip('/') if not target.startswith('word/') else target
        p = p.replace('word/../', '')
        try:
            data = z.read(p)
        except KeyError:
            return
        ext = p.rsplit('.', 1)[-1].lower()
        mime = {'png': 'image/png', 'jpg': 'image/jpeg', 'jpeg': 'image/jpeg', 'gif': 'image/gif',
                'bmp': 'image/bmp'}.get(ext)
        if not mime:
            print('   !! неподдерживаемая картинка', p, file=sys.stderr)
            st.atom('<span class="warn">[рисунок %s не поддерживается]</span>' % ext)
            return
        st.atom('<img class="q-img" alt="" src="data:%s;base64,%s">' % (mime, base64.b64encode(data).decode()))

    def run(r):
        va = r.find(W + 'rPr/' + W + 'vertAlign')
        va = va.get(W + 'val') if va is not None else None
        for c in r:
            t = c.tag
            if t == W + 't':
                txt = c.text or ''
                if va in ('superscript', 'subscript') and txt.strip():
                    tg = 'sup' if va == 'superscript' else 'sub'
                    st.atom('<%s>%s</%s>' % (tg, html.escape(txt), tg))
                else:
                    st.text(txt)
            elif t == W + 'tab':
                st.text(' ')
            elif t in (W + 'br', W + 'cr'):
                st.text('\n')
            elif t in (W + 'drawing', W + 'pict', W + 'object'):
                for b in c.iter(A + 'blip'):
                    image(b.get(R + 'embed'))
                for b in c.iter(V + 'imagedata'):
                    image(b.get(R + 'id'))

    def omath(om):
        st = cur[0]
        if is_plain_math(om):
            st.text(math_plain_text(om))
            return
        # варианты ответов иногда набраны прямо внутри формулы: «А)5 Ә)52 ...»
        mk = re.compile(r'([АӘБВГДABCDEСЕ]\))')
        group = []

        def flush():
            if group:
                st.atom('<math>%s</math>' % ''.join(group))
                group.clear()
        # склеиваем соседние текстовые прогоны («А» + «)5» -> «А)5»)
        seq = []
        for c in om:
            if c.tag.endswith('Pr'):
                continue
            if c.tag == M + 'r':
                txt = ''.join(t.text or '' for t in c.iter(M + 't'))
                if seq and isinstance(seq[-1], str):
                    seq[-1] += txt
                else:
                    seq.append(txt)
            else:
                seq.append(c)
        has_marker = any(isinstance(x, str) and mk.search(x) for x in seq)
        if not has_marker:
            st.atom('<math>%s</math>' % omml_children(om))
            return
        for c in seq:
            if isinstance(c, str):
                txt = c
                for piece in mk.split(txt):
                    if not piece:
                        continue
                    if mk.fullmatch(piece):
                        flush()
                        st.text(' ' + piece + ' ')
                    else:
                        group.append(mtext(piece))
            else:
                group.append(omml(c))
        flush()

    def inline(el):
        for c in el:
            t = c.tag
            if t == W + 'r':
                run(c)
            elif t == M + 'oMath':
                omath(c)
            elif t == M + 'oMathPara':
                for om in c.iter(M + 'oMath'):
                    st.text(' ')
                    omath(om)
            elif t == W + 'pPr':
                continue
            else:
                inline(c)

    def para(p):
        npr = p.find(W + 'pPr/' + W + 'numPr')
        if npr is not None:
            nid = npr.find(W + 'numId'); il = npr.find(W + 'ilvl')
            nid = nid.get(W + 'val') if nid is not None else ''
            il = il.get(W + 'val') if il is not None else '0'
            fmt, lvl_text = num_fmt.get(nid, {}).get(il, ('decimal', '%1.'))
            if fmt in ('upperLetter', 'lowerLetter', 'russianUpper', 'russianLower'):
                # список вариантов «A) …» — пишем саму букву, как её видит ученик
                k = (nid, il); i = letter_count.get(k, 0); letter_count[k] = i + 1
                abc = 'ABCDEFGH' if 'Letter' in fmt else 'АБВГДЕЖЗ'
                ch = abc[i % len(abc)]
                cur[0].text(lvl_text.replace('%' + str(int(il) + 1), ch.lower() if 'lower' in fmt else ch) + ' ')
            else:
                cur[0].text(NUM_MARK)
        inline(p)
        cur[0].text('\n')

    def table(tbl):
        """Таблица с данными -> HTML-таблица; таблица-раскладка вариантов -> просто текст."""
        txt = ''.join(tbl.itertext())
        if re.search(r'[A-EАӘБВГ]\s?\)', txt):
            for cell in tbl.iter(W + 'tc'):
                for p in cell.findall(W + 'p'):
                    para(p)
            return
        rows = []
        outer = cur[0]
        for tr in tbl.findall(W + 'tr'):
            cells = []
            for tc in tr.findall(W + 'tc'):
                sub = Stream()
                sub.atoms = outer.atoms  # общий список атомов
                cur[0] = sub
                for p in tc.findall(W + 'p'):
                    para(p)
                cur[0] = outer
                cells.append('<td>%s</td>' % render(sub.value(), outer.atoms))
            rows.append('<tr>%s</tr>' % ''.join(cells))
        outer.atom('<table class="q-table">%s</table>' % ''.join(rows))
        outer.text('\n')

    def block(el):
        for c in el:
            if c.tag == W + 'p':
                para(c)
            elif c.tag == W + 'tbl':
                table(c)
            elif c.tag == W + 'sdt':
                sc = c.find(W + 'sdtContent')
                block(sc if sc is not None else c)

    block(doc.find(W + 'body'))
    return root_stream


# ---------------------------------------------------------------- PDF
def pdf_stream(path):
    import pymupdf
    st = Stream()
    doc = pymupdf.open(path)
    for page in doc:
        H = page.rect.height
        d = page.get_text('dict')
        items = []
        for b in d['blocks']:
            y0, y1 = b['bbox'][1], b['bbox'][3]
            if y1 < 55 or y0 > H - 55:
                continue  # колонтитулы
            items.append((y0, b['bbox'][0], b))
        # растровые картинки уже среди блоков (type 1); векторные рисунки ищем отдельно
        draws = [dr['rect'] for dr in page.get_drawings() if dr['rect'].height > 3 or dr['rect'].width > 3]
        if draws:
            clusters = []
            for r in draws:
                if r.y0 < 55 or r.y1 > H - 55:
                    continue
                for cl in clusters:
                    if (cl & (r + (-8, -8, 8, 8))).is_valid and not (cl & (r + (-8, -8, 8, 8))).is_empty:
                        cl |= r
                        break
                else:
                    clusters.append(pymupdf.Rect(r))
            for cl in clusters:
                if cl.height > 40 and cl.width > 60:
                    pix = page.get_pixmap(clip=cl + (-4, -4, 4, 4), dpi=110)
                    items.append((cl.y0, cl.x0, {'type': 'vec', 'png': pix.tobytes('png'), 'bbox': tuple(cl)}))
        items.sort(key=lambda t: (round(t[0]), t[1]))
        for _, _, b in items:
            if b.get('type') == 1:
                ext = b.get('ext', 'png')
                st.atom('<img class="q-img" alt="" src="data:image/%s;base64,%s">' % (
                    'jpeg' if ext in ('jpg', 'jpeg') else ext, base64.b64encode(b['image']).decode()))
                st.text('\n')
                continue
            if b.get('type') == 'vec':
                # если в области рисунка есть только текст ответа - пропустим (таблицы ответов)
                st.atom('<img class="q-img" alt="" src="data:image/png;base64,%s">' % base64.b64encode(b['png']).decode())
                st.text('\n')
                continue
            # текстовый блок
            code_lines = []
            text_buf = []
            for ln in b['lines']:
                spans = ln['spans']
                if not spans:
                    continue
                mono = all(('Mono' in s['font'] or 'Courier' in s['font'] or 'Consol' in s['font']) for s in spans if s['text'].strip())
                txt = ''.join(s['text'] for s in spans)
                if mono and txt.strip():
                    indent = max(0, int(round((ln['bbox'][0] - b['bbox'][0]) / 4.2)))
                    code_lines.append(' ' * indent + txt.rstrip())
                else:
                    if code_lines:
                        flush_code(st, code_lines); code_lines = []
                    text_buf.append(txt)
            if code_lines:
                flush_code(st, code_lines)
            if text_buf:
                st.text(' '.join(text_buf).replace('○', ' ').replace('◯', ' '))
            st.text('\n')
    return st


def flush_code(st, lines):
    # отступы восстанавливаем по положению строки относительно левого края кода
    st.atom('<pre class="code">%s</pre>' % html.escape('\n'.join(lines)))
    st.text('\n')


def pdf_code_fix(st):
    return st


# ---------------------------------------------------------------- разбиение на вопросы
LAT = [('A', 'А'), ('B', 'В'), ('C', 'С'), ('D',), ('E', 'Е')]
KAZ = [('А', 'A'), ('Ә',), ('Б',), ('В', 'B'), ('Г',), ('Д',)]
RUS = [('А', 'A'), ('Б',), ('В', 'B'), ('Г',), ('Д',)]   # русский алфавит: А) Б) В) Г)


def marker_re(letters):
    cls = ''.join(letters)
    return re.compile(r'(?:(?<=^)|(?<=[\s(]{0})|(?<=[^A-ZА-ЯӘ0-9(]))[%s]\s?\)' .replace('{0}', '') % cls)


def find_options(s, scheme, start=0):
    """Ищем маркеры вариантов по порядку. Возвращает [(pos_marker, pos_after)]."""
    found = []
    pos = start
    for letters in scheme:
        rx = re.compile(r'(?<![A-ZА-ЯӘa-z0-9(])[%s]\s?\)' % ''.join(letters))
        m = rx.search(s, pos)
        if not m:
            # разрешим «приклеенный» маркер: «1 смB)»
            rx2 = re.compile(r'[%s]\)' % ''.join(letters))
            m = rx2.search(s, pos)
            if not m:
                break
            # не дальше следующей строки-вопроса
        if found and s.count('\n', found[-1][1], m.start()) > 6:
            break
        found.append((m.start(), m.end()))
        pos = m.end()
    return found


def find_options_dot(s, scheme):
    """Варианты вида «A. текст» — только в начале строки."""
    found, pos = [], 0
    for letters in scheme:
        m = re.compile(r'(?:^|(?<=\n))[ \t]*([%s])\s?\.' % ''.join(letters)).search(s, pos)
        if not m or (found and s.count('\n', found[-1][1], m.start()) > 6):
            break
        found.append((m.start(1), m.end()))
        pos = m.end()
    return found


def split_questions(st, expected=20):
    s = st.value()
    scheme = KAZ if re.search(r'Ә\s?\)', s) else RUS if re.search(r'Б\s?\)', s) else LAT
    starts = []
    # 1) явная нумерация «1.» в начале строки (перед номером может стоять картинка)
    pos = 0
    for n in range(1, expected + 1):
        m = re.compile(r'(?:^|\n)((?:%s\d+%s|[ \t %s])*)%d\s*(?:[.)]|(?=%s))'
                       % (PH_OPEN, PH_CLOSE, NUM_MARK, n, PH_OPEN)).search(s, pos)
        if not m:
            # этот вопрос пронумерован автонумерацией Word, а остальные — вручную
            m = re.compile(NUM_MARK).search(s, pos)
            nxt = re.compile(r'(?:^|\n)\s*%d\s*[.)]' % (n + 1)).search(s, pos)
            if not m or (nxt and nxt.start() < m.start()):
                break
            starts.append((m.start(), m.end(), ''))
            pos = m.end()
            continue
        starts.append((m.start(), m.end(), m.group(1)))
        pos = m.end()
    if len(starts) < expected:
        # 2) автонумерация Word
        auto = [(m.start(), m.end(), '') for m in re.finditer(NUM_MARK, s)]
        if len(auto) > len(starts):
            starts = auto
    qs = []
    for i, (a, b, prefix) in enumerate(starts):
        end = starts[i + 1][0] if i + 1 < len(starts) else len(s)
        chunk = s[b:end]
        opts = find_options(chunk, scheme)
        if len(opts) < 3:
            opts = find_options_dot(chunk, scheme)
        if len(opts) < 3:
            stem_txt = prefix + chunk
            if i == len(starts) - 1:
                stem_txt = stem_txt.strip().split('\n\n')[0]
            if PH_OPEN in stem_txt and '<img' in render(stem_txt, st.atoms):
                # варианты нарисованы на картинке: даём только буквы, порядок не перемешиваем
                qs.append({'stem': render(stem_txt, st.atoms), 'options': None, 'fixedOrder': True})
            else:
                qs.append({'stem': render(stem_txt, st.atoms), 'options': [], 'error': 'не найдены варианты'})
            continue
        chunk = prefix + chunk
        opts = [(x + len(prefix), y + len(prefix)) for x, y in opts]
        stem = chunk[:opts[0][0]]
        options = []
        for j, (oa, ob) in enumerate(opts):
            oe = opts[j + 1][0] if j + 1 < len(opts) else len(chunk)
            txt = chunk[ob:oe]
            if j == len(opts) - 1:
                # последний вариант - до конца абзаца
                t2 = txt.lstrip()
                cut = t2.find('\n')
                if cut >= 0:
                    txt = t2[:cut]
            options.append(render(txt, st.atoms))
        qs.append({'stem': render(stem, st.atoms), 'options': options})
    return qs, scheme


# ---------------------------------------------------------------- ключи
def key_text(path):
    if path.lower().endswith('.pdf'):
        import pymupdf
        return '\n'.join(p.get_text() for p in pymupdf.open(path))
    st = docx_stream(path)
    atom_txt = lambda m: ' ' + re.sub(r'<[^>]+>', ' ', st.atoms[int(m.group(1))]) + ' '
    return re.sub(PH_OPEN + r'(\d+)' + PH_CLOSE, atom_txt, st.value()).replace(NUM_MARK, '')


def parse_key(path, scheme, expected=20):
    t = key_text(path)
    letters = ''.join(sorted({l for grp in scheme for l in grp}))
    found = {}
    for m in re.finditer(r'(?<!\d)(\d{1,2})\s*[.)]?\s*([%s])(?![A-Za-zА-Яа-яӘә])' % letters, t):
        n = int(m.group(1))
        if 1 <= n <= expected and n not in found:
            found[n] = m.group(2)
    if len(found) < expected:
        seq = re.findall(r'(?<![A-Za-zА-Яа-яӘә])([%s])(?![A-Za-zА-Яа-яӘә])' % letters, t)
        if len(seq) >= expected:
            found = {i + 1: seq[-expected + i] if len(seq) > expected else seq[i] for i in range(expected)}
    res = []
    for n in range(1, expected + 1):
        l = found.get(n)
        idx = None
        if l:
            for i, grp in enumerate(scheme):
                if l in grp:
                    idx = i
                    break
        res.append(idx)
    return res


# ---------------------------------------------------------------- main
def main(root, out):
    os.makedirs(out, exist_ok=True)
    report = []
    index = []
    for subj_name, subj in SUBJECTS.items():
        for lang_dir, lang in LANGS.items():
            d = os.path.join(root, subj_name, '1 тур', lang_dir)
            if not os.path.isdir(d):
                continue
            files = os.listdir(d)
            for cls in ('7', '8', '9'):
                mine = [f for f in files if re.match(r'^%s[ -]' % cls, f) and not f.startswith('~$')]
                keyf = [f for f in mine if re.search(r'ответ|жауап', f, re.I)]
                testf = [f for f in mine if f not in keyf]
                if not testf or not keyf:
                    report.append('%s %s %s: нет файла теста или ключа' % (cls, subj, lang))
                    continue
                tp = os.path.join(d, testf[0]); kp = os.path.join(d, keyf[0])
                st = pdf_stream(tp) if tp.lower().endswith('.pdf') else docx_stream(tp)
                qs, scheme = split_questions(st)
                key = parse_key(kp, scheme)
                problems = []
                if len(qs) != 20:
                    problems.append('вопросов %d' % len(qs))
                nopt = max([len(q['options']) for q in qs if q.get('options')] or [4])
                for i, q in enumerate(qs):
                    q['n'] = i + 1
                    q['answer'] = key[i] if i < len(key) else None
                    if q.get('options') is None:  # варианты только на рисунке
                        q['options'] = [l[0] for l in scheme[:nopt]]
                        problems.append('№%d: варианты на рисунке (порядок не перемешивается)' % (i + 1))
                    if q.get('error'):
                        problems.append('№%d: %s' % (i + 1, q['error']))
                    elif q['answer'] is None:
                        problems.append('№%d: нет ключа' % (i + 1))
                    elif q['answer'] >= len(q['options']):
                        problems.append('№%d: ключ вне вариантов' % (i + 1))
                    if any(not o for o in q['options']):
                        problems.append('№%d: пустой вариант' % (i + 1))
                name = '%s_%s_%s' % (cls, subj, lang)
                data = {'id': name, 'class': cls, 'subject': subj, 'lang': lang,
                        'source': testf[0], 'keySource': keyf[0], 'questions': qs}
                with open(os.path.join(out, name + '.json'), 'w', encoding='utf-8') as f:
                    json.dump(data, f, ensure_ascii=False)
                index.append(data)
                report.append('%-22s %2d вопр.  %s' % (name, len(qs), '; '.join(problems) or 'OK'))
    write_review(index, os.path.join(out, 'review.html'))
    print('\n'.join(report))


def write_review(tests, path):
    L = ['<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Проверка тестов</title>',
         '<style>body{font:16px/1.5 system-ui,sans-serif;max-width:900px;margin:20px auto;padding:0 16px}'
         'h2{margin-top:48px;border-bottom:2px solid #333}.q{border:1px solid #ccc;border-radius:8px;padding:10px 14px;margin:12px 0}'
         '.o{margin:4px 0;padding:2px 8px;border-radius:4px}.ok{background:#c8f7c5;font-weight:600}'
         '.err{color:#b00;font-weight:700}img{max-width:100%}pre.code{background:#f3f3f3;padding:8px}'
         'math{font-size:1.1em}</style></head><body><h1>Проверка перенесённых тестов (зелёным — ответ по ключу)</h1>']
    L.append('<ul>' + ''.join('<li><a href="#%s">%s</a></li>' % (t['id'], t['id']) for t in tests) + '</ul>')
    for t in tests:
        L.append('<h2 id="%s">%s <small>(%s / %s)</small></h2>' % (t['id'], t['id'], html.escape(t['source']), html.escape(t['keySource'])))
        for q in t['questions']:
            L.append('<div class="q"><b>%d.</b> %s' % (q['n'], q['stem']))
            if q.get('error'):
                L.append('<div class="err">%s</div>' % q['error'])
            for i, o in enumerate(q['options']):
                L.append('<div class="o%s">%s) %s</div>' % (' ok' if q['answer'] == i else '', 'ABCDEF'[i], o))
            if q['answer'] is None:
                L.append('<div class="err">нет ключа</div>')
            L.append('</div>')
    L.append('</body></html>')
    with open(path, 'w', encoding='utf-8') as f:
        f.write('\n'.join(L))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
