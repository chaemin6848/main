# Qwen3 4B · 맥북 에어 M2용

Apple 전용 머신러닝 라이브러리 **MLX**로 Qwen3 4B를 돌린다. GPU(Metal)를 쓰고 통합 메모리에서 바로 읽기 때문에
llama.cpp·Ollama보다 M 시리즈 칩에서 대체로 빠르다. 사이트(`public/`)와는 상관없는 별도 프로그램이다.

## 맥 앱으로 설치 (추천)

```bash
cd qwen3-mac
./build_app.sh
```

`Qwen3.app`이 응용 프로그램 폴더에 생기고, 모델(2~4GB)도 미리 내려받는다. 그다음부터는 Launchpad·Spotlight(⌘+Space)에서
**Qwen3**를 열면 된다. Dock에 끌어다 두면 편하다.

- 창 위쪽: 생각 모드 켜기/끄기, 새 대화(⌘N), 설정(⌘,). 답하는 중에 **멈춤** 버튼이나 Esc로 끊을 수 있다.
- 설정: 모델(기본·Instruct·Thinking), 품질/속도(자동·4·6·8bit), 생각 과정 보이기, 시스템 프롬프트.
- 한글 입력 중 Enter는 글자 확정으로만 처리되고 전송되지 않는다. 전송은 조합이 끝난 뒤 Enter.
- 대화는 맥 밖으로 나가지 않는다. 앱 화면은 `127.0.0.1`의 임의 포트로 엔진과 통신하고, 실행할 때마다 새 토큰이 있어야 접근된다.
- 앱 파일 위치: `~/Library/Application Support/Qwen3/`(Python 환경, `settings.json`, `app.log`).
- 코드를 고치면 `./build_app.sh --no-download`로 다시 만든다. 지우기: `./build_app.sh --uninstall`.

arm64용 Python 3.10 이상과 macOS 13.5 이상이 필요하다(Python이 없으면 `brew install python@3.12`).
App Store 앱이 아니라 내 맥에서 직접 만든 앱이라 Apple 개발자 서명 없이도 바로 열린다.

## 터미널로 쓰기

```bash
cd qwen3-mac
./setup.sh
```

## 사용

```bash
./qwen                        # 대화
./qwen --think                # 생각 모드로 시작 (수학·코딩·논리)
./qwen ask "TOEFL Academic Discussion 답안 구조 알려줘"
pbpaste | ./qwen ask "이 이메일 문법 고쳐줘"
./qwen bench                  # 이 맥에서 속도 측정
./qwen serve                  # OpenAI 호환 서버 http://127.0.0.1:8080/v1
./qwen info                   # 감지된 사양과 고른 설정
```

대화 중 명령어: `/think` `/nothink` `/hide` `/show` `/system 글` `/reset` `/stats` `/exit`.
여러 줄은 `"""`로 열고 닫는다. 답이 길어지면 `Ctrl+C`로 끊는다(대화는 이어진다).

## 무엇을 최적화했나

| 항목 | 8GB 에어 | 16GB 에어 | 24GB 에어 |
|---|---|---|---|
| 모델 가중치 | 4bit (≈2.3GB) | 6bit (≈3.3GB) | 8bit (≈4.3GB) |
| KV 캐시 | 1024토큰 뒤 8bit로 압축 | 16bit | 16bit |
| 대화 문맥 한도 | 8k | 32k | 32k |
| 입력 처리 단위(prefill) | 512 | 1024 | 2048 |

- **메모리 크기 자동 감지**: 위 표에서 맞는 설정을 고른다. `--quality fast|balanced|best`로 4/6/8bit를 직접 고를 수 있다.
- **대화 캐시 재사용**: 이전 대화를 매번 다시 읽지 않고 새 메시지만 처리한다. 대화가 길어져도 첫 응답이 빠르다.
- **Wired 메모리**: mlx-lm이 모델을 메모리에 고정해 macOS가 스왑으로 밀어내지 않게 한다.
- **버퍼 캐시 상한**: MLX가 쥐고 있는 여유 메모리를 줄여 8GB에서도 브라우저와 같이 쓸 수 있게 한다.
- **문맥 보호**: 한도를 넘기기 전에 대화를 비워서 스왑으로 느려지거나 멈추지 않게 한다.
- **Qwen 권장 샘플링**: 생각 모드 temp 0.6/top_p 0.95, 일반 모드 temp 0.7/top_p 0.8, 둘 다 top_k 20.
- **워밍업**: Metal 커널을 미리 컴파일해서 첫 답이 늦지 않게 한다.
- **저전력 모드 경고**: 켜져 있으면 알려준다. 끄면 눈에 띄게 빨라진다.

M2의 메모리 대역폭(100GB/s)에서 출력 속도는 대략 4bit 30 tok/s대, 8bit 20 tok/s 안팎으로 예상한다.
정확한 값은 `./qwen bench`로 재 본다. 팬이 없는 에어는 몇 분 넘게 계속 돌리면 열 때문에 속도가 조금 떨어진다.

## 모델 고르기

| `--variant` | 모델 | 특징 |
|---|---|---|
| `hybrid` (기본) | Qwen3-4B | `/think`·`/nothink`로 생각 모드 전환 |
| `instruct` | Qwen3-4B-Instruct-2507 | 생각 없이 바로 답, 일상 대화·글쓰기에 좋음 |
| `thinking` | Qwen3-4B-Thinking-2507 | 항상 생각, 추론 문제에 가장 강함 |

다른 MLX 모델은 `--model 저장소이름` 또는 `--model 폴더경로`로 연다.

## 문제 해결

- **"Rosetta로 돌고 있습니다"**: 인텔용 Python이다. `brew install python@3.12` 후 `./setup.sh`(앱이면 `./build_app.sh`)를 다시 돌린다.
- **앱이 안 열리거나 바로 꺼짐**: `~/Library/Application Support/Qwen3/app.log`를 본다. 상태 점이 빨간색이면 모델을 못 불러온 것이다.
- **느리거나 멈칫함 (8GB)**: 크롬 탭을 닫거나 `--context 4096`으로 줄인다.
- **모델을 못 찾음**: 허깅페이스 `mlx-community`에서 이름을 확인하고 `--model`로 지정한다.
- 내려받은 모델은 `~/.cache/huggingface/hub`에 있다. 지우면 다음 실행 때 다시 받는다.
