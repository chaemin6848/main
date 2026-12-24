# 질문 AI 시험

단어 한 장 AI(lumipomi.com/ai)와 💬 질문 창이 함께 쓰는 `/api/ask` 의 답을 같은 질문 64개로 재는 곳이다.
지시문이나 모델을 바꿀 때, 나중에 전용 모델을 붙일 때 모두 이 점수로 비교한다.

## 돌리기
- GitHub: `claude/…` 가지에서 `run.txt` 첫 줄을 고쳐 푸시하면 `.github/workflows/ask-eval.yml` 이 돌리고 `results/` 에 답과 점수를 커밋한다.
- 손으로: `ANTHROPIC_API_KEY=… node tools/ask-eval/eval.mjs "variants=route sets=dev,test reps=2"`

진짜 AI 에 묻는 것이라 돈이 든다(질문 하나에 Haiku 약 ₩0.7, Sonnet 약 ₩8.6. 위 명령은 약 ₩640).
서버 코드가 도는지는 돈이 안 드는 `node tools/check/ask.mjs` 로 본다.

## 공개 모델 재기
`claude/…` 가지에서 `open-models.json` 을 고쳐 푸시하면 `.github/workflows/open-eval.yml` 이 GitHub 의 무료 서버(그래픽카드 없음)에서 모델을 직접 돌려 `test` 32개를 묻는다(`"sets": "dev"` 를 적으면 `dev` 32개).
돈은 안 들지만 느려서 모델 하나에 한 시간쯤 걸린다. 4비트로 줄인 파일이라 원래 모델보다 조금 낮게 나올 수 있고, 걸린 시간은 실제 서비스 속도와 상관없다.

## 파일
- `questions.json`: 질문과 정답 조건. `dev` 32개로 고치고, `test` 32개는 마지막 확인에만 쓴다. `must` 꼭 있어야 하는 말, `not` 있으면 틀린 말, `off` 주제 밖이라 거절해야 하는 것
- `grade.mjs`: 채점. 정답 조건, 길이, 설명이 한국어인지, 혼잣말, 단어장과 다른 읽기
- `variants.mjs`: 비교할 방식. 지금 지시문은 `worker/index.js` 의 `<선생님 지시>` 구간을 그대로 읽어 쓴다. 그 구간은 혼자서 돌아가야 한다

## 지금까지 (12월 23일)
| 방식 | test 통과 | 평균 시간 | 질문당 |
|---|---|---|---|
| 바꾸기 전 `base` | 80/96 | 1.8초 | ₩0.26 |
| 새 지시문, Haiku `now` | 93/96 | 3.6초 | ₩0.72 |
| 새 지시문, 어려운 질문만 Sonnet `route` | 63/64 | 2.4초 | ₩4.62 |

위 두 줄은 같은 날 답을 고친 채점표로 다시 채점한 값이라 `results/` 의 표(77, 88)와 다르다.
맞는 답을 틀렸다고 한 조건을 넓혔고, 두 방식에 똑같이 적용했다. `route` 는 나누는 규칙을 이 질문들을 보고 만들어서 실제보다 좋게 나올 수 있다.

공개 모델(새 지시문, `test` 32개를 1번씩, 줄인 파일을 GitHub 서버에서 돌림):

| 모델 | 줄인 정도 | 통과 |
|---|---|---|
| Gemma 4 26B-A4B | 4비트 | 30/32 |
| Gemma 4 26B-A4B (12월 24일 다시) | 4비트 | 29/32, `dev` 는 28/32 |
| Gemma 4 26B-A4B (RunPod 24GB, 평균 5.4초) | 4비트 AWQ | 27/32, `dev` 는 29/32. 「薬を食べました」를 자연스럽다고 함 |
| Gemma 4 26B-A4B | 3비트 | 30/32 |
| Gemma 4 12B | 4비트 | 27/32 |
| 카카오 Kanana-2 30B-A3B | 4비트 | 22/32 |
| Gemma 4 E4B | 4비트 | 22/32 |
| Qwen3.5 4B | 4비트 | 20/32 |
| 카카오 Kanana-2 30B-A3B | 3비트 | 19/32 |
| Qwen3.5 9B | 4비트 | 19/32 |
| SKT A.X 4.0 Light 7B | 4비트 | 11/32 |

1번씩만 물어 두세 문제 차이는 우연일 수 있다.

## 알아 둘 것
- 채점은 틀린 말을 다 잡지 못한다. 설명이 맞는지는 `results/` 의 답을 사람이 읽어야 한다.
- 시험 질문은 어려운 것이 절반이라 `route` 의 값도 그 비율이다. 쉬운 질문이 많으면 더 싸다.
- Haiku 는 effort 를 `low` 로 두면 답에 "Wait, …" 같은 혼잣말이 섞인다.

## RunPod 서버 설정 (질문 AI 의 예비 Gemma)
Cloudflare 하루 한도가 끝났을 때 쓴다. RunPod Hub 의 vLLM(worker-vllm)을 서버리스로 띄운다.
- `MODEL_NAME=cyankiwi/gemma-4-26B-A4B-it-AWQ-4bit`(17GB, Apache 2.0), `MAX_MODEL_LEN=8192`, `ENFORCE_EAGER=true`, `LIMIT_MM_PER_PROMPT={"image":0,"audio":0,"video":0}`
- 그래픽카드 24GB, Active workers 0, Max workers 1, Idle timeout 120초. 7일 동안 질문이 없으면 RunPod 이 Max workers 를 0 으로 내린다
- `runpod-endpoint.mjs` 가 이 설정으로 `ask-gemma` 를 찾거나 만든다. 키에 serverless 쓰기 권한이 있어야 한다. `RUNPOD_ENDPOINT_ID` 를 넣으면 그 서버를 쓴다
- 시험: 저장소 비밀 값 `RUNPOD_API_KEY` 를 넣고 `run.txt` 첫 줄을 `host=runpod sets=dev,test reps=1` 로. 안 되면 까닭이 `results/runpod-error.md` 에 남는다
- 추가 학습본 시험: 비밀 값 `HF_TOKEN`(허깅페이스 읽기)을 넣고 첫 줄에 `lora=1` 을 더한다. 토큰 주인의 학습 파일을 모두 붙인 `ask-lora` 서버에 원래 모델과 학습본(`lora1`, `lora2`, 이름순)을 같은 조건으로 묻는다. 저장소 이름은 결과에 남기지 않는다. `only=lora3` 을 더하면 원래 모델과 그 학습본에게만 물어 서버 시간을 아낀다
- 12월 24일 결과(4비트, 64문제를 2번씩, 128번 중 통과): 원래 모델 112, `lora1` 114, `lora2` 107(시간 초과 2번). `lora1` 은 원래와 같은 수준이고 `lora2` 는 읽기와 설명이 더 자주 틀려 서비스에 쓰지 않는다. 학습본은 답도 7초에서 11~12초로 느려졌다(한꺼번에 4개씩 물음)
