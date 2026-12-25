# 우리 일본어 선생님 모델

공개 모델 하나를 바탕으로, 사람이 확인한 질문과 답을 가르쳐 "단어 한 장" 전용 모델을 만드는 곳이다.
설계와 까닭은 [설계서](https://claude.ai/artifact/DsJzE95rXMTjZ1wwdtaiiq), 바탕은 Gemma 4 26B-A4B(Apache 2.0)이고 고른 까닭은 `tools/ask-eval/README.md` 의 공개 모델 표.

## 순서
1. 초안: `drafts.mjs` 를 고쳐 올리면 GitHub 서버에서 Gemma 가 질문과 답을 쓴다(`drafts/`). `node tools/tutor-model/publish.mjs` 가 이상한 것을 거르고 `public/admin/tutor-drafts.json` 으로 모은다.
   사람이 `/admin/?tab=tutor` 에서 고치고 통과시킨 뒤 "통과한 답 내려받기"로 받은 파일을 `data/` 에 넣는다. 저장소가 공개라 확인한 답은 커밋하지 않는다.
2. `node tools/tutor-model/check.mjs` 로 검사한다. 통과한 것만 학습에 들어간다.
3. `node tools/tutor-model/check.mjs --out /tmp/train.jsonl` 이 서버와 같은 지시문을 붙여 학습 파일을 만든다.
4. 그래픽카드 메모리가 80GB인 서버에서(바탕인 Gemma 4 26B-A4B 는 40GB 넘게 든다) `python3 tools/tutor-model/train.py train.jsonl` 로 가르친다. **아직 그래픽카드에서 돌려 본 적이 없다.** 처음에는 자료 40개로 끝까지 도는지부터 본다.
5. 학습한 모델은 `tools/ask-eval` 의 `test` 32개로 재고, 바탕 모델보다 나을 때만 다음으로 간다.

## 2차 초안 (사람 대신 gpt-oss 가 검사)
`more.mjs` 가 첨삭 절반, 급수 고르게 초안을 쓰고 `review.mjs` 가 RunPod 의 gpt-oss-120b 로 검사·고쳐 쓰기·다시 검사를 한다(`.github/workflows/tutor-more.yml`, RunPod 이라 돈이 든다).
결과는 커밋하지 않고 암호화한 Artifacts 로만 남는다. 푸는 열쇠는 저장소 밖에 있다.

## 3차: 경어·작문 (gpt-oss 가 처음부터 씀)
`write.mjs` 가 RunPod 의 gpt-oss-120b 로 질문과 답을 쓰고, 서로 다른 두 검사를 모두 지난 것만 통과시킨다. 시험의 경어·작문 정답에 든 말이 나오면 버린다.
`write-run.txt` 를 `claude/*` 가지에 올릴 때만 `.github/workflows/tutor-write.yml` 이 돈다(돈이 든다). 결과는 2차와 같은 방식으로 잠근 Artifacts 다. id 는 m2001 부터.

### 다른 모델로 다시 검사
`recheck.mjs` 가 RunPod 의 Qwen3.8 27B(Apache 2.0)로 통과한 답을 다시 본다. 먼저 일부러 망가뜨린 답 24개와 맞는 답 20개로 검사기를 시험하고, 틀린 답을 60%도 못 잡으면 멈춘다. 답은 고치지 않는다.
`recheck-run.txt` 를 `claude/*` 가지에 올릴 때만 `.github/workflows/tutor-recheck.yml` 이 돈다(돈이 든다). 기록에는 번호만 남는다. 검사 글은 `checks.mjs`, RunPod 을 켜고 끄는 것은 `runpod.mjs`(둘 다 `write.mjs` 와 함께 쓴다).

## 자료 한 줄
```json
{"id":"g001","kind":"문법","q":"질문","a":"답","level":"N4","source":"human","by":"쓴 사람","checked":"확인한 사람"}
```
- `source`: `human`(사람이 씀), `gemma`·`qwen`(공개 모델의 초안을 사람이 고침), `gpt-oss`(gpt-oss-120b 가 Gemma 초안을 고쳐 썼거나 처음부터 썼고, 다시 검사를 지남), `tatoeba`(예문. `ref` 에 문장 번호). 그 밖은 받지 않는다.
- `checked` 가 비어 있으면 학습에 넣지 않는다. `관리자` 는 사람이 읽은 것, `자동` 은 gpt-oss 가 의심하지 않았거나 Gemma 가 고친 뒤 다시 검사를 지난 것(관리 페이지의 "자동으로 끝내기").
- `history`: 이어 묻는 질문이면 `[["앞 질문","앞 답"]]`

## 넣으면 안 되는 것
- Claude·GPT·Gemini 가 쓴 답. 각 회사 약관이 경쟁 모델 학습에 쓰는 것을 막는다. 질문 창에 쌓인 답도 Claude 가 쓴 것이라 안 된다.
- 시험 질문 64개와 같거나 거의 같은 질문. 점수가 부풀려진다(검사기가 막는다).
- 이용자의 질문. 따로 동의를 받기 전에는 넣지 않는다.
