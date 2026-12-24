// 질문 AI 의 예비 Gemma 를 띄울 RunPod 서버리스를 찾고, 없으면 하나 만든다. 설정의 까닭은 README.md
// 시험(eval.mjs host=runpod)이 부른다. 키는 RUNPOD_API_KEY (serverless 쓰기 권한)
export const SPEC = {
  name: "ask-gemma",
  image: "runpod/worker-v1-vllm:v2.33.1",
  type: "QUEUE",
  gpu: { pools: ["AMPERE_24", "ADA_24"], count: 1, minCudaVersion: "13.0" },
  workers: { min: 0, max: 1, idleTimeout: 120, initTimeout: 1800 },   // 최대 1대라 질문이 몰려도 한 대 값만 든다
  scaling: { type: "QUEUE_DELAY", queueDelay: 1 },
  flashboot: "FLASHBOOT",
  timeout: 300000,
  disk: 60,
  env: { MODEL_NAME: "cyankiwi/gemma-4-26B-A4B-it-AWQ-4bit", MAX_MODEL_LEN: "8192", ENFORCE_EAGER: "true", LIMIT_MM_PER_PROMPT: '{"image":0,"audio":0,"video":0}' },
};

// 추가 학습한 파일(LoRA)을 붙인 시험용 서버. 서비스용 서버와 따로 둔다
// HF_TOKEN 주인의 저장소에서 학습 파일이 든 것을 찾는다. 저장소는 공개라서 그 이름을 코드·결과·기록에 남기지 않고 lora1, lora2 로만 부른다
export async function loraSpec() {
  const hf = async (path) => {
    const r = await fetch(`https://huggingface.co/api/${path}`, { headers: { Authorization: `Bearer ${process.env.HF_TOKEN.trim()}` } });
    if (!r.ok) throw new Error(`허깅페이스 ${r.status}`);
    return r.json();
  };
  const me = (await hf("whoami-v2")).name, found = [];
  for (const m of await hf(`models?author=${encodeURIComponent(me)}&limit=50`))
    if ((await hf(`models/${m.id}`)).siblings.some((f) => f.rfilename === "adapter_config.json")) found.push(m.id);
  if (!found.length) throw new Error("학습 파일이 든 저장소를 못 찾음");
  const loras = found.sort().map((path, i) => ({ name: `lora${i + 1}`, path }));
  return { names: loras.map((l) => l.name), secret: [me, ...found], spec: { ...SPEC, name: "ask-lora", env: { ...SPEC.env, HF_TOKEN: process.env.HF_TOKEN.trim(), ENABLE_LORA: "true", MAX_LORAS: String(loras.length), VLLM_EXTRA_ARGS: `--lora-modules ${loras.map((l) => `${l.name}=${l.path}`).join(" ")}` } } };
}

export async function runpodEndpoint(spec = SPEC) {
  if (spec === SPEC && (process.env.RUNPOD_ENDPOINT_ID || "").trim()) return process.env.RUNPOD_ENDPOINT_ID.trim();
  const call = async (method, body, id = "") => {
    const r = await fetch(`https://api.runpod.io/v2/serverless${id}`, { method, headers: { Authorization: `Bearer ${process.env.RUNPOD_API_KEY.trim()}`, "content-type": "application/json" }, body: body && JSON.stringify(body) });
    const t = await r.text();
    if (!r.ok) throw new Error(`서버리스 ${method} ${r.status} ${t.slice(0, 600)}`);
    return t ? JSON.parse(t) : {};
  };
  const list = await call("GET"), all = Array.isArray(list) ? list : list.data || list.items || list.endpoints || list.serverless;
  if (!Array.isArray(all)) throw new Error(`서버 목록 모양이 다름: ${Object.keys(list)}`);   // 목록을 못 읽으면 또 만들지 않는다
  const old = all.find((e) => String(e.name).startsWith(spec.name));   // RunPod 이 이름 뒤에 " -fb" 를 붙이기도 한다
  // 시험용 서버는 설정이 바뀌었으면 지우고 새로 만든다. 서비스용 서버는 지우지 않는다
  const stale = old && spec !== SPEC && Object.keys({ ...old.env, ...spec.env }).some((k) => (old.env || {})[k] !== spec.env[k]);
  if (stale) await call("DELETE", undefined, `/${old.id}`);
  else if (old) return old.id;
  if (spec !== SPEC) spec = { ...spec, name: `${spec.name}-${Date.now().toString(36)}` };   // 지운 서버의 이름은 바로 다시 못 쓴다
  // 계정 등급에 따라 FlashBoot 를 못 쓰면 끄고 만든다
  const made = await call("POST", spec).catch((e) => { if (!/ 409 /.test(e.message)) throw e; return call("POST", { ...spec, flashboot: "OFF" }); });
  console.log("서버를 만듦");
  return made.id;
}
