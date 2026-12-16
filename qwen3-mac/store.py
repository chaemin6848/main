"""Saves chats and projects as JSON under ~/Library/Application Support/Qwen3/data.

data/projects.json             [{id, name, instructions, folder, auto_apply, created, updated}]
data/chats/<id>.json           {id, title, project_id, created, updated, messages: [...]}
data/knowledge/<project>/<id>.json  {id, name, text, chars, truncated, added}

A message is {role: "user", content, attachments: [{name, text, chars, truncated}]}
or {role: "assistant", content, think, steps: [{name, args, summary, proposal?}], stats}.
"""

from __future__ import annotations

import json
import os
import re
import secrets
import shutil
import threading
import time
from pathlib import Path

ID = re.compile(r"^[a-z0-9]{6,32}$")


class Store:
    def __init__(self, root: Path):
        self.root = Path(root)
        self.chats_dir = self.root / "chats"
        self.know_dir = self.root / "knowledge"
        self.chats_dir.mkdir(parents=True, exist_ok=True)
        self.know_dir.mkdir(parents=True, exist_ok=True)
        self.lock = threading.RLock()

    # ---------------------------------------------------------------- helpers
    @staticmethod
    def new_id() -> str:
        return secrets.token_hex(6)

    @staticmethod
    def check(i) -> str:
        if not isinstance(i, str) or not ID.match(i):
            raise KeyError("잘못된 id")
        return i

    @staticmethod
    def _write(path: Path, obj) -> None:
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(obj, ensure_ascii=False), encoding="utf-8")
        os.replace(tmp, path)

    @staticmethod
    def _read(path: Path, default):
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return default

    # ---------------------------------------------------------------- projects
    def projects(self) -> list[dict]:
        with self.lock:
            return self._read(self.root / "projects.json", [])

    def project(self, pid: str | None) -> dict | None:
        if not pid:
            return None
        return next((p for p in self.projects() if p["id"] == pid), None)

    def save_project(self, data: dict) -> dict:
        with self.lock:
            items = self.projects()
            now = time.time()
            pid = data.get("id")
            cur = next((p for p in items if p["id"] == pid), None) if pid else None
            if cur is None:
                cur = {"id": self.new_id(), "created": now, "name": "새 프로젝트",
                       "instructions": "", "folder": "", "auto_apply": False}
                items.append(cur)
            for k, typ in (("name", str), ("instructions", str), ("folder", str), ("auto_apply", bool)):
                if k in data and isinstance(data[k], typ):
                    cur[k] = data[k].strip() if typ is str else data[k]
            cur["name"] = cur["name"][:80] or "새 프로젝트"
            cur["updated"] = now
            self._write(self.root / "projects.json", items)
            return cur

    def delete_project(self, pid: str) -> None:
        self.check(pid)
        with self.lock:
            self._write(self.root / "projects.json", [p for p in self.projects() if p["id"] != pid])
            for c in self.chats():
                if c.get("project_id") == pid:
                    self.delete_chat(c["id"])
            shutil.rmtree(self.know_dir / pid, ignore_errors=True)

    # ---------------------------------------------------------------- knowledge files
    def knowledge(self, pid: str, with_text: bool = False) -> list[dict]:
        d = self.know_dir / self.check(pid)
        out = []
        for f in sorted(d.glob("*.json")) if d.is_dir() else []:
            k = self._read(f, None)
            if k:
                if not with_text:
                    k = {x: k[x] for x in k if x != "text"}
                out.append(k)
        return sorted(out, key=lambda k: k.get("added", 0))

    def add_knowledge(self, pid: str, name: str, text: str, truncated: bool) -> dict:
        d = self.know_dir / self.check(pid)
        d.mkdir(parents=True, exist_ok=True)
        k = {"id": self.new_id(), "name": name[:200], "text": text, "chars": len(text),
             "truncated": truncated, "added": time.time()}
        self._write(d / f"{k['id']}.json", k)
        return {x: k[x] for x in k if x != "text"}

    def delete_knowledge(self, pid: str, kid: str) -> None:
        (self.know_dir / self.check(pid) / f"{self.check(kid)}.json").unlink(missing_ok=True)

    # ---------------------------------------------------------------- chats
    def chats(self) -> list[dict]:
        """Summaries, newest first."""
        out = []
        for f in self.chats_dir.glob("*.json"):
            c = self._read(f, None)
            if c:
                out.append({"id": c["id"], "title": c.get("title", ""), "project_id": c.get("project_id"),
                            "updated": c.get("updated", 0), "count": len(c.get("messages", []))})
        return sorted(out, key=lambda c: c["updated"], reverse=True)

    def chat(self, cid: str) -> dict:
        c = self._read(self.chats_dir / f"{self.check(cid)}.json", None)
        if c is None:
            raise KeyError("채팅이 없습니다")
        return c

    def new_chat(self, project_id: str | None, title: str) -> dict:
        now = time.time()
        c = {"id": self.new_id(), "title": title[:80] or "새 채팅",
             "project_id": project_id if self.project(project_id) else None,
             "created": now, "updated": now, "messages": []}
        self.save_chat(c)
        return c

    def save_chat(self, c: dict, touch: bool = True) -> None:
        if touch:
            c["updated"] = time.time()
        with self.lock:
            self._write(self.chats_dir / f"{self.check(c['id'])}.json", c)

    def delete_chat(self, cid: str) -> None:
        (self.chats_dir / f"{self.check(cid)}.json").unlink(missing_ok=True)

    def rename_chat(self, cid: str, title: str) -> None:
        with self.lock:
            c = self.chat(cid)
            c["title"] = (title or "").strip()[:80] or c["title"]
            self.save_chat(c, touch=False)

    def move_chat(self, cid: str, pid: str | None) -> None:
        with self.lock:
            c = self.chat(cid)
            c["project_id"] = pid if self.project(pid) else None
            self.save_chat(c, touch=False)
