#!/usr/bin/env python3
"""lumipomi.com 빌드: 회사 사이트(lumipomi/site/)와 public/ 에서 옮겨 오는 페이지를 합쳐 배포 폴더 두 개를 만든다.

  lumipomi/dist/           → Worker "lumipomi"          (lumipomi.com, www.lumipomi.com)
  lumipomi/jeildang/dist/  → Worker "lumipomi-jeildang" (jeildang.lumipomi.com)

옮겨 오는 페이지의 원본은 그대로 public/ 에 있다(제1당 앱 빌드 도구가 public/jeildang 을 쓰기 때문).
public/ 쪽을 고치면 다음 배포 때 여기도 같이 바뀐다. 주소가 달라지는 부분만 복사하면서 바꾼다:
  /geumbaeji/ /guild/ /pokemon/  → /games/<이름>/
  /politics/                     → /politics/ (그대로)
  /jeildang/                     → jeildang.lumipomi.com 의 /
공통 메뉴(/shared/nav.js)는 nihongodic 메뉴를 복사해 이름·묶음만 LUMI company 용으로 바꾼다.
nav.js 가 크게 바뀌어 바꿀 자리를 못 찾으면 빌드를 멈춘다(그러면 이전 배포가 그대로 남는다).

사용: python3 lumipomi/build.py   (Cloudflare Workers Builds 의 빌드 명령도 이것)
"""
import json
import os
import re
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PUBLIC = os.path.normpath(os.path.join(HERE, '..', 'public'))
SITE = os.path.join(HERE, 'site')
DIST = os.path.join(HERE, 'dist')
JD_SITE = os.path.join(HERE, 'jeildang', 'site')
JD_DIST = os.path.join(HERE, 'jeildang', 'dist')

LUMI = 'https://lumipomi.com'
JD = 'https://jeildang.lumipomi.com'
OLD = 'https://nihongodic.com'
TEXT = ('.html', '.js', '.css', '.json', '.txt', '.xml', '.webmanifest')


def fail(msg):
    print('build.py: ' + msg, file=sys.stderr)
    sys.exit(1)


def fresh(d):
    if os.path.isdir(d):
        shutil.rmtree(d)
    os.makedirs(d)


def copytree(src, dst):
    shutil.copytree(src, dst, dirs_exist_ok=True)


def drop_naver(d):
    # 네이버 소유 확인 파일은 nihongodic.com 용이라 빼 둔다
    for f in os.listdir(d):
        if f.startswith('naver') and f.endswith('.html'):
            os.remove(os.path.join(d, f))


def rewrite_dir(d, fn, skip=None):
    for dp, _, fs in os.walk(d):
        if skip and (dp == skip or dp.startswith(skip + os.sep)):
            continue
        for f in fs:
            if not f.endswith(TEXT):
                continue
            p = os.path.join(dp, f)
            with open(p, encoding='utf-8') as fh:
                s = fh.read()
            t = fn(s)
            if t != s:
                with open(p, 'w', encoding='utf-8') as fh:
                    fh.write(t)


# 따옴표·괄호·= 바로 뒤에 오는 사이트 안 절대 경로만 바꾼다 (전체 주소 안의 경로는 따로 바꾼다)
def rel(s, old, new):
    return re.sub(r'(?<=["\'`(=])' + re.escape(old), new, s)


def sub_once(s, pattern, repl, what):
    t, n = re.subn(pattern, repl if callable(repl) else lambda m: repl, s, count=1, flags=re.S)
    if n != 1:
        fail('nav.js 에서 바꿀 자리를 못 찾음: ' + what)
    return t


def make_nav(b):
    """nihongodic 공통 메뉴를 LUMI company 메뉴로. b 는 회사 사이트 주소 앞부분('' 또는 https://lumipomi.com)."""
    with open(os.path.join(PUBLIC, 'shared', 'nav.js'), encoding='utf-8') as fh:
        s = fh.read()
    # 위쪽 메뉴: 게임마다 아이콘 하나. 모두 같은 선 그림(흰 선, 굵기 2)에 게임별 색 바탕으로 통일한다.
    # 제1당은 다른 주소(jeildang.lumipomi.com)라 언어 저장이 따로여서 ?lang= 으로 넘긴다
    s = sub_once(s, r'var NAMES = \{.*?\n  \};',
                 'var NAMES = {\n'
                 f'    "{JD}/": ["제1당", "第一党", "First Party"],\n'
                 f'    "{b}/games/geumbaeji/": ["금배지", "金バッジ", "Geumbaeji"],\n'
                 f'    "{b}/games/guild/": ["길드", "ギルド", "Guild"],\n'
                 f'    "{b}/games/pokemon/": ["포켓몬 도감 도우미", "ポケモン図鑑ヘルパー", "Pokédex Helper"]\n'
                 '  };', 'NAMES')

    def icon(d):
        return ('<svg viewBox=\\"0 0 24 24\\" fill=\\"none\\" stroke=\\"currentColor\\" stroke-width=\\"2.2\\" '
                'stroke-linecap=\\"round\\" stroke-linejoin=\\"round\\"><path d=\\"' + d + '\\"/></svg>')
    vote = icon('M4 12h16v8H4zM8 12V4h8v8M10 8l1.5 1.5L14 7M9 16h6')          # 투표함과 투표지
    badge = icon('M8.5 11 6 3h4l2 4 2-4h4l-2.5 8M17 15.5a5 5 0 1 1-10 0 5 5 0 0 1 10 0z')  # 메달(배지)
    swords = icon('M4 4l11 11M13 17l4-4M15 15l4 4M20 4 9 15M7 13l4 4M9 15l-4 4')  # 엇갈린 칼
    book = icon('M5 5a2 2 0 0 1 2-2h12v15H7a2 2 0 0 0-2 2zM5 20a2 2 0 0 0 2 2h12v-4M10 10.5a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0')  # 도감 책
    # label: 아이콘 아래 짧은 글자 [ko, ja, en]. nav.js 가 꼭 읽으므로 빠지면 메뉴 전체가 안 뜬다
    s = sub_once(s, r'var GROUPS = \[.*?\n  \];',
                 'var GROUPS = [\n'
                 f'    {{ path: "{JD}/", href: ["{JD}/", "{JD}/?lang=ja", "{JD}/?lang=en"], glyph: "{vote}", label: ["제1당", "第一党", "Party"], accent: "#6d4fd6", fg: "#ffffff", tools: [] }},\n'
                 f'    {{ path: "{b}/games/geumbaeji/", glyph: "{badge}", label: ["금배지", "バッジ", "Badge"], accent: "#b07d12", fg: "#ffffff", tools: [] }},\n'
                 f'    {{ path: "{b}/games/guild/", glyph: "{swords}", label: ["길드", "ギルド", "Guild"], accent: "#9a5a2e", fg: "#ffffff", tools: [] }},\n'
                 f'    {{ path: "{b}/games/pokemon/", glyph: "{book}", label: ["도감", "図鑑", "Dex"], accent: "#d64545", fg: "#ffffff", tools: [] }}\n'
                 '  ];', 'GROUPS')
    s = sub_once(s, r'var TOOLS = \[.*?\n  \];',
                 'var TOOLS = [\n'
                 f'    {{ path: "{b}/games/geumbaeji/", langs: ["ko", "ja", "en"] }},\n'
                 f'    {{ path: "{b}/games/guild/", langs: ["ko", "ja", "en"] }},\n'
                 f'    {{ path: "{b}/games/pokemon/", langs: ["ko", "ja", "en"] }}\n'
                 '  ];', 'TOOLS')
    s = sub_once(s, r'var NAV_LABEL = \{[^\n]*\};',
                 'var NAV_LABEL = { ko: "LUMI company", ja: "LUMI company", en: "LUMI company" };', 'NAV_LABEL')
    s = sub_once(s, re.escape('\'<a class="home" href="/"><i aria-hidden="true">日</i><b>nihongodic</b></a>\''),
                 f'\'<a class="home" href="{b}\' + ({{ ja: "/ja/", en: "/en/" }}[lang] || "/") + \'"><i aria-hidden="true"><svg viewBox=\\"0 0 24 24\\" width=\\"14\\" height=\\"14\\" fill=\\"none\\" stroke=\\"currentColor\\" stroke-width=\\"4.2\\" stroke-linecap=\\"round\\" stroke-linejoin=\\"round\\"><path d=\\"M9 5.5V14a4 4 0 0 0 4 4h3.5\\"/></svg></i><b>lumi</b></a>\'', 'home 링크')
    s = sub_once(s, re.escape('href="/mypage/"'), f'href="{OLD}/mypage/"', '마이페이지 링크')
    if not b:
        # lumipomi.com 페이지의 위쪽 메뉴 색을 회사 사이트 바탕(lumi.css 의 --paper 등)과 같게
        for a, c in (('--ink:#1c211d;--muted:#6c736b;--paper:#f8f7f2;--line:#dcdcd3;--on:#1c211d;', '--ink:#1f2433;--muted:#646b7d;--paper:#f6f8fc;--line:#dde3ee;--on:#1f2433;'),
                     ('{:host{--ink:#ecefe7;--muted:#9aa197;--paper:#151814;--line:#343a32}}', '{:host{--ink:#eef1f8;--muted:#a3abbd;--paper:#141721;--line:#323849}}')):
            if s.count(a) != 1:
                fail('nav.js 에서 메뉴 색 자리를 못 찾음: ' + a)
            s = s.replace(a, c)
    return '/* 생성물: lumipomi/build.py 가 public/shared/nav.js 를 LUMI company 용으로 바꾼 사본. 직접 고치지 말 것 */\n' + s


def make_ai_nav():
    """LUMI ai(/ai/)는 nihongodic.com 의 한 서비스처럼 보이게 그쪽 메뉴를 그대로 쓴다. 안쪽 주소만 전체 주소로 바꾼다."""
    with open(os.path.join(PUBLIC, 'shared', 'nav.js'), encoding='utf-8') as fh:
        s = fh.read()
    for name, end in (('NAMES', '};'), ('GROUPS', '];'), ('TOOLS', '];')):
        s = sub_once(s, r'var ' + name + r' = [\[{].*?\n  ' + re.escape(end), lambda m: m.group(0).replace('"/', f'"{OLD}/'), f'{name} (/ai/)')
    s = sub_once(s, re.escape('<a class="home" href="/">'), f'<a class="home" href="{OLD}/">', 'home 링크 (/ai/)')
    s = s.replace('href="/mypage/"', f'href="{OLD}/mypage/"')
    return '/* 생성물: lumipomi/build.py 가 public/shared/nav.js 의 주소를 바꾼 사본. 직접 고치지 말 것 */\n' + s


def make_ai_words(dst):
    """LUMI ai 의 단어 카드 자료: 단어 한 장의 단어장(public/japanese)을 급수별 파일로 나눈다. 한 줄 = [표기, 읽기, 뜻, 예문, 예문 뜻] (예문이 없으면 앞 셋만).
    단어를 고칠 때는 vocabulary.js 를 고치고 node tools/vocab/build.js 를 돌리면 다음 배포 때 여기도 바뀐다."""
    def src(name):
        with open(os.path.join(PUBLIC, 'japanese', name), encoding='utf-8') as fh:
            return fh.read()
    core = re.search(r'JLPT_VOCABULARY = ("(?:[^"\\]|\\.)*")\.split.*JLPT_VOCABULARY\.id = "(\w+)"', src('vocab-core.js'), re.S)
    detail = re.search(r'\}\)\("(\w+)", (\{.*\})\);\s*$', src('vocab-detail.js'), re.S)
    if not core or not detail:
        fail('LUMI ai 단어: vocab-core.js·vocab-detail.js 의 모양이 바뀌어 읽지 못함')
    if core.group(2) != detail.group(1):
        fail('LUMI ai 단어: vocab-core.js 와 vocab-detail.js 의 판이 다름 (node tools/vocab/build.js)')
    cols = json.loads(detail.group(2))
    lines = json.loads(core.group(1)).split('\n')
    if not len(lines) == len(cols['example']) == len(cols['exampleKorean']):
        fail('LUMI ai 단어: 단어와 예문의 수가 다름')
    levels = {f'N{n}': [] for n in range(5, 0, -1)}
    for line, ex, ko in zip(lines, cols['example'], cols['exampleKorean']):
        word, korean, *reading = line[1:].split('\t')
        levels['N' + line[0]].append([word, reading[0] if reading else word, korean] + ([ex, ko] if ex and ko else []))
    os.makedirs(dst)
    for level, rows in levels.items():
        if not rows:
            fail(f'LUMI ai 단어: {level} 단어가 없음')
        with open(os.path.join(dst, level + '.json'), 'w', encoding='utf-8') as fh:
            json.dump(rows, fh, ensure_ascii=False, separators=(',', ':'))


def copy_shared(dist, base):
    sh = os.path.join(dist, 'shared')
    os.makedirs(sh, exist_ok=True)
    for f in ('account.js', 'firebase-config.js'):
        shutil.copy2(os.path.join(PUBLIC, 'shared', f), os.path.join(sh, f))
    with open(os.path.join(sh, 'nav.js'), 'w', encoding='utf-8') as fh:
        fh.write(make_nav(base))
    shutil.copy2(os.path.join(PUBLIC, 'app-ads.txt'), os.path.join(dist, 'app-ads.txt'))
    shutil.copy2(os.path.join(PUBLIC, 'ads.txt'), os.path.join(dist, 'ads.txt'))  # AdSense (도감 도우미 광고)


def build_lumi():
    fresh(DIST)
    copytree(SITE, DIST)
    copy_shared(DIST, '')
    # LUMI ai: nihongodic.com 과 같은 메뉴와 색
    with open(os.path.join(DIST, 'ai', 'nav.js'), 'w', encoding='utf-8') as fh:
        fh.write(make_ai_nav())
    make_ai_words(os.path.join(DIST, 'ai', 'words'))
    for f in ('site.css', 'askshare.js', 'lumi-ai.png'):   # askshare.js: 질문 모으기 동의, lumi-ai.png: LUMI ai 로고
        shutil.copy2(os.path.join(PUBLIC, 'shared', f), os.path.join(DIST, 'shared', f))
    og = os.path.join(DIST, 'shared', 'og')
    os.makedirs(og, exist_ok=True)
    for name in ('geumbaeji', 'guild', 'politics'):
        shutil.copy2(os.path.join(PUBLIC, 'shared', 'og', name + '.png'), os.path.join(og, name + '.png'))

    games = os.path.join(DIST, 'games')
    for name in ('geumbaeji', 'guild', 'pokemon'):
        dst = os.path.join(games, name)
        copytree(os.path.join(PUBLIC, name), dst)
        drop_naver(dst)

        def fix(s, name=name):
            s = s.replace(f'{OLD}/{name}/', f'{LUMI}/games/{name}/')
            s = s.replace(f'{OLD}/shared/og/', f'{LUMI}/shared/og/')
            s = brand(s)
            s = rel(s, f'/{name}/', f'/games/{name}/')
            return s
        rewrite_dir(dst, fix)

    # 금배지는 제1당 엔진을 같이 쓴다: 엔진 파일만 옆에 두고, 제1당 링크는 새 주소로
    shutil.copy2(os.path.join(PUBLIC, 'jeildang', 'engine.js'), os.path.join(games, 'geumbaeji', 'engine.js'))
    rewrite_dir(os.path.join(games, 'geumbaeji'),
                lambda s: rel(rel(s, '/jeildang/engine.js', '/games/geumbaeji/engine.js'), '/jeildang/', JD + '/'))

    pol = os.path.join(DIST, 'politics')
    copytree(os.path.join(PUBLIC, 'politics'), pol)
    drop_naver(pol)
    # 나가타초 노트는 숨긴 페이지: 검색에 나오지 않게 한다 (판례 노트와 같은 방식, _headers 에도 X-Robots-Tag)
    rewrite_dir(pol, noindex)
    rewrite_dir(pol, lambda s: brand(s.replace(f'{OLD}/politics/', f'{LUMI}/politics/').replace(f'{OLD}/shared/og/', f'{LUMI}/shared/og/')))


def noindex(s):
    """HTML 이면 <head> 에 noindex 를 넣는다(이미 있으면 그대로)"""
    if '<head>' not in s or 'name="robots"' in s:
        return s
    return s.replace('<head>', '<head>\n<meta name="robots" content="noindex, nofollow">', 1)


def brand(s):
    """옮긴 페이지의 사이트 이름 표시를 회사 이름으로 바꾼다 (공유 미리보기에 보이는 이름)"""
    s = s.replace('<meta property="og:site_name" content="nihongodic">', '<meta property="og:site_name" content="LUMI company">')
    # 회사 사이트의 연락·신고 메일은 contact@lumipomi.com (같은 받은편지함으로 전달됨). 앱 원본(public/)은 그대로 둔다
    return s.replace("const REPORT_TO='pepcy011@icloud.com'", "const REPORT_TO='contact@lumipomi.com'")


MOVE_JS = os.path.join(HERE, '..', 'tools', 'lumimove', 'lumimove.js')


def add_lumimove(dist, pages):
    """nihongodic.com 에서 넘어온 사람의 브라우저 기록을 받는 스크립트(tools/lumimove)를 게임 페이지 <head> 맨 앞에 넣는다.
    pages: {dist 기준 html 경로: 게임 이름}"""
    os.makedirs(os.path.join(dist, 'shared'), exist_ok=True)
    shutil.copy2(MOVE_JS, os.path.join(dist, 'shared', 'lumimove.js'))
    for rp, game in pages.items():
        p = os.path.join(dist, rp)
        with open(p, encoding='utf-8') as fh:
            html = fh.read()
        new, n = re.subn(r'(<meta charset="[^"]*">)', r'\1\n<script src="/shared/lumimove.js" data-game="' + game + '"></script>', html, count=1, flags=re.I)
        if not n:
            sys.exit(f'lumimove 을 넣을 자리(<meta charset>)가 없습니다: {rp}')
        with open(p, 'w', encoding='utf-8') as fh:
            fh.write(new)


# 구글 태그 관리자(lumipomi.com 용 컨테이너)
GTM = """<!-- Google Tag Manager -->
<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-K4KK889V"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
</script>
<!-- End Google Tag Manager -->"""


def add_gtm(dist):
    """lumipomi.com 의 모든 페이지 <head> 앞쪽에 구글 태그 관리자를 넣는다. 숨긴 페이지(politics/)는 뺀다.
    게임 원본(public/)은 앱에서도 쓰므로 원본이 아니라 빌드 결과에만 넣는다."""
    for dp, _, fs in os.walk(dist):
        if os.path.relpath(dp, dist).split(os.sep)[0] == 'politics':
            continue
        for f in fs:
            if not f.endswith('.html') or f.startswith('naver'):
                continue
            p = os.path.join(dp, f)
            with open(p, encoding='utf-8') as fh:
                html = fh.read()
            new, n = re.subn(r'<meta charset=[^>]*>', lambda m: m.group(0) + '\n' + GTM, html, count=1, flags=re.I)
            if not n:
                fail(f'구글 태그 관리자를 넣을 자리(<meta charset>)가 없습니다: {os.path.relpath(p, dist)}')
            with open(p, 'w', encoding='utf-8') as fh:
                fh.write(new)


JD_DESC = '정당을 세워 정권을 잡고 총선 의석을 겨루는 무료 멀티 전략 게임. 한국·일본·미국 등 실제 의석으로도 즐길 수 있어요.'
JD_NAVER = '<meta name="naver-site-verification" content="ddb5827505fa505ec0e74a539b4cfca3a8a4bd1a" />'


def build_jeildang():
    fresh(JD_DIST)
    copytree(JD_SITE, JD_DIST)
    copytree(os.path.join(PUBLIC, 'jeildang'), JD_DIST)
    drop_naver(JD_DIST)
    # 위에서 뺀 건 nihongodic.com 용 확인 파일. jeildang.lumipomi.com 용 네이버 확인 파일(jeildang/site)은 다시 둔다
    for f in os.listdir(JD_SITE):
        if f.startswith('naver') and f.endswith('.html'):
            shutil.copy2(os.path.join(JD_SITE, f), os.path.join(JD_DIST, f))
    copy_shared(JD_DIST, LUMI)
    # 안드로이드 앱(TWA)이 이 주소도 자기 사이트로 인정받게 같은 확인 파일을 둔다 (nihongodic.com 에도 그대로 남는다)
    os.makedirs(os.path.join(JD_DIST, '.well-known'), exist_ok=True)
    shutil.copy2(os.path.join(PUBLIC, '.well-known', 'assetlinks.json'), os.path.join(JD_DIST, '.well-known', 'assetlinks.json'))

    def fix(s):
        s = brand(s.replace(f'{OLD}/jeildang/', JD + '/'))
        return rel(s, '/jeildang/', '/')
    rewrite_dir(JD_DIST, fix, skip=os.path.join(JD_DIST, 'shared'))
    # 네이버 서치어드바이저 소유확인: jeildang.lumipomi.com 첫 화면에만 (앱 원본 public/jeildang 은 그대로)
    ip = os.path.join(JD_DIST, 'index.html')
    with open(ip, encoding='utf-8') as fh:
        html = fh.read()
    html, n = re.subn(r'(<meta charset="[^"]*">)', r'\1\n' + JD_NAVER, html, count=1, flags=re.I)
    if not n:
        fail('제1당 첫 화면에 네이버 확인 태그를 넣을 자리(<meta charset>)가 없습니다')
    # 네이버 서치어드바이저 권장(설명 80자 이내): 사이트 첫 화면 설명만 짧게 (앱 원본 public/jeildang 은 그대로)
    for attr in ('name="description"', 'property="og:description"', 'name="twitter:description"'):
        html, n = re.subn(r'(<meta ' + re.escape(attr) + r' content=")[^"]*(")', r'\g<1>' + JD_DESC + r'\g<2>', html, count=1)
        if not n:
            fail(f'제1당 첫 화면에 설명 태그({attr})가 없습니다')
    with open(ip, 'w', encoding='utf-8') as fh:
        fh.write(html)


def check(dist):
    """빌드 결과 안에 옛 경로(/jeildang/ 등)가 남았는지 본다. _redirects 는 일부러 옛 경로를 적으니 뺀다."""
    left = []
    pat = re.compile(r'["\'`(=]/(jeildang|geumbaeji|guild|pokemon)/')
    for dp, _, fs in os.walk(dist):
        for f in fs:
            if f.endswith(TEXT):
                p = os.path.join(dp, f)
                with open(p, encoding='utf-8') as fh:
                    for i, line in enumerate(fh, 1):
                        if pat.search(line):
                            left.append(f'{os.path.relpath(p, dist)}:{i}')
    if left:
        fail('옛 경로가 남음: ' + ', '.join(left[:10]))


if __name__ == '__main__':
    build_lumi()
    build_jeildang()
    add_lumimove(DIST, {
        'games/geumbaeji/index.html': 'geumbaeji',
        'games/guild/index.html': 'guild', 'games/guild/play/index.html': 'guild',
        'games/pokemon/index.html': 'pokemon', 'games/pokemon/frlg/index.html': 'pokemon', 'games/pokemon/rs/index.html': 'pokemon',
        'games/pokemon/bw/index.html': 'pokemon', 'games/pokemon/b2w2/index.html': 'pokemon',
        'games/pokemon/dp/index.html': 'pokemon', 'games/pokemon/hgss/index.html': 'pokemon',
        'games/pokemon/xy/index.html': 'pokemon', 'games/pokemon/oras/index.html': 'pokemon',
        'games/pokemon/rb/index.html': 'pokemon',
        'games/pokemon/yellow/index.html': 'pokemon',
        'games/pokemon/gs/index.html': 'pokemon',
        'games/pokemon/crystal/index.html': 'pokemon',
        'games/pokemon/emerald/index.html': 'pokemon',
        'games/pokemon/pt/index.html': 'pokemon',
        'games/pokemon/sm/index.html': 'pokemon',
        'games/pokemon/usum/index.html': 'pokemon',
        'games/pokemon/lgpe/index.html': 'pokemon',
        'games/pokemon/swsh/index.html': 'pokemon',
        'games/pokemon/bdsp/index.html': 'pokemon',
        'games/pokemon/sv/index.html': 'pokemon',
    })
    add_lumimove(JD_DIST, {'index.html': 'jeildang', 'play/index.html': 'jeildang'})
    add_gtm(DIST)
    check(DIST)
    check(JD_DIST)
    n = sum(len(fs) for _, _, fs in os.walk(DIST))
    m = sum(len(fs) for _, _, fs in os.walk(JD_DIST))
    print(f'lumipomi/dist: {n} files, lumipomi/jeildang/dist: {m} files')
