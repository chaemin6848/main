"""Web tools for Qwen3: search and read pages. Standard library only.

Search tries DuckDuckGo (HTML, then Lite), then Wikipedia. Pages are fetched
over http(s) only, never from this Mac's own or private-network addresses.
"""

from __future__ import annotations

import html
import ipaddress
import json
import re
import socket
import time
import urllib.error
import urllib.parse
import urllib.request
from html.parser import HTMLParser

UA = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 "
    "(KHTML, like Gecko) Version/17.5 Safari/605.1.15"
)
TIMEOUT = 10
MAX_BYTES = 2_000_000
PAGE_CHARS = 3000  # what one open_url gives the model (about 1k tokens)
SEARCH_RESULTS = 5

TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "web_search",
            "description": "Search the web. Use it for recent events, facts you are unsure of, prices, "
                           "schedules, or anything after your training data. Returns titles, URLs and snippets.",
            "parameters": {
                "type": "object",
                "properties": {"query": {"type": "string", "description": "Search keywords"}},
                "required": ["query"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "open_url",
            "description": "Read the main text of a web page, e.g. a URL from web_search results, "
                           "when the snippets are not enough.",
            "parameters": {
                "type": "object",
                "properties": {"url": {"type": "string", "description": "http(s) URL"}},
                "required": ["url"],
            },
        },
    },
]


def guidance(today: str) -> str:
    return (
        f"Today is {today}. You can browse the web with the web_search and open_url tools. "
        "Search when the question needs current or specific facts you are not sure about; "
        "for general knowledge, coding or writing help, answer directly without tools. "
        "After searching, open the most relevant page if the snippets are not enough. "
        "Answer in the user's language and list the source URLs you used at the end."
    )


# ---------------------------------------------------------------- connectivity

_online = {"t": 0.0, "v": False}


def online(force: bool = False) -> bool:
    """True if the internet is reachable (cached for 30 s)."""
    if not force and time.time() - _online["t"] < 30:
        return _online["v"]
    ok = False
    for host in ("duckduckgo.com", "wikipedia.org", "1.1.1.1"):
        try:
            socket.create_connection((host, 443), timeout=2).close()
            ok = True
            break
        except OSError:
            continue
    _online.update(t=time.time(), v=ok)
    return ok


# ---------------------------------------------------------------- safe fetch


class Blocked(Exception):
    pass


def _check_url(url: str) -> None:
    p = urllib.parse.urlsplit(url)
    if p.scheme not in ("http", "https") or not p.hostname:
        raise Blocked("http(s) 주소만 열 수 있습니다")
    try:
        infos = socket.getaddrinfo(p.hostname, p.port or (443 if p.scheme == "https" else 80))
    except socket.gaierror as e:
        raise Blocked(f"주소를 찾을 수 없습니다: {p.hostname}") from e
    for info in infos:
        ip = ipaddress.ip_address(info[4][0].split("%")[0])
        if not ip.is_global:
            raise Blocked("이 맥이나 내부 네트워크 주소는 열지 않습니다")


class _SafeRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        _check_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


_opener = urllib.request.build_opener(_SafeRedirect)


def fetch(url: str, data: bytes | None = None) -> tuple[str, str, str]:
    """Returns (final_url, content_type, text)."""
    _check_url(url)
    req = urllib.request.Request(url, data=data, headers={
        "User-Agent": UA,
        "Accept": "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5",
        "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
    })
    with _opener.open(req, timeout=TIMEOUT) as r:
        raw = r.read(MAX_BYTES)
        ctype = r.headers.get("Content-Type", "")
        charset = r.headers.get_content_charset()
        final = r.geturl()
    if not charset:
        m = re.search(rb'<meta[^>]+charset=["\']?([\w-]+)', raw[:4096], re.I)
        charset = m.group(1).decode() if m else "utf-8"
    try:
        text = raw.decode(charset, errors="replace")
    except LookupError:
        text = raw.decode("utf-8", errors="replace")
    return final, ctype, text


# ---------------------------------------------------------------- html → text

SKIP = {"script", "style", "noscript", "svg", "nav", "footer", "header", "form",
        "aside", "iframe", "button", "select", "template"}
BLOCK = {"p", "div", "br", "li", "h1", "h2", "h3", "h4", "h5", "h6", "tr", "section",
         "article", "main", "blockquote", "pre", "table", "ul", "ol", "dd", "dt"}


class _Text(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.skip = 0
        self.in_title = False
        self.title = ""
        self.parts: list[str] = []
        self.main_depth = 0
        self.main_parts: list[str] = []

    def handle_starttag(self, tag, attrs):
        if tag in SKIP:
            self.skip += 1
        elif tag == "title":
            self.in_title = True
        elif tag in ("main", "article"):
            self.main_depth += 1
        if tag in BLOCK:
            self._add("\n")
        if tag == "li":
            self._add("• ")

    def handle_endtag(self, tag):
        if tag in SKIP:
            self.skip = max(0, self.skip - 1)
        elif tag == "title":
            self.in_title = False
        elif tag in ("main", "article") and self.main_depth:
            self.main_depth -= 1
        if tag in BLOCK:
            self._add("\n")

    def handle_data(self, data):
        if self.in_title:
            self.title += data
        elif not self.skip:
            self._add(data)

    def _add(self, s: str) -> None:
        self.parts.append(s)
        if self.main_depth:
            self.main_parts.append(s)


def _clean(s: str) -> str:
    lines = (re.sub(r"[ \t ]+", " ", ln).strip() for ln in s.splitlines())
    out, blank = [], False
    for ln in lines:
        if ln:
            out.append(ln)
            blank = False
        elif not blank and out:
            out.append("")
            blank = True
    return "\n".join(out).strip()


def html_to_text(doc: str) -> tuple[str, str]:
    p = _Text()
    try:
        p.feed(doc)
        p.close()
    except Exception:
        pass
    body = _clean("".join(p.parts))
    main = _clean("".join(p.main_parts))
    if len(main) > 400:  # prefer <main>/<article> when it has real content
        body = main
    return _clean(p.title), body


# ---------------------------------------------------------------- search


class _DDG(HTMLParser):
    """Parses html.duckduckgo.com and lite.duckduckgo.com result pages."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.results: list[dict] = []
        self.field = None
        self.cur: dict | None = None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        cls = a.get("class") or ""
        if tag == "a" and ("result__a" in cls or "result-link" in cls):
            self.cur = {"title": "", "url": _ddg_url(a.get("href") or ""), "snippet": ""}
            self.results.append(self.cur)
            self.field = "title"
        elif ("result__snippet" in cls or "result-snippet" in cls) and self.cur is not None:
            self.field = "snippet"

    def handle_endtag(self, tag):
        if tag in ("a", "td", "div"):
            self.field = None

    def handle_data(self, data):
        if self.field and self.cur is not None:
            self.cur[self.field] += data


def _ddg_url(href: str) -> str:
    if href.startswith("//"):
        href = "https:" + href
    p = urllib.parse.urlsplit(href)
    if p.netloc.endswith("duckduckgo.com") and p.path.startswith("/l/"):
        q = urllib.parse.parse_qs(p.query)
        if "uddg" in q:
            return q["uddg"][0]
    return href


def _tidy(results: list[dict]) -> list[dict]:
    seen, out = set(), []
    for r in results:
        url = r["url"]
        if not url.startswith("http") or "duckduckgo.com/y.js" in url or url in seen:
            continue
        seen.add(url)
        out.append({
            "title": _clean(r["title"])[:200],
            "url": url,
            "snippet": _clean(r["snippet"])[:400],
        })
    return out[:SEARCH_RESULTS]


def _hangul(s: str) -> bool:
    return bool(re.search(r"[가-힣]", s))


def search_ddg(query: str) -> list[dict]:
    data = urllib.parse.urlencode({"q": query, "kl": "kr-kr" if _hangul(query) else "wt-wt"}).encode()
    for url in ("https://html.duckduckgo.com/html/", "https://lite.duckduckgo.com/lite/"):
        try:
            _, _, doc = fetch(url, data=data)
        except (OSError, Blocked):
            continue
        p = _DDG()
        p.feed(doc)
        res = _tidy(p.results)
        if res:
            return res
    return []


def search_wikipedia(query: str) -> list[dict]:
    lang = "ko" if _hangul(query) else "en"
    url = f"https://{lang}.wikipedia.org/w/api.php?" + urllib.parse.urlencode({
        "action": "query", "list": "search", "srsearch": query,
        "format": "json", "srlimit": SEARCH_RESULTS,
    })
    _, _, doc = fetch(url)
    out = []
    for item in json.loads(doc).get("query", {}).get("search", []):
        title = item["title"]
        out.append({
            "title": title,
            "url": f"https://{lang}.wikipedia.org/wiki/" + urllib.parse.quote(title.replace(" ", "_")),
            "snippet": html.unescape(re.sub(r"<[^>]+>", "", item.get("snippet", ""))),
        })
    return out


def web_search(query: str) -> tuple[str, str]:
    """Returns (text for the model, short summary for the screen)."""
    query = (query or "").strip()
    if not query:
        return "Error: empty query.", "빈 검색어"
    src = "DuckDuckGo"
    try:
        res = search_ddg(query)
    except Exception:
        res = []
    if not res:
        src = "Wikipedia"
        try:
            res = search_wikipedia(query)
        except Exception as e:
            return f"Search failed: {e}", "검색 실패"
    if not res:
        return f'No results for "{query}".', "결과 없음"
    lines = [f'Search results for "{query}" ({src}):']
    for i, r in enumerate(res, 1):
        lines.append(f"{i}. {r['title']}\n   {r['url']}\n   {r['snippet']}")
    return "\n".join(lines), f"결과 {len(res)}개 ({src})"


def open_url(url: str) -> tuple[str, str]:
    url = (url or "").strip()
    try:
        final, ctype, doc = fetch(url)
    except Blocked as e:
        return f"Cannot open {url}: {e}", str(e)
    except urllib.error.HTTPError as e:
        return f"Cannot open {url}: HTTP {e.code}", f"HTTP {e.code}"
    except (OSError, ValueError) as e:
        return f"Cannot open {url}: {e}", "열기 실패"
    head = doc.lstrip()[:15].lower()
    if "html" in ctype or not ctype or head.startswith(("<!doctype", "<html")):
        title, text = html_to_text(doc)
    elif ctype.startswith("text/") or "json" in ctype:
        title, text = "", _clean(doc)
    else:
        return f"{url} is {ctype}, which cannot be read as text.", "읽을 수 없는 형식"
    if not text:
        return f"{url} has no readable text.", "내용 없음"
    more = "\n[…truncated]" if len(text) > PAGE_CHARS else ""
    label = (title or urllib.parse.urlsplit(final).netloc)[:80]
    return f"Title: {title}\nURL: {final}\n\n{text[:PAGE_CHARS]}{more}", label


def run_tool(name: str, args: dict) -> tuple[str, str]:
    try:
        if name == "web_search":
            return web_search(str(args.get("query", "")))
        if name == "open_url":
            return open_url(str(args.get("url", "")))
    except Exception as e:  # a tool must never break the chat
        return f"Tool error: {e}", "오류"
    return f"Unknown tool: {name}", "알 수 없는 도구"


def parse_call(block: str) -> tuple[str, dict] | None:
    """Parses the JSON inside <tool_call>…</tool_call>."""
    m = re.search(r"\{.*\}", block or "", re.S)
    if not m:
        return None
    try:
        obj = json.loads(m.group(0))
    except ValueError:
        return None
    if not isinstance(obj, dict):
        return None
    name = obj.get("name")
    args = obj.get("arguments", obj.get("parameters", {}))
    if isinstance(args, str):
        try:
            args = json.loads(args)
        except ValueError:
            args = {}
    if not isinstance(name, str) or not isinstance(args, dict):
        return None
    return name, args
