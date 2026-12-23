// 단어 한 장 웹 멤버십 칸: 상태·가입·해지. 플러스 화면(/japanese/plus/)과 마이페이지(/mypage/)가 함께 쓴다. 모양은 /shared/plusbox.css (.nd-plus).
//   mountPlus({ box, msg, from, login })  from: 카드 등록 뒤 돌아올 곳("mypage" 또는 없음), login: 로그인 버튼을 눌렀을 때
// 한국어 화면에서만 쓴다. /shared/payconfig.js 를 먼저 불러와야 한다. 서버는 worker/index.js 의 /api/pay/*, 설정은 /shared/payconfig.js (window.NDPay).
// 가입: 요금제·이름·전화번호 → 서버가 준 페이앱 카드 등록 화면(payurl)으로 이동 → 카드가 등록되면 페이앱이 서버에 알리고 서버가 첫 결제
// 돌아오는 주소(?card=1)에는 결과가 실려 오지 않아서, 서버의 /me 에 signup 상태를 물어 가며 기다린다.
import { onUser, idToken } from "/shared/account.js";
import "/shared/plusweb.js";

const P = window.NDPay;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const date = (ms) => new Date(ms).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" });
const GO = "카드 등록하고 결제하기";

export function mountPlus({ box, msg: msgEl, from = "", login = () => { if (window.ND && ND.openLogin) ND.openLogin(); } }) {
  function say(text, ok) {
    msgEl.innerHTML = text ? `<p class="msg ${ok ? "ok" : "err"}">${esc(text)}</p>` : "";
    if (text) msgEl.scrollIntoView({ block: "nearest" });   // 긴 가입 칸 아래에서 눌러도 안내가 보이게
  }

  async function api(path, body) {
    const t = await idToken();
    const r = await fetch(`${P.api}${path}`, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${t}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(d.error || "잠시 뒤에 다시 해 주세요."); e.code = d.code; e.status = r.status; throw e; }
    return d;
  }

  async function startSignup(form) {
    const data = new FormData(form), go = form.querySelector("[type=submit]");
    const phone = String(data.get("phone") || "").replace(/\D/g, "");
    if (!String(data.get("name") || "").trim()) { say("이름을 적어 주세요."); form.elements.name.focus(); return; }
    if (!/^01[016789]\d{7,8}$/.test(phone)) { say("휴대전화 번호를 확인해 주세요."); form.elements.phone.focus(); return; }
    if (!form.elements.agree.checked) { say("자동 결제 안내를 확인하고 체크해 주세요."); form.elements.agree.focus(); return; }
    say(""); go.disabled = true; go.textContent = "카드 등록 화면을 여는 중…";
    try { location.href = (await api("/subscribe", { plan: data.get("plan"), name: data.get("name"), phone, from })).payurl; }
    catch (e) { say(e.message); go.disabled = false; go.textContent = GO; }
  }
  // 요금 칸. 열리기 전에는 고를 수 없는 버튼 대신 예정 요금만 보인다
  function priceBox() {
    const plans = document.createElement("div"), open = P.ready();
    plans.innerHTML = `<h2>${open ? "요금" : "출시 예정 요금"}</h2><dl class="prices">` +
      ["yearly", "monthly"].map((k) => { const x = P.plans[k]; return `<dt>${x.label}</dt><dd><b>${x.price}</b>${open ? ` ${x.every} 자동 결제` : ""}${x.note ? " · " + x.note : ""}</dd>`; }).join("") + "</dl>" +
      `<p class="why">앱(Google Play)에서는 월 ${P.app.monthly} · 연 ${P.app.yearly}이에요. 앱 결제는 수수료가 더 높아서 웹이 더 싸요. 혜택은 같아요.</p>`;
    return plans;
  }

  function paintLogin() {
    box.replaceChildren();
    // 요금은 로그인하기 전에 먼저 보여 준다. 웹 결제가 열리기 전(P.ready()가 거짓)에는 로그인도 권하지 않는다
    box.append(priceBox());
    if (!P.ready()) {
      const have = document.createElement("p"); have.className = "fine"; have.textContent = "이미 앱에서 플러스를 쓰고 있다면 로그인해서 상태를 볼 수 있어요. ";
      const link = document.createElement("button"); link.type = "button"; link.className = "linklike"; link.textContent = "로그인";
      link.addEventListener("click", login);
      have.append(link); box.append(have);
      return;
    }
    const p = document.createElement("p"); p.textContent = "멤버십은 계정에 기록돼요. 먼저 로그인해 주세요. 앱에서도 같은 계정으로 로그인하면 플러스가 켜져요.";
    // 로그인 상자는 위쪽 메뉴(nav.js)의 것을 그대로 연다. 로그인되면 onUser가 다시 그린다
    const b = document.createElement("button"); b.type = "button"; b.className = "btn primary"; b.textContent = "로그인하기";
    b.addEventListener("click", login);
    box.append(p, b);
  }

  function paint(me, user) {
    const now = Date.now(), active = me.plusUntil > now, web = me.webUntil > now, play = me.playUntil > now;
    let html = "";
    if (active) {
      html += `<dl><dt>상태</dt><dd>${play && !web ? "앱(Google Play) 구독으로 플러스 사용 중" : "플러스 사용 중"}</dd>`;
      html += `<dt>${me.renews ? "다음 결제" : "끝나는 날"}</dt><dd>${date(me.renews ? me.nextChargeAt : me.plusUntil)}</dd>`;
      if (web && me.plan && P.plans[me.plan]) html += `<dt>요금제</dt><dd>${P.plans[me.plan].label} ${P.plans[me.plan].price}</dd>`;
      if (web && me.card) html += `<dt>카드</dt><dd>${esc(me.card)}</dd>`;
      html += `</dl>`;
      if (web && me.renews) html += `<button type="button" class="btn" data-act="cancel">멤버십 해지 (다음 결제부터 멈춤)</button>`;
      else if (web) html += `<p>자동 결제가 꺼져 있어요. ${date(me.plusUntil)}까지 쓸 수 있어요.</p>${me.canResume ? '<button type="button" class="btn primary" data-act="resume">자동 결제 다시 켜기</button>' : ""}`;
      else html += `<p class="fine">구독 관리와 해지는 Google Play 의 정기 결제에서 할 수 있어요.</p>`;
      box.innerHTML = html;
    } else if (!P.ready() && !me.canJoin) {   // canJoin: 열기 전에 시험하는 계정(Worker 의 PAY_TESTERS)
      box.replaceChildren(priceBox());
      return;
    } else if (me.signup && me.signup.status === "charging" && now < me.signup.at + 2 * 3600000) {
      box.innerHTML = `<p>카드는 등록됐고 결제 결과를 확인하고 있어요. 두 번 결제되지 않으니 잠시 뒤에 다시 확인해 주세요.</p><button type="button" class="btn" data-again>다시 확인하기</button>`;
      box.querySelector("[data-again]").addEventListener("click", () => load(user));
      return;
    } else {
      html += `<form class="join" novalidate><fieldset><legend>요금제를 골라 주세요</legend>`;
      html += ["yearly", "monthly"].map((k, i) => {
        const x = P.plans[k];
        return `<label class="plan"><input type="radio" name="plan" value="${k}"${i === 0 ? " checked" : ""}><span><b>${x.label} ${x.price}</b><small>${x.every} 자동 결제${x.note ? " · " + x.note : ""}</small></span></label>`;
      }).join("") + `</fieldset>`;
      html += `<label class="f">이름<input name="name" autocomplete="name" maxlength="30" required></label>`;
      html += `<label class="f">휴대전화 번호<input name="phone" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="13" placeholder="01012345678" required></label>`;
      html += `<p class="fine">이름과 번호는 카드 등록과 결제 안내에 필요해서 결제 회사인 페이앱에 전달돼요. 카드 정보는 다음 화면에서 페이앱에 직접 입력해요. <a href="/privacy" target="_blank" rel="noopener">개인정보처리방침</a></p>`;
      html += `<label class="agree"><input type="checkbox" name="agree"> <span>카드를 등록하면 바로 첫 결제가 되고, 고른 주기마다 자동으로 결제되는 것과 해지 방법(이 화면에서 언제든), <a href="/refund" target="_blank" rel="noopener">환불 정책</a>을 확인했어요.</span></label>`;
      html += `<button type="submit" class="btn primary wide">${GO}</button></form>`;
      box.innerHTML = html;
      box.querySelector("form").addEventListener("submit", (e) => { e.preventDefault(); startSignup(e.target); });
    }
    const act = box.querySelector("[data-act]");
    if (act) act.addEventListener("click", async () => {
      const cancel = act.dataset.act === "cancel";
      if (cancel && !confirm(`해지하면 다음 결제부터 멈추고, ${date(me.plusUntil)}까지는 그대로 쓸 수 있어요. 해지할까요?`)) return;
      act.disabled = true;
      try { await api(cancel ? "/cancel" : "/resume", {}); say(cancel ? "해지했어요. 다음 결제는 없어요." : "자동 결제를 다시 켰어요.", true); load(user); }
      catch (e) { say(e.message); act.disabled = false; }
    });
  }

  let busy = false;
  async function load(user) {
    try { paint(await api("/me"), user); }
    catch (e) {
      if (e.code === "not-configured") { paint({ plusUntil: 0, webUntil: 0, playUntil: 0 }, user); return; }
      box.innerHTML = `<p>${esc(e.message)}</p>`;
    }
  }

  // 카드 등록 화면에서 돌아왔을 때: 서버가 페이앱의 통보를 받아 첫 결제를 마칠 때까지 기다린다
  async function finish() {
    if (!new URLSearchParams(location.search).get("card")) return;
    history.replaceState(null, "", location.pathname);
    box.innerHTML = "<p>카드 등록과 결제를 확인하는 중이에요. 잠시만 기다려 주세요…</p>";
    busy = true;
    // 카드를 등록하지 않고 돌아온 사람은 15초, 결제가 시작된 사람은 45초까지
    for (let t = 0; t < 45; t += 3) {
      let me = null;
      try { me = await api("/me"); } catch (e) {}
      const s = me && me.signup && me.signup.status;
      if (s === "paid") { say(`가입했어요! ${date(me.plusUntil)}까지 플러스를 쓸 수 있고, 그날 다음 결제가 돼요. 앱에서도 같은 계정으로 로그인하면 켜져요.`, true); break; }
      if (s === "failed") { say(`결제하지 못했어요. ${me.signup.error}`); break; }
      if (s === "card" && t >= 15) { say("카드 등록이 확인되지 않았어요. 등록을 마쳤다면 잠시 뒤에 이 화면을 새로고침해 주세요. 그만뒀다면 결제된 것은 없어요."); break; }
      await new Promise((ok) => setTimeout(ok, 3000));
    }
    busy = false;
  }

  let started = false, last = null;
  onUser(async (u) => {
    last = u;
    if (!u) { say(""); paintLogin(); return; }
    if (!started) { started = true; await finish(); }
    if (!busy) load(u);
  });
  // 카드 등록 화면에서 '뒤로'로 돌아오면 멈춘 화면이 그대로 나오므로 다시 그린다
  window.addEventListener("pageshow", (e) => { if (e.persisted && last && !busy) load(last); });
}
