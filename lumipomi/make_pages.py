"""lumipomi.com 회사 페이지(site/ 의 index·about·games·tutoring·contact·404)를 한국어·영어·일본어로 만든다.
한국어는 /, 영어는 /en/, 일본어는 /ja/ 아래에 같은 구성으로 만든다.
페이지 글을 고칠 때는 여기를 고치고 python3 lumipomi/make_pages.py 로 다시 만든다 (만든 HTML 도 저장소에 함께 올린다)."""
import os, json, re
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "site")
SITE = "https://lumipomi.com"
LANGS = ["ko", "en", "ja"]
PRE = {"ko": "", "en": "/en", "ja": "/ja"}
LOCALE = {"ko": "ko_KR", "en": "en_US", "ja": "ja_JP"}
LANG_SHORT = {"ko": "KO", "en": "EN", "ja": "JA"}
LANG_NAME = {"ko": "한국어", "en": "English", "ja": "日本語"}
# 네이버 서치어드바이저 소유확인 (12월 18일 채민 님이 보낸 태그)
NAVER = '<meta name="naver-site-verification" content="2a69cb3a9a7d1a8eec26c419f739200f69319704" />'
# AdSense 사이트 확인용 코드 (첫 화면 <head>). 광고 칸 자체는 도감 도우미의 public/pokemon/ads.js 가 만든다
ADSENSE = '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4141948233538670" crossorigin="anonymous"></script>'
# 과외 신청은 이 한 곳(nihongodic.com 신청서)으로 모은다
TUTOR_FORM = "https://nihongodic.com/tutoring/"
SNOW = '''<div class="snow" aria-hidden="true"><i style="left:43%;font-size:12px;animation-duration:15s;animation-delay:-1s">❄</i><i style="left:11%;font-size:18px;animation-duration:10s;animation-delay:-11s">❄</i><i style="left:76%;font-size:10px;animation-duration:17s;animation-delay:-6s">❄</i><i style="left:6%;font-size:11px;animation-duration:15s;animation-delay:-13s">❄</i><i style="left:10%;font-size:13px;animation-duration:10s;animation-delay:-13s">❄</i><i style="left:9%;font-size:19px;animation-duration:10s;animation-delay:-7s">❄</i><i style="left:82%;font-size:20px;animation-duration:18s;animation-delay:-1s">❄</i><i style="left:75%;font-size:19px;animation-duration:15s;animation-delay:-1s">❄</i><i style="left:30%;font-size:10px;animation-duration:17s;animation-delay:-4s">❄</i><i style="left:39%;font-size:16px;animation-duration:11s;animation-delay:-3s">❄</i><i style="left:75%;font-size:14px;animation-duration:17s;animation-delay:-5s">❄</i><i style="left:15%;font-size:19px;animation-duration:18s;animation-delay:-6s">❄</i><i style="left:49%;font-size:11px;animation-duration:17s;animation-delay:-2s">❄</i><i style="left:74%;font-size:10px;animation-duration:18s;animation-delay:-6s">❄</i><i style="left:65%;font-size:20px;animation-duration:17s;animation-delay:-13s">❄</i><i style="left:42%;font-size:17px;animation-duration:18s;animation-delay:-14s">❄</i></div>'''


def tr(L):
    """tr(L)(한국어, 영어, 일본어) → 그 언어 글"""
    return lambda ko, en, ja: {"ko": ko, "en": en, "ja": ja}[L]


def q(L, url):
    """다른 사이트(nihongodic·제1당)로 갈 때 고른 언어를 ?lang= 으로 넘긴다 (한국어는 기본이라 붙이지 않는다)"""
    return url if L == "ko" else url + ("&" if "?" in url else "?") + "lang=" + L


def tutor_langs():
    """nihongodic 과외 신청서가 지원하는 언어 (신청서 페이지의 data-langs)"""
    try:
        s = open(os.path.join(HERE, "..", "public", "tutoring", "index.html"), encoding="utf-8").read()
        m = re.search(r'data-langs="([^"]*)"', s)
        return m.group(1).split(",") if m else ["ko"]
    except OSError:
        return ["ko"]


def foot(L):
    t = tr(L)
    return f"""<footer>
  <div class="biz"><span>LUMI company</span><span>{t("대표 정채민", "Representative: Chaemin Jeong", "代表 チョン・チェミン")}</span><span>{t("사업자등록번호", "Business reg. no.", "事業者登録番号")} 216-09-19640</span></div>
  <div class="links"><a href="mailto:contact@lumipomi.com">contact@lumipomi.com</a><a href="https://nihongodic.com/privacy">{t("개인정보처리방침", "Privacy policy", "プライバシーポリシー")}</a><a href="https://nihongodic.com/refund">{t("환불 규정", "Refund policy", "返金規定")}</a></div>
</footer>"""


def deck_nav(L):
    """첫 화면 왼쪽 섹션 목록 (위쪽 메뉴 대신). 누르면 그 화면으로 부드럽게 넘어간다 (shared/deck.js). 아래에 언어 전환"""
    t = tr(L)
    items = [("symbol", t("상징", "Symbol", "シンボル")), ("work", t("하는 일 · 목표", "What we do · Goals", "事業・目標")),
             ("services", t("서비스", "Services", "サービス")), ("games", t("게임", "Games", "ゲーム")),
             ("products", t("제품 목록", "Products", "製品一覧")),
             ("company", t("회사 · 문의", "Company · Contact", "会社・お問い合わせ"))]
    lis = "\n".join(f'    <li><a href="#{k}"><i></i><span>{v}</span></a></li>' for k, v in items)
    langs = "".join(f'<a href="{PRE[l]}/" lang="{l}" hreflang="{l}" data-lang="{l}" title="{LANG_NAME[l]}"' + (' aria-current="page"' if l == L else "") + f">{LANG_SHORT[l]}</a>" for l in LANGS)
    return f"""<nav class="deck-nav" aria-label="{t("섹션", "Sections", "セクション")}">
  <a class="top" href="#top" aria-label="{t("처음으로", "Back to top", "トップへ")}"><img src="/shared/favicon-64.png" alt="" width="28" height="28"></a>
  <ol>
{lis}
  </ol>
</nav>
<div class="deck-lang" role="group" aria-label="{t("언어 선택", "Choose language", "言語を選ぶ")} / Language"><span class="globe" aria-hidden="true">🌐</span>{langs}</div>"""


# 한국어 페이지(첫 화면·소개·게임·과외·문의): 전에 영어·일본어를 고른 사람(또는 처음 온 영어·일본어 브라우저)은 같은 페이지의 그 언어판으로 보낸다. 검색 봇은 그대로 둔다
LANG_REDIRECT = """<script>(function(){try{var p=localStorage.getItem("nd-lang");if(!p){if(/bot|crawl|spider|slurp|yeti|daum|facebookexternalhit|embedly|preview/i.test(navigator.userAgent||""))return;var l=((navigator.languages&&navigator.languages[0])||navigator.language||"").toLowerCase();p=l.indexOf("ko")===0?"ko":l.indexOf("ja")===0?"ja":"en"}if(p==="en"||p==="ja")location.replace("/"+p+location.pathname+location.search+location.hash)}catch(e){}})();</script>"""


def page(L, path, title, desc, body, ld_type="WebPage", home=False):
    url = SITE + PRE[L] + path
    full = title if title.startswith("LUMI") else f"{title} | LUMI company"
    ld = {"@context": "https://schema.org", "@type": ld_type, "name": full, "url": url, "inLanguage": L, "description": desc,
          "publisher": {"@type": "Organization", "name": "LUMI company", "url": SITE + "/"}}
    if path == "/404":
        alts = ""
        canon = ""
    else:
        alts = "\n".join(f'<link rel="alternate" hreflang="{l}" href="{SITE}{PRE[l]}{path}">' for l in LANGS) + f'\n<link rel="alternate" hreflang="x-default" href="{SITE}{path}">'
        canon = f'<link rel="canonical" href="{url}">'
    font = "Noto+Sans+JP:wght@400;500;700;900&family=Noto+Sans+KR:wght@400;500;700;900" if L == "ja" else "Noto+Sans+KR:wght@400;500;700;900"
    if home:
        main = deck_nav(L) + '\n<main class="deck-main">\n' + body + '\n</main>\n<script src="/shared/deck.js" defer></script>'
    else:
        if path == "/404":
            navtag = f'<script src="/shared/nav.js" data-langs="{L}"></script>'
        else:
            # 언어 고르기: 위쪽 메뉴의 언어 버튼에서 고르면 같은 페이지의 그 언어판으로 간다 (nav.js data-alt)
            alt = json.dumps({l: PRE[l] + path for l in LANGS}, ensure_ascii=False)
            navtag = f"<script src=\"/shared/nav.js\" data-page-lang=\"{L}\" data-alt='{alt}'></script>"
        main = navtag + '\n<main class="shell">\n' + body + "\n" + foot(L) + "\n</main>"
    html = f"""<!doctype html>
<html lang="{L}"{' class="deck"' if home else ''}>
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
{NAVER + chr(10) if home and L == "ko" else ""}{ADSENSE + chr(10) if home else ""}{LANG_REDIRECT + chr(10) if L == "ko" and path != "/404" else ""}<title>{full}</title>
<meta name="description" content="{desc}">
{canon}
{alts}
<link rel="icon" type="image/png" href="/shared/favicon-64.png">
<link rel="apple-touch-icon" href="/shared/apple-touch-icon.png">
<meta property="og:title" content="{full}">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="{url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="LUMI company">
<meta property="og:locale" content="{LOCALE[L]}">
<meta property="og:image" content="https://lumipomi.com/shared/og/lumi.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="https://lumipomi.com/shared/og/lumi.png">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family={font}&display=swap">
<link rel="stylesheet" href="/shared/lumi.css">
</head>
<body>
{main}
</body>
</html>
"""
    html = re.sub(r"\n\n+", "\n", html)
    if path == "/404":
        out = os.path.join(ROOT, "404.html")
    else:
        out = os.path.join(ROOT, (PRE[L] + path).strip("/"), "index.html")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, "w", encoding="utf-8").write(html)


def card(href, accent, tag, h, p, go, cls=""):
    style = f' style="--accent:var(--{accent})"' if accent else ""
    return f'<li><a class="card{cls}"{style} href="{href}"><span class="tag">{tag}</span><h3>{h}</h3><p>{p}</p><span class="go">{go}</span></a></li>'


def soon_card(accent, tag, h, p, when):
    """아직 받을 곳이 없는 앱 카드: 링크 없이 보여 준다"""
    style = f' style="--accent:var(--{accent})"' if accent else ""
    return f'<li><div class="card soon"{style}><span class="tag">{tag}</span><h3>{h}</h3><p>{p}</p><span class="go">{when}</span></div></li>'


def products(L):
    """제품 목록 (홈 05 섹션). 출시된 것은 받을 곳으로 잇고, 미출시는 링크 없이 보여 준다"""
    t = tr(L)
    out_ = t("출시 · Google Play에서 받기 →", "Out now · Get it on Google Play →", "リリース済み・Google Playで入手 →")
    soon = t("미출시", "Not yet released", "未リリース")
    android = t("안드로이드", "Android", "Android")
    steam = t("PC · 스팀", "PC · Steam", "PC・Steam")
    return [
        card("https://play.google.com/store/apps/details?id=com.nihongodic.tango", "sky", android, t("단어 한 장 앱", "Wordcard app", "単語一枚アプリ"),
             t("JLPT N5~N1 단어 8,500여 개를 오프라인에서 익혀요. 일본어 발음을 듣고 한자 획순도 연습해 보세요.",
               "Study 8,500+ JLPT words offline, listen to Japanese pronunciation and practice kanji strokes. Korean interface.",
               "JLPTの単語8,500語以上をオフラインで学習。発音の確認や漢字の書き順練習もできます。画面は韓国語です。"), out_),
        card("https://hanbit.lumipomi.com/", "mint", t("출시 예정", "Coming soon", "近日公開"),
             t("한빛 공화국 모바일 앱", "Hanbit Republic mobile app", "ハンビッ共和国 モバイルアプリ"),
             t("정치와 기업 경영을 휴대폰에서도 즐길 수 있도록 앱을 준비하고 있습니다.", "Our AI politics and business simulation is coming to mobile.", "政治と企業経営のAIシミュレーションがスマホに登場します。"),
             t("앱 출시 예고", "App preview", "アプリ予告")),
        card("https://play.google.com/store/apps/details?id=com.nihongodic.jeildang", "rose", android,
             t("제1당 안드로이드", "First Party for Android", "第一党 Android版"),
             t("정당을 세워 총선을 겨루는 정치 전략 게임 제1당의 안드로이드 앱입니다.",
               "The Android app of First Party, a political strategy game where you found a party and fight a general election.",
               "政党を立ち上げて総選挙を争う政治戦略ゲーム、第一党のAndroidアプリです。"), out_),
        soon_card("rose", steam, t("제1당 PC판", "First Party for PC", "第一党 PC版"),
                  t("제1당을 PC에서 즐기는 데스크톱판입니다. 스팀 도전과제가 들어갑니다.",
                    "A desktop edition of First Party for PC, with Steam achievements.",
                    "第一党をPCで遊べるデスクトップ版です。Steamの実績に対応します。"), soon),
        soon_card("lilac", android, t("길드 프로젝트 안드로이드", "Guild Project for Android", "ギルドプロジェクト Android版"),
                  t("용사를 고용해 무너진 길드를 다시 일으키는 판타지 RPG의 안드로이드 앱입니다.",
                    "The Android app of a fantasy RPG where you hire heroes to rebuild a fallen guild.",
                    "勇者を雇い、崩れたギルドを立て直すファンタジーRPGのAndroidアプリです。"), soon),
        soon_card("lilac", steam, t("길드 프로젝트 스팀판", "Guild Project on Steam", "ギルドプロジェクト Steam版"),
                  t("같은 판타지 RPG를 PC에서 즐기는 스팀판입니다.",
                    "The same fantasy RPG for PC, on Steam.",
                    "同じファンタジーRPGをPCで遊べるSteam版です。"), soon),
        soon_card("mint", t("앱", "App", "アプリ"), t("용인ON 앱", "Yongin ON app", "龍仁ONアプリ"),
                  t("준비 중인 앱입니다. 자세한 내용은 출시할 때 알려 드립니다.",
                    "An app in the works. We'll share the details when it launches.",
                    "準備中のアプリです。詳しくはリリース時にお知らせします。"), soon),
    ]


def games(L):
    """게임 목록 (콘솔·카드·게임 페이지가 같이 쓴다)"""
    t = tr(L)
    return [
        dict(t=t("제1당", "First Party", "第一党"), u=q(L, "https://jeildang.lumipomi.com/"), c="#ff9fb7", accent="rose",
             d=t("정당을 세워 총선 300석을 겨루는 정치 전략 게임", "Found a party and fight for 300 seats in a general election", "政党を立ち上げ、総選挙で300議席を争う政治戦略ゲーム"),
             tag=t("전략 게임", "Strategy", "戦略ゲーム"),
             p=t("정당을 세워 총선 300석을 겨루는 정치 전략 게임입니다. 웹과 안드로이드 앱으로 할 수 있습니다.",
                 "A political strategy game where you found a party and fight for 300 seats in a general election. Play on the web or the Android app.",
                 "政党を立ち上げ、総選挙で300議席を争う政治戦略ゲームです。ウェブとAndroidアプリで遊べます。"),
             go="jeildang.lumipomi.com"),
        dict(t=t("한빛 공화국", "Hanbit Republic", "ハンビッ共和国"), u="https://hanbit.lumipomi.com/", c="#90e6c3", accent="mint",
             d=t("AI 정치·기업 경영 시뮬레이션 출시 예고", "AI politics and business simulation preview", "政治・企業経営AIシミュレーションの予告"),
             tag=t("출시 예정", "Coming soon", "近日公開"),
             p=t("선거에 도전하거나 회사를 키워 보세요. 한빛 공화국의 플러스 이용권과 모바일 앱을 준비하고 있습니다.", "Run for office or grow a company. A paid edition and a mobile app are coming to Hanbit.", "選挙に挑むか、会社を育てるか。ハンビッ共和国の有料版とアプリを準備中です。"),
             go=t("출시 예고 보기", "View preview", "予告を見る")),
        dict(t=t("금배지", "Geumbaeji", "金バッジ"), u="/games/geumbaeji/", c="#ffd36e", accent="gold",
             d=t("초선 의원에서 대통령까지, 국회의원 인생 시뮬레이션", "From first-term lawmaker to president: a politician life sim", "新人議員から大統領まで、国会議員人生シミュレーション"),
             tag=t("시뮬레이션", "Simulation", "シミュレーション"),
             p=t("초선 의원으로 시작해 당대표, 총리, 대통령까지 오르는 국회의원 인생 시뮬레이션입니다.",
                 "Start as a first-term lawmaker and rise to party leader, prime minister and president.",
                 "新人議員から党代表、首相、大統領へと上り詰める国会議員人生シミュレーションです。"),
             go=t("하러 가기", "Play", "遊ぶ")),
        dict(t=t("길드", "Guild", "ギルド"), u="/games/guild/", c="#c9b6ff", accent="lilac",
             d=t("용사를 고용해 무너진 길드를 일으키는 판타지 RPG", "Hire heroes and rebuild a fallen guild in this fantasy RPG", "勇者を雇い、崩れたギルドを立て直すファンタジーRPG"),
             tag=t("판타지 RPG", "Fantasy RPG", "ファンタジーRPG"),
             p=t("용사를 고용하고 파견해 무너진 길드를 다시 일으키는 판타지 RPG입니다.",
                 "Hire and dispatch heroes to rebuild a fallen guild in this fantasy RPG.",
                 "勇者を雇って派遣し、崩れたギルドを立て直すファンタジーRPGです。"),
             go=t("하러 가기", "Play", "遊ぶ")),
        dict(t=t("포켓몬 도감 도우미", "Pokédex Helper", "ポケモン図鑑ヘルパー"), u=q(L, "/games/pokemon/"), c="#bfe6ff", accent="snow",
             d=t("3·5세대 도감을 두 세이브로 채우는 도우미", "Fill the Gen 3 and Gen 5 Pokédex across two saves", "第3・第5世代の図鑑を2つのセーブで埋めるヘルパー"),
             tag=t("도구", "Tool", "ツール"),
             p=t("3·5세대 도감을 두 세이브로 채울 때 쓰는 도우미입니다.",
                 "A helper for completing the Gen 3 and Gen 5 Pokédex across two saves.",
                 "第3・第5世代の図鑑を2つのセーブで埋めるときに使うヘルパーです。"),
             go=t("열기", "Open", "開く")),
    ]


def console(L):
    t = tr(L)
    g = games(L)
    data = json.dumps([{"t": x["t"], "d": x["d"], "u": x["u"], "c": x["c"]} for x in g], ensure_ascii=False, indent=1)
    dots = '<i class="on"></i>' + "<i></i>" * (len(g) - 1)
    return f"""<div class="console-row"><div class="console" data-console aria-label="{t("게임 콘솔: 게임을 골라 시작합니다", "Game console: pick a game and start", "ゲーム機：ゲームを選んでスタート")}">
  <div class="c-pad" role="group" aria-label="{t("게임 고르기", "Choose a game", "ゲームを選ぶ")}">
    <button type="button" class="c-dir" data-c="prev" aria-label="{t("이전 게임", "Previous game", "前のゲーム")}">◀</button>
    <button type="button" class="c-dir" data-c="next" aria-label="{t("다음 게임", "Next game", "次のゲーム")}">▶</button>
  </div>
  <a class="c-screen" data-c="screen" href="{g[0]["u"]}">
    <span class="c-top"><span class="c-badge">LUMI CONSOLE</span><span class="c-count" data-c="count">1 / {len(g)}</span></span>
    <span class="c-title" data-c="title">{g[0]["t"]}</span>
    <span class="c-desc" data-c="desc">{g[0]["d"]}</span>
    <span class="c-dots" data-c="dots" aria-hidden="true">{dots}</span>
  </a>
  <div class="c-btns">
    <a class="c-start" data-c="start" href="{g[0]["u"]}" aria-label="{t("고른 게임 시작", "Start the selected game", "選んだゲームをスタート")}">A<small>START</small></a>
  </div>
  <script type="application/json" data-c="games">{data}</script>
</div></div>"""


def home(L):
    t = tr(L)
    P = PRE[L]
    words = [
        card("https://nihongodic.com/japanese/", "sky", t("한국어 → 일본어", "Korean → Japanese", "韓国語 → 日本語"), "단어 한 장 · 일본어",
             t("한국어 뜻을 보고 일본어로 답하는 JLPT 단어 퀴즈와 일본어 사전입니다.",
               "A JLPT vocabulary quiz and Japanese dictionary for Korean speakers: see the Korean meaning, answer in Japanese.",
               "韓国語話者向けのJLPT単語クイズと日本語辞書です。韓国語の意味を見て日本語で答えます。"), "nihongodic.com/japanese"),
        card("https://nihongodic.com/korean/", "rose", "日本語 → 韓国語", "単語一枚 · 韓国語",
             t("일본어 화자가 한국어 단어를 익히는 퀴즈와 한국어 사전입니다. 레벨 1~5.",
               "A Korean vocabulary quiz and Korean dictionary for Japanese speakers. Levels 1–5.",
               "日本語話者が韓国語の単語を覚えるクイズと韓国語辞書です。レベル1〜5。"), "nihongodic.com/korean"),
        card("https://nihongodic.com/en/japanese/", "mint", "English → Japanese", "Wordcard Japanese",
             t("영어 뜻을 보고 일본어로 답하는 JLPT N5~N1 단어 퀴즈와 사전입니다.",
               "A JLPT N5–N1 vocabulary quiz and dictionary: see the English meaning, answer in Japanese.",
               "英語の意味を見て日本語で答える、JLPT N5〜N1の単語クイズと辞書です。"), "nihongodic.com/en/japanese"),
        card("https://nihongodic.com/en/korean/", "gold", "English → Korean", "Wordcard Korean",
             t("영어 뜻을 보고 한글로 답하는 한국어 단어 퀴즈와 사전입니다. 레벨 1~5.",
               "A Korean vocabulary quiz and dictionary: see the English meaning, answer in Hangul. Levels 1–5.",
               "英語の意味を見てハングルで答える韓国語の単語クイズと辞書です。レベル1〜5。"), "nihongodic.com/en/korean"),
    ]
    # 그 언어 쓰는 사람에게 맞는 카드를 앞에
    order = {"ko": [0, 1, 2, 3], "en": [2, 3, 0, 1], "ja": [1, 0, 2, 3]}[L]
    words_list = [words[i] for i in order]
    lumi_ai = card("/ai/", "sky", t("일본어 AI 선생님", "Japanese AI tutor · Korean", "日本語AI先生・韓国語"), "LUMI ai",
                   t("일본어를 물어보면 바로 답해 주는 AI 선생님입니다. 단어와 문법, 비슷한 말의 차이, 경어까지 대화하며 배웁니다.",
                     "An AI tutor that answers questions about Japanese right away: words, grammar, similar expressions and keigo (Korean UI).",
                     "日本語の質問にすぐ答えるAI先生です。単語や文法、類義語の違い、敬語まで会話しながら学べます（韓国語UI）。"), "lumipomi.com/ai")
    words = "\n      ".join(words_list)
    study = "\n      ".join([
        card(q(L, "https://nihongodic.com/alarm/"), "lilac", t("일본 유학", "Study in Japan", "日本留学"), "일유알리미",
             t("일본 대학 사비유학생전형의 출원·면접·합격발표 일정을 지망 학부별 캘린더로 봅니다.",
               "Application, interview and result dates for Japanese universities' international student admissions, in a calendar for the departments you choose.",
               "日本の大学の私費外国人留学生入試の出願・面接・合格発表の日程を、志望学部別のカレンダーで確認できます。"), "nihongodic.com/alarm"),
        card(q(L, TUTOR_FORM), "", t("1:1 과외", "1:1 tutoring", "1対1の個別指導"), t("과외 신청하기", "Apply for tutoring", "個別指導に申し込む"),
             t("일본어, EJU·일본 유학 준비, 검정고시를 대표가 직접 가르칩니다. 신청서 하나로 받습니다.",
               "The founder personally teaches Japanese, EJU and study-in-Japan prep, and the Korean equivalency exam. One form for everything.",
               "日本語、EJU・日本留学の準備、韓国の検定考試を代表が直接教えます。お申し込みはフォーム一つで受け付けます。"),
             t("신청서 쓰기 →", "Fill in the form →", "フォームに記入 →"), " cta"),
    ])
    gcards = "\n      ".join(card(x["u"], x["accent"], x["tag"], x["t"], x["p"], x["go"]) for x in games(L))
    soon_cards = "\n      ".join(products(L))
    return f"""
<section class="slide hero" id="top">
  {SNOW}
  <div class="wrap hero-in">
    <p class="kicker">LUMI COMPANY</p>
    <div class="logo-card"><img class="logo-img" src="/shared/logo.png" alt="{t("lumi 로고: 하얀 포메라니안과 눈꽃", "lumi logo: a white Pomeranian and a snowflake", "lumiロゴ：白いポメラニアンと雪の結晶")}" width="960" height="484"></div>
    <h1>{t("눈처럼 조용히 쌓이는<br>배움과 놀이를 만듭니다", "Learning and play that<br>build up quietly, like snow", "雪のように静かに積もる<br>学びと遊びをつくります")}</h1>
    <p class="sub">{t("LUMI company는 일본어 학습 서비스와 게임, 과외를 직접 만들고 운영하는 1인 회사입니다.",
                     "LUMI company is a one-person company that builds and runs Japanese-learning services, games and tutoring.",
                     "LUMI companyは、日本語学習サービスやゲーム、個別指導を自らつくり運営する一人会社です。")}</p>
    <a class="site-btn" href="{PRE[L]}/games/"><i aria-hidden="true">▶</i><span class="t"><b>{t("게임 모음", "All games", "ゲーム一覧")}</b><small>{t("설치 없이 바로 하기", "Play in your browser", "インストールなしですぐ遊べます")}</small></span><span class="arr" aria-hidden="true">→</span></a>
    <a class="scroll" href="#symbol">{t("아래로 넘기기 ↓", "Scroll down ↓", "下へスクロール ↓")}</a>
  </div>
</section>

<section class="slide" id="symbol" aria-labelledby="h-symbol">
  <div class="wrap">
    <p class="eyebrow">01 · {t("상징", "Symbol", "シンボル")}</p>
    <h2 id="h-symbol">{t("lumi는 핀란드어로 ‘눈’입니다", "lumi means “snow” in Finnish", "lumiはフィンランド語で「雪」")}</h2>
    <p class="lead">{t("회사 이름 LUMI는 핀란드어 낱말 lumi에서 왔습니다. 하늘에서 내려 소리 없이 쌓이는 그 눈입니다. 회사 주소 lumipomi에는 여기에 하얀 포메라니안을 더했습니다.",
                      "Our name, LUMI, comes from the Finnish word lumi: the snow that falls from the sky and piles up without a sound. Our address, lumipomi, adds a white Pomeranian to it.",
                      "社名のLUMIは、フィンランド語のlumiから来ています。空から降り、音もなく積もるあの雪です。ドメインのlumipomiには、そこに白いポメラニアンを加えました。")}</p>
    <div class="etym">
      <div class="word-card"><div class="w">lumi<small>{t("[루미]", "[loo-mee]", "[ルミ]")}</small></div><div class="lang">SUOMI · {t("핀란드어", "Finnish", "フィンランド語")}</div><p>{t("눈(雪, snow). 회사 이름이자 로고 글자입니다.", "Snow (雪). Our company name and the lettering in our logo.", "雪（snow）。社名であり、ロゴの文字です。")}</p></div>
      <div class="word-card"><div class="w">pomi<small>{t("[포미]", "[poh-mee]", "[ポミ]")}</small></div><div class="lang">POMERANIAN · {t("포메", "Pom", "ポメ")}</div><p>{t("눈뭉치처럼 하얀 포메라니안. 회사의 마스코트입니다.", "A Pomeranian as white as a snowball. Our mascot.", "雪玉のように白いポメラニアン。会社のマスコットです。")}</p></div>
    </div>
    <div class="equation" aria-label="{t("lumi 더하기 pomi는 lumipomi", "lumi plus pomi equals lumipomi", "lumi たす pomi は lumipomi")}"><span>lumi</span><span class="op">+</span><span>pomi</span><span class="op">=</span><span class="res">lumipomi</span></div>
    <h3 class="sub">{t("로고에 담은 것", "What the logo holds", "ロゴに込めたもの")}</h3>
    <ul class="marks">
      <li><span class="ic" aria-hidden="true">🐾</span><b>{t("하얀 포메", "A white Pom", "白いポメ")}</b><span class="t">{t("눈뭉치를 닮은 포메가 글자 m 위에 앞발을 올리고 고개를 내밉니다.", "A snowball-like Pom rests its paws on the letter m and peeks out.", "雪玉に似たポメが、mの上に前足をのせて顔をのぞかせます。")}</span></li>
      <li><span class="ic" aria-hidden="true">❄</span><b>{t("i 위의 눈꽃", "A snowflake on the i", "iの上の雪の結晶")}</b><span class="t">{t("i의 점 자리에 눈꽃 하나를 얹어 lumi, 곧 ‘눈’을 표시했습니다.", "A snowflake takes the place of the dot on the i, marking lumi: snow.", "iの点の位置に雪の結晶をのせ、lumi＝「雪」を表しました。")}</span></li>
      <li><span class="ic" aria-hidden="true">●</span><b>{t("둥근 글자", "Rounded letters", "丸い文字")}</b><span class="t">{t("모서리 없는 굵은 글자로, 누구나 편하게 다가올 수 있는 회사를 그렸습니다.", "Bold letters with no sharp corners, for a company anyone can approach with ease.", "角のない太い文字で、誰でも気軽に近づける会社を描きました。")}</span></li>
    </ul>
  </div>
</section>

<section class="slide" id="work" aria-labelledby="h-work">
  <div class="wrap">
    <p class="eyebrow">02 · {t("하는 일 · 목표", "What we do · Goals", "事業・目標")}</p>
    <h2 id="h-work">{t("배우고, 놀고, 가르칩니다", "We learn, play and teach", "学ぶ、遊ぶ、教える")}</h2>
    <p class="lead">{t("눈이 한 송이씩 쌓여 풍경을 바꾸듯, 하루 몇 분씩 꾸준히 쓰는 작은 서비스를 만듭니다. 기획부터 개발, 디자인, 운영까지 대표가 직접 합니다.",
                      "Just as snow changes a landscape one flake at a time, we make small services people use for a few minutes every day. The founder does everything from planning and development to design and operations.",
                      "雪がひとひらずつ積もって景色を変えるように、毎日数分ずつ使える小さなサービスをつくります。企画から開発、デザイン、運営まで代表が自ら手がけます。")}</p>
    <ul class="pillars">
      <li style="--accent:var(--sky)"><b>{t("배우기", "Learn", "学ぶ")}</b><span>{t("일본어 학습 사이트 nihongodic.com과 단어 앱 단어 한 장, 일본어 AI 선생님 LUMI ai", "nihongodic.com for learning Japanese, the vocabulary app Wordcard, and the Japanese AI tutor LUMI ai", "日本語学習サイトnihongodic.com、単語アプリ単語一枚、日本語AI先生LUMI ai")}</span></li>
      <li style="--accent:var(--rose)"><b>{t("놀기", "Play", "遊ぶ")}</b><span>{t("정치 전략 게임 제1당과 브라우저 게임들", "First Party, a political strategy game, and browser games", "政治戦略ゲーム第一党とブラウザゲーム")}</span></li>
      <li style="--accent:var(--mint)"><b>{t("가르치기", "Teach", "教える")}</b><span>{t("일본어·EJU·일본 유학과 검정고시 1:1 과외", "1:1 tutoring in Japanese, EJU, study in Japan and the Korean equivalency exam", "日本語・EJU・日本留学と韓国の検定考試の1対1個別指導")}</span></li>
    </ul>
    <h3 class="sub">{t("목표", "Goals", "目標")}</h3>
    <ol class="goals">
      <li><b>{t("매일 조금씩", "A little every day", "毎日少しずつ")}</b><span>{t("하루 몇 분이면 끝나는 학습 도구로, 혼자서도 꾸준히 쌓이게 합니다.", "Learning tools you can finish in a few minutes a day, so progress builds up even on your own.", "1日数分で終わる学習ツールで、一人でも着実に積み上がるようにします。")}</span></li>
      <li><b>{t("배움에서 놀이로", "From learning to play", "学びから遊びへ")}</b><span>{t("공부한 것을 게임으로 이어 가며, 즐거워서 다시 찾게 만듭니다.", "We carry what you study into games, so you come back because it's fun.", "学んだことをゲームにつなげ、楽しいからまた来たくなるようにします。")}</span></li>
      <li><b>{t("직접 만들고 직접 답하기", "Built and answered by the maker", "つくった人が、直接答える")}</b><span>{t("만든 사람이 운영하고, 문의와 수업도 직접 맡습니다.", "The person who builds it runs it, and answers questions and teaches classes too.", "つくった本人が運営し、お問い合わせや授業も直接担当します。")}</span></li>
    </ol>
  </div>
</section>

<section class="slide" id="services" aria-labelledby="h-services">
  <div class="wrap">
    <p class="eyebrow">03 · {t("서비스", "Services", "サービス")}</p>
    <h2 id="h-services">{t("서비스", "Services", "サービス")}</h2>
    <a class="site-btn" href="{q(L, "https://nihongodic.com/")}"><i aria-hidden="true">日</i><span class="t"><b>nihongodic.com</b><small>{t("일본어 학습 사이트 바로 가기", "Go to our Japanese-learning site", "日本語学習サイトへ")}</small></span><span class="arr" aria-hidden="true">→</span></a>
    <h3 class="sub">LUMI ai</h3>
    <ul class="cards">
      {lumi_ai}
    </ul>
    <h3 class="sub">{t("단어 한 장: 언어별 단어 퀴즈 · 사전", "Wordcard: vocabulary quizzes and dictionaries by language", "単語一枚：言語別の単語クイズ・辞書")}</h3>
    <ul class="cards">
      {words}
    </ul>
    <h3 class="sub">{t("유학 · 과외", "Study in Japan · Tutoring", "日本留学・個別指導")}</h3>
    <ul class="cards">
      {study}
    </ul>
  </div>
</section>

<section class="slide" id="games" aria-labelledby="h-games">
  <div class="wrap">
    <p class="eyebrow">04 · {t("게임", "Games", "ゲーム")}</p>
    <h2 id="h-games">{t("게임", "Games", "ゲーム")}</h2>
    {console(L)}
    <ul class="cards">
      {gcards}
    </ul>
  </div>
</section>

<section class="slide" id="products" aria-labelledby="h-products">
  <div class="wrap">
    <p class="eyebrow">05 · {t("제품 목록", "Products", "製品一覧")}</p>
    <h2 id="h-products">{t("제품 목록", "Products", "製品一覧")}</h2>
    <p class="lead">{t("LUMI company가 내놓았거나 만들고 있는 앱입니다.",
                      "Apps LUMI company has released or is building.",
                      "LUMI companyがリリースした、または制作中のアプリです。")}</p>
    <ul class="cards">
      {soon_cards}
    </ul>
  </div>
</section>

<section class="slide" id="company" aria-labelledby="h-company">
  <div class="wrap">
    <p class="eyebrow">06 · {t("회사 · 문의", "Company · Contact", "会社・お問い合わせ")}</p>
    <h2 id="h-company">{t("회사", "Company", "会社概要")}</h2>
    {info(L)}
    <div class="closing" id="contact">
      <h2>{t("함께할 이야기가 있다면", "Something to talk about?", "ご一緒できることがあれば")}</h2>
      <p>{t("제휴, 과외, 서비스 문의는 메일로 받습니다. 만든 사람이 직접 답합니다.",
            "We take partnership, tutoring and service inquiries by email. The person who built it replies.",
            "提携、個別指導、サービスに関するお問い合わせはメールで受け付けています。つくった本人が直接お答えします。")}</p>
      <a class="mail" href="mailto:contact@lumipomi.com">✉ contact@lumipomi.com</a>
    </div>
    {foot(L)}
  </div>
</section>
"""


def info(L, contact=False):
    t = tr(L)
    rows = [(t("상호", "Name", "商号"), "LUMI company"), (t("대표", "Representative", "代表"), t("정채민", "Chaemin Jeong", "チョン・チェミン")),
            (t("사업자 형태", "Business type", "事業形態"), t("개인사업자", "Sole proprietorship", "個人事業主")),
            (t("사업자등록번호", "Business registration no.", "事業者登録番号"), "216-09-19640")]
    if contact:
        rows.append((t("문의", "Contact", "お問い合わせ"), '<a href="mailto:contact@lumipomi.com">contact@lumipomi.com</a>'))
    return '<table class="info">\n' + "\n".join(f"      <tr><th>{a}</th><td>{b}</td></tr>" for a, b in rows) + "\n    </table>"


def head(eyebrow, h1, p):
    return f'<header class="page-head"><p class="eyebrow">{eyebrow}</p><h1>{h1}</h1><p>{p}</p></header>'


for L in LANGS:
    t = tr(L)
    P = PRE[L]
    page(L, "/", "LUMI company", t(
        "LUMI company는 일본어 학습 서비스 nihongodic.com과 단어 한 장, 일본어 AI 선생님 LUMI ai, 정치 게임 제1당을 만드는 1인 회사입니다.",
        "LUMI company (lumipomi) is a one-person company named after lumi, Finnish for snow. We make the Japanese-learning site nihongodic.com, the vocabulary app Wordcard, the Japanese AI tutor LUMI ai, the political strategy game First Party, web games and tutoring.",
        "LUMI company（lumipomi）は、フィンランド語で雪を意味するlumiから名づけた一人会社です。日本語学習サイトnihongodic.com、単語アプリ単語一枚、日本語AI先生LUMI ai、政治戦略ゲーム第一党、ウェブゲームと個別指導を手がけます。"),
        home(L), "Organization", home=True)

    page(L, "/about/", t("회사 소개", "About", "会社紹介"), t(
        "LUMI company 소개: 일본어 학습 서비스와 게임, 과외를 운영하는 1인 개인사업자입니다.",
        "About LUMI company: a one-person business running Japanese-learning services, games and tutoring.",
        "LUMI companyの紹介：日本語学習サービスとゲーム、個別指導を運営する一人の個人事業主です。"), f"""
{head("ABOUT", t("회사 소개", "About us", "会社紹介"), t("LUMI company는 공부와 놀이에 쓰는 작은 서비스를 직접 만들고 운영하는 1인 회사입니다.", "LUMI company is a one-person company that builds and runs small services for study and play.", "LUMI companyは、勉強と遊びのための小さなサービスを自らつくり運営する一人会社です。"))}
<section>
  <h2>{t("이름", "Our name", "名前")}</h2>
  <p>{t("LUMI는 핀란드어로 ‘눈’을 뜻하는 lumi에서 왔습니다. 회사 주소 lumipomi는 lumi에 하얀 포메라니안(pomi)을 더한 이름이고, 로고의 하얀 포메와 i 위의 눈꽃도 여기서 나왔습니다.",
        "LUMI comes from lumi, Finnish for “snow.” Our address, lumipomi, adds a white Pomeranian (pomi) to lumi, and that is also where the white Pom and the snowflake over the i in our logo come from.",
        "LUMIは、フィンランド語で「雪」を意味するlumiから来ています。ドメインのlumipomiはlumiに白いポメラニアン（pomi）を加えた名前で、ロゴの白いポメとiの上の雪の結晶もここから生まれました。")} <a href="{P}/#symbol">{t("이름 이야기 보기", "Read the story of our name", "名前の由来を見る")}</a></p>
</section>
<section>
  <h2>{t("하는 일", "What we do", "事業")}</h2>
  <p>{t("일본어를 공부하는 사람을 위한 nihongodic.com과 LUMI ai, 정치 전략 게임 제1당과 작은 웹 게임들을 만들고 운영합니다. 일본어와 검정고시 1:1 과외도 합니다.",
        "We build and run nihongodic.com and LUMI ai for people learning Japanese, the political strategy game First Party, and small web games. We also teach Japanese and the Korean equivalency exam one-on-one.",
        "日本語を学ぶ人のためのnihongodic.comとLUMI ai、政治戦略ゲーム第一党と小さなウェブゲームをつくり運営しています。日本語と韓国の検定考試の1対1個別指導も行っています。")}</p>
  <p>{t("기획, 개발, 디자인, 운영을 대표 한 사람이 직접 맡고 있어서, 문의를 주시면 만든 사람이 바로 답합니다.",
        "One person, the founder, handles planning, development, design and operations, so when you write to us, the person who built it replies directly.",
        "企画、開発、デザイン、運営を代表一人が担当しているため、お問い合わせにはつくった本人がすぐにお答えします。")}</p>
</section>
<section>
  <h2>{t("사업자 정보", "Business information", "事業者情報")}</h2>
  {info(L, contact=True)}
</section>""", "AboutPage")

    gl = games(L)
    g0 = gl[0]
    gcards = "\n    ".join(card(x["u"], x["accent"], x["tag"], x["t"], x["p"], x["go"]) for x in gl[1:])
    page(L, "/games/", t("게임", "Games", "ゲーム"), t(
        "LUMI company가 만든 게임: 정치 전략 게임 제1당, 금배지, 길드, 포켓몬 도감 도우미.",
        "Games by LUMI company: the political strategy game First Party, Geumbaeji, Guild and the Pokédex Helper.",
        "LUMI companyのゲーム：政治戦略ゲーム第一党、金バッジ、ギルド、ポケモン図鑑ヘルパー。"), f"""
{head("GAMES", t("게임", "Games", "ゲーム"), t("설치 없이 브라우저에서 바로 할 수 있습니다. 제1당은 안드로이드 앱도 있습니다.", "Play right in your browser with nothing to install. First Party also has an Android app.", "インストール不要で、ブラウザですぐに遊べます。第一党はAndroidアプリもあります。"))}
<section>
  <ul class="cards">
    <li><div class="card" style="--accent:var(--rose)"><span class="tag">{g0["tag"]}</span><h3>{g0["t"]}</h3><p>{t("정당을 세워 총선 300석을 겨루는 멀티 전략 게임입니다.", "A multiplayer strategy game where you found a party and fight for 300 seats in a general election.", "政党を立ち上げ、総選挙で300議席を争うマルチ戦略ゲームです。")}</p><div class="links"><a href="{g0["u"]}">{t("웹에서 하기", "Play on the web", "ウェブで遊ぶ")}</a><a href="https://play.google.com/store/apps/details?id=com.nihongodic.jeildang">Google Play</a></div></div></li>
    {gcards}
  </ul>
</section>""", "CollectionPage")

    form_note = "" if L in tutor_langs() else t("", " The form is in Korean for now. If that's hard to use, email contact@lumipomi.com.", " フォームは現在韓国語のみです。ご不便な場合は contact@lumipomi.com までメールでどうぞ。")
    page(L, "/tutoring/", t("과외", "Tutoring", "個別指導"), t(
        "LUMI company 1:1 과외: 일본어, EJU·일본 유학 준비, 검정고시. 신청은 신청서 하나로 받습니다.",
        "LUMI company 1:1 tutoring: Japanese, EJU and study-in-Japan prep, and the Korean high school equivalency exam. One application form.",
        "LUMI companyの1対1個別指導：日本語、EJU・日本留学の準備、韓国の検定考試。お申し込みはフォーム一つで受け付けます。"), f"""
{head("TUTORING", t("과외", "Tutoring", "個別指導"), t("대표가 직접 1:1로 가르칩니다.", "The founder teaches one-on-one.", "代表が直接1対1で教えます。"))}
<section>
  <ul class="pillars">
    <li style="--accent:var(--sky)"><b>{t("일본어", "Japanese", "日本語")}</b><span>{t("왕초보 일본어, 회화, JLPT", "Beginner Japanese, conversation, JLPT", "入門、会話、JLPT")}</span></li>
    <li style="--accent:var(--rose)"><b>{t("EJU · 일본 유학", "EJU · Study in Japan", "EJU・日本留学")}</b><span>{t("EJU 일본어·종합과목, 일본 대학 출원 서류·면접", "EJU Japanese and Japan and the World, plus university application documents and interviews", "EJU日本語・総合科目、日本の大学の出願書類・面接")}</span></li>
    <li style="--accent:var(--mint)"><b>{t("검정고시", "Equivalency exam", "検定考試")}</b><span>{t("고졸 검정고시 과목 공부", "Subjects for the Korean high school equivalency exam", "韓国の高卒検定考試の科目学習")}</span></li>
  </ul>
  <p class="tutor-cta"><a class="cta-btn" href="{q(L, TUTOR_FORM)}">{t("과외 신청하기 →", "Apply for tutoring →", "個別指導に申し込む →")}</a></p>
  <p class="note">{t("신청서에 지금 수준과 목표, 가능한 시간을 남기면 확인 후 연락드립니다. 검정고시는 신청서의 ‘기타’에 과목과 시험 일정을 적어 주세요.",
                    "Tell us your current level, goals and available times on the form, and we'll get back to you. For the equivalency exam, write the subjects and exam date under ‘Other’ (기타).",
                    "フォームに今のレベルと目標、ご都合のよい時間を書いていただければ、確認のうえご連絡します。検定考試は、フォームの「その他（기타）」に科目と試験日程をお書きください。")}{form_note}</p>
</section>""", "WebPage")

    page(L, "/contact/", t("문의", "Contact", "お問い合わせ"), t("LUMI company 문의 메일 안내.", "How to contact LUMI company by email.", "LUMI companyへのお問い合わせ（メール）のご案内。"), f"""
{head("CONTACT", t("문의", "Contact", "お問い合わせ"), t("서비스, 제휴, 과외 문의는 모두 메일로 받습니다.", "We take all inquiries about services, partnerships and tutoring by email.", "サービス、提携、個別指導のお問い合わせはすべてメールで受け付けています。"))}
<section>
  <p><a class="mail" href="mailto:contact@lumipomi.com">✉ contact@lumipomi.com</a></p>
  <p class="note">{t("게임이나 서비스 오류를 알려 주실 때는 어느 페이지에서 무엇을 했는지 함께 적어 주시면 빨리 고칠 수 있습니다.",
                    "When you report a bug in a game or service, tell us which page you were on and what you did, and we can fix it faster.",
                    "ゲームやサービスの不具合をお知らせいただく際は、どのページで何をしたかも書いていただけると早く直せます。")}</p>
</section>""", "ContactPage")

# 404 는 한 장(404.html)뿐이라 세 언어를 함께 쓴다
page("ko", "/404", "페이지를 찾을 수 없습니다", "요청한 페이지가 없습니다.", """
<header class="page-head"><p class="eyebrow">404</p><h1>페이지를 찾을 수 없습니다</h1><p>주소가 바뀌었거나 없는 페이지입니다.</p></header>
<section>
  <p><a class="mail" href="/">첫 화면으로</a></p>
  <p lang="en">Page not found. <a href="/en/">Go to the English home page</a></p>
  <p lang="ja">ページが見つかりません。<a href="/ja/">日本語のトップへ</a></p>
</section>""")

# 사이트맵: 회사 페이지 세 언어 + 게임 페이지
urls = [PRE[L] + p for p in ["/", "/about/", "/games/", "/tutoring/", "/contact/"] for L in LANGS]
urls += ["/ai/"]
urls += ["/games/geumbaeji/", "/games/guild/", "/games/pokemon/", "/games/pokemon/frlg/", "/games/pokemon/rs/", "/games/pokemon/dp/", "/games/pokemon/hgss/", "/games/pokemon/bw/", "/games/pokemon/b2w2/", "/games/pokemon/xy/", "/games/pokemon/oras/", "/games/pokemon/rb/", "/games/pokemon/yellow/", "/games/pokemon/gs/", "/games/pokemon/crystal/", "/games/pokemon/emerald/", "/games/pokemon/pt/", "/games/pokemon/sm/", "/games/pokemon/usum/", "/games/pokemon/lgpe/", "/games/pokemon/swsh/", "/games/pokemon/bdsp/", "/games/pokemon/sv/"]
open(os.path.join(ROOT, "sitemap.xml"), "w", encoding="utf-8").write(
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + "".join(f"  <url><loc>{SITE}{u}</loc></url>\n" for u in urls) + "</urlset>\n")
print("done")
