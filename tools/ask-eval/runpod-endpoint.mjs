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

export async function runpodEndpoint() {
  if ((process.env.RUNPOD_ENDPOINT_ID || "").trim()) return process.env.RUNPOD_ENDPOINT_ID.trim();
  const call = async (method, body) => {
    const r = await fetch("https://api.runpod.io/v2/serverless", { method, headers: { Authorization: `Bearer ${process.env.RUNPOD_API_KEY.trim()}`, "content-type": "application/json" }, body: body && JSON.stringify(body) });
    const t = await r.text();
    if (!r.ok) throw new Error(`서버리스 ${method} ${r.status} ${t.slice(0, 600)}`);
    return JSON.parse(t);
  };
  const list = await call("GET"), all = Array.isArray(list) ? list : list.data || list.items || list.endpoints || list.serverless;
  if (!Array.isArray(all)) throw new Error(`서버 목록 모양이 다름: ${Object.keys(list)}`);   // 목록을 못 읽으면 또 만들지 않는다
  const old = all.find((e) => String(e.name).startsWith(SPEC.name));   // RunPod 이 이름 뒤에 " -fb" 를 붙이기도 한다
  if (old) return old.id;
  // 계정 등급에 따라 FlashBoot 를 못 쓰면 끄고 만든다
  const made = await call("POST", SPEC).catch((e) => { if (!/ 409 /.test(e.message)) throw e; return call("POST", { ...SPEC, flashboot: "OFF" }); });
  console.log("서버를 만듦");
  return made.id;
}
