"""피드백이 사이트에 더해지고 고쳐진 시각을 data/times.json에 적습니다. build.py가 끝에 부릅니다.
처음이거나 `python3 tools/times.py --git`이면 저장소 기록(커밋 시각)에서 찾습니다. 모두 한국 시간입니다.
엑셀의 추가일, 반영일과 날짜가 다르면 app.js가 시각을 쓰지 않고 날짜만 보여 줍니다."""
import json, subprocess, sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data/times.json"
KST = timezone(timedelta(hours=9))


def note(times, feedback, at):
    """times: {"p107:1-9": {"a": 더한 시각, "d": 고친 시각, "r": 회차}}. 이미 적은 시각은 그대로 둡니다."""
    for post, f in feedback.items():
        for x in f["items"]:
            t = times.setdefault(f"{post}:{x['no']}", {})
            if t.get("r", 1) != x.get("round", 1):  # 다음 회차로 다시 낸 요청은 그때 더한 것으로 봅니다.
                t.pop("a", None)
            t["r"] = x.get("round", 1)
            t.setdefault("a", at)
            if x.get("done"):
                t.setdefault("d", at)
            else:
                t.pop("d", None)


def clean(times, feedback):
    return {k: times[k] for k in (f"{post}:{x['no']}" for post, f in feedback.items() for x in f["items"])}


def from_git():
    git = lambda *a: subprocess.run(["git", "-C", str(ROOT), *a], capture_output=True, text=True, check=True).stdout
    times = {}
    for line in git("log", "--reverse", "--format=%H %ct", "--", "data/feedback.json").splitlines():
        h, ct = line.split()
        try:
            old = json.loads(git("show", f"{h}:data/feedback.json"))
            note(times, old, datetime.fromtimestamp(int(ct), KST).strftime("%Y-%m-%d %H:%M"))
        except (ValueError, KeyError, AttributeError, TypeError, subprocess.CalledProcessError):
            continue
    return times


def update(git=False):
    fb = json.loads((ROOT / "data/feedback.json").read_text())
    times = from_git() if git or not OUT.exists() else json.loads(OUT.read_text())
    note(times, fb, datetime.now(KST).strftime("%Y-%m-%d %H:%M"))
    OUT.write_text(json.dumps(clean(times, fb), ensure_ascii=False, separators=(",", ":"), sort_keys=True))


if __name__ == "__main__":
    update("--git" in sys.argv)
