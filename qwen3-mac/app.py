#!/usr/bin/env python3
"""Qwen3 Mac app: a native window (pywebview/WebKit) over a local MLX engine.

Run directly (python app.py) or through Qwen3.app made by build_app.sh.
Everything stays on this Mac: the UI talks to 127.0.0.1 on a random port,
and every API call needs a per-launch token.
"""

from __future__ import annotations

import gc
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
import qwen  # noqa: E402
import web  # noqa: E402

SUPPORT = Path(os.environ.get("QWEN_APP_HOME", "~/Library/Application Support/Qwen3")).expanduser()
SETTINGS_FILE = SUPPORT / "settings.json"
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


# ---------------------------------------------------------------- worker


class Worker:
    """Owns the model. All MLX work runs on this one thread."""

    def __init__(self, settings: dict):
        self.settings = settings
        self.state = "loading"
        self.message = "준비 중"
        self.engine = None
        self.repo = ""
        self.profile = ""
        self.busy = threading.Lock()
        self.cancel = threading.Event()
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
        gc.collect()
        prof, repo = config_for(self.settings)
        self.repo, self.profile = repo, f"{prof.name} · {prof.bits}bit"
        try:
            eng = qwen.Engine(repo, prof, self.settings["variant"], log=self._log,
                              web_enabled=self.settings["web"])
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

    def reset(self) -> None:
        def job():
            if self.engine:
                self.engine.web_enabled = self.settings["web"]
                self.engine.reset()
        self.submit(job)

    def chat(self, text: str, out: queue.Queue) -> None:
        def job():
            try:
                s = self.settings
                if not self.engine:
                    out.put({"type": "error", "text": "모델이 아직 준비되지 않았습니다."})
                    return
                gen = self.engine.stream(text, s["system"] or None, s["think"])
                for kind, val in gen:
                    if self.cancel.is_set():
                        gen.close()
                        out.put({"type": "stopped"})
                        break
                    if kind == "done":
                        r = val
                        out.put({
                            "type": "done",
                            "tokens": r.generation_tokens if r else 0,
                            "tps": round(r.generation_tps, 1) if r else 0,
                            "prompt_tps": round(r.prompt_tps) if r else 0,
                            "peak_gb": round(r.peak_memory, 2) if r else 0,
                            "used": self.engine.used(),
                            "context": self.engine.prof.context,
                            "finish": r.finish_reason if r else None,
                        })
                    elif kind == "tool":
                        out.put({"type": "tool", **val})
                    else:
                        out.put({"type": kind, "text": val})
            finally:
                out.put(None)
                self.busy.release()
        self.submit(job)


# ---------------------------------------------------------------- http


def make_handler(worker: Worker, token: str, port_ref: list):
    page = (HERE / "ui" / "index.html").read_text(encoding="utf-8")

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *a):  # quiet
            pass

        def _host_ok(self) -> bool:
            # blocks DNS rebinding: only our own loopback origin
            return self.headers.get("Host") in (f"127.0.0.1:{port_ref[0]}", f"localhost:{port_ref[0]}")

        def _auth_ok(self) -> bool:
            return self._host_ok() and secrets.compare_digest(
                self.headers.get("X-Token", ""), token
            )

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
            if n > 1_000_000:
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
                html = page.replace("__TOKEN__", token).encode()
                return self._send(200, html, "text/html; charset=utf-8")
            if self.path == "/api/status":
                if not self._auth_ok():
                    return self._send(403, b"forbidden", "text/plain")
                return self._json({
                    "state": worker.state, "message": worker.message,
                    "repo": worker.repo, "profile": worker.profile,
                    "chip": qwen.chip_name(), "ram": qwen.ram_gb(),
                    "low_power": qwen.low_power_mode(),
                    "online": web.online(),
                    "web_active": bool(worker.engine and worker.engine.web_active),
                    "settings": worker.settings,
                })
            self._send(404, b"not found", "text/plain")

        def do_POST(self):
            if not self._auth_ok():
                return self._send(403, b"forbidden", "text/plain")
            body = self._body()
            if self.path == "/api/chat":
                return self._chat(str(body.get("text", "")).strip())
            if self.path == "/api/stop":
                worker.cancel.set()
                return self._json({"ok": True})
            if self.path == "/api/reset":
                worker.reset()
                return self._json({"ok": True})
            if self.path == "/api/settings":
                return self._settings(body)
            self._send(404, b"not found", "text/plain")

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
            system_changed = any(s[k] != worker.settings[k] for k in ("system", "web"))
            worker.settings = s
            save_settings(s)
            if heavy:
                worker.reload()
            elif system_changed:
                worker.reset()
            self._json({"ok": True, "reloading": heavy, "reset": heavy or system_changed})

        def _chat(self, text: str) -> None:
            if not text:
                return self._json({"error": "empty"}, 400)
            if worker.state != "ready":
                return self._json({"error": worker.message}, 409)
            if not worker.busy.acquire(blocking=False):
                return self._json({"error": "이미 답하는 중입니다."}, 409)
            worker.cancel.clear()
            out: queue.Queue = queue.Queue()
            worker.chat(text, out)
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


def start_server(worker: Worker):
    token = secrets.token_urlsafe(24)
    port_ref = [0]
    srv = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(worker, token, port_ref))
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
    worker = Worker(load_settings())
    srv, url = start_server(worker)
    print(f"Qwen3 앱: {url}", flush=True)

    if os.environ.get("QWEN_NO_WINDOW") != "1":
        try:
            import webview
        except ImportError:
            webview = None
        if webview is not None:
            set_app_name("Qwen3")
            webview.create_window(
                "Qwen3", url, width=920, height=760, min_size=(520, 480),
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
