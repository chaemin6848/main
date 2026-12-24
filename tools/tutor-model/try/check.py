"""추가 학습본이 압축된 공개 모델에 붙는지 그래픽카드 없이 확인한다. 저장소 이름은 기록에 남기지 않는다"""
import os, sys, time
from huggingface_hub import HfApi, hf_hub_download, snapshot_download
from adapter import to_gguf

api = HfApi(token=os.environ["HF_TOKEN"].strip())
me = api.whoami()["name"]
repos = sorted(m.id for m in api.list_models(author=me) if "adapter_config.json" in api.list_repo_files(m.id))
repo = repos[2]
def hide(kind, e, tb):
    text = str(e)
    for r in repos + [me]: text = text.replace(r, "***")
    print("오류", kind.__name__, text[:1500]); sys.stdout.flush()
sys.excepthook = hide
print("학습본", len(repos), "개 가운데 3번째")
print("텐서", to_gguf(snapshot_download(repo, token=api.token, allow_patterns=["adapter_*"]), "/tmp/lora.gguf"))
base = hf_hub_download("unsloth/gemma-4-26B-A4B-it-GGUF", "gemma-4-26B-A4B-it-UD-IQ2_XXS.gguf", token=False)
from llama_cpp import Llama
import llama_cpp
print("llama_cpp", llama_cpp.__version__)
system = open("/tmp/system.txt").read()
asks = ["「寝る」의 사역형은 뭐야?", "「昨日薬を食べました」 자연스러워?"]
out = {}
for name, lora in [("원래", None), ("학습본", "/tmp/lora.gguf")]:
    t = time.time()
    m = Llama(base, n_ctx=2560, n_threads=4, n_batch=256, verbose=False, lora_path=lora)
    print(name, "불러오기", round(time.time() - t), "초", flush=True)
    for q in asks:
        t = time.time()
        r = m.create_chat_completion([{"role": "system", "content": system}, {"role": "user", "content": q}], max_tokens=300, temperature=0)
        out[name, q] = r["choices"][0]["message"]["content"]
        print(f"--- {name} {round(time.time() - t)}초 {q}\n{out[name, q]!r}", flush=True)
    m.close(); del m
print("답이 달라짐", [out["원래", q] != out["학습본", q] for q in asks])

