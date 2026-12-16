"""Connected folder: lets Qwen3 look through a project folder and propose edits.

The model never writes on its own. edit_file / write_file make a *proposal*
(the full new text plus a diff). The user applies it in the app, or the
project turns on auto-apply. Every apply keeps a backup so it can be undone.
Paths can never leave the connected folder.
"""

from __future__ import annotations

import difflib
import hashlib
import os
import secrets

SKIP_DIRS = {".git", ".hg", ".svn", "node_modules", ".venv", "venv", "__pycache__", ".mypy_cache",
             ".pytest_cache", "dist", "build", ".next", ".idea", ".vscode", ".DS_Store", "Pods"}
MAX_FILE = 1_000_000  # bytes we read or edit
READ_CHARS = 12_000  # one read_file result
MAX_LIST = 300

TOOLS = [
    {"type": "function", "function": {
        "name": "list_files",
        "description": "List files and folders in the connected folder (3 levels deep).",
        "parameters": {"type": "object", "properties": {
            "path": {"type": "string", "description": "Folder inside the project, '.' for the top"}},
            "required": []}}},
    {"type": "function", "function": {
        "name": "read_file",
        "description": "Read a text file. Lines come back numbered as 'N| text'; the numbers are not part of the file.",
        "parameters": {"type": "object", "properties": {
            "path": {"type": "string"},
            "start_line": {"type": "integer", "description": "First line, from 1 (optional)"},
            "end_line": {"type": "integer", "description": "Last line (optional)"}},
            "required": ["path"]}}},
    {"type": "function", "function": {
        "name": "search_files",
        "description": "Find text in the connected folder. Returns 'path:line: text' matches.",
        "parameters": {"type": "object", "properties": {
            "query": {"type": "string", "description": "Text to find (case-insensitive)"}},
            "required": ["query"]}}},
    {"type": "function", "function": {
        "name": "edit_file",
        "description": "Change part of a file: replace old_text, which must appear exactly once "
                       "(copy it from read_file without the line numbers), with new_text. "
                       "The user reviews the change before it is saved.",
        "parameters": {"type": "object", "properties": {
            "path": {"type": "string"},
            "old_text": {"type": "string"},
            "new_text": {"type": "string"}},
            "required": ["path", "old_text", "new_text"]}}},
    {"type": "function", "function": {
        "name": "write_file",
        "description": "Create a new file, or replace a whole file, with content. "
                       "Prefer edit_file for small changes. The user reviews it first.",
        "parameters": {"type": "object", "properties": {
            "path": {"type": "string"},
            "content": {"type": "string"}},
            "required": ["path", "content"]}}},
]


class WsError(Exception):
    pass


class Conflict(Exception):
    pass


def sha(b: bytes | None) -> str | None:
    return None if b is None else hashlib.sha256(b).hexdigest()


def _decode(b: bytes) -> str:
    if b"\x00" in b[:8000]:
        raise WsError("텍스트 파일이 아닙니다")
    try:
        return b.decode("utf-8")
    except UnicodeDecodeError:
        raise WsError("UTF-8 텍스트가 아니라 읽거나 고칠 수 없습니다") from None


def _is_skipped(rel: str) -> bool:
    return any(part in SKIP_DIRS for part in rel.replace("\\", "/").split("/"))


class Workspace:
    def __init__(self, root: str, auto_apply: bool = False, pending: list | None = None,
                 backup_dir: str | None = None):
        self.root = os.path.realpath(os.path.expanduser(root))
        if not os.path.isdir(self.root):
            raise WsError(f"폴더가 없습니다: {root}")
        self.name = os.path.basename(self.root) or self.root
        self.auto_apply = auto_apply
        self.backup_dir = backup_dir
        # path -> (text including not-yet-applied proposals, proposal id)
        self.overlay: dict[str, tuple[str, str]] = {}
        for p in pending or []:
            if p.get("status") == "pending":
                self.overlay[p["path"]] = (p["after"], p["id"])

    # ---------------------------------------------------------------- paths
    def resolve(self, rel: str, for_write: bool = False) -> tuple[str, str]:
        """Returns (absolute path, clean relative path) inside the folder."""
        rel = (rel or ".").strip()
        if os.path.isabs(rel) or rel.startswith("~"):
            full = os.path.realpath(os.path.expanduser(rel))
        else:
            full = os.path.realpath(os.path.join(self.root, rel))
        if os.path.commonpath([full, self.root]) != self.root:
            raise WsError("연결된 폴더 밖은 볼 수 없습니다")
        clean = os.path.relpath(full, self.root).replace(os.sep, "/")
        if for_write and (clean == "." or _is_skipped(clean)):
            raise WsError(f"이 위치는 고칠 수 없습니다: {clean}")
        return full, clean

    def disk_bytes(self, rel: str) -> bytes | None:
        full, _ = self.resolve(rel)
        if not os.path.isfile(full):
            return None
        if os.path.getsize(full) > MAX_FILE:
            raise WsError("파일이 너무 큽니다 (1MB 넘음)")
        with open(full, "rb") as f:
            return f.read()

    def current_text(self, rel: str) -> str | None:
        _, clean = self.resolve(rel)
        if clean in self.overlay:
            return self.overlay[clean][0]
        b = self.disk_bytes(clean)
        return None if b is None else _decode(b)

    # ---------------------------------------------------------------- tools
    def list_files(self, path: str = ".") -> tuple[str, str]:
        full, clean = self.resolve(path)
        if not os.path.isdir(full):
            raise WsError(f"폴더가 아닙니다: {clean}")
        lines = []
        base_depth = full.rstrip(os.sep).count(os.sep)
        for d, dirs, files in os.walk(full):
            dirs[:] = sorted(x for x in dirs if x not in SKIP_DIRS and not x.startswith("."))
            if d.count(os.sep) - base_depth >= 2:
                dirs[:] = []
            rel_d = os.path.relpath(d, self.root).replace(os.sep, "/")
            for name in sorted(files):
                if name in SKIP_DIRS or name.startswith("."):
                    continue
                rel = name if rel_d == "." else f"{rel_d}/{name}"
                try:
                    size = os.path.getsize(os.path.join(d, name))
                except OSError:
                    size = 0
                mark = " (수정 제안 있음)" if rel in self.overlay else ""
                lines.append(f"{rel}  [{size:,} B]{mark}")
                if len(lines) >= MAX_LIST:
                    lines.append(f"… (더 있음, {MAX_LIST}개까지만 표시)")
                    return f"Folder: {self.name}\n" + "\n".join(lines), f"{MAX_LIST}개+"
        prefix = "" if clean == "." else clean + "/"
        for rel in self.overlay:
            if rel.startswith(prefix) and not os.path.exists(os.path.join(self.root, rel)):
                lines.append(f"{rel}  [새 파일, 수정 제안 있음]")
        head = f"Folder: {self.name}/{prefix}"
        return head + "\n" + ("\n".join(lines) or "(비어 있음)"), f"{len(lines)}개"

    def read_file(self, path: str, start_line=None, end_line=None) -> tuple[str, str]:
        _, clean = self.resolve(path)
        text = self.current_text(clean)
        if text is None:
            raise WsError(f"파일이 없습니다: {clean}")
        lines = text.splitlines()
        total = len(lines)
        s = max(1, int(start_line or 1))
        e = min(total, int(end_line or total))
        out, size = [], 0
        for i in range(s - 1, e):
            row = f"{i + 1:>5}| {lines[i]}"
            size += len(row) + 1
            if size > READ_CHARS:
                out.append(f"… (여기까지. 이어서 읽으려면 start_line={i + 1})")
                break
            out.append(row)
        note = " (includes pending proposed changes)" if clean in self.overlay else ""
        return f"File: {clean} ({total} lines){note}\n" + "\n".join(out), f"{clean} · {total}줄"

    def search_files(self, query: str) -> tuple[str, str]:
        q = (query or "").strip().lower()
        if not q:
            raise WsError("검색어가 비었습니다")
        hits = []
        for d, dirs, files in os.walk(self.root):
            dirs[:] = sorted(x for x in dirs if x not in SKIP_DIRS and not x.startswith("."))
            for name in sorted(files):
                rel = os.path.relpath(os.path.join(d, name), self.root).replace(os.sep, "/")
                try:
                    text = self.current_text(rel)
                except WsError:
                    continue
                if text is None:
                    continue
                for n, line in enumerate(text.splitlines(), 1):
                    if q in line.lower():
                        hits.append(f"{rel}:{n}: {line.strip()[:200]}")
                        if len(hits) >= 60:
                            return "\n".join(hits + ["… (60개까지만 표시)"]), "60곳+"
        return ("\n".join(hits) or f'"{query}" 없음'), f"{len(hits)}곳"

    def edit_file(self, path: str, old_text: str, new_text: str) -> tuple[str, str, dict]:
        _, clean = self.resolve(path, for_write=True)
        text = self.current_text(clean)
        if text is None:
            raise WsError(f"파일이 없습니다: {clean}. 새 파일은 write_file로 만드세요")
        if not old_text:
            raise WsError("old_text가 비었습니다")
        if "\r\n" in text and "\r\n" not in old_text:
            old_text, new_text = old_text.replace("\n", "\r\n"), new_text.replace("\n", "\r\n")
        n = text.count(old_text)
        if n == 0:
            raise WsError("old_text를 파일에서 찾지 못했습니다. read_file로 다시 읽고 줄 번호 없이 정확히 복사하세요")
        if n > 1:
            raise WsError(f"old_text가 {n}번 나옵니다. 앞뒤 줄을 더 넣어 한 곳만 가리키게 하세요")
        return self._propose(clean, text.replace(old_text, new_text, 1), "edit")

    def write_file(self, path: str, content: str) -> tuple[str, str, dict]:
        full, clean = self.resolve(path, for_write=True)
        if os.path.isdir(full):
            raise WsError(f"폴더입니다: {clean}")
        return self._propose(clean, content or "", "write")

    # ---------------------------------------------------------------- proposals
    def _propose(self, rel: str, after: str, kind: str) -> tuple[str, str, dict]:
        before_b = self.disk_bytes(rel)
        before = "" if before_b is None else _decode(before_b)
        if after == self.current_text(rel) and (before_b is not None or rel in self.overlay):
            return f"No change: {rel} already has that content.", "변경 없음", {}
        diff = "".join(difflib.unified_diff(
            before.splitlines(keepends=True), after.splitlines(keepends=True),
            fromfile=f"a/{rel}" if before_b is not None else "/dev/null", tofile=f"b/{rel}", n=3,
        ))
        added = sum(1 for ln in diff.splitlines() if ln.startswith("+") and not ln.startswith("+++"))
        removed = sum(1 for ln in diff.splitlines() if ln.startswith("-") and not ln.startswith("---"))
        prop = {
            "id": "p" + secrets.token_hex(4), "path": rel, "kind": kind,
            "new_file": before_b is None, "before_sha": sha(before_b), "after": after,
            "diff": diff[:60_000], "added": added, "removed": removed, "status": "pending",
        }
        extra = {"proposal": prop}
        if rel in self.overlay:
            extra["supersedes"] = self.overlay[rel][1]
        self.overlay[rel] = (after, prop["id"])
        stat = f"+{added} −{removed}"
        if self.auto_apply:
            try:
                apply(self.root, prop, self.backup_dir)
                del self.overlay[rel]
                return f"Saved {rel} ({stat}).", f"{rel} 저장됨 ({stat})", extra
            except (Conflict, OSError, WsError) as e:
                return (f"Proposed change to {rel} ({stat}); could not save automatically ({e}). "
                        "The user will review it."), f"{rel} 제안 ({stat})", extra
        return (f"Proposed change to {rel} ({stat}). It is shown to the user, who will apply it. "
                "Further edits to this file build on this proposal."), f"{rel} 제안 ({stat})", extra

    def run(self, name: str, args: dict):
        if name == "list_files":
            return self.list_files(str(args.get("path") or ".")) + ({},)
        if name == "read_file":
            return self.read_file(str(args.get("path", "")), args.get("start_line"), args.get("end_line")) + ({},)
        if name == "search_files":
            return self.search_files(str(args.get("query", ""))) + ({},)
        if name == "edit_file":
            return self.edit_file(str(args.get("path", "")), str(args.get("old_text", "")),
                                  str(args.get("new_text", "")))
        if name == "write_file":
            return self.write_file(str(args.get("path", "")), str(args.get("content", "")))
        raise WsError(f"모르는 도구: {name}")


# ---------------------------------------------------------------- apply / undo


def _target(root: str, rel: str) -> str:
    full, _ = Workspace(root).resolve(rel, for_write=True)
    return full


def _read(full: str) -> bytes | None:
    if not os.path.isfile(full):
        return None
    with open(full, "rb") as f:
        return f.read()


def _write(full: str, data: bytes) -> None:
    os.makedirs(os.path.dirname(full), exist_ok=True)
    tmp = full + ".qwen-tmp"
    with open(tmp, "wb") as f:
        f.write(data)
    os.replace(tmp, full)


def apply(root: str, prop: dict, backup_dir: str | None) -> None:
    """Writes a proposal. Fails if the file changed since it was proposed."""
    full = _target(root, prop["path"])
    cur = _read(full)
    if sha(cur) != prop["before_sha"]:
        raise Conflict("그 사이에 파일이 바뀌었습니다")
    if backup_dir:
        os.makedirs(backup_dir, exist_ok=True)
        with open(os.path.join(backup_dir, prop["id"]), "wb") as f:
            f.write(b"\x00ABSENT" if cur is None else cur)
    _write(full, prop["after"].encode("utf-8"))
    prop["status"] = "applied"


def undo(root: str, prop: dict, backup_dir: str) -> None:
    full = _target(root, prop["path"])
    if sha(_read(full)) != sha(prop["after"].encode("utf-8")):
        raise Conflict("적용 뒤에 파일이 또 바뀌어서 되돌릴 수 없습니다")
    with open(os.path.join(backup_dir, prop["id"]), "rb") as f:
        old = f.read()
    if old == b"\x00ABSENT":
        os.remove(full)
    else:
        _write(full, old)
    prop["status"] = "reverted"
