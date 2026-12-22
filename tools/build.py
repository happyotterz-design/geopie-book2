"""분류표와 피드백 엑셀을 읽어 사이트 데이터(data/*.json)를 다시 만듭니다.

  python3 tools/build.py 분류안.xlsx 피드백폴더 [본문.json]

- 원고와 패들렛 글의 연결은 tools/links.txt의 연번을 씁니다. 분류표의 연번이 바뀌면 함께 고칩니다.
- 피드백 엑셀은 '원고별 현황'과 '수정 요청' 시트가 있는 파일이면 몇 개든 함께 읽습니다.
"""
import sys, json, re, glob, datetime, difflib, pathlib
import openpyxl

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
        no, cur, old, src, reg = ln.split("|")
        regs = []
        for r in filter(None, reg.split(";")):
            n, c = r.split("@")
            la, lo = map(float, c.split(","))
            kr = 33 <= la <= 38.7 and 125.8 <= lo <= 129.7
            regs.append({"name": n, "lat": la, "lon": lo, "kr": kr})
        links[int(no)] = (int(cur), [int(x) for x in old.split(",") if x], src, regs)
    terms = {}
    for ln in (ROOT / "tools/terms.txt").read_text().splitlines():
        no, t, d = ln.split("|")
        terms.setdefault(int(no), []).append([t, d])
    wb = openpyxl.load_workbook(xlsx)
    chapters = [(r[0], r[1], r[3]) for r in wb["요약"].iter_rows(min_row=5, max_row=17, values_only=True) if r[0]]
    book = {c: int(b[0]) for b, c, _ in chapters}
    out = []
    for r in wb["원고 분류"].iter_rows(min_row=2, values_only=True):
        if not r[0]:
            continue
        cur, old, src, regs = links[r[0]]
        assert num[cur][0] == r[3], (cur, r[3])
        ups = set()
        for i in [cur] + old:
            ups.update(posts[i])
        out.append({"id": f"p{cur}", "no": r[0], "num": num[cur][1], "book": book[r[2]], "chapter": r[2], "author": r[3],
                    "title": r[4], "topics": [t.strip() for t in re.split(r",(?![^(]*\))", r[5] or "") if t.strip()],
                    "final": "없음" not in (r[6] or ""), "uploads": sorted(ups),
                    "regionBy": src, "regions": regs, "terms": terms.get(r[0], [])})
    return {"asOf": "2026-12-22", "chapters": [{"book": int(b[0]), "name": c, "about": a} for b, c, a in chapters], "items": out}

def feedback(folder, items):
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
        for r in wb["수정 요청"].iter_rows(min_row=5, values_only=True):
            mid = key.get((r[1], int(r[2]))) if r[0] and r[2] else None
            if mid:
                out[mid]["items"].append(dict(zip(["kind", "rule", "where", "now", "fix", "why", "state", "memo"], [x or "" for x in r[3:11]])))
    return out

def dump(name, obj):
    (ROOT / "data" / name).write_text(json.dumps(obj, ensure_ascii=False, indent=None if name == "text.json" else 1), encoding="utf-8")

if __name__ == "__main__":
    ms = manuscripts(sys.argv[1])
    dump("manuscripts.json", ms)
    fb = feedback(sys.argv[2], ms["items"])
    dump("feedback.json", fb)
    if len(sys.argv) > 3:
        raw = json.load(open(sys.argv[3], encoding="utf-8"))
        ids = {m["id"] for m in ms["items"]}
        dump("text.json", {k: v for k, v in raw.items() if k in ids})
    b = [sum(m["book"] == n for m in ms["items"]) for n in (1, 2)]
    print(len(ms["items"]), "편", b, "/ 피드백", len(fb), "편", sum(len(x["items"]) for x in fb.values()), "건")
