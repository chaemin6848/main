"""바탕 모델에 우리 자료를 가르친다(LoRA). 그래픽카드가 있는 서버에서 돌린다(26B-A4B 는 메모리 40GB 넘게 필요).

    pip install unsloth
    node tools/tutor-model/check.mjs --out train.jsonl
    python3 tools/tutor-model/train.py train.jsonl --base unsloth/gemma-4-26B-A4B-it --out out/

out/lora 에 추가로 배운 부분만, out/gguf 에 합쳐서 줄인 파일이 남는다.
gguf 파일은 tools/ask-eval 의 공개 모델 시험으로 바탕 모델과 견준다.
"""
import argparse
import json
import random
from pathlib import Path


def load_rows(path):
    rows = [json.loads(line) for line in Path(path).read_text(encoding="utf-8").splitlines() if line.strip()]
    for i, r in enumerate(rows, 1):
        roles = [m["role"] for m in r["messages"]]
        if roles[0] != "system" or roles[-1] != "assistant":
            raise SystemExit(f"{path}:{i} system 으로 시작해 assistant 로 끝나야 합니다")
    return rows


def split(rows, seed):
    """20개 중 하나는 배우지 않고 남겨, 외우기만 하는지(남긴 것의 손실이 다시 오르는지) 본다."""
    rows = rows[:]
    random.Random(seed).shuffle(rows)
    n = max(1, len(rows) // 20)
    return rows[n:], rows[:n]


def main():
    p = argparse.ArgumentParser()
    p.add_argument("data")
    p.add_argument("--base", default="unsloth/gemma-4-26B-A4B-it")
    p.add_argument("--out", default="out")
    p.add_argument("--epochs", type=float, default=3)
    p.add_argument("--rank", type=int, default=8)
    p.add_argument("--lr", type=float, default=2e-4)
    p.add_argument("--max-len", type=int, default=4096)
    p.add_argument("--seed", type=int, default=3407)
    p.add_argument("--load-4bit", action="store_true", help="4비트로 줄여 배운다. 26B-A4B 처럼 전문가를 나눈 모델에는 권하지 않는다")
    a = p.parse_args()

    rows = load_rows(a.data)
    if len(rows) < 40:
        raise SystemExit(f"자료가 {len(rows)}개뿐입니다. 40개는 있어야 시작합니다")
    train, held = split(rows, a.seed)

    # 그래픽카드가 없어도 위의 자료 검사는 되도록 여기서 불러온다
    from unsloth import FastModel
    from unsloth.chat_templates import get_chat_template, train_on_responses_only
    from datasets import Dataset
    from trl import SFTConfig, SFTTrainer

    model, tok = FastModel.from_pretrained(
        model_name=a.base, max_seq_length=a.max_len, load_in_4bit=a.load_4bit, load_in_16bit=not a.load_4bit, full_finetuning=False)
    model = FastModel.get_peft_model(
        model, finetune_vision_layers=False, finetune_language_layers=True,
        finetune_attention_modules=True, finetune_mlp_modules=True,
        r=a.rank, lora_alpha=a.rank, lora_dropout=0, bias="none", random_state=a.seed)
    tok = get_chat_template(tok, chat_template="gemma-4")

    def to_text(part):
        texts = [tok.apply_chat_template(r["messages"], tokenize=False, add_generation_prompt=False).removeprefix("<bos>") for r in part]
        return Dataset.from_dict({"text": texts})

    trainer = SFTTrainer(
        model=model, tokenizer=tok, train_dataset=to_text(train), eval_dataset=to_text(held),
        args=SFTConfig(
            dataset_text_field="text", output_dir=f"{a.out}/run", per_device_train_batch_size=1,
            gradient_accumulation_steps=4, num_train_epochs=a.epochs, learning_rate=a.lr, warmup_ratio=0.05,
            optim="adamw_8bit", weight_decay=0.01, lr_scheduler_type="linear", seed=a.seed,
            logging_steps=5, eval_strategy="epoch", save_strategy="epoch", report_to="none"))
    # 지시문과 질문은 빼고 답만 배운다
    trainer = train_on_responses_only(trainer, instruction_part="<|turn>user\n", response_part="<|turn>model\n")
    trainer.train()

    model.save_pretrained(f"{a.out}/lora")
    tok.save_pretrained(f"{a.out}/lora")
    model.save_pretrained_gguf(f"{a.out}/gguf", tok, quantization_method="q4_k_m")
    losses = [h["eval_loss"] for h in trainer.state.log_history if "eval_loss" in h]
    print("남겨 둔 자료의 손실(한 바퀴마다):", [round(x, 3) for x in losses])


if __name__ == "__main__":
    main()
