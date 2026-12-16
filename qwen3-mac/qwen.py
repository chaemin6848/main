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


class ThinkPrinter:
    """Streams text, showing <think>…</think> dimmed (or hiding it)."""

    def __init__(self, show_thinking: bool, starts_inside: bool):
        self.show = show_thinking
        self.inside = starts_inside
        self.buf = ""
        self.answer = []
        if self.inside and self.show:
            sys.stdout.write(DIM + "(생각 중) ")

    def feed(self, text: str) -> None:
        self.buf += text
        while self.buf:
            tag = "</think>" if self.inside else "<think>"
            i = self.buf.find(tag)
            if i == -1:
                # hold back a possible partial tag at the end
                keep = 0
                for k in range(1, len(tag)):
                    if self.buf.endswith(tag[:k]):
                        keep = k
                cut = len(self.buf) - keep
                out, self.buf = self.buf[:cut], self.buf[cut:]
                self._emit(out)
                return
            self._emit(self.buf[:i])
            self.buf = self.buf[i + len(tag):]
            self.inside = not self.inside
            if self.show:
                sys.stdout.write(DIM + "(생각 중) " if self.inside else RESET + "\n")
            if not self.inside:
                self.buf = self.buf.lstrip("\n")

    def _emit(self, s: str) -> None:
        if not s:
            return
        if self.inside:
            if self.show:
                sys.stdout.write(s)
        else:
            self.answer.append(s)
            sys.stdout.write(s)
        sys.stdout.flush()

    def close(self) -> str:
        self._emit(self.buf)
        self.buf = ""
        sys.stdout.write(RESET)
        return "".join(self.answer)


# ---------------------------------------------------------------- engine


class Engine:
    def __init__(self, repo: str, prof: Profile, variant: str):
        import mlx.core as mx
        from mlx_lm import load

        self.mx = mx
        self.prof = prof
        self.variant = variant
        self.repo = repo

        if hasattr(mx, "set_cache_limit"):
            mx.set_cache_limit(int(prof.cache_limit_gb * 2**30))

        print(f"{DIM}모델 불러오는 중: {repo} (처음이면 내려받기에 몇 분 걸립니다){RESET}")
        t = time.perf_counter()
        self.model, self.tok = load(repo)
        print(f"{DIM}불러오기 {time.perf_counter() - t:.1f}초{RESET}")
        self.reset()

    # -- chat state
    def reset(self) -> None:
        from mlx_lm.models.cache import make_prompt_cache

        self.cache = make_prompt_cache(self.model)
        self.tail = ""  # text that closes the previous assistant turn
        self.first_turn = True
        self.mx.clear_cache()

    def used(self) -> int:
        return self.cache[0].offset if self.cache else 0

    def warmup(self) -> None:
        """Compiles Metal kernels once so the first real answer starts fast."""
        from mlx_lm import stream_generate

        for _ in stream_generate(self.model, self.tok, "Hi", max_tokens=2):
            pass
        self.mx.clear_cache()

    def _prompt(self, user: str, system: str | None, think: bool) -> str:
        msgs = []
        if self.first_turn and system:
            msgs.append({"role": "system", "content": system})
        msgs.append({"role": "user", "content": user})
        kwargs = {}
        if self.variant == "hybrid":
            kwargs["enable_thinking"] = think
        text = self.tok.apply_chat_template(
            msgs, add_generation_prompt=True, tokenize=False, **kwargs
        )
        return self.tail + text

    def chat(self, user: str, system: str | None, think: bool, show_thinking: bool):
        from mlx_lm import stream_generate
        from mlx_lm.sample_utils import make_sampler

        prompt = self._prompt(user, system, think)
        tokens = self.tok.encode(prompt, add_special_tokens=False)
        if self.used() + len(tokens) + self.prof.max_tokens > self.prof.context:
            print(f"{YELLOW}[대화가 길어져 기록을 비웁니다 — 메모리 보호]{RESET}")
            self.reset()
            prompt = self._prompt(user, system, think)
            tokens = self.tok.encode(prompt, add_special_tokens=False)

        thinking = (self.variant == "hybrid" and think) or self.variant == "thinking"
        sampler = make_sampler(**(SAMPLING_THINK if thinking else SAMPLING_FAST))
        printer = ThinkPrinter(show_thinking, starts_inside=self.variant == "thinking")

        last = None
        self.first_turn = False
        try:
            for r in stream_generate(
                self.model,
                self.tok,
                tokens,
                max_tokens=self.prof.max_tokens,
                sampler=sampler,
                prompt_cache=self.cache,
                prefill_step_size=self.prof.prefill_step,
                kv_bits=self.prof.kv_bits,
                kv_group_size=64,
                quantized_kv_start=1024,
            ):
                printer.feed(r.text)
                last = r
        except KeyboardInterrupt:
            print(f"\n{YELLOW}[중단]{RESET}", end="")
            last = None
        answer = printer.close()
        print()

        # The KV cache already holds the whole reply, so the next turn only
        # sends the new message instead of re-reading the conversation.
        if last is not None and last.finish_reason == "stop":
            self.tail = "\n"  # <|im_end|> is already in the cache
        else:
            self.tail = "<|im_end|>\n"
        self.mx.clear_cache()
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


def cmd_chat(args) -> None:
    prof, repo = build_config(args)
    warn_env(prof)
    eng = Engine(repo, prof, args.variant)
    eng.warmup()
    think = args.think
    show = not args.hide_thinking
    show_stats = True
    system = args.system

    mode = {
        "hybrid": "생각 " + ("켜짐" if think else "꺼짐"),
        "instruct": "바로 답",
        "thinking": "항상 생각",
    }
    print(f"{BOLD}Qwen3 4B 준비 완료{RESET} · {mode[args.variant]} · /help")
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
        _, r = eng.chat(text, system, think, show)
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
    _, r = eng.chat(question, args.system, args.think, not args.hide_thinking)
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

    sub = p.add_subparsers(dest="cmd")
    sub.add_parser("chat", parents=[common], help="대화 (기본)")
    a = sub.add_parser("ask", parents=[common], help="한 번 묻고 끝")
    a.add_argument("prompt", nargs="*")
    sub.add_parser("bench", parents=[common], help="속도 측정")
    s = sub.add_parser("serve", parents=[common], help="OpenAI 호환 서버")
    s.add_argument("--host", default="127.0.0.1")
    s.add_argument("--port", type=int, default=8080)
    sub.add_parser("info", parents=[common], help="감지된 사양과 설정 보기")

    argv = sys.argv[1:]
    if not argv or (argv[0].startswith("-") and argv[0] not in ("-h", "--help")):
        argv = ["chat"] + argv
    args = p.parse_args(argv)

    if args.cmd != "info":
        check_platform()
    if args.variant != "hybrid":
        args.think = args.variant == "thinking"
    handlers = {"chat": cmd_chat, "ask": cmd_ask, "bench": cmd_bench,
                "serve": cmd_serve, "info": cmd_info}
    handlers[args.cmd](args)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print()
