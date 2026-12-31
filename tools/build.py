"""분류표와 피드백 엑셀을 읽어 사이트 데이터(data/*.json)를 다시 만듭니다.

  python3 tools/build.py 분류안.xlsx 피드백폴더

- 원고 순서는 분류표의 줄 순서를 따릅니다. ‘지역 표시’처럼 이름에 ‘지역’이 든 열이 있으면 제목 뒤에 붙입니다.
- 피드백 엑셀은 '원고별 현황'과 '수정 요청' 시트가 있는 파일이면 몇 개든 함께 읽습니다.
"""
import sys, json, re, glob, datetime, difflib, pathlib
import openpyxl
import times

ROOT = pathlib.Path(__file__).resolve().parent.parent
norm = lambda s: re.sub(r"[^0-9A-Za-z가-힣]", "", str(s or "")).lower()
iso = lambda s: "20" + s

def manuscripts(xlsx):
    posts = {}
    for tok in (ROOT / "tools/posts.csv").read_text().split():
        i, a, b = tok.split(",")
        posts[int(i)] = (iso(a), iso(b))
    num = {}
    for ln in (ROOT / "tools/numbers.txt").read_text().splitlines():
        if ln and ln[0] != "#":
            who, ids = ln.split("|")
            num.update({int(i): (who, n) for n, i in enumerate(ids.split(","), 1)})
    links = {}
    for ln in (ROOT / "tools/links.txt").read_text().splitlines():
        if not ln or ln[0] == "#":
            continue
        cur, old, src, reg = ln.split("|")
        regs = []
        for r in filter(None, reg.split(";")):
            n, c = r.split("@")
            la, lo = map(float, c.split(","))
            kr = 33 <= la <= 38.7 and 125.8 <= lo <= 129.7
            regs.append({"name": n, "lat": la, "lon": lo, "kr": kr})
        links[int(cur)] = ([int(x) for x in old.split(",") if x], src, regs)
    terms = {}
    for ln in (ROOT / "tools/terms.txt").read_text().splitlines():
        no, t, d = ln.split("|")
        terms.setdefault(int(no), []).append([t, d])
    wb = openpyxl.load_workbook(xlsx)
    chapters = [(r[0], r[1], r[3]) for r in wb["요약"].iter_rows(min_row=5, max_row=17, values_only=True) if r[0]]
    book = {c: int(b[0]) for b, c, _ in chapters}
    # 분류표의 줄은 작성자와 제목으로 찾으므로 연번이 바뀌어도 됩니다.
    known = {f"p{i}": who for i, (who, _) in num.items()}
    titles = {m["id"]: m["title"] for m in json.loads((ROOT / "data/manuscripts.json").read_text(encoding="utf-8"))["items"]}
    out, used = [], set()
    head = [str(c.value or "") for c in wb["원고 분류"][1]]
    col = next((i for i, h in enumerate(head) if "지역" in h), None)
    for r in wb["원고 분류"].iter_rows(min_row=2, values_only=True):
        if not r[0]:
            continue
        ratio = lambda i: difflib.SequenceMatcher(None, norm(titles.get(i, "")), norm(r[4])).ratio()
        pid = max((i for i, who in known.items() if who == r[3] and i not in used), key=ratio)
        if ratio(pid) < .9:
            print("제목이 바뀜 (확인):", r[3], titles.get(pid, "(책에서 뺀 원고)"), "->", r[4])
        used.add(pid); cur = int(pid[1:])
        old, src, regs = links[cur]
        ups = set()
        for i in [cur] + old:
            ups.update(posts[i])
        out.append({"id": f"p{cur}", "no": r[0], "num": num[cur][1], "book": book[r[2]], "chapter": r[2], "author": r[3],
                    "title": r[4], "place": str(r[col] or "").strip("() ") if col is not None else "", "topics": [t.strip() for t in re.split(r",(?![^(]*\))", r[5] or "") if t.strip()],
                    "final": "없음" not in (r[6] or ""), "uploads": sorted(ups),
                    "regionBy": src, "regions": regs, "terms": terms.get(cur, [])})
    return {"asOf": "2026-12-22", "chapters": [{"book": int(b[0]), "name": c, "about": a} for b, c, a in chapters], "items": out}

def text(b):
    """문단이나 표 하나의 글"""
    return "".join(x[0] for x in b.get("p", [])) or " ".join(text(x) for r in b.get("tbl", []) for c in r for x in c["b"])

def boxes(ms):
    """본문과 박스 쪽의 박스 제목을 모읍니다. 용어 묶기는 tools/boxes.txt를 따릅니다. 한 박스에 [제목]이 여러 개면 모두 적습니다."""
    key = lambda t: re.sub(r"[^0-9a-z가-힣]", "", t.lower())
    bare = lambda t: re.sub(r"^[\s\[<［]+(?!참고\])|[\s\]>］]+$", "", t).strip() if not t.startswith("[참고]") else t
    terms, skip, near = {}, set(), []
    for ln in (ROOT / "tools/boxes.txt").read_text(encoding="utf-8").splitlines():
        if not ln.strip() or ln[0] == "#":
            continue
        a, b, *why = ln.split("|")
        if a == "-": skip.add(key(b))
        elif a == "=": near.append({"w": b.split(";"), "why": why[0]})
        else: terms[key(a)] = b.split(";")
    out = []
    for m in ms["items"]:
        n = 0
        for p in json.loads((ROOT / f"data/pages/{m['id']}.json").read_text(encoding="utf-8")):
            for b in p["b"] if p["k"] in ("body", "box") else []:
                if "tbl" not in b:
                    continue
                one, ls = len(b["tbl"]) == 1 == len(b["tbl"][0]), [text(x).strip() for x in b["tbl"][0][0]["b"]]
                ls = [x for x in ls if x]
                # 첫 줄은 짧으면 괄호가 없어도 제목입니다. 여러 칸인 표는 [제목]이 있을 때만 박스로 봅니다.
                ts = [bare(x) for i, x in enumerate(ls) if len(x) < 75 and (re.match(r"[\[<［]", x) if i or not one else True)]
                ts = [t for t in ts if key(t) not in skip and not re.match(r"[^\]]*제작 요청\]", t)]  # "[지도 제작 요청] …"은 제목이 아닙니다
                if not ts and one and not any(key(bare(x)) in skip for x in ls[:1]):
                    print("제목이 없는 박스 (tools/boxes.txt 확인):", m["author"], m["num"], (ls or ["글 없음"])[0][:40])
                n += bool(ts)
                for t in ts:
                    w = terms.get(key(t)) or [re.sub(r"\s*[(（].*", "", t)]
                    if key(t) not in terms and (len(w[0]) > 14 or "?" in t):
                        print("용어를 정할 박스 (tools/boxes.txt에 추가):", m["author"], m["num"], t)
                    out.append({"m": m["id"], "n": n, "t": t, "w": w})
    known = {key(w) for x in out for w in x["w"]}
    return {"boxes": out, "near": [x for x in near if all(key(w) in known for w in x["w"])]}

def written(m):
    """작성자가 원고에 직접 쓴 '다루는 지역'을 그대로. 우리가 본문에서 읽어 낸 지역은 넣지 않습니다. 없으면 빈 글."""
    f = ROOT / "data/pages" / (m["id"] + ".json")
    if not f.exists():
        return ""
    name = r"\s*[\[<]?\s*(?:원고에서\s*)?(?:다루(?:는|고 있는)\s*지역|지도 표기 대상 지역|위치|지역)\s*(?:[\]>]\s*[-:]?|:)\s*"
    text = lambda b: "".join(t[0] for t in b.get("p", []))
    ps, got, on = json.loads(f.read_text(encoding="utf-8")), [], False
    tail = [b for p in ps if p["k"] == "tail" for b in p["b"] if b.get("p")]
    for b in tail:
        t = text(b).strip(); k = re.match(name, t)
        if k:
            on = True; t = t[k.end():].strip()
        elif b.get("h") or t.startswith(("[", "<")):
            on = False
        if on and t:
            got.append(re.sub(r"^[•\-]\s*", "", t))
    if not got:
        got = [t[k.end():].strip() for p in ps if p["k"] == "body" for t in [text(b) for b in p["b"]] for k in [re.match(name, t)] if k and len(t) < 80]
    if not got and m["regionBy"] == "A" and tail:  # 제목 없이 맨 마지막 줄에 지역만 적은 원고
        got = [text(tail[-1]).strip()]
    return "\n".join(got)

def uploads():
    """tools/uploads.txt: 새로 올라온 파일. '김수민 3|2026-12-23 14:05' 또는 확인까지 끝났으면 '김수민 3|2026-12-23 14:05|확인함'. 시간은 빼도 됩니다."""
    f = ROOT / "tools/uploads.txt"
    for ln in f.read_text(encoding="utf-8").splitlines() if f.exists() else []:
        if ln.strip() and ln[0] != "#":
            who, day, *done = [x.strip() for x in ln.split("|")]
            name, n = who.rsplit(" ", 1)
            at = datetime.datetime.strptime(day, "%Y-%m-%d %H:%M" if " " in day else "%Y-%m-%d")
            yield name, int(n), at.strftime("%Y-%m-%d"), at.strftime("%Y-%m-%d %H:%M") if " " in day else day, bool(done and done[0])

def day(v):
    """엑셀의 날짜 칸을 2026-12-23 모양으로"""
    if isinstance(v, (datetime.datetime, datetime.date)):
        return v.isoformat()[:10]
    m = re.search(r"(\d{4})\D+(\d{1,2})\D+(\d{1,2})", str(v or ""))
    return "%s-%02d-%02d" % (m[1], int(m[2]), int(m[3])) if m else ""

def feedback(folder, items, seen):
    out = {}
    for f in sorted(glob.glob(str(pathlib.Path(folder) / "*.xlsx"))):
        wb = openpyxl.load_workbook(f, data_only=True)
        if not {"원고별 현황", "수정 요청"} <= set(wb.sheetnames):
            continue
        key, first = {}, {}
        m = re.search(r"(\d{4})년 (\d+)월 (\d+)일", str(wb["원고별 현황"]["A2"].value))
        date = "%s-%02d-%02d" % (m[1], int(m[2]), int(m[3])) if m else datetime.date.today().isoformat()
        for r in wb["원고별 현황"].iter_rows(min_row=5, values_only=True):
            if not r[0] or not isinstance(r[1], (int, float)):
                continue
            best = next((x for x in items if x["author"] == r[0] and x["num"] == int(r[1])), None)
            if not best:
                print("짝을 찾지 못함:", r[0], r[1], r[2]); continue
            if difflib.SequenceMatcher(None, norm(best["title"]), norm(r[2])).ratio() < .5:
                print("제목이 다름 (확인):", r[0], r[1], r[2], "/", best["title"])
            key[(r[0], int(r[1]))] = best["id"]
            out[best["id"]] = {"date": date, "first": r[8] or "", "items": []}
        head = [str(c.value or "").strip() for c in wb["수정 요청"][4]]
        at = {k: head.index(h) for k, h in (("round", "회차"), ("added", "추가일"), ("done", "반영일"), ("code", "코드")) if h in head}
        for r in wb["수정 요청"].iter_rows(min_row=5, values_only=True):
            mid = key.get((r[1], int(r[2]))) if r[0] and r[2] else None
            if mid:
                it = dict(zip(["kind", "rule", "where", "now", "fix", "why", "state", "memo"], [x or "" for x in r[3:11]]))
                it["state"] = str(it["state"]).strip()
                it["no"] = str(r[0]).strip()
                it["rule"] = re.sub(r"^[A-Z]-\d+\s*", "", it["rule"])
                n = re.search(r"\d+", str(r[at["round"]] or "")) if "round" in at else None
                if n and int(n[0]) > 1:
                    it["round"] = int(n[0])
                if "code" in at and r[at["code"]]:
                    it["code"] = str(r[at["code"]]).strip()
                for k in ("added", "done"):
                    if k in at and day(r[at[k]]):
                        it[k] = day(r[at[k]])
                out[mid]["items"].append(it)
    for mid, d in seen.items():
        if mid in out:
            out[mid]["seen"] = d
    return out

def dump(name, obj):
    (ROOT / "data" / name).write_text(json.dumps(obj, ensure_ascii=False, indent=1), encoding="utf-8")

if __name__ == "__main__":
    ms = manuscripts(sys.argv[1])
    seen = {}
    for name, n, d, at, done in uploads():
        m = next((x for x in ms["items"] if (x["author"], x["num"]) == (name, n)), None)
        if not m:
            print("uploads.txt에서 원고를 찾지 못함:", name, n); continue
        m["uploads"] = sorted({*m["uploads"], d})
        m["again"] = max(m.get("again", ""), d)
        m.setdefault("revs", []).append(d)  # 한 줄이 수정 한 번: 줄 수가 몇 차 수정인지가 됩니다.
        m.setdefault("revAt", []).append(at)
        ms["asOf"] = max(ms["asOf"], d)
        if done:
            seen[m["id"]] = max(seen.get(m["id"], ""), d)
    for m in ms["items"]:
        m["written"] = written(m)
    print("지역을 쓴 원고", sum(bool(m["written"]) for m in ms["items"]), "편, 안 쓴 원고", sum(not m["written"] for m in ms["items"]), "편")
    dump("manuscripts.json", ms)
    bx = boxes(ms); dump("boxes.json", bx)
    print("박스", len({(x["m"], x["n"]) for x in bx["boxes"]}), "개")
    fb = feedback(sys.argv[2], ms["items"], seen)
    dump("feedback.json", fb)
    times.update()
    b = [sum(m["book"] == n for m in ms["items"]) for n in (1, 2)]
    print(len(ms["items"]), "편", b, "/ 피드백", len(fb), "편", sum(len(x["items"]) for x in fb.values()), "건")
