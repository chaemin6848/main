#!/usr/bin/env python3
"""Qwen3 4B runner tuned for MacBook Air M2 (Apple Silicon, MLX).

Usage:
  python qwen.py                 # chat (picks the best profile for this Mac)
  python qwen.py ask "질문"       # one answer and exit (also reads stdin)
  python qwen.py bench           # speed test
  python qwen.py serve           # OpenAI-compatible server on 127.0.0.1:8080
  python qwen.py info            # show the detected Mac and chosen settings
"""

from __future__ import annotations

import argparse
import os
import platform
import subprocess
import sys
import time
from dataclasses import dataclass, replace

# ---------------------------------------------------------------- hardware


def _sysctl(name: str) -> str:
    try:
        return subprocess.run(
            ["sysctl", "-n", name], capture_output=True, text=True, timeout=5
        ).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        return ""


def ram_gb() -> int:
    raw = _sysctl("hw.memsize")
    return round(int(raw) / 2**30) if raw.isdigit() else 8


def chip_name() -> str:
    return _sysctl("machdep.cpu.brand_string") or platform.processor() or "unknown"


def low_power_mode() -> bool:
    try:
        out = subprocess.run(
            ["pmset", "-g"], capture_output=True, text=True, timeout=5
        ).stdout
    except (OSError, subprocess.SubprocessError):
        return False
    for line in out.splitlines():
        parts = line.split()
        if len(parts) >= 2 and parts[0] in ("lowpowermode", "powermode") and parts[1] == "1":
            return True
    return False


def check_platform() -> None:
    if sys.platform != "darwin":
        sys.exit("이 프로그램은 Apple Silicon Mac(MLX) 전용입니다.")
    if platform.machine() != "arm64" or _sysctl("sysctl.proc_translated") == "1":
        sys.exit(
            "Python이 Rosetta(x86_64)로 돌고 있습니다. arm64 Python으로 실행하세요.\n"
            "  확인: python3 -c 'import platform; print(platform.machine())'  → arm64 여야 함"
        )


# ---------------------------------------------------------------- profiles

VARIANTS = {
    # hybrid: /think, /nothink 로 생각 모드를 켜고 끌 수 있는 원래 Qwen3-4B
    "hybrid": "Qwen3-4B",
    # 2507 업데이트판: 생각 없이 바로 답하는 모델 / 항상 생각하는 모델
    "instruct": "Qwen3-4B-Instruct-2507",
    "thinking": "Qwen3-4B-Thinking-2507",
}
QUALITY_BITS = {"fast": 4, "balanced": 6, "best": 8}


@dataclass
class Profile:
    name: str
    bits: int
    prefill_step: int  # prompt is processed in chunks this big; smaller = lower peak memory
    kv_bits: int | None  # quantize the KV cache (saves memory on long chats)
    context: int  # tokens kept before the chat is reset
    max_tokens: int  # longest single answer
    cache_limit_gb: float  # MLX buffer cache kept around between steps


def pick_profile(ram: int) -> Profile:
    if ram <= 8:
        # 8GB: 4bit 모델(≈2.3GB) + 8bit KV 캐시. macOS와 브라우저에 여유를 남긴다.
        return Profile("8GB", 4, 512, 8, 8192, 4096, 0.5)
    if ram <= 16:
        # 16GB: 6bit(≈3.3GB)가 속도와 품질의 균형점. M2 메모리 대역폭(100GB/s)에서 4bit보다 약간 느림.
        return Profile("16GB", 6, 1024, None, 32768, 8192, 2.0)
    return Profile("24GB+", 8, 2048, None, 32768, 8192, 4.0)


def model_repo(variant: str, bits: int) -> str:
    return f"mlx-community/{VARIANTS[variant]}-{bits}bit"


# Qwen 권장 샘플링 값 (모델 카드 기준)
SAMPLING_THINK = dict(temp=0.6, top_p=0.95, top_k=20, min_p=0.0)
SAMPLING_FAST = dict(temp=0.7, top_p=0.8, top_k=20, min_p=0.0)


def build_config(args) -> tuple[Profile, str]:
    prof = pick_profile(args.ram or ram_gb())
    if args.quality:
        prof = replace(prof, bits=QUALITY_BITS[args.quality])
    if args.context:
        prof = replace(prof, context=args.context)
    if args.max_tokens:
        prof = replace(prof, max_tokens=args.max_tokens)
    if args.kv_bits is not None:
        prof = replace(prof, kv_bits=args.kv_bits or None)
    repo = args.model or model_repo(args.variant, prof.bits)
    return prof, repo


# ---------------------------------------------------------------- terminal

DIM, BOLD, CYAN, YELLOW, RESET = "\033[2m", "\033[1m", "\033[36m", "\033[33m", "\033[0m"
if not sys.stdout.isatty() or os.environ.get("NO_COLOR"):
    DIM = BOLD = CYAN = YELLOW = RESET = ""


class ThinkSplitter:
    """Splits streamed text into ("think", s), ("answer", s) and ("call", s) pieces.

    <think>…</think> is reasoning; <tool_call>…</tool_call> is a tool request,
    collected whole in .calls and never shown as part of the answer.
    """

    OPEN = {"<think>": "think", "<tool_call>": "call"}
    CLOSE = {"think": "</think>", "call": "</tool_call>"}

    def __init__(self, starts_inside: bool):
        self.state = "think" if starts_inside else "answer"
        self.buf = ""
        self.strip_next = False
        self.calls: list[str] = []

    def feed(self, text: str) -> list[tuple[str, str]]:
        out = []
        self.buf += text
        while self.buf:
            if self.strip_next:
                self.buf = self.buf.lstrip("\n")
                if not self.buf:
                    break
                self.strip_next = False
            if self.state == "answer":
                tags = list(self.OPEN)
            else:
                tags = [self.CLOSE[self.state]]
            hits = [(self.buf.find(t), t) for t in tags if t in self.buf]
            if not hits:
                # hold back a possible partial tag at the end
                keep = 0
                for t in tags:
                    for k in range(1, len(t)):
                        if self.buf.endswith(t[:k]):
                            keep = max(keep, k)
                cut = len(self.buf) - keep
                self._add(out, self.buf[:cut])
                self.buf = self.buf[cut:]
                break
            i, tag = min(hits)
            self._add(out, self.buf[:i])
            self.buf = self.buf[i + len(tag):]
            if self.state == "answer":
                self.state = self.OPEN[tag]
                if self.state == "call":
                    self.calls.append("")
            else:
                self.state = "answer"
            self.strip_next = True
        return out

    def _add(self, out: list, s: str) -> None:
        if not s:
            return
        if self.state == "call":
            self.calls[-1] += s
        else:
            out.append((self.state, s))

    def close(self) -> list[tuple[str, str]]:
        out = []
        self._add(out, self.buf)
        self.buf = ""
        return out


TOOL_LABELS = {"web_search": "검색", "open_url": "읽기", "list_files": "폴더",
               "read_file": "파일", "search_files": "찾기", "edit_file": "수정", "write_file": "쓰기"}


class ThinkPrinter:
    """Prints a stream to the terminal, with thinking dimmed (or hidden)."""

    def __init__(self, show_thinking: bool):
        self.show = show_thinking
        self.mode = "answer"
        self.answer = []

    def write(self, kind: str, s: str) -> None:
        if kind != self.mode:
            if self.show:
                sys.stdout.write(DIM + "(생각 중) " if kind == "think" else RESET + "\n")
            self.mode = kind
        if kind == "answer":
            self.answer.append(s)
            sys.stdout.write(s)
        elif self.show:
            sys.stdout.write(s)
        sys.stdout.flush()

    def tool(self, ev: dict) -> None:
        if self.mode != "answer":
            sys.stdout.write(RESET + "\n")
            self.mode = "answer"
        what = ev["args"].get("query") or ev["args"].get("url") or ev["args"].get("path") or ""
        label = TOOL_LABELS.get(ev["name"], ev["name"])
        if ev["state"] == "start":
            sys.stdout.write(f"{CYAN}[{label}] {what}{RESET} ")
        else:
            sys.stdout.write(f"{DIM}→ {ev.get('summary', '')}{RESET}\n")
        sys.stdout.flush()

    def close(self) -> str:
        sys.stdout.write(RESET)
        return "".join(self.answer)


# ---------------------------------------------------------------- engine


class Engine:
    def __init__(self, repo: str, prof: Profile, variant: str, log=None):
        import mlx.core as mx
        from mlx_lm import load

        log = log or (lambda s: print(f"{DIM}{s}{RESET}"))
        self.mx = mx
        self.prof = prof
        self.variant = variant
        self.repo = repo

        if hasattr(mx, "set_cache_limit"):
            mx.set_cache_limit(int(prof.cache_limit_gb * 2**30))

        log(f"모델 불러오는 중: {repo} (처음이면 내려받기에 몇 분 걸립니다)")
        t = time.perf_counter()
        self.model, self.tok = load(repo)
        log(f"불러오기 {time.perf_counter() - t:.1f}초")
        self.reset()

    # -- chat state
    def reset(self) -> None:
        from mlx_lm.models.cache import make_prompt_cache

        self.cache = make_prompt_cache(self.model)
        self.tail = ""  # text that closes the previous assistant turn
        self.first_turn = True
        self.tool_names: tuple = ()  # tools offered in this conversation
        self.mx.clear_cache()

    def used(self) -> int:
        return self.cache[0].offset if self.cache else 0

    def count(self, text: str) -> int:
        return len(self.tok.encode(text, add_special_tokens=False))

    def warmup(self) -> None:
        """Compiles Metal kernels once so the first real answer starts fast."""
        from mlx_lm import stream_generate

        for _ in stream_generate(self.model, self.tok, "Hi", max_tokens=2):
            pass
        self.mx.clear_cache()

    def _template_kwargs(self, think: bool) -> dict:
        return {"enable_thinking": think} if self.variant == "hybrid" else {}

    def _render(self, msgs: list, think: bool, schemas: list | None = None) -> str:
        kwargs = self._template_kwargs(think)
        if schemas:
            kwargs["tools"] = schemas
        return self.tok.apply_chat_template(msgs, add_generation_prompt=True, tokenize=False, **kwargs)

    def _first_prompt(self, user: str, system: str | None, think: bool, history: list | None, tools):
        """Whole conversation for an empty cache. Drops the oldest messages if it would not fit."""
        import datetime

        schemas = tools.schemas if tools else []
        if schemas:
            guide = tools.guidance(datetime.date.today().isoformat())
            system = f"{guide}\n\n{system}" if system else guide
        head = [{"role": "system", "content": system}] if system else []
        hist = [m for m in (history or []) if m.get("content")]
        dropped = 0
        while True:
            text = self._render(head + hist + [{"role": "user", "content": user}], think, schemas)
            n = self.count(text)
            if n + min(self.prof.max_tokens, 1024) <= self.prof.context or not hist:
                self.tool_names = tuple(t["function"]["name"] for t in schemas)
                return text, n, dropped
            cut = 2 if len(hist) > 1 else 1  # one question and its answer
            hist = hist[cut:]
            dropped += cut

    def _assistant_prefix(self, think: bool) -> str:
        """What the chat template puts after a user turn to start the reply."""
        mark = "⁣Q⁣"
        text = self._render([{"role": "user", "content": mark}], think)
        return text.split(mark + "<|im_end|>\n", 1)[-1]

    def _tool_prompt(self, results: list[str], think: bool) -> str:
        # Qwen3 format: tool results come back in one user turn.
        body = "".join(f"\n<tool_response>\n{r}\n</tool_response>" for r in results)
        return f"{self.tail}<|im_start|>user{body}<|im_end|>\n" + self._assistant_prefix(think)

    def stream(self, user: str, system: str | None = None, think: bool = False,
               history: list | None = None, tools=None):
        """Yields ("notice"|"think"|"answer", text), ("tool", dict) and finally ("done", response).

        history: earlier [{"role", "content"}] of this chat, used when the cache is
        empty (first message, after switching chats or after a reset).
        tools: a tools.Toolset; the model may call them and gets the results back.
        Closing the generator early (Ctrl+C, Stop button) keeps the chat usable.
        """
        from mlx_lm import stream_generate
        from mlx_lm.sample_utils import make_sampler

        if not self.first_turn:
            prompt = self.tail + self._render([{"role": "user", "content": user}], think)
            if self.used() + self.count(prompt) + self.prof.max_tokens > self.prof.context:
                yield "notice", "대화가 길어져 오래된 부분을 정리합니다"
                self.reset()
        if self.first_turn:
            prompt, _, dropped = self._first_prompt(user, system, think, history, tools)
            if dropped:
                yield "notice", f"문맥이 넘쳐서 오래된 메시지 {dropped}개는 빼고 이어갑니다"
        tokens = self.tok.encode(prompt, add_special_tokens=False)
        self.first_turn = False

        thinking = (self.variant == "hybrid" and think) or self.variant == "thinking"
        sampler = make_sampler(**(SAMPLING_THINK if thinking else SAMPLING_FAST))
        can_call = bool(tools and self.tool_names)
        max_rounds = tools.max_rounds if can_call else 0
        last = None
        rounds = 0
        try:
            while True:
                room = self.prof.context - self.used() - len(tokens)
                max_tokens = min(self.prof.max_tokens, room)
                if max_tokens < min(128, self.prof.max_tokens):
                    yield "notice", "대화 문맥이 꽉 차서 여기서 멈춥니다 — 새 채팅에서 이어가세요"
                    break
                splitter = ThinkSplitter(starts_inside=self.variant == "thinking")
                # Anything but a clean stop leaves the assistant turn open; close it.
                self.tail = "<|im_end|>\n"
                last = None
                for r in stream_generate(
                    self.model,
                    self.tok,
                    tokens,
                    max_tokens=max_tokens,
                    sampler=sampler,
                    prompt_cache=self.cache,
                    prefill_step_size=self.prof.prefill_step,
                    kv_bits=self.prof.kv_bits,
                    kv_group_size=64,
                    quantized_kv_start=1024,
                ):
                    last = r
                    yield from splitter.feed(r.text)
                yield from splitter.close()
                # The KV cache already holds the whole reply, so the next turn only
                # sends the new message instead of re-reading the conversation.
                stopped = last is not None and last.finish_reason == "stop"
                if stopped:
                    self.tail = "\n"  # <|im_end|> is already in the cache

                import web

                calls = [c for c in map(web.parse_call, splitter.calls) if c]
                if not (calls and stopped and can_call):
                    break
                if rounds >= max_rounds:
                    yield "notice", "도구를 너무 많이 써서 여기서 멈춥니다"
                    break
                rounds += 1
                results = []
                for name, args in calls[:3]:
                    yield "tool", {"name": name, "args": args, "state": "start"}
                    text, summary, extra = tools.run(name, args)
                    yield "tool", {"name": name, "args": args, "state": "done", "summary": summary, **extra}
                    results.append(text)
                tokens = self.tok.encode(self._tool_prompt(results, think), add_special_tokens=False)
            yield "done", last
        finally:
            self.mx.clear_cache()

    def chat(self, user: str, system: str | None, think: bool, show_thinking: bool, tools=None):
        printer = ThinkPrinter(show_thinking)
        gen = self.stream(user, system, think, tools=tools)
        last = None
        try:
            for kind, val in gen:
                if kind == "done":
                    last = val
                elif kind == "notice":
                    print(f"{YELLOW}[{val}]{RESET}")
                elif kind == "tool":
                    printer.tool(val)
                else:
                    printer.write(kind, val)
        except KeyboardInterrupt:
            gen.close()
            print(f"\n{YELLOW}[중단]{RESET}", end="")
        answer = printer.close()
        print()
        return answer, last


def stats_line(r, used: int, ctx: int) -> str:
    if r is None:
        return ""
    return (
        f"{DIM}[{r.generation_tokens} tok · {r.generation_tps:.1f} tok/s · "
        f"입력 {r.prompt_tokens} tok {r.prompt_tps:.0f} tok/s · "
        f"최대 메모리 {r.peak_memory:.2f}GB · 대화 {used}/{ctx}]{RESET}"
    )


# ---------------------------------------------------------------- commands

HELP = '''명령어
  /think      생각 모드 켜기 (어려운 문제, 느림)      /nothink   끄기 (빠른 답)
  /hide       생각 과정 숨기기                        /show      생각 과정 보이기
  /system 글  시스템 프롬프트 바꾸기(대화 초기화)     /reset     대화 초기화
  /web        웹 검색 켜기 (인터넷 연결 시)            /noweb     끄기
  /stats      속도·메모리 표시 켜기/끄기              /exit      종료
  여러 줄 입력: """ 한 줄로 시작하고 """ 한 줄로 닫기'''


def read_input() -> str | None:
    try:
        line = input(f"{BOLD}{CYAN}나 ›{RESET} ")
    except EOFError:
        return None
    if line.strip() != '"""':
        return line
    lines = []
    while True:
        try:
            nxt = input()
        except EOFError:
            break
        if nxt.strip() == '"""':
            break
        lines.append(nxt)
    return "\n".join(lines)


def warn_env(prof: Profile) -> None:
    if low_power_mode():
        print(f"{YELLOW}저전력 모드가 켜져 있습니다. 끄면 훨씬 빨라집니다 (설정 › 배터리).{RESET}")
    if prof.name == "8GB":
        print(f"{DIM}8GB 모드: 브라우저 탭을 줄이면 더 안정적입니다.{RESET}")


def _web_tools(on: bool):
    import tools
    import web

    return tools.Toolset(web_on=True) if on and web.online() else None


def cmd_chat(args) -> None:
    prof, repo = build_config(args)
    warn_env(prof)
    eng = Engine(repo, prof, args.variant)
    eng.warmup()
    web_on = not args.no_web
    think = args.think
    show = not args.hide_thinking
    show_stats = True
    system = args.system

    mode = {
        "hybrid": "생각 " + ("켜짐" if think else "꺼짐"),
        "instruct": "바로 답",
        "thinking": "항상 생각",
    }
    import web

    net = "꺼짐" if args.no_web else ("켜짐" if web.online() else "오프라인")
    print(f"{BOLD}Qwen3 4B 준비 완료{RESET} · {mode[args.variant]} · 웹 검색 {net} · /help")
    while True:
        text = read_input()
        if text is None:
            print()
            break
        cmd = text.strip()
        if not cmd:
            continue
        if cmd.startswith("/"):
            name, _, rest = cmd.partition(" ")
            if name in ("/exit", "/quit", "/q"):
                break
            elif name == "/help":
                print(HELP)
            elif name in ("/think", "/nothink"):
                if args.variant != "hybrid":
                    print("이 모델은 생각 모드를 바꿀 수 없습니다 (--variant hybrid 에서만).")
                else:
                    think = name == "/think"
                    print("생각 모드 " + ("켜짐" if think else "꺼짐"))
            elif name in ("/hide", "/show"):
                show = name == "/show"
                print("생각 과정 " + ("보임" if show else "숨김"))
            elif name == "/reset":
                eng.reset()
                print("대화 초기화")
            elif name in ("/web", "/noweb"):
                web_on = name == "/web"
                eng.reset()
                print("웹 검색 " + ("켜짐" if web_on else "꺼짐") + ", 대화 초기화")
            elif name == "/system":
                system = rest.strip() or None
                eng.reset()
                print("시스템 프롬프트 바꿈, 대화 초기화")
            elif name == "/stats":
                show_stats = not show_stats
            else:
                print("모르는 명령어입니다. /help")
            continue
        print(f"{BOLD}Qwen ›{RESET} ", end="", flush=True)
        _, r = eng.chat(text, system, think, show, tools=_web_tools(web_on))
        if show_stats:
            print(stats_line(r, eng.used(), prof.context))


def cmd_ask(args) -> None:
    prof, repo = build_config(args)
    question = " ".join(args.prompt).strip()
    if not sys.stdin.isatty():
        piped = sys.stdin.read().strip()
        question = f"{question}\n\n{piped}".strip() if question else piped
    if not question:
        sys.exit('질문을 주세요: python qwen.py ask "질문"')
    eng = Engine(repo, prof, args.variant)
    _, r = eng.chat(question, args.system, args.think, not args.hide_thinking,
                    tools=_web_tools(not args.no_web))
    print(stats_line(r, eng.used(), prof.context), file=sys.stderr)


def cmd_bench(args) -> None:
    from mlx_lm import stream_generate

    prof, repo = build_config(args)
    warn_env(prof)
    eng = Engine(repo, prof, args.variant)
    eng.warmup()
    short = "Explain how a refrigerator works in about 300 words."
    long = ("The quick brown fox jumps over the lazy dog. " * 200) + "Summarize in one sentence."
    kw = {"enable_thinking": False} if args.variant == "hybrid" else {}

    for label, p, n in (("짧은 입력", short, 256), ("긴 입력(≈2k tok)", long, 64)):
        eng.reset()
        text = eng.tok.apply_chat_template(
            [{"role": "user", "content": p}], add_generation_prompt=True, tokenize=False, **kw
        )
        last = None
        for r in stream_generate(
            eng.model, eng.tok, text, max_tokens=n,
            prompt_cache=eng.cache, prefill_step_size=prof.prefill_step,
            kv_bits=prof.kv_bits, quantized_kv_start=1024,
        ):
            last = r
        print(
            f"{label:16} 입력 {last.prompt_tokens:5} tok @ {last.prompt_tps:7.1f} tok/s | "
            f"출력 {last.generation_tokens:4} tok @ {last.generation_tps:5.1f} tok/s | "
            f"최대 메모리 {last.peak_memory:.2f}GB"
        )
    print(f"{DIM}팬이 없는 에어는 몇 분 넘게 돌리면 발열로 속도가 조금 떨어질 수 있습니다.{RESET}")


def cmd_serve(args) -> None:
    import json

    prof, repo = build_config(args)
    sampling = SAMPLING_THINK if args.think or args.variant == "thinking" else SAMPLING_FAST
    cmd = [
        sys.executable, "-m", "mlx_lm.server",
        "--model", repo,
        "--host", args.host, "--port", str(args.port),
        "--max-tokens", str(prof.max_tokens),
        "--prefill-step-size", str(prof.prefill_step),
        "--temp", str(sampling["temp"]), "--top-p", str(sampling["top_p"]),
        "--top-k", str(sampling["top_k"]),
        "--prompt-cache-size", "2",
    ]
    if prof.kv_bits:
        cmd += ["--kv-bits", str(prof.kv_bits), "--quantized-kv-start", "1024"]
    if args.variant == "hybrid":
        cmd += ["--chat-template-args", json.dumps({"enable_thinking": args.think})]
    print(f"OpenAI 호환 서버: http://{args.host}:{args.port}/v1  (모델 {repo})")
    print(f"{DIM}{' '.join(cmd)}{RESET}", flush=True)
    os.execv(sys.executable, cmd)


def cmd_download(args) -> None:
    from huggingface_hub import snapshot_download

    _, repo = build_config(args)
    if os.path.isdir(repo):
        print(f"로컬 폴더라 받을 것이 없습니다: {repo}")
        return
    print(f"모델 내려받는 중: {repo}")
    path = snapshot_download(
        repo, allow_patterns=["*.json", "*.safetensors", "*.py", "*.jinja", "*.txt", "*.model", "*.tiktoken"]
    )
    print(f"완료: {path}")


def cmd_info(args) -> None:
    prof, repo = build_config(args)
    kv = f"{prof.kv_bits}bit" if prof.kv_bits else "16bit"
    print(f"칩        {chip_name()}")
    print(f"메모리    {args.ram or ram_gb()}GB → 프로필 {prof.name}")
    print(f"모델      {repo}")
    print(f"양자화    가중치 {prof.bits}bit · KV 캐시 {kv}")
    print(f"문맥      {prof.context} tok · 답변 최대 {prof.max_tokens} tok · prefill {prof.prefill_step}")
    print(f"저전력    {'켜짐 (느려짐)' if low_power_mode() else '꺼짐'}")


# ---------------------------------------------------------------- main


def main() -> None:
    p = argparse.ArgumentParser(
        description="Qwen3 4B on Apple Silicon (MLX), tuned for MacBook Air M2"
    )
    common = argparse.ArgumentParser(add_help=False)
    common.add_argument(
        "--variant", choices=list(VARIANTS), default="hybrid",
        help="hybrid: 생각 모드 전환 가능(기본) · instruct: 2507 즉답형 · thinking: 2507 추론형",
    )
    common.add_argument("--quality", choices=list(QUALITY_BITS),
                        help="fast=4bit, balanced=6bit, best=8bit (기본: 메모리에 맞춰 자동)")
    common.add_argument("--model", help="직접 고른 MLX 모델(허깅페이스 저장소 또는 폴더)")
    common.add_argument("--think", action="store_true", help="생각 모드로 시작 (hybrid)")
    common.add_argument("--hide-thinking", action="store_true", help="생각 과정을 화면에 안 보임")
    common.add_argument("--system", help="시스템 프롬프트")
    common.add_argument("--context", type=int, help="대화 문맥 한도(토큰)")
    common.add_argument("--max-tokens", type=int, help="답변 최대 길이(토큰)")
    common.add_argument("--kv-bits", type=int, choices=[0, 4, 8], help="KV 캐시 양자화 (0=끔)")
    common.add_argument("--ram", type=int, help="메모리 크기를 직접 지정(GB)")
    common.add_argument("--no-web", action="store_true", help="인터넷이 있어도 웹 검색을 쓰지 않음")

    sub = p.add_subparsers(dest="cmd")
    sub.add_parser("chat", parents=[common], help="대화 (기본)")
    a = sub.add_parser("ask", parents=[common], help="한 번 묻고 끝")
    a.add_argument("prompt", nargs="*")
    sub.add_parser("bench", parents=[common], help="속도 측정")
    s = sub.add_parser("serve", parents=[common], help="OpenAI 호환 서버")
    s.add_argument("--host", default="127.0.0.1")
    s.add_argument("--port", type=int, default=8080)
    sub.add_parser("info", parents=[common], help="감지된 사양과 설정 보기")
    sub.add_parser("download", parents=[common], help="모델만 미리 내려받기")

    argv = sys.argv[1:]
    if not argv or (argv[0].startswith("-") and argv[0] not in ("-h", "--help")):
        argv = ["chat"] + argv
    args = p.parse_args(argv)

    if args.cmd not in ("info", "download"):
        check_platform()
    if args.variant != "hybrid":
        args.think = args.variant == "thinking"
    handlers = {"chat": cmd_chat, "ask": cmd_ask, "bench": cmd_bench,
                "serve": cmd_serve, "info": cmd_info, "download": cmd_download}
    handlers[args.cmd](args)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print()
