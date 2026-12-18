"""lumipomi.com 회사 페이지(site/ 의 index·about·games·tutoring·contact·404)를 만든다.
페이지 글을 고칠 때는 여기를 고치고 python3 lumipomi/make_pages.py 로 다시 만든다 (만든 HTML 도 저장소에 함께 올린다)."""
import os, json
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "site")
# (옛 임시 파비콘, 지금은 /shared/favicon-64.png 를 쓴다)
FAV = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%231f2433'/%3E%3Ctext x='16' y='22' font-size='17' text-anchor='middle' fill='%23fff'%3E%E2%9D%84%3C/text%3E%3C/svg%3E"
FOOT = """<footer>
  <div class="biz"><span>LUMI company</span><span>대표 정채민</span><span>사업자등록번호 216-09-19640</span></div>
  <div class="links"><a href="mailto:contact@lumipomi.com">contact@lumipomi.com</a><a href="https://nihongodic.com/privacy">개인정보처리방침</a><a href="https://nihongodic.com/refund">환불 규정</a></div>
</footer>"""
# 첫 화면 왼쪽 섹션 목록 (위쪽 메뉴 대신). 누르면 그 화면으로 부드럽게 넘어간다 (shared/deck.js)
DECK_NAV = """<nav class="deck-nav" aria-label="섹션">
  <a class="top" href="#top" aria-label="처음으로"><img src="/shared/favicon-64.png" alt="" width="28" height="28"></a>
  <ol>
    <li><a href="#symbol"><i></i><span>상징</span></a></li>
    <li><a href="#work"><i></i><span>하는 일 · 목표</span></a></li>
    <li><a href="#services"><i></i><span>서비스</span></a></li>
    <li><a href="#games"><i></i><span>게임</span></a></li>
    <li><a href="#company"><i></i><span>회사 · 문의</span></a></li>
  </ol>
</nav>"""
# 과외 신청은 이 한 곳(nihongodic.com 신청서)으로 모은다
TUTOR_FORM = "https://nihongodic.com/tutoring/"
def page(path, title, desc, body, ld_type="WebPage", home=False):
    url = "https://lumipomi.com" + path
    full = title if title.startswith("LUMI") else f"{title} | LUMI company"
    ld = {"@context":"https://schema.org","@type":ld_type,"name":full,"url":url,"inLanguage":"ko","description":desc,
          "publisher":{"@type":"Organization","name":"LUMI company","url":"https://lumipomi.com/"}}
    html = f"""<!doctype html>
<html lang="ko"{' class="deck"' if home else ''}>
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<title>{full}</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{url}">
<link rel="icon" type="image/png" href="/shared/favicon-64.png">
<link rel="apple-touch-icon" href="/shared/apple-touch-icon.png">
<meta property="og:title" content="{full}">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="{url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="LUMI company">
<meta property="og:locale" content="ko_KR">
<meta property="og:image" content="https://lumipomi.com/shared/og/lumi.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="https://lumipomi.com/shared/og/lumi.png">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700;900&display=swap">
<link rel="stylesheet" href="/shared/lumi.css">
</head>
<body>
{DECK_NAV + chr(10) + '<main class="deck-main">' + chr(10) + body + chr(10) + '</main>' + chr(10) + '<script src="/shared/deck.js" defer></script>' if home else '<script src="/shared/nav.js" data-langs="ko"></script>' + chr(10) + '<main class="shell">' + chr(10) + body + chr(10) + FOOT + chr(10) + '</main>'}
</body>
</html>
"""
    out = os.path.join(ROOT, path.strip("/"), "index.html") if path != "/404" else os.path.join(ROOT, "404.html")
    if path == "/": out = os.path.join(ROOT, "index.html")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, "w", encoding="utf-8").write(html)

LOGO = """<header class="brand">
  <img src="/shared/pom.svg" alt="" width="108" height="90">
  <p class="word" aria-label="lumi">l<span>u</span>m<span class="i">ı<span class="flake" aria-hidden="true">❄</span></span></p>
  <span class="co">COMPANY</span>
  {lead}
</header>"""

# 첫 화면: 한 화면씩 넘어가는 슬라이드. 처음 → 상징(이름+로고) → 하는 일·목표 → 서비스 → 게임(맨 위 콘솔) → 회사·문의
page("/", "LUMI company", "LUMI company(lumipomi)는 핀란드어로 눈을 뜻하는 lumi에서 이름을 따온 1인 회사입니다. 일본어 학습 서비스 nihongodic.com과 단어 한 장, 정치 전략 게임 제1당, 웹 게임과 과외를 만듭니다.", """
<section class="slide hero" id="top">
  <div class="snow" aria-hidden="true"><i style="left:43%;font-size:12px;animation-duration:15s;animation-delay:-1s">❄</i><i style="left:11%;font-size:18px;animation-duration:10s;animation-delay:-11s">❄</i><i style="left:76%;font-size:10px;animation-duration:17s;animation-delay:-6s">❄</i><i style="left:6%;font-size:11px;animation-duration:15s;animation-delay:-13s">❄</i><i style="left:10%;font-size:13px;animation-duration:10s;animation-delay:-13s">❄</i><i style="left:9%;font-size:19px;animation-duration:10s;animation-delay:-7s">❄</i><i style="left:82%;font-size:20px;animation-duration:18s;animation-delay:-1s">❄</i><i style="left:75%;font-size:19px;animation-duration:15s;animation-delay:-1s">❄</i><i style="left:30%;font-size:10px;animation-duration:17s;animation-delay:-4s">❄</i><i style="left:39%;font-size:16px;animation-duration:11s;animation-delay:-3s">❄</i><i style="left:75%;font-size:14px;animation-duration:17s;animation-delay:-5s">❄</i><i style="left:15%;font-size:19px;animation-duration:18s;animation-delay:-6s">❄</i><i style="left:49%;font-size:11px;animation-duration:17s;animation-delay:-2s">❄</i><i style="left:74%;font-size:10px;animation-duration:18s;animation-delay:-6s">❄</i><i style="left:65%;font-size:20px;animation-duration:17s;animation-delay:-13s">❄</i><i style="left:42%;font-size:17px;animation-duration:18s;animation-delay:-14s">❄</i></div>
  <div class="wrap hero-in">
    <p class="kicker">LUMI COMPANY</p>
    <div class="logo-card"><img class="logo-img" src="/shared/logo.png" alt="lumi 로고: 하얀 포메라니안과 눈꽃" width="960" height="484"></div>
    <h1>눈처럼 조용히 쌓이는<br>배움과 놀이를 만듭니다</h1>
    <p class="sub">LUMI company는 일본어 학습 서비스와 게임, 과외를 직접 만들고 운영하는 1인 회사입니다.</p>
    <a class="scroll" href="#symbol">아래로 넘기기 ↓</a>
  </div>
</section>

<section class="slide" id="symbol" aria-labelledby="h-symbol">
  <div class="wrap">
    <p class="eyebrow">01 · 상징</p>
    <h2 id="h-symbol">lumi는 핀란드어로 ‘눈’입니다</h2>
    <p class="lead">회사 이름 LUMI는 핀란드어 낱말 lumi에서 왔습니다. 하늘에서 내려 소리 없이 쌓이는 그 눈입니다. 회사 주소 lumipomi에는 여기에 하얀 포메라니안을 더했습니다.</p>
    <div class="etym">
      <div class="word-card"><div class="w">lumi<small>[루미]</small></div><div class="lang">SUOMI · 핀란드어</div><p>눈(雪, snow). 회사 이름이자 로고 글자입니다.</p></div>
      <div class="word-card"><div class="w">pomi<small>[포미]</small></div><div class="lang">POMERANIAN · 포메</div><p>눈뭉치처럼 하얀 포메라니안. 회사의 마스코트입니다.</p></div>
    </div>
    <div class="equation" aria-label="lumi 더하기 pomi는 lumipomi"><span>lumi</span><span class="op">+</span><span>pomi</span><span class="op">=</span><span class="res">lumipomi</span></div>
    <h3 class="sub">로고에 담은 것</h3>
    <ul class="marks">
      <li><span class="ic" aria-hidden="true">🐾</span><b>하얀 포메</b><span class="t">눈뭉치를 닮은 포메가 글자 m 위에 앞발을 올리고 고개를 내밉니다.</span></li>
      <li><span class="ic" aria-hidden="true">❄</span><b>i 위의 눈꽃</b><span class="t">i의 점 자리에 눈꽃 하나를 얹어 lumi, 곧 ‘눈’을 표시했습니다.</span></li>
      <li><span class="ic" aria-hidden="true">●</span><b>둥근 글자</b><span class="t">모서리 없는 굵은 글자로, 누구나 편하게 다가올 수 있는 회사를 그렸습니다.</span></li>
    </ul>
  </div>
</section>

<section class="slide" id="work" aria-labelledby="h-work">
  <div class="wrap">
    <p class="eyebrow">02 · 하는 일 · 목표</p>
    <h2 id="h-work">배우고, 놀고, 가르칩니다</h2>
    <p class="lead">눈이 한 송이씩 쌓여 풍경을 바꾸듯, 하루 몇 분씩 꾸준히 쓰는 작은 서비스를 만듭니다. 기획부터 개발, 디자인, 운영까지 대표가 직접 합니다.</p>
    <ul class="pillars">
      <li style="--accent:var(--sky)"><b>배우기</b><span>일본어 학습 사이트 nihongodic.com과 단어 앱 단어 한 장</span></li>
      <li style="--accent:var(--rose)"><b>놀기</b><span>정치 전략 게임 제1당과 브라우저 게임들</span></li>
      <li style="--accent:var(--mint)"><b>가르치기</b><span>일본어·EJU·일본 유학과 검정고시 1:1 과외</span></li>
    </ul>
    <h3 class="sub">목표</h3>
    <ol class="goals">
      <li><b>매일 조금씩</b><span>하루 몇 분이면 끝나는 학습 도구로, 혼자서도 꾸준히 쌓이게 합니다.</span></li>
      <li><b>배움에서 놀이로</b><span>공부한 것을 게임으로 이어 가며, 즐거워서 다시 찾게 만듭니다.</span></li>
      <li><b>직접 만들고 직접 답하기</b><span>만든 사람이 운영하고, 문의와 수업도 직접 맡습니다.</span></li>
    </ol>
  </div>
</section>

<section class="slide" id="services" aria-labelledby="h-services">
  <div class="wrap">
    <p class="eyebrow">03 · 서비스</p>
    <h2 id="h-services">서비스</h2>
    <h3 class="sub">단어 한 장: 언어별 단어 퀴즈 · 사전</h3>
    <ul class="cards">
      <li><a class="card" style="--accent:var(--sky)" href="https://nihongodic.com/japanese/"><span class="tag">한국어 → 일본어</span><h3>단어 한 장 · 일본어</h3><p>한국어 뜻을 보고 일본어로 답하는 JLPT 단어 퀴즈와 일본어 사전입니다.</p><span class="go">nihongodic.com/japanese</span></a></li>
      <li><a class="card" style="--accent:var(--rose)" href="https://nihongodic.com/korean/"><span class="tag">日本語 → 韓国語</span><h3>単語一枚 · 韓国語</h3><p>일본어 화자가 한국어 단어를 익히는 퀴즈와 한국어 사전입니다. 레벨 1~5.</p><span class="go">nihongodic.com/korean</span></a></li>
      <li><a class="card" style="--accent:var(--mint)" href="https://nihongodic.com/en/japanese/"><span class="tag">English → Japanese</span><h3>Wordcard Japanese</h3><p>영어 뜻을 보고 일본어로 답하는 JLPT N5~N1 단어 퀴즈와 사전입니다.</p><span class="go">nihongodic.com/en/japanese</span></a></li>
      <li><a class="card" style="--accent:var(--gold)" href="https://nihongodic.com/en/korean/"><span class="tag">English → Korean</span><h3>Wordcard Korean</h3><p>영어 뜻을 보고 한글로 답하는 한국어 단어 퀴즈와 사전입니다. 레벨 1~5.</p><span class="go">nihongodic.com/en/korean</span></a></li>
    </ul>
    <h3 class="sub">유학 · 과외</h3>
    <ul class="cards">
      <li><a class="card" style="--accent:var(--lilac)" href="https://nihongodic.com/alarm/"><span class="tag">일본 유학</span><h3>일유알리미</h3><p>일본 대학 사비유학생전형의 출원·면접·합격발표 일정을 지망 학부별 캘린더로 봅니다.</p><span class="go">nihongodic.com/alarm</span></a></li>
      <li><a class="card cta" href="https://nihongodic.com/tutoring/"><span class="tag">1:1 과외</span><h3>과외 신청하기</h3><p>일본어, EJU·일본 유학 준비, 검정고시를 대표가 직접 가르칩니다. 신청서 하나로 받습니다.</p><span class="go">신청서 쓰기 →</span></a></li>
    </ul>
  </div>
</section>

<section class="slide" id="games" aria-labelledby="h-games">
  <div class="wrap">
    <p class="eyebrow">04 · 게임</p>
    <h2 id="h-games">게임</h2>
    <ul class="cards">
      <li class="wide"><div class="console" data-console aria-label="게임 콘솔: 게임을 골라 시작합니다">
  <div class="c-pad" role="group" aria-label="게임 고르기">
    <button type="button" class="c-dir" data-c="prev" aria-label="이전 게임">◀</button>
    <button type="button" class="c-dir" data-c="next" aria-label="다음 게임">▶</button>
  </div>
  <a class="c-screen" data-c="screen" href="https://jeildang.lumipomi.com/">
    <span class="c-top"><span class="c-badge">LUMI CONSOLE</span><span class="c-count" data-c="count">1 / 4</span></span>
    <span class="c-title" data-c="title">제1당</span>
    <span class="c-desc" data-c="desc">정당을 세워 총선 300석을 겨루는 정치 전략 게임</span>
    <span class="c-dots" data-c="dots" aria-hidden="true"><i class="on"></i><i></i><i></i><i></i></span>
  </a>
  <div class="c-btns">
    <a class="c-start" data-c="start" href="https://jeildang.lumipomi.com/" aria-label="고른 게임 시작">A<small>START</small></a>
  </div>
  <script type="application/json" data-c="games">[
    {"t":"제1당","d":"정당을 세워 총선 300석을 겨루는 정치 전략 게임","u":"https://jeildang.lumipomi.com/","c":"#ff9fb7"},
    {"t":"금배지","d":"초선 의원에서 대통령까지, 국회의원 인생 시뮬레이션","u":"/games/geumbaeji/","c":"#ffd36e"},
    {"t":"길드","d":"용사를 고용해 무너진 길드를 일으키는 판타지 RPG","u":"/games/guild/","c":"#c9b6ff"},
    {"t":"포켓몬 도감 도우미","d":"3·5세대 도감을 두 세이브로 채우는 도우미","u":"/games/pokemon/","c":"#bfe6ff"}
  ]</script>
</div></li>
      <li><a class="card" style="--accent:var(--rose)" href="https://jeildang.lumipomi.com/"><span class="tag">전략 게임</span><h3>제1당</h3><p>정당을 세워 총선 300석을 겨루는 정치 전략 게임입니다. 웹과 안드로이드 앱으로 할 수 있습니다.</p><span class="go">jeildang.lumipomi.com</span></a></li>
      <li><a class="card" style="--accent:var(--gold)" href="/games/geumbaeji/"><span class="tag">시뮬레이션</span><h3>금배지</h3><p>초선 의원으로 시작해 당대표, 총리, 대통령까지 오르는 국회의원 인생 시뮬레이션입니다.</p><span class="go">하러 가기</span></a></li>
      <li><a class="card" style="--accent:var(--lilac)" href="/games/guild/"><span class="tag">판타지 RPG</span><h3>길드</h3><p>용사를 고용하고 파견해 무너진 길드를 다시 일으키는 판타지 RPG입니다.</p><span class="go">하러 가기</span></a></li>
      <li><a class="card" style="--accent:var(--snow)" href="/games/pokemon/"><span class="tag">도구</span><h3>포켓몬 도감 도우미</h3><p>3·5세대 도감을 두 세이브로 채울 때 쓰는 도우미입니다.</p><span class="go">열기</span></a></li>
    </ul>
  </div>
</section>

<section class="slide" id="company" aria-labelledby="h-company">
  <div class="wrap">
    <p class="eyebrow">05 · 회사 · 문의</p>
    <h2 id="h-company">회사</h2>
    <table class="info">
      <tr><th>상호</th><td>LUMI company</td></tr>
      <tr><th>대표</th><td>정채민</td></tr>
      <tr><th>사업자 형태</th><td>개인사업자</td></tr>
      <tr><th>사업자등록번호</th><td>216-09-19640</td></tr>
    </table>
    <div class="closing" id="contact">
      <h2>함께할 이야기가 있다면</h2>
      <p>제휴, 과외, 서비스 문의는 메일로 받습니다. 만든 사람이 직접 답합니다.</p>
      <a class="mail" href="mailto:contact@lumipomi.com">✉ contact@lumipomi.com</a>
    </div>
    <footer>
  <div class="biz"><span>LUMI company</span><span>대표 정채민</span><span>사업자등록번호 216-09-19640</span></div>
  <div class="links"><a href="mailto:contact@lumipomi.com">contact@lumipomi.com</a><a href="https://nihongodic.com/privacy">개인정보처리방침</a><a href="https://nihongodic.com/refund">환불 규정</a></div>
</footer>
  </div>
</section>
""", "Organization", home=True)

page("/about/", "회사 소개", "LUMI company 소개: 일본어 학습 서비스와 게임, 과외를 운영하는 1인 개인사업자입니다.", """
<header class="page-head"><p class="eyebrow">ABOUT</p><h1>회사 소개</h1><p>LUMI company는 공부와 놀이에 쓰는 작은 서비스를 직접 만들고 운영하는 1인 회사입니다.</p></header>
<section>
  <h2>이름</h2>
  <p>LUMI는 핀란드어로 ‘눈’을 뜻하는 lumi에서 왔습니다. 회사 주소 lumipomi는 lumi에 하얀 포메라니안(pomi)을 더한 이름이고, 로고의 하얀 포메와 i 위의 눈꽃도 여기서 나왔습니다. <a href="/#name">이름 이야기 보기</a></p>
</section>
<section>
  <h2>하는 일</h2>
  <p>일본어를 공부하는 사람을 위한 nihongodic.com, 정치 전략 게임 제1당과 작은 웹 게임들을 만들고 운영합니다. 일본어와 검정고시 1:1 과외도 합니다.</p>
  <p>기획, 개발, 디자인, 운영을 대표 한 사람이 직접 맡고 있어서, 문의를 주시면 만든 사람이 바로 답합니다.</p>
</section>
<section>
  <h2>사업자 정보</h2>
  <table class="info">
    <tr><th>상호</th><td>LUMI company</td></tr>
    <tr><th>대표</th><td>정채민</td></tr>
    <tr><th>사업자 형태</th><td>개인사업자</td></tr>
    <tr><th>사업자등록번호</th><td>216-09-19640</td></tr>
    <tr><th>문의</th><td><a href="mailto:contact@lumipomi.com">contact@lumipomi.com</a></td></tr>
  </table>
</section>""", "AboutPage")

page("/games/", "게임", "LUMI company가 만든 게임: 정치 전략 게임 제1당, 금배지, 길드, 포켓몬 도감 도우미.", """
<header class="page-head"><p class="eyebrow">GAMES</p><h1>게임</h1><p>설치 없이 브라우저에서 바로 할 수 있습니다. 제1당은 안드로이드 앱도 있습니다.</p></header>
<section>
  <ul class="cards">
    <li><div class="card" style="--accent:var(--rose)"><span class="tag">전략 게임</span><h3>제1당</h3><p>정당을 세워 총선 300석을 겨루는 멀티 전략 게임입니다.</p><div class="links"><a href="https://jeildang.lumipomi.com/">웹에서 하기</a><a href="https://play.google.com/store/apps/details?id=com.nihongodic.jeildang">Google Play</a></div></div></li>
    <li><a class="card" style="--accent:var(--gold)" href="/games/geumbaeji/"><span class="tag">정치 시뮬레이션</span><h3>금배지</h3><p>초선 의원으로 시작해 당대표, 총리, 대통령까지 오르는 국회의원 인생 시뮬레이션입니다.</p><span class="go">하러 가기</span></a></li>
    <li><a class="card" style="--accent:var(--lilac)" href="/games/guild/"><span class="tag">판타지 RPG</span><h3>길드</h3><p>용사를 고용하고 파견해 무너진 길드를 다시 일으키고 마왕을 토벌하는 판타지 RPG입니다.</p><span class="go">하러 가기</span></a></li>
    <li><a class="card" style="--accent:var(--snow)" href="/games/pokemon/"><span class="tag">도구</span><h3>포켓몬 도감 도우미</h3><p>포켓몬 3·5세대 도감을 두 세이브로 채울 때 쓰는 도우미입니다.</p><span class="go">열기</span></a></li>
  </ul>
</section>""", "CollectionPage")

page("/tutoring/", "과외", "LUMI company 1:1 과외: 일본어, EJU·일본 유학 준비, 검정고시. 신청은 신청서 하나로 받습니다.", """
<header class="page-head"><p class="eyebrow">TUTORING</p><h1>과외</h1><p>대표가 직접 1:1로 가르칩니다.</p></header>
<section>
  <ul class="pillars">
    <li style="--accent:var(--sky)"><b>일본어</b><span>왕초보 일본어, 회화, JLPT</span></li>
    <li style="--accent:var(--rose)"><b>EJU · 일본 유학</b><span>EJU 일본어·종합과목, 일본 대학 출원 서류·면접</span></li>
    <li style="--accent:var(--mint)"><b>검정고시</b><span>고졸 검정고시 과목 공부</span></li>
  </ul>
  <p class="tutor-cta"><a class="cta-btn" href="https://nihongodic.com/tutoring/">과외 신청하기 →</a></p>
  <p class="note">신청서에 지금 수준과 목표, 가능한 시간을 남기면 확인 후 연락드립니다. 검정고시는 신청서의 ‘기타’에 과목과 시험 일정을 적어 주세요.</p>
</section>""", "WebPage")

page("/contact/", "문의", "LUMI company 문의 메일 안내.", """
<header class="page-head"><p class="eyebrow">CONTACT</p><h1>문의</h1><p>서비스, 제휴, 과외 문의는 모두 메일로 받습니다.</p></header>
<section>
  <p><a class="mail" href="mailto:contact@lumipomi.com">✉ contact@lumipomi.com</a></p>
  <p class="note">게임이나 서비스 오류를 알려 주실 때는 어느 페이지에서 무엇을 했는지 함께 적어 주시면 빨리 고칠 수 있습니다.</p>
</section>""", "ContactPage")

page("/404", "페이지를 찾을 수 없습니다", "요청한 페이지가 없습니다.", """
<header class="page-head"><p class="eyebrow">404</p><h1>페이지를 찾을 수 없습니다</h1><p>주소가 바뀌었거나 없는 페이지입니다.</p></header>
<section><p><a class="mail" href="/">첫 화면으로</a></p></section>""")
print("done")
