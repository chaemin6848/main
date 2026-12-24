import json, pathlib, gguf
from safetensors.numpy import load_file

def to_gguf(folder, out):
    """허깅페이스의 학습 파일을 llama.cpp 가 읽는 모양으로 바꾼다"""
    folder = pathlib.Path(folder)
    conf = json.loads((folder / "adapter_config.json").read_text())
    w = gguf.GGUFWriter(str(out), "gemma4")
    w.add_type("adapter")
    w.add_string("adapter.type", "lora")
    w.add_float32("adapter.lora.alpha", float(conf["lora_alpha"]))
    names = {"self_attn.q_proj": "attn_q", "self_attn.k_proj": "attn_k", "self_attn.v_proj": "attn_v", "self_attn.o_proj": "attn_output"}
    tensors = load_file(str(folder / "adapter_model.safetensors"))
    for key, value in sorted(tensors.items()):
        layer, rest = key.split(".layers.")[1].split(".", 1)
        module, side, _ = rest.rsplit(".", 2)          # self_attn.q_proj / lora_A / weight
        w.add_tensor(f"blk.{layer}.{names[module]}.weight.{side.lower()}", value.astype("float32"))
    w.write_header_to_file(); w.write_kv_data_to_file(); w.write_tensors_to_file(); w.close()
    return len(tensors)
