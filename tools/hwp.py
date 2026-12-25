"""한글 파일(hwp, hwpx)의 스트림에서 글, 표, 사진 배치를 꺼냅니다.

입력 폴더는 원고마다 하나씩이고, 압축을 푼 스트림과 줄인 사진이 들어 있습니다.
  p107/DocInfo.gz, p107/Section0.gz, p107/BIN0001.webp   (hwp)
  p46/header.xml.gz, p46/section0.xml.gz, p46/image1.webp (hwpx)

블록 형식
  {"p": [[글, 굵게, 색], ...], "a": "c"}          문단 (a: l 왼쪽, c 가운데, r 오른쪽)
                                                  "n": "•" 또는 "1."은 한글의 글머리표, 문단 번호 기능으로 붙은 것
  {"img": "BIN0001", "w": 0.8, "crop": [...]}     사진 (w: 본문 폭 42520에 대한 비율)
  {"tbl": [[{"b": [블록], "c": 2, "r": 1}]], "w": 1, "cap": [블록], "bg": ...}  표
"""
import gzip, pathlib, re, struct
import xml.etree.ElementTree as ET

TEXT_W = 42520  # A4 본문 폭 (HWPUNIT)
u16 = lambda b, o: struct.unpack_from("<H", b, o)[0]
u32 = lambda b, o: struct.unpack_from("<I", b, o)[0]
i32 = lambda b, o: struct.unpack_from("<i", b, o)[0]

class Node:
    __slots__ = ("tag", "level", "data", "kids")
    def __init__(s, tag, level, data):
        s.tag, s.level, s.data, s.kids = tag, level, data, []

def records(b):
    p, n = 0, len(b)
    while p + 4 <= n:
        h = u32(b, p); p += 4
        size = h >> 20
        if size == 0xFFF:
            size = u32(b, p); p += 4
        yield Node(h & 1023, (h >> 10) & 1023, b[p:p + size])
        p += size

def tree(b):
    root = Node(-1, -1, b""); st = [root]
    for r in records(b):
        while st[-1].level >= r.level:
            st.pop()
        st[-1].kids.append(r); st.append(r)
    return root

def rgb(c):
    r, g, b = c & 255, c >> 8 & 255, c >> 16 & 255
    return "" if max(r, g, b) < 90 or c >= 0xFF000000 else "#%02x%02x%02x" % (r, g, b)

def mark(c):
    """글머리표 글자를 화면에 나오는 글자로"""
    return {"\uf0a7": "▪", "-": "-", "–": "-"}.get(c, "•")

class Heads:
    """문단 머리의 글머리표와 자동 번호. 번호는 번호 모양마다 따로 셉니다."""
    def __init__(s):
        s.bullets, s.forms, s.count = {}, {}, {}
    def put(s, blocks, kind, i, level):
        p = next((b for b in blocks if "p" in b), None)
        if not kind or not p or re.match(r"\s*([•●·▪-]|\d+[.)])", "".join(x[0] for x in p["p"])): return
        form = s.forms.get(i, ["^1."]) if kind == 2 else None
        form = form[min(level, len(form) - 1)] if form else ""
        if "^" in form:
            c = s.count[i] = s.count.get(i, [0] * 10)
            c[level] += 1; c[level + 1:] = [0] * (9 - level)
            p["n"] = re.sub(r"\^(\d+|[nN])", lambda m: str(c[int(m[1]) - 1] if m[1].isdigit() else c[level]), form)
        else: p["n"] = mark(form if kind == 2 else s.bullets.get(i, ""))

class Hwp:
    def __init__(s, d):
        s.chars, s.aligns, s.bins, s.fills, s.heads, s.hd = [], [], [], [None], [], Heads()
        for r in records(gzip.open(d / "DocInfo.gz").read()):
            if r.tag == 21:
                s.chars.append((bool(u32(r.data, 46) & 2), rgb(u32(r.data, 52))))
            elif r.tag == 25:
                s.aligns.append({0: "", 1: "", 2: "r", 3: "c"}.get(u32(r.data, 0) >> 2 & 7, ""))
                a = u32(r.data, 0); s.heads.append((a >> 23 & 3, u16(r.data, 30), a >> 25 & 7))
            elif r.tag == 23:
                o, fs = 0, []
                while len(fs) < 7 and o + 14 <= len(r.data):
                    k = u16(r.data, o + 12); fs.append(r.data[o + 14:o + 14 + k * 2].decode("utf-16le", "ignore")); o += 14 + k * 2
                s.hd.forms[len(s.hd.forms) + 1] = fs
            elif r.tag == 24:
                s.hd.bullets[len(s.hd.bullets) + 1] = chr(u16(r.data, 12))
            elif r.tag == 18:
                a = u16(r.data, 0)
                s.bins.append("BIN%04X" % u16(r.data, 2) if a & 15 in (1, 2) else None)
            elif r.tag == 20:
                # 테두리/배경: 채우기 종류가 단색이면 배경색
                o = 32
                t = u32(r.data, o) if len(r.data) >= o + 4 else 0
                c = u32(r.data, o + 4) if t & 1 and len(r.data) >= o + 8 else 0xFFFFFFFF
                s.fills.append(None if c >= 0xFF000000 or c == 0xFFFFFF else "#%02x%02x%02x" % (c & 255, c >> 8 & 255, c >> 16 & 255))

    def paras(s, kids):
        out = []
        for k in kids:
            if k.tag == 66:
                out += s.para(k)
        return out

    def para(s, n):
        al = s.aligns[u16(n.data, 8)] if u16(n.data, 8) < len(s.aligns) else ""
        txt = next((k.data for k in n.kids if k.tag == 67), b"")
        cs = next((k.data for k in n.kids if k.tag == 68), b"")
        runs = [(u32(cs, i), u32(cs, i + 4)) for i in range(0, len(cs) - 7, 8)]
        ctrls = [k for k in n.kids if k.tag == 71]
        out, after, cur, ci, ri = [], [], [], 0, 0
        def flush():
            nonlocal cur
            if "".join(c[0] for c in cur).strip():
                m = []
                for t, b, c in cur:
                    if m and m[-1][1:] == [b, c]: m[-1][0] += t
                    else: m.append([t, b, c])
                m[0][0] = m[0][0].lstrip(); m[-1][0] = m[-1][0].rstrip()
                out.append({"p": m, "a": al} if al else {"p": m})
            cur = []
        j, L = 0, len(txt) // 2
        ch = struct.unpack("<%dH" % L, txt[:L * 2])
        while j < L:
            c = ch[j]
            while ri + 1 < len(runs) and runs[ri + 1][0] <= j: ri += 1
            b, col = s.chars[runs[ri][1]] if runs and runs[ri][1] < len(s.chars) else (False, "")
            if c < 32:
                if c == 10: cur.append(["\n", b, col])
                elif c in (30, 31): cur.append([" ", b, col])
                elif c in (0, 13) or 24 <= c < 30: pass
                else:
                    if c == 9: cur.append([" ", b, col])
                    if c in (2, 3, 11, 12, 14, 15, 16, 17, 18, 21, 22, 23) and ci < len(ctrls):
                        k = ctrls[ci]; got = s.ctrl(k); ci += 1
                        if k.data[:4] == b"onta":  # 자동 번호: "그림 1"의 1. 각주 번호는 앞뒤 글자까지
                            cur.append(["".join(chr(x) for x in (u16(k.data, 12),) if x) + str(u16(k.data, 8)) + "".join(chr(x) for x in (u16(k.data, 14),) if x), b, col])
                        (after if "".join(c[0] for c in cur).strip() else out).extend(got)
                    j += 7
            elif 0xD800 <= c < 0xDC00 and j + 1 < L:
                cur.append([struct.pack("<2H", c, ch[j + 1]).decode("utf-16le", "ignore"), b, col]); j += 1
            else: cur.append([chr(c), b, col])
            j += 1
        flush()
        i = u16(n.data, 8)
        if i < len(s.heads): s.hd.put(out, *s.heads[i])
        for k in ctrls[ci:]: after += s.ctrl(k)
        return out + after

    def ctrl(s, n):
        cid = n.data[:4][::-1]
        if cid == b"tbl ":
            return s.table(n)
        if cid == b"gso ":
            w = u32(n.data, 16) / TEXT_W if len(n.data) > 20 else 1
            cap = s.lists(n, lambda k: True)
            out = []
            for k in n.kids:
                if k.tag == 76: out += s.shape(k, w)
            if cap: 
                if out: out[-1]["cap"] = cap
                else: out = cap
            return out
        if cid in (b"fn  ", b"en  "):
            return s.lists(n, lambda k: True)
        return []

    def lists(s, n, ok):
        """n 바로 아래의 문단 목록(캡션, 글상자)"""
        out, on = [], False
        for k in n.kids:
            if k.tag == 72: on = ok(k)
            elif k.tag == 66 and on: out += s.para(k)
        return out

    def shape(s, n, w):
        out = []
        tb = s.lists(n, lambda k: True)
        for k in n.kids:
            if k.tag == 85 and len(k.data) >= 73:
                i = u16(k.data, 71)
                if 0 < i <= len(s.bins) and s.bins[i - 1]:
                    o = {"img": s.bins[i - 1], "w": round(w, 3)}
                    cr = [i32(k.data, 44 + 4 * q) for q in range(4)]
                    o["crop"] = cr
                    p = 32 if n.data[:4] != n.data[4:8] else 36  # 묶음 안의 개체는 개체 번호가 한 번만 나옵니다.
                    turn = round(struct.unpack_from("<h", n.data, p + 4)[0] / 90) % 4 if len(n.data) >= p + 6 else 0
                    if turn: o["turn"] = turn  # 한글에서 돌려 놓은 사진 (시계 방향 90도 단위)
                    if len(k.data) >= 91: o["dim"] = [u32(k.data, 82), u32(k.data, 86)]
                    out.append(o)
            elif k.tag == 76: out += s.shape(k, w)
            elif k.tag == 84: out.append({"ole": 1})
        if tb: out.append({"tbl": [[{"b": tb}]], "w": round(w, 3), "box": 1})
        return out

    def table(s, n):
        cap, rows, seen, cell = [], {}, False, None
        for k in n.kids:
            if k.tag == 77: seen = True; cell = None
            elif k.tag == 72:
                if seen:
                    d = k.data; c, r, cs, rs = struct.unpack_from("<4H", d, 8)
                    cell = {"b": [], "x": c}
                    if cs > 1: cell["c"] = cs
                    if rs > 1: cell["r"] = rs
                    cell["w"] = u32(d, 16)
                    f = u16(d, 32) if len(d) >= 34 else 0
                    if f < len(s.fills) and s.fills[f]: cell["bg"] = s.fills[f]
                    rows.setdefault(r, []).append(cell)
                else: cell = None
            elif k.tag == 66:
                (cell["b"] if cell is not None else cap).extend(s.para(k))
        t = {"tbl": [[c for c in sorted(rows[r], key=lambda c: c["x"])] for r in sorted(rows)], "w": round(u32(n.data, 16) / TEXT_W, 3) if len(n.data) > 20 else 1}
        if cap: t["cap"] = cap
        return [t]

ln = lambda e: e.tag.rsplit("}", 1)[-1]
class Hwpx:
    def __init__(s, d):
        h = ET.fromstring(gzip.open(d / "header.xml.gz").read())
        s.chars, s.aligns, s.fills, s.heads, s.hd = {}, {}, {}, {}, Heads()
        for e in h.iter():
            t = ln(e)
            if t == "charPr":
                c = e.get("textColor", "#000000").lower(); c = "" if not re.match(r"#[0-9a-f]{6}$", c) or max(int(c[i:i + 2], 16) for i in (1, 3, 5)) < 90 else c
                s.chars[e.get("id")] = (any(ln(k) == "bold" for k in e), c)
            elif t == "paraPr":
                a = next((k.get("horizontal") for k in e if ln(k) == "align"), "")
                s.aligns[e.get("id")] = {"CENTER": "c", "RIGHT": "r"}.get(a, "")
                k = next((k for k in e if ln(k) == "heading"), None)
                if k is not None: s.heads[e.get("id")] = ({"NUMBER": 2, "BULLET": 3}.get(k.get("type"), 0), k.get("idRef"), int(k.get("level", 0)))
            elif t == "bullet": s.hd.bullets[e.get("id")] = e.get("char", "")
            elif t == "numbering": s.hd.forms[e.get("id")] = [k.text or "" for k in e if ln(k) == "paraHead"]
            elif t == "borderFill":
                f = next((k.get("faceColor") for k in e.iter() if ln(k) == "winBrush"), None)
                if f and re.match(r"#[0-9A-Fa-f]{6}$", f) and f.upper() != "#FFFFFF": s.fills[e.get("id")] = f.lower()
        s.bins = {}
        f = d / "content.hpf.gz"
        if f.exists():
            for e in ET.fromstring(gzip.open(f).read()).iter():
                if ln(e) == "item" and "BinData/" in e.get("href", ""): s.bins[e.get("id")] = re.sub(r"\.\w+$", "", e.get("href").split("/")[-1])

    def paras(s, ps):
        return [b for p in ps if ln(p) == "p" for b in s.para(p)]

    def para(s, p):
        al, out, after, cur = s.aligns.get(p.get("paraPrIDRef"), ""), [], [], []
        def flush():
            nonlocal cur
            if "".join(c[0] for c in cur).strip():
                cur[0][0] = cur[0][0].lstrip(); cur[-1][0] = cur[-1][0].rstrip()
                out.append({"p": cur, "a": al} if al else {"p": cur})
            cur = []
        for r in p:
            if ln(r) != "run": continue
            b, c = s.chars.get(r.get("charPrIDRef"), (False, ""))
            for k in r:
                if ln(k) == "t":
                    t = k.text or ""
                    for q in k: t += {"lineBreak": "\n", "tab": " ", "nbSpace": " ", "fwSpace": " "}.get(ln(q), q.text or "") + (q.tail or "")
                    if t:
                        if cur and cur[-1][1:] == [b, c]: cur[-1][0] += t
                        else: cur.append([t, b, c])
                else:
                    for q in k if ln(k) == "ctrl" else ():
                        if ln(q) == "autoNum":
                            g = next((x for x in q if ln(x) == "autoNumFormat"), None); g = {} if g is None else g
                            cur.append([(g.get("prefixChar") or "") + q.get("num", "") + (g.get("suffixChar") or ""), b, c])
                    (after if "".join(c[0] for c in cur).strip() else out).extend(s.obj(k))
        flush()
        s.hd.put(out, *s.heads.get(p.get("paraPrIDRef"), (0, "", 0)))
        return out + after

    def obj(s, k):
        t = ln(k); one = lambda n: next((x for x in k if ln(x) == n), None)
        sz = one("sz"); w = round(int(sz.get("width", TEXT_W)) / TEXT_W, 3) if sz is not None else 1
        cap = one("caption"); cp = [b for x in cap if ln(x) == "subList" for b in s.paras(x)] if cap is not None else []
        o = []
        if t == "tbl":
            rows = []
            for tr in k:
                if ln(tr) != "tr": continue
                row = []
                for tc in tr:
                    if ln(tc) != "tc": continue
                    g = {ln(x): x for x in tc}; sp = g.get("cellSpan"); ce = {"b": s.paras(g["subList"]) if "subList" in g else []}
                    if sp is not None:
                        if int(sp.get("colSpan", 1)) > 1: ce["c"] = int(sp.get("colSpan"))
                        if int(sp.get("rowSpan", 1)) > 1: ce["r"] = int(sp.get("rowSpan"))
                    if "cellSz" in g: ce["w"] = int(g["cellSz"].get("width", 0))
                    if s.fills.get(tc.get("borderFillIDRef")): ce["bg"] = s.fills[tc.get("borderFillIDRef")]
                    row.append(ce)
                rows.append(row)
            o = [{"tbl": rows, "w": w}]
        elif t == "pic":
            im = next((x for x in k.iter() if ln(x) == "img"), None); cl = one("imgClip"); dm = one("imgDim")
            if im is not None and im.get("binaryItemIDRef") in s.bins:
                e = {"img": s.bins[im.get("binaryItemIDRef")], "w": w}
                if cl is not None: e["crop"] = [int(cl.get(a, 0)) for a in ("left", "top", "right", "bottom")]
                if dm is not None: e["dim"] = [int(dm.get("dimwidth", 0)), int(dm.get("dimheight", 0))]
                ro = one("rotationInfo"); turn = round(int(ro.get("angle", 0)) / 90) % 4 if ro is not None else 0
                if turn: e["turn"] = turn  # 한글에서 돌려 놓은 사진 (시계 방향 90도 단위)
                o = [e]
        elif t in ("rect", "ellipse", "polygon", "container"):
            for x in k:
                if ln(x) == "drawText": o.append({"tbl": [[{"b": [b for y in x if ln(y) == "subList" for b in s.paras(y)]}]], "w": w, "box": 1})
                elif ln(x) in ("pic", "rect", "container", "tbl"): o += s.obj(x)
        if cp:
            if o: o[-1]["cap"] = cp
            else: o = cp
        return o

def read(d):
    d = pathlib.Path(d); out = []
    if (d / "DocInfo.gz").exists():
        h = Hwp(d)
        for f in sorted(d.glob("Section*.gz"), key=lambda f: int(re.sub(r"\D", "", f.name))):
            out += h.paras(tree(gzip.open(f).read()).kids)
    else:
        h = Hwpx(d)
        for f in sorted(d.glob("section*.xml.gz"), key=lambda f: int(re.sub(r"\D", "", f.name))):
            out += h.paras(ET.fromstring(gzip.open(f).read()))
    return out
