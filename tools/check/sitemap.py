#!/usr/bin/env python3
"""sitemap.xml 의 lastmod 를 페이지를 실제로 고친 날(한국 시간)에 맞춘다.

  python3 tools/check/sitemap.py          날짜를 고쳐 쓴다(커밋 전 파일은 오늘 날짜)
  python3 tools/check/sitemap.py --check  고친 날보다 늦은 곳이 있으면 실패. 하루 차이는 봐준다
"""
import datetime
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
MAP = ROOT / "public/sitemap.xml"
KST = datetime.timezone(datetime.timedelta(hours=9))


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, check=True, capture_output=True, text=True).stdout.strip()


def source(path):
    """주소에 해당하는 파일이나 폴더. 메인은 index.html 하나만 본다."""
    if path == "/":
        return "public/index.html"
    return "public" + (path.rstrip("/") if path.endswith("/") else path + ".html")


def changed(path):
    src = source(path)
    if not (ROOT / src).exists():
        sys.exit(f"sitemap.xml 의 {path} 에 해당하는 파일이 없습니다: {src}")
    if git("status", "--porcelain", "--", src):
        return datetime.datetime.now(KST).date()
    return datetime.datetime.fromtimestamp(int(git("log", "-1", "--format=%ct", "--", src)), KST).date()


def main():
    check = "--check" in sys.argv
    if check and git("rev-parse", "--is-shallow-repository") == "true":
        sys.exit("커밋 기록이 얕아 날짜를 알 수 없습니다. checkout 에 fetch-depth: 0 을 넣으세요.")
    late = []

    def fix(m):
        day = changed(m[2])
        if day - datetime.date.fromisoformat(m[4]) > datetime.timedelta(days=1 if check else 0):
            late.append(f"{m[2]}  {m[4]} → {day}")
            return f"{m[1]}{m[2]}{m[3]}{day}"
        return m[0]

    text = MAP.read_text(encoding="utf-8")
    new = re.sub(r"(<loc>https://nihongodic\.com)([^<]+)(</loc><lastmod>)([\d-]+)", fix, text)
    print("\n".join(late) or "sitemap.xml 날짜가 맞습니다.")
    if check and late:
        sys.exit("python3 tools/check/sitemap.py 를 돌려 날짜를 고친 뒤 함께 커밋하세요.")
    if not check:
        MAP.write_text(new, encoding="utf-8")


main()
