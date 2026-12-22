#!/usr/bin/env python3
"""사이트 안 링크 점검: public/ 의 모든 HTML에서 href·src가 가리키는 내부 주소가 실제로 있는지 본다.
있다고 보는 경우: 파일이 있음 / 폴더에 index.html이 있음 / .html을 붙이면 있음 / _redirects에 적힌 주소.
자바스크립트가 만드는 링크(href: "/…", href="/…")와 _redirects 가 보내는 곳도 본다.
사용: python3 tools/check/links.py          (깨진 링크가 있으면 종료 코드 1)
      python3 tools/check/links.py --live   배포된 사이트에서 사이트맵과 내부 링크를 실제로 열어 본다 (매일 .github/workflows/links.yml)"""
import os, re, sys, html, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit, unquote
ROOT = os.path.join(os.path.dirname(__file__), '..', '..', 'public')
redirects = []
for line in open(os.path.join(ROOT, '_redirects'), encoding='utf-8'):
    line = line.split('#')[0].split()
    if len(line) >= 2: redirects.append(line[0])

def redirected(p):
    for r in redirects:
        if r.endswith('*') and p.startswith(r[:-1]): return True
        if p == r or p.rstrip('/') == r.rstrip('/'): return True
    return False

def exists(p):
    f = os.path.join(ROOT, unquote(p).lstrip('/'))
    if p.endswith('/'): return os.path.isfile(os.path.join(f, 'index.html'))
    return os.path.isfile(f) or os.path.isfile(f + '.html') or os.path.isfile(os.path.join(f, 'index.html'))

bad = []; seen = set()
for dp, _, fs in os.walk(ROOT):
    for fn in fs:
        if not fn.endswith('.html') or fn.startswith('naver'): continue
        path = os.path.join(dp, fn); rel = '/' + os.path.relpath(path, ROOT).replace(os.sep, '/')
        base = rel.rsplit('/', 1)[0] + '/'
        src = open(path, encoding='utf-8').read()
        mb = re.search(r'<base href="(/[^"]*/)"', src)  # <base> 가 있으면 상대 주소는 그 기준
        if mb: base = mb.group(1)
        src = re.sub(r'<script\b[^>]*>(?!\s*</script>).*?</script>', '', src, flags=re.S)  # 인라인 스크립트 속 문자열은 빼고 본다
        for m in re.finditer(r'\b(?:href|src)="([^"]+)"', src):
            u = html.unescape(m.group(1))
            if re.match(r'^(?:[a-z]+:|//|#|\{|\$)', u, re.I) or '${' in u or "'+" in u: continue
            p = urlsplit(u).path
            if not p: continue
            if not p.startswith('/'): p = os.path.normpath(base + p).replace(os.sep, '/') + ('/' if p.endswith('/') else '')
            seen.add(p)
            if not (exists(p) or redirected(p)): bad.append(f'{rel}: {u}')
# 자바스크립트 속 링크: 따옴표 안이 / 로 시작하는 href 만 (변수로 이어 붙이는 주소는 뺀다)
for dp, _, fs in os.walk(ROOT):
    for fn in fs:
        if not fn.endswith(('.js', '.html')): continue
        path = os.path.join(dp, fn); rel = '/' + os.path.relpath(path, ROOT).replace(os.sep, '/')
        for m in re.finditer(r'''\bhref\s*[:=]\s*\\?(["'])(/(?!/)[^"'`$\\<>\s]*)\\?\1''', open(path, encoding='utf-8').read()):
            p = urlsplit(m.group(2)).path
            seen.add(p)
            if not (exists(p) or redirected(p)): bad.append(f'{rel}: {m.group(2)}')
# _redirects 가 보내는 곳
for line in open(os.path.join(ROOT, '_redirects'), encoding='utf-8'):
    w = line.split('#')[0].split()
    if len(w) >= 2 and w[1].startswith('/') and ':' not in w[1]:
        p = urlsplit(w[1]).path
        if not exists(p): bad.append(f'_redirects: {w[0]} → {w[1]}')

SITE = 'https://nihongodic.com'
def live(p):
    # 잠깐 끊긴 것을 깨진 링크로 알리지 않도록 세 번까지 연다
    for n in range(3):
        try:
            req = urllib.request.Request(SITE + p, headers={'User-Agent': 'Mozilla/5.0 (link check)'})
            with urllib.request.urlopen(req, timeout=20) as r: return None if r.status == 200 else f'{p}: {r.status}'
        except urllib.error.HTTPError as e: err = f'{p}: {e.code}'
        except Exception as e: err = f'{p}: {e}'
        time.sleep(3 * (n + 1))
    return err
if '--live' in sys.argv:
    sm = open(os.path.join(ROOT, 'sitemap.xml'), encoding='utf-8').read()
    urls = sorted(set(re.findall(r'<loc>https://nihongodic\.com([^<]*)</loc>', sm)) | {p for p in seen if re.search(r'/$|/[^./]*$|\.html$', p)})
    with ThreadPoolExecutor(6) as ex: bad += ['실제 사이트 ' + x for x in ex.map(live, urls) if x]
    print(f'실제 사이트에서 {len(urls)}개 주소를 열어 봄')
for b in sorted(set(bad)): print('깨진 링크', b)
print(f'{len(set(bad))}개 깨진 링크')
sys.exit(1 if bad else 0)
