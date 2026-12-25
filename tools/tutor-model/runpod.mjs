// RunPod 서버리스를 잠깐 만들어 쓰고 지운다. write.mjs 와 recheck.mjs 가 함께 쓴다
//   const pod = serverless(SPEC, KEY, 시간 한도 ms); await pod.open(); await pod.ask({ messages, max_tokens, … }); await pod.clean();
// 시간 한도는 open() 을 부른 때부터 센다. 지나면 하던 것도 멈춘다
const REST = process.env.RUNPOD_REST || "https://api.runpod.io/v2/serverless", RUN = process.env.RUNPOD_RUN || "https://api.runpod.ai/v2";   // 시험할 때만 바꾼다
const sleep = (ms) => new Promise((s) => setTimeout(s, ms));

export function serverless(SPEC, KEY, MAX) {
  const head = { Authorization: `Bearer ${KEY}`, "content-type": "application/json" }, use = { in: 0, out: 0 };
  const pod = { start: Date.now(), use, late: () => Date.now() > pod.start + MAX, open, ask, clean };
  let BASE = "";
  async function api(method, body, id = "") {
    const r = await fetch(`${REST}${id}`, { method, headers: head, body: body && JSON.stringify(body) }), t = await r.text();
    if (!r.ok) throw new Error(`서버리스 ${method} ${r.status} ${t.slice(0, 300)}`);
    return t ? JSON.parse(t) : {};
  }
  async function mine() {
    const list = await api("GET"), all = Array.isArray(list) ? list : list.data || list.items || list.endpoints || list.serverless;
    if (!Array.isArray(all)) throw new Error("서버 목록 모양이 다름");
    return all.filter((e) => String(e.name).startsWith(SPEC.name)).map((e) => e.id);
  }
  async function open() {
    let id = (await mine())[0];
    pod.start = Date.now();
    if (!id) {   // 지운 서버의 이름은 한동안 다시 못 쓰므로 뒤에 시각을 붙인다
      const spec = { ...SPEC, name: `${SPEC.name}-${Date.now().toString(36)}` };
      id = (await api("POST", spec).catch((e) => { if (!/ 409 /.test(e.message)) throw e; return api("POST", { ...spec, flashboot: "OFF" }); })).id;
    }
    BASE = `${RUN}/${id}`;
  }
  async function clean() {   // 지우고, 목록에서 사라졌는지까지 본다
    for (let t = 0; t < 5; t++) {
      try {
        const left = await mine();
        if (!left.length) { console.log(`확인: RunPod 에 ${SPEC.name} 서버가 없음`); return true; }
        for (const id of left) await api("DELETE", undefined, `/${id}`);
      } catch (e) { console.log("서버 정리 다시 시도", e.message); }
      await sleep(t ? 5000 : 1000);
    }
    console.log(`서버를 지웠는지 확인하지 못함. RunPod 콘솔에서 ${SPEC.name} 를 지워 주세요`);
    return false;
  }
  async function ask(input, wait = 8 * 60000) {   // 답 글을 돌려준다
    const until = Math.min(Date.now() + wait, pod.start + MAX);
    let r, b;
    for (let t = 0; ; t++) {   // 보내기: 잠깐 막힌 것은 다시
      r = await fetch(`${BASE}/run`, { method: "POST", headers: head, body: JSON.stringify({ input: { openai_route: "/v1/chat/completions", openai_input: { model: SPEC.env.MODEL_NAME, ...input } } }) }).catch(() => null);
      if (r && r.ok) break;
      if (t >= 4 || pod.late() || (r && r.status < 500 && r.status !== 429)) throw new Error(`runpod ${r ? r.status : "연결"}`);
      await sleep(2000 * (t + 1));
    }
    b = await r.json();
    const id = b.id;
    while (["IN_QUEUE", "IN_PROGRESS"].includes(b.status) && Date.now() < until) {
      await sleep(1500);
      r = await fetch(`${BASE}/status/${id}`, { headers: head }).catch(() => null);
      if (r && r.ok) b = await r.json();
      else if (r && r.status < 500 && r.status !== 429) throw new Error(`runpod ${r.status}`);
    }
    const o = Array.isArray(b.output) ? b.output[0] : b.output, c = o && o.choices && o.choices[0];
    if (b.status !== "COMPLETED" || !c) {
      await fetch(`${BASE}/cancel/${id}`, { method: "POST", headers: head }).catch(() => {});
      throw new Error(pod.late() ? "시간 한도" : `runpod ${b.status}`);
    }
    use.in += (o.usage && o.usage.prompt_tokens) || 0; use.out += (o.usage && o.usage.completion_tokens) || 0;
    if (c.finish_reason === "length") throw new Error("답이 잘림");
    return (c.message.content || "").trim();
  }
  return pod;
}
