"""한글 파일에서 꺼낸 내용을 e북 쪽(사진, 질문, 예시 답변, 본문, 박스, 색인용 설명)으로 나눕니다.

  python3 tools/pages.py 압축푼폴더

- 입력 폴더 모양은 tools/hwp.py 맨 위 설명을 봅니다. (`pip install pillow` 필요)
- 결과: data/pages/p107.json, img/p107/BIN0001.webp
- 마지막 문단 뒤에 이어지는 박스만 박스 쪽으로 보냅니다. 본문 사이에 끼운 박스는 원고 자리에 그대로 둡니다.
"""
import json, pathlib, re, shutil, sys
from PIL import Image
import hwp

ROOT = pathlib.Path(__file__).resolve().parent.parent
BLUR = json.loads((ROOT / "data/site.json").read_text(encoding="utf-8")).get("blur", [])  # 얼굴이나 계좌 번호를 가린 사진
MARK = [("qa", r"질문(과|및)예시답변"), ("q", r"질문"), ("a", r"(예시)?답[변안](-미완성)?"), ("body", r"설명|본문"),
        ("tail", r"색인용?용어(설명)?|위치|지도표기대상지역|다루(는|고있는)지역.*|참고자료|보조자료|자료출처|출처:")]
text = lambda b: "".join(t[0] for t in b.get("p", [])).strip()
one = lambda b: len(b.get("tbl", [])) == 1 and len(b["tbl"][0]) == 1

def mark(b, top):
    t = text(b)
    if re.match(r"[\[<]\s*(지도 표기 대상|(원고에서 )?다루(는|고 있는)) 지역\s*[\]>]", t):
        return "tail"  # 제목과 같은 줄에 지역을 이어 쓴 경우
    if not t or len(t) > 24 or not (t[0] == "[" or top or re.match("<(색인|지도 표기)", t)):
        return None
    t = re.sub(r"[\[\]<>\s]", "", t)
    return next((k for k, r in MARK if re.fullmatch(r, t)), None)

def split(blocks):
    """원고의 바깥 틀(1칸 표)을 벗기고 [질문] 같은 머리말에서 쪽을 나눕니다."""
    pages, state = [], "photo"
    def put(b):
        if not pages or pages[-1]["k"] != state:
            pages.append({"k": state, "b": []})
        pages[-1]["b"].append(b)
    def joined(f):
        """여러 줄로 나뉜 한 칸짜리 틀(머리말 칸 + 내용 칸)은 한 틀로 봅니다."""
        t = f.get("tbl", [])
        if len(t) > 1 and all(len(r) == 1 for r in t) and t[0][0]["b"] and mark(t[0][0]["b"][0], False):
            return {**f, "tbl": [[{**t[-1][0], "b": [b for r in t for b in r[0]["b"]]}]]}
        return f
    def spread(bs):
        """틀 안에 따로 표로 넣은 [색인용 용어 설명], [지도 표기 대상 지역]은 표를 벗깁니다."""
        for b in bs:
            i = b["tbl"][0][0]["b"] if one(b) else []
            if i and mark(i[0], False) == "tail": yield from i
            else: yield b
    for f in blocks:
        f = joined(f)
        frame = one(f)
        inner = f["tbl"][0][0]["b"] if frame else [f]
        if frame and inner:
            m = mark(inner[0], False)
            if state == "body" and re.match(r"\[.+\]$", text(inner[0])) and not m and not any(one(b) for b in inner):
                put(f); continue  # 틀 자체가 박스
            if not m:
                state = {"q": "a" if "tbl" in inner[0] else "body", "a": "body", "qa": "body"}.get(state, state)
        for b in spread(inner + f.get("cap", []) if frame else inner):
            m = mark(b, not frame)
            if m:
                state = m
                if m == "tail": put({**b, "h": 1})
            elif "p" not in b or re.search(r"\w", text(b)):
                put(b)
    out = []
    for p in pages:
        if p["k"] == "body":
            b, i = p["b"], len(p["b"])
            source = lambda x: re.match(r"[▲(\[]?\s*출처|▲", text(x))
            while i and (one(b[i - 1]) or source(b[i - 1])):
                i -= 1
            while i < len(b) and not one(b[i]):
                i += 1
            if 0 < i < len(b):
                out += [{"k": "body", "b": b[:i]}, {"k": "box", "b": b[i:]}]; continue
        out.append(p)
    # 색인용 설명 뒤에 놓인 박스도 박스 쪽으로
    if out and out[-1]["k"] == "tail" and any(one(b) for b in out[-1]["b"]):
        late = [b for b in out[-1]["b"] if one(b)]
        out[-1]["b"] = [b for b in out[-1]["b"] if not one(b)]
        if out[-2]["k"] == "box": out[-2]["b"] += late
        else: out.insert(-1, {"k": "box", "b": late})
    return out

class Maker:
    def __init__(s, src, dst):
        s.src, s.dst, s.names = src, dst, {}

    def img(s, b):
        f = s.src / (b["img"] + ".webp")
        if not f.exists():
            return None
        crop, dim = b.get("crop"), b.get("dim")
        turn = b.get("turn", 0); key = (b["img"], tuple(crop or ()), turn)
        if key not in s.names:
            im = Image.open(f); W, H = im.size
            box = (0, 0, W, H)
            if crop and dim and dim[0] and dim[1]:
                l, t, r, d = crop
                c = (round(l / dim[0] * W), round(t / dim[1] * H), round(r / dim[0] * W), round(d / dim[1] * H))
                c = (max(0, c[0]), max(0, c[1]), min(W, c[2]), min(H, c[3]))
                if c[2] - c[0] > 20 and c[3] - c[1] > 20:
                    box = c
            n = sum(k[0] == b["img"] for k in s.names)
            name = b["img"] + ("-%d" % (n + 1) if n else "") + ".webp"
            s.dst.mkdir(parents=True, exist_ok=True)
            cut = max(box[0], box[1], W - box[2], H - box[3]) > 3
            if "%s/%s" % (s.dst.name, name) in BLUR and (s.dst / name).exists():
                im = Image.open(s.dst / name)
                print("가린 사진을 그대로 두었습니다. 새 사진이 올라온 것이면 다시 가려서 바꿔 주세요:", s.dst.name, name)
            elif cut or turn:
                im = im.crop(box).rotate(-90 * turn, expand=True); im.save(s.dst / name, quality=84, method=6)
            else:
                shutil.copyfile(f, s.dst / name)
            s.names[key] = (name, im.size)
        return s.names[key]

    def blocks(s, bs, width):
        out = []
        for b in bs:
            b = dict(b)
            pct = min(100, round(b.pop("w", 1) * hwp.TEXT_W / width * 100))
            if "img" in b:
                got = s.img(b)
                if not got:
                    print("사진 없음:", s.src.name, b["img"]); continue
                b = {"img": got[0], "s": got[1], "w": pct, **({"cap": b["cap"]} if "cap" in b else {})}
            elif "tbl" in b:
                rows = []
                for r in b["tbl"]:
                    rows.append([{**{k: v for k, v in c.items() if k in ("c", "r", "bg")}, "w": c.get("w", 0), "b": s.blocks(c["b"], c.get("w") or width)} for c in r])
                full = max((sum(c["w"] for c in r) for r in rows), default=0)
                for r in rows:
                    for c in r: c["w"] = round(c["w"] / full * 100) if full else 0
                b = {"tbl": rows, "w": pct, **({"cap": b["cap"]} if "cap" in b else {}), **({"h": 1} if "h" in b else {})}
            if "cap" in b: b["cap"] = s.blocks(b["cap"], width)
            out.append(b)
        return out

if __name__ == "__main__":
    src = pathlib.Path(sys.argv[1])
    masked = {b: (ROOT / "img" / b).read_bytes() for b in BLUR if (ROOT / "img" / b).exists()}
    for d in ("data/pages", "img"):
        shutil.rmtree(ROOT / d, ignore_errors=True)
    for b, data in masked.items():  # 가린 사진은 지우지 않고 되돌려 둡니다
        (ROOT / "img" / b).parent.mkdir(parents=True, exist_ok=True); (ROOT / "img" / b).write_bytes(data)
    (ROOT / "data/pages").mkdir(parents=True)
    n = 0
    for d in sorted(src.iterdir(), key=lambda p: int(p.name[1:])):
        mk = Maker(d, ROOT / "img" / d.name)
        pages = [{"k": p["k"], "b": mk.blocks(p["b"], 47624)} for p in split(hwp.read(d))]
        (ROOT / "data/pages" / (d.name + ".json")).write_text(json.dumps(pages, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        ks = [p["k"] for p in pages]; n += 1
        if ks[:4] != ["photo", "q", "a", "body"] or len(set(ks)) != len(ks):
            print(d.name, ks)
    print(n, "편")
