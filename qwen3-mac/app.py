#!/usr/bin/env python3
"""Qwen3 Mac app: a native window (pywebview/WebKit) over a local MLX engine.

Chats and projects are saved under ~/Library/Application Support/Qwen3/data.
Everything runs on this Mac: the UI talks to 127.0.0.1 on a random port and
every API call needs a per-launch token. Run directly (python app.py) or
through Qwen3.app made by build_app.sh.
"""

from __future__ import annotations

import base64
import gc
import hashlib
import json
import os
import queue
import secrets
import sys
import threading
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from types import SimpleNamespace

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import extract  # noqa: E402
import qwen  # noqa: E402
import tools  # noqa: E402
import web  # noqa: E402
import workspace  # noqa: E402
from store import Store  # noqa: E402

SUPPORT = Path(os.environ.get("QWEN_APP_HOME", "~/Library/Application Support/Qwen3")).expanduser()
SETTINGS_FILE = SUPPORT / "settings.json"
BACKUPS = SUPPORT / "backups"
MAX_BODY = 40_000_000  # uploads arrive base64 in JSON
DEFAULTS = {
    "variant": "hybrid",
    "quality": "auto",
    "think": False,
    "show_thinking": True,
    "system": "",
    "model": "",
    "web": True,  # browse the web when the Mac is online
}


def load_settings() -> dict:
    s = dict(DEFAULTS)
    try:
        saved = json.loads(SETTINGS_FILE.read_text())
        s.update({k: v for k, v in saved.items() if k in DEFAULTS and isinstance(v, type(DEFAULTS[k]))})
    except (OSError, ValueError, AttributeError):
        pass
    return s


def save_settings(s: dict) -> None:
    SUPPORT.mkdir(parents=True, exist_ok=True)
    SETTINGS_FILE.write_text(json.dumps(s, ensure_ascii=False, indent=2))


def config_for(s: dict):
    ns = SimpleNamespace(
        ram=None, quality=None if s["quality"] == "auto" else s["quality"],
        context=None, max_tokens=None, kv_bits=None,
        model=s["model"] or None, variant=s["variant"],
    )
    return qwen.build_config(ns)


# ---------------------------------------------------------------- chat helpers


def make_title(text: str, attachments: list) -> str:
    line = next((ln.strip() for ln in text.splitlines() if ln.strip()), "")
    if not line and attachments:
        line = attachments[0]["name"]
    return (line[:40] + "…") if len(line) > 40 else (line or "새 채팅")


def user_content(m: dict) -> str:
    """What the model reads for a user message: attachments first, then the text."""
    parts = [f"[첨부 파일: {a['name']}]\n{a['text']}\n[첨부 끝]" for a in m.get("attachments") or []]
    if m.get("content"):
        parts.append(m["content"])
    return "\n\n".join(parts)


def model_history(chat: dict) -> list:
    out = []
    for m in chat["messages"]:
        if m["role"] == "user":
            out.append({"role": "user", "content": user_content(m)})
        else:
            out.append({"role": "assistant", "content": m.get("content") or "(도구만 사용함)"})
    return out


def proposals(chat: dict):
    for m in chat["messages"]:
        for st in m.get("steps") or []:
            if st.get("proposal"):
                yield st["proposal"]


def public_chat(chat: dict) -> dict:
    """Chat for the UI: without attachment texts and full file contents."""
    c = json.loads(json.dumps(chat))
    for m in c["messages"]:
        for a in m.get("attachments") or []:
            a.pop("text", None)
        for st in m.get("steps") or []:
            if st.get("proposal"):
                st["proposal"].pop("after", None)
    return c


# ---------------------------------------------------------------- worker


class Worker:
    """Owns the model. All MLX work runs on this one thread."""

    def __init__(self, settings: dict, store: Store):
        self.settings = settings
        self.store = store
        self.state = "loading"
        self.message = "준비 중"
        self.engine = None
        self.repo = ""
        self.profile = ""
        self.busy = threading.Lock()
        self.cancel = threading.Event()
        self.cache_key = None  # which chat (and how far) the KV cache holds
        self.live: dict[str, dict] = {}  # chats being answered right now
        self.jobs: queue.Queue = queue.Queue()
        threading.Thread(target=self._run, daemon=True, name="mlx").start()
        self.submit(self._load)

    def submit(self, fn) -> None:
        self.jobs.put(fn)

    def _run(self) -> None:
        while True:
            fn = self.jobs.get()
            try:
                fn()
            except Exception as e:  # keep the worker alive
                traceback.print_exc()
                self.state, self.message = "error", f"{type(e).__name__}: {e}"

    def _log(self, s: str) -> None:
        self.message = s
        print(s, flush=True)

    def _load(self) -> None:
        self.state = "loading"
        self.engine = None
        self.cache_key = None
        gc.collect()
        prof, repo = config_for(self.settings)
        self.repo, self.profile = repo, f"{prof.name} · {prof.bits}bit"
        try:
            eng = qwen.Engine(repo, prof, self.settings["variant"], log=self._log)
            self._log("준비 중 (Metal 커널 컴파일)")
            eng.warmup()
        except Exception as e:
            traceback.print_exc()
            self.state = "error"
            self.message = f"모델을 불러오지 못했습니다: {e}"
            return
        self.engine = eng
        self.state, self.message = "ready", "준비 완료"

    def reload(self) -> None:
        self.state, self.message = "loading", "모델 바꾸는 중"
        self.submit(self._load)

    # -- building one request
    def _system(self, project: dict | None) -> tuple[str, bool]:
        eng = self.engine
        parts = []
        if self.settings["system"]:
            parts.append(self.settings["system"])
        trimmed = False
        if project:
            head = f'프로젝트: {project["name"]}'
            if project.get("instructions"):
                head += f'\n프로젝트 지침:\n{project["instructions"]}'
            parts.append(head)
            budget = eng.prof.context // 4  # tokens for reference files
            for k in self.store.knowledge(project["id"], with_text=True):
                block = f'[참고 자료: {k["name"]}]\n{k["text"]}\n[참고 자료 끝]'
                n = eng.count(block)
                if n > budget:
                    ids = eng.tok.encode(block, add_special_tokens=False)[: max(0, budget - 20)]
                    if len(ids) > 50:
                        parts.append(eng.tok.decode(ids) + "\n…(이하 생략)\n[참고 자료 끝]")
                    trimmed = True
                    break
                parts.append(block)
                budget -= n
        return "\n\n".join(parts), trimmed

    def _toolset(self, project: dict | None, chat: dict) -> tuple[tools.Toolset, str | None]:
        ws, note = None, None
        folder = (project or {}).get("folder")
        if folder:
            try:
                ws = workspace.Workspace(folder, auto_apply=bool(project.get("auto_apply")),
                                         pending=list(proposals(chat)), backup_dir=str(BACKUPS))
            except workspace.WsError as e:
                note = f"연결된 폴더를 쓸 수 없습니다: {e}"
        web_on = self.settings["web"] and web.online()
        return tools.Toolset(web_on=web_on, ws=ws), note

    def _fit_attachments(self, text: str, atts: list) -> list:
        """Cuts attachment texts so the message fits the context window."""
        eng = self.engine
        budget = eng.prof.context - min(eng.prof.max_tokens, 1024) - 1500 - eng.count(text)
        sizes = [eng.count(a["text"]) for a in atts]
        if sum(sizes) <= budget:
            return atts
        each = max(200, budget // max(1, len(atts)))
        out = []
        for a, n in zip(atts, sizes):
            if n > each:
                ids = eng.tok.encode(a["text"], add_special_tokens=False)[:each]
                a = {**a, "text": eng.tok.decode(ids) + "\n…(길어서 여기까지만)", "truncated": True}
            out.append(a)
        return out

    def chat(self, req: dict, out: queue.Queue) -> None:
        def job():
            chat = None
            try:
                if not self.engine:
                    out.put({"type": "error", "text": "모델이 아직 준비되지 않았습니다."})
                    return
                text = str(req.get("text") or "").strip()
                atts = [{"name": str(a.get("name", "파일"))[:200], "text": str(a.get("text", "")),
                         "chars": len(str(a.get("text", ""))), "truncated": bool(a.get("truncated"))}
                        for a in (req.get("attachments") or []) if isinstance(a, dict) and a.get("text")]
                if req.get("chat_id"):
                    chat = self.store.chat(req["chat_id"])
                else:
                    chat = self.store.new_chat(req.get("project_id"), make_title(text, atts))
                    out.put({"type": "chat", "id": chat["id"], "title": chat["title"],
                             "project_id": chat["project_id"]})
                self.live[chat["id"]] = chat
                project = self.store.project(chat.get("project_id"))
                system, trimmed = self._system(project)
                toolset, note = self._toolset(project, chat)
                if note:
                    out.put({"type": "notice", "text": note})
                if trimmed:
                    out.put({"type": "notice", "text": "프로젝트 참고 자료가 길어서 앞부분만 씁니다"})
                atts = self._fit_attachments(text, atts)
                if any(a.get("truncated") for a in atts):
                    out.put({"type": "notice", "text": "첨부 파일이 길어서 앞부분만 읽습니다"})

                sig = hashlib.sha1(json.dumps([system, toolset.names]).encode()).hexdigest()
                key = (chat["id"], len(chat["messages"]), sig)
                if self.cache_key != key:
                    self.engine.reset()  # other chat, edited chat, or new instructions/tools
                history = model_history(chat)
                umsg = {"role": "user", "content": text, "attachments": atts}
                # The reply joins the chat right away and fills in as it streams, so its
                # proposals can be applied (and the chat reopened) while it is written.
                amsg = {"role": "assistant", "content": "", "think": "", "steps": [], "stats": None}
                with self.store.lock:
                    chat["messages"] += [umsg, amsg]
                    self.store.save_chat(chat)

                s = self.settings
                gen = self.engine.stream(user_content(umsg), system or None, s["think"], history, toolset)
                try:
                    for kind, val in gen:
                        if self.cancel.is_set():
                            gen.close()
                            out.put({"type": "stopped"})
                            amsg["stats"] = {"stopped": True}
                            break
                        if kind == "answer":
                            amsg["content"] += val
                        elif kind == "think":
                            amsg["think"] += val
                        elif kind == "tool":
                            self._tool_event(chat, amsg, val, out)
                            continue
                        elif kind == "done":
                            r = val
                            amsg["stats"] = {
                                "tokens": r.generation_tokens if r else 0,
                                "tps": round(r.generation_tps, 1) if r else 0,
                                "peak_gb": round(r.peak_memory, 2) if r else 0,
                                "used": self.engine.used(), "context": self.engine.prof.context,
                                "finish": r.finish_reason if r else None,
                            }
                            out.put({"type": "done", **amsg["stats"]})
                            continue
                        out.put({"type": kind, "text": val})
                finally:
                    with self.store.lock:
                        self.store.save_chat(chat)
                    self.cache_key = (chat["id"], len(chat["messages"]), sig)
            except Exception as e:
                traceback.print_exc()
                self.cache_key = None
                out.put({"type": "error", "text": f"{type(e).__name__}: {e}"})
            finally:
                if chat:
                    self.live.pop(chat["id"], None)
                out.put(None)
                self.busy.release()
        self.submit(job)

    def _tool_event(self, chat: dict, amsg: dict, ev: dict, out: queue.Queue) -> None:
        if ev["state"] == "start":
            amsg["steps"].append({"name": ev["name"], "args": ev["args"], "summary": None})
            out.put({"type": "tool", "name": ev["name"], "args": _short_args(ev["args"]), "state": "start"})
            return
        step = amsg["steps"][-1] if amsg["steps"] else {"name": ev["name"], "args": ev["args"]}
        step["summary"] = ev.get("summary")
        step["error"] = bool(ev.get("error"))
        msg = {"type": "tool", "name": ev["name"], "args": _short_args(ev["args"]), "state": "done",
               "summary": ev.get("summary"), "error": step["error"]}
        if ev.get("proposal"):
            with self.store.lock:
                step["proposal"] = ev["proposal"]
                old = ev.get("supersedes")
                for p in proposals(chat):
                    if p["id"] == old and p["status"] == "pending":
                        p["status"] = "superseded"
                        out.put({"type": "proposal_update", "id": old, "status": "superseded"})
            pub = dict(ev["proposal"])
            pub.pop("after", None)
            msg["proposal"] = pub
        out.put(msg)


def _short_args(args: dict) -> dict:
    """Arguments for the screen: no big file contents."""
    return {k: (v if not isinstance(v, str) or len(v) < 300 else v[:300] + "…") for k, v in args.items()
            if k not in ("content", "old_text", "new_text")}


# ---------------------------------------------------------------- http


def make_handler(worker: Worker, store: Store, token: str, port_ref: list):
    page = (HERE / "ui" / "index.html").read_text(encoding="utf-8")

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *a):  # quiet
            pass

        def _host_ok(self) -> bool:
            # blocks DNS rebinding: only our own loopback origin
            return self.headers.get("Host") in (f"127.0.0.1:{port_ref[0]}", f"localhost:{port_ref[0]}")

        def _auth_ok(self) -> bool:
            return self._host_ok() and secrets.compare_digest(self.headers.get("X-Token", ""), token)

        def _send(self, code: int, body: bytes, ctype: str) -> None:
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def _json(self, obj, code: int = 200) -> None:
            self._send(code, json.dumps(obj, ensure_ascii=False).encode(), "application/json")

        def _body(self) -> dict:
            n = int(self.headers.get("Content-Length") or 0)
            if n > MAX_BODY:
                return {}
            try:
                data = json.loads(self.rfile.read(n) or b"{}")
            except ValueError:
                return {}
            return data if isinstance(data, dict) else {}

        def do_GET(self):
            if not self._host_ok():
                return self._send(403, b"forbidden", "text/plain")
            if self.path.split("?")[0] == "/":
                return self._send(200, page.replace("__TOKEN__", token).encode(), "text/html; charset=utf-8")
            if not self._auth_ok():
                return self._send(403, b"forbidden", "text/plain")
            if self.path == "/api/status":
                return self._json({
                    "state": worker.state, "message": worker.message,
                    "repo": worker.repo, "profile": worker.profile,
                    "chip": qwen.chip_name(), "ram": qwen.ram_gb(),
                    "low_power": qwen.low_power_mode(), "online": web.online(),
                    "settings": worker.settings,
                })
            if self.path == "/api/state":
                return self._json({"projects": store.projects(), "chats": store.chats()})
            self._send(404, b"not found", "text/plain")

        def do_POST(self):
            if not self._auth_ok():
                return self._send(403, b"forbidden", "text/plain")
            b = self._body()
            routes = {
                "/api/send": self._chat,
                "/api/stop": lambda b: (worker.cancel.set(), self._json({"ok": True})),
                "/api/settings": self._settings,
                "/api/upload": self._upload,
                "/api/chat/get": self._get_chat,
                "/api/chat/rename": lambda b: (store.rename_chat(b.get("id"), str(b.get("title", ""))), self._json({"ok": True})),
                "/api/chat/move": lambda b: (store.move_chat(b.get("id"), b.get("project_id")), self._json({"ok": True})),
                "/api/chat/delete": self._delete_chat,
                "/api/project/save": self._save_project,
                "/api/project/delete": lambda b: (store.delete_project(b.get("id")), self._json({"ok": True})),
                "/api/project/files": lambda b: self._json(store.knowledge(b.get("id"))),
                "/api/project/file/add": self._add_knowledge,
                "/api/project/file/delete": lambda b: (store.delete_knowledge(b.get("id"), b.get("file_id")), self._json({"ok": True})),
                "/api/pick_folder": self._pick_folder,
                "/api/proposal": self._proposal,
            }
            fn = routes.get(self.path)
            if not fn:
                return self._send(404, b"not found", "text/plain")
            try:
                fn(b)
            except KeyError as e:
                self._json({"error": str(e).strip("'\"")}, 404)
            except Exception as e:
                traceback.print_exc()
                self._json({"error": f"{type(e).__name__}: {e}"}, 500)

        # -- settings
        def _settings(self, body: dict) -> None:
            s = dict(worker.settings)
            for k, default in DEFAULTS.items():
                if k in body and isinstance(body[k], type(default)):
                    s[k] = body[k]
            if s["variant"] not in qwen.VARIANTS:
                s["variant"] = "hybrid"
            if s["quality"] not in ("auto", *qwen.QUALITY_BITS):
                s["quality"] = "auto"
            if s["variant"] != "hybrid":
                s["think"] = s["variant"] == "thinking"
            heavy = any(s[k] != worker.settings[k] for k in ("variant", "quality", "model"))
            worker.settings = s
            save_settings(s)
            if heavy:
                worker.reload()
            self._json({"ok": True, "reloading": heavy})

        # -- files
        def _decode_upload(self, body: dict) -> tuple[str, bytes]:
            name = os.path.basename(str(body.get("name") or "파일"))[:200]
            try:
                data = base64.b64decode(str(body.get("data") or ""), validate=False)
            except ValueError:
                raise ValueError("파일을 받지 못했어요") from None
            return name, data

        def _upload(self, body: dict) -> None:
            name, data = self._decode_upload(body)
            try:
                text, cut = extract.extract(name, data)
            except ValueError as e:
                return self._json({"name": name, "error": str(e)})
            self._json({"name": name, "text": text, "chars": len(text), "truncated": cut})

        def _add_knowledge(self, body: dict) -> None:
            store.check(body.get("id"))
            name, data = self._decode_upload(body)
            try:
                text, cut = extract.extract(name, data)
            except ValueError as e:
                return self._json({"name": name, "error": str(e)})
            self._json(store.add_knowledge(body["id"], name, text, cut))

        # -- chats / projects
        def _get_chat(self, body: dict) -> None:
            with store.lock:  # a live chat is being written by the worker
                c = public_chat(worker.live.get(body.get("id")) or store.chat(body.get("id")))
            self._json(c)

        def _delete_chat(self, body: dict) -> None:
            if body.get("id") in worker.live:
                return self._json({"error": "답하는 중인 채팅은 지울 수 없습니다"}, 409)
            store.delete_chat(body.get("id"))
            self._json({"ok": True})

        def _save_project(self, body: dict) -> None:
            folder = str(body.get("folder") or "").strip()
            if folder:
                real = os.path.realpath(os.path.expanduser(folder))
                if not os.path.isdir(real):
                    return self._json({"error": f"폴더가 없습니다: {folder}"}, 400)
                if real in ("/", os.path.realpath(os.path.expanduser("~"))):
                    return self._json({"error": "홈 폴더나 디스크 전체는 연결할 수 없어요. 작업 폴더를 고르세요"}, 400)
                body["folder"] = real
            self._json(store.save_project(body))

        def _pick_folder(self, body: dict) -> None:
            try:
                import webview
            except ImportError:
                return self._json({"error": "폴더 선택 창을 열 수 없어요. 경로를 직접 입력하세요"})
            if not webview.windows:
                return self._json({"error": "폴더 선택 창을 열 수 없어요. 경로를 직접 입력하세요"})
            kind = webview.FileDialog.FOLDER if hasattr(webview, "FileDialog") else webview.FOLDER_DIALOG
            res = webview.windows[0].create_file_dialog(kind)
            path = (res[0] if isinstance(res, (list, tuple)) and res else res) or ""
            self._json({"path": path})

        # -- proposals
        def _proposal(self, body: dict) -> None:
            cid, pid, action = body.get("chat_id"), body.get("id"), body.get("action")
            with store.lock:
                chat = worker.live.get(cid) or store.chat(cid)
                prop = next((p for p in proposals(chat) if p["id"] == pid), None)
                if not prop:
                    return self._json({"error": "제안을 찾지 못했어요"}, 404)
                project = store.project(chat.get("project_id"))
                folder = (project or {}).get("folder")
                if action == "reject" and prop["status"] == "pending":
                    prop["status"] = "rejected"
                elif not folder:
                    return self._json({"error": "이 채팅의 프로젝트에 연결된 폴더가 없어요"}, 400)
                elif action == "apply" and prop["status"] in ("pending", "reverted"):
                    try:
                        workspace.apply(folder, prop, str(BACKUPS))
                    except (workspace.Conflict, workspace.WsError, OSError) as e:
                        return self._json({"error": str(e), "status": prop["status"]}, 409)
                elif action == "undo" and prop["status"] == "applied":
                    try:
                        workspace.undo(folder, prop, str(BACKUPS))
                    except (workspace.Conflict, workspace.WsError, OSError) as e:
                        return self._json({"error": str(e), "status": prop["status"]}, 409)
                else:
                    return self._json({"error": "지금은 할 수 없는 동작이에요", "status": prop["status"]}, 409)
                store.save_chat(chat, touch=False)
            self._json({"ok": True, "status": prop["status"]})

        # -- generation
        def _chat(self, body: dict) -> None:
            if not str(body.get("text") or "").strip() and not body.get("attachments"):
                return self._json({"error": "empty"}, 400)
            if worker.state != "ready":
                return self._json({"error": worker.message}, 409)
            if not worker.busy.acquire(blocking=False):
                return self._json({"error": "이미 답하는 중입니다."}, 409)
            worker.cancel.clear()
            out: queue.Queue = queue.Queue()
            worker.chat(body, out)
            self.send_response(200)
            self.send_header("Content-Type", "application/x-ndjson")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            while True:
                ev = out.get()
                if ev is None:
                    break
                try:
                    self.wfile.write((json.dumps(ev, ensure_ascii=False) + "\n").encode())
                    self.wfile.flush()
                except OSError:  # window closed or request aborted
                    worker.cancel.set()
            self.close_connection = True

    return Handler


def start_server(worker: Worker, store: Store):
    token = secrets.token_urlsafe(24)
    port_ref = [0]
    srv = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(worker, store, token, port_ref))
    srv.daemon_threads = True
    port_ref[0] = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True, name="http").start()
    return srv, f"http://127.0.0.1:{port_ref[0]}/"


# ---------------------------------------------------------------- main


def set_app_name(name: str) -> None:
    """The menu bar shows the bundle name; the launcher is Python, so rename it."""
    try:
        from Foundation import NSBundle

        b = NSBundle.mainBundle()
        info = b.localizedInfoDictionary() or b.infoDictionary()
        if info is not None:
            info["CFBundleName"] = name
    except Exception:
        pass


def main() -> None:
    if os.environ.get("QWEN_SKIP_PLATFORM_CHECK") != "1":
        qwen.check_platform()
    store = Store(SUPPORT / "data")
    worker = Worker(load_settings(), store)
    srv, url = start_server(worker, store)
    print(f"Qwen3 앱: {url}", flush=True)

    if os.environ.get("QWEN_NO_WINDOW") != "1":
        try:
            import webview
        except ImportError:
            webview = None
        if webview is not None:
            set_app_name("Qwen3")
            webview.create_window(
                "Qwen3", url, width=1100, height=780, min_size=(560, 480),
                background_color="#1c1c1e", text_select=True,
            )
            icon = HERE / "Qwen3.icns"
            SUPPORT.mkdir(parents=True, exist_ok=True)
            webview.start(icon=str(icon) if icon.exists() else None, private_mode=False,
                          storage_path=str(SUPPORT / "webview"))
            os._exit(0)  # window closed: stop the model thread too
        import webbrowser

        webbrowser.open(url)
    try:
        threading.Event().wait()
    except KeyboardInterrupt:
        srv.shutdown()


if __name__ == "__main__":
    main()
