"""Turns an attached file into plain text the model can read.

Text and code files, HTML, PDF (with pypdf), Word (.docx), PowerPoint (.pptx),
Excel (.xlsx) and Hancom HWPX. Images and other binaries are refused:
Qwen3 4B reads text only.
"""

from __future__ import annotations

import io
import re
import zipfile
from xml.etree import ElementTree as ET

MAX_CHARS = 200_000

TEXT_EXT = {
    "txt", "md", "markdown", "rst", "csv", "tsv", "json", "jsonl", "yaml", "yml", "toml", "ini", "cfg",
    "conf", "xml", "log", "tex", "srt", "vtt", "py", "js", "mjs", "cjs", "ts", "tsx", "jsx", "java",
    "kt", "kts", "swift", "c", "h", "cc", "cpp", "hpp", "cs", "go", "rs", "rb", "php", "pl", "lua",
    "r", "m", "scala", "sql", "sh", "bash", "zsh", "fish", "ps1", "bat", "css", "scss", "less", "vue",
    "svelte", "dart", "gradle", "properties", "env", "gitignore", "dockerfile", "makefile", "ipynb",
}
IMAGE_EXT = {"png", "jpg", "jpeg", "gif", "webp", "heic", "bmp", "tiff", "svg", "ico"}


def _ext(name: str) -> str:
    base = name.rsplit("/", 1)[-1].lower()
    return base.rsplit(".", 1)[-1] if "." in base else base


def decode_text(b: bytes) -> str:
    for enc in ("utf-8-sig", "cp949", "utf-16"):
        try:
            return b.decode(enc)
        except UnicodeDecodeError:
            continue
    return b.decode("latin-1")


def _xml_text(data: bytes, para_tags: tuple[str, ...], text_tags: tuple[str, ...]) -> str:
    """Joins text nodes, starting a new line at each paragraph element."""
    out = []
    for ev, el in ET.iterparse(io.BytesIO(data), events=("start", "end")):
        tag = el.tag.rsplit("}", 1)[-1]
        if ev == "start" and tag in para_tags and out and out[-1] != "\n":
            out.append("\n")
        elif ev == "end" and tag in text_tags and el.text:
            out.append(el.text)
        elif ev == "end" and tag in ("tab",):
            out.append("\t")
    return "".join(out)


def _docx(b: bytes) -> str:
    with zipfile.ZipFile(io.BytesIO(b)) as z:
        return _xml_text(z.read("word/document.xml"), ("p", "tr"), ("t",))


def _pptx(b: bytes) -> str:
    with zipfile.ZipFile(io.BytesIO(b)) as z:
        slides = sorted(
            (n for n in z.namelist() if re.fullmatch(r"ppt/slides/slide\d+\.xml", n)),
            key=lambda n: int(re.search(r"(\d+)", n.rsplit("/", 1)[-1]).group(1)),
        )
        return "\n\n".join(
            f"[슬라이드 {i}]\n" + _xml_text(z.read(n), ("p",), ("t",)) for i, n in enumerate(slides, 1)
        )


def _xlsx(b: bytes) -> str:
    ns = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
    with zipfile.ZipFile(io.BytesIO(b)) as z:
        shared = []
        if "xl/sharedStrings.xml" in z.namelist():
            for si in ET.fromstring(z.read("xl/sharedStrings.xml")).iter(f"{ns}si"):
                shared.append("".join(t.text or "" for t in si.iter(f"{ns}t")))
        sheets = sorted(n for n in z.namelist() if re.fullmatch(r"xl/worksheets/sheet\d+\.xml", n))
        parts = []
        for n in sheets:
            rows = []
            for row in ET.fromstring(z.read(n)).iter(f"{ns}row"):
                cells = []
                for c in row.iter(f"{ns}c"):
                    v = c.find(f"{ns}v")
                    t = c.get("t")
                    if t == "s" and v is not None:
                        val = shared[int(v.text)] if v.text and int(v.text) < len(shared) else ""
                    elif t == "inlineStr":
                        val = "".join(x.text or "" for x in c.iter(f"{ns}t"))
                    else:
                        val = v.text if v is not None and v.text else ""
                    cells.append(val)
                if any(cells):
                    rows.append("\t".join(cells))
            parts.append(f"[시트 {n.rsplit('sheet', 1)[-1][:-4]}]\n" + "\n".join(rows))
        return "\n\n".join(parts)


def _hwpx(b: bytes) -> str:
    with zipfile.ZipFile(io.BytesIO(b)) as z:
        secs = sorted(n for n in z.namelist() if re.fullmatch(r"Contents/section\d+\.xml", n))
        return "\n".join(_xml_text(z.read(n), ("p",), ("t",)) for n in secs)


def _pdf(b: bytes) -> str:
    try:
        from pypdf import PdfReader
    except ImportError:
        raise ValueError("PDF를 읽으려면 pypdf가 필요합니다 (build_app.sh를 다시 실행)") from None
    reader = PdfReader(io.BytesIO(b))
    pages = []
    for i, page in enumerate(reader.pages, 1):
        pages.append(f"[{i}쪽]\n{page.extract_text() or ''}")
        if sum(len(p) for p in pages) > MAX_CHARS:
            break
    text = "\n\n".join(pages)
    if not re.search(r"\w", re.sub(r"\[\d+쪽\]", "", text)):
        raise ValueError("글자가 없는 PDF입니다 (스캔 이미지일 수 있음)")
    return text


def extract(name: str, data: bytes) -> tuple[str, bool]:
    """Returns (text, truncated). Raises ValueError with a Korean message if unreadable."""
    ext = _ext(name)
    if ext in IMAGE_EXT:
        raise ValueError("이미지는 읽을 수 없어요 (Qwen3 4B는 글자만 읽는 모델)")
    try:
        if ext == "pdf":
            text = _pdf(data)
        elif ext == "docx":
            text = _docx(data)
        elif ext == "pptx":
            text = _pptx(data)
        elif ext == "xlsx":
            text = _xlsx(data)
        elif ext == "hwpx":
            text = _hwpx(data)
        elif ext in ("doc", "ppt", "xls", "hwp"):
            raise ValueError(f".{ext}는 예전 형식이라 못 읽어요. .{ext}x 나 PDF로 저장해서 올려 주세요")
        elif ext in ("html", "htm"):
            import web

            title, body = web.html_to_text(decode_text(data))
            text = f"{title}\n\n{body}" if title else body
        elif ext in TEXT_EXT or b"\x00" not in data[:8000]:
            text = decode_text(data)
        else:
            raise ValueError("글자로 읽을 수 없는 파일 형식이에요")
    except (zipfile.BadZipFile, KeyError, ET.ParseError):
        raise ValueError("파일이 깨졌거나 형식이 맞지 않아요") from None
    text = text.replace("\r\n", "\n").strip()
    if not text:
        raise ValueError("파일에 글자가 없어요")
    return text[:MAX_CHARS], len(text) > MAX_CHARS
