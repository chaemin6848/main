// 단어 한 장 웹 멤버십 칸: 상태·가입·해지. 플러스 화면(/japanese/plus/)과 마이페이지(/mypage/)가 함께 쓴다. 모양은 /shared/plusbox.css (.nd-plus).
//   mountPlus({ box, msg, from, login })  from: 결제 뒤 돌아올 곳("mypage" 또는 없음), login: 로그인 버튼을 눌렀을 때
// 한국어 화면에서만 쓴다. /shared/payconfig.js 를 먼저 불러와야 한다. 서버는 worker/index.js 의 /api/pay/*, 설정은 /shared/payconfig.js (window.NDPay).
// 가입: 요금제·이름·전화번호 → 서버가 준 페이앱 결제 화면(payurl)으로 이동 → 결제되면 페이앱이 서버에 알림
// 돌아오는 주소(?pay=1)에는 결과가 실려 오지 않아서, 서버의 /me 에 signup 상태를 물어 가며 기다린다.
import { onUser, idToken, member } from "/shared/account.js";
import "/shared/plusweb.js";

const P = window.NDPay;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const date = (ms) => new Date(ms).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" });
const GO = "결제하기";
// 통계의 결제 시작·완료 이벤트(/shared/google-tags.js 가 듣는다). 이름·전화번호·계정·카드 정보는 넘기지 않는다
const tell = (type, plan, id) => { try { window.dispatchEvent(new CustomEvent(type, { detail: { plan, amount: P.plans[plan].amount, id } })); } catch (e) {} };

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
    if (!form.elements.agree.checked) { say("결제 안내를 확인하고 체크해 주세요."); form.elements.agree.focus(); return; }
    say(""); go.disabled = true; go.textContent = "결제 화면을 여는 중…";
    try {
      const { payurl } = await api("/subscribe", { plan: data.get("plan"), name: data.get("name"), phone, from });
      tell("nd:checkout", data.get("plan"));
      location.href = payurl;
    }
    catch (e) { say(e.message); go.disabled = false; go.textContent = GO; }
  }
  // 요금 칸. 열리기 전에는 고를 수 없는 버튼 대신 예정 요금만 보인다
  function priceBox() {
    const plans = document.createElement("div"), open = P.ready();
    plans.innerHTML = `<h2>${open ? "요금" : "출시 예정 요금"}</h2><dl class="prices">` +
      ["yearly", "monthly"].map((k) => { const x = P.plans[k]; return `<dt>${x.label}</dt><dd><b>${x.price}</b>${open ? ` ${x.pay}` : ""}${x.note ? " · " + x.note : ""}</dd>`; }).join("") + "</dl>" +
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
      html += `<dl><dt>상태</dt><dd>${play && !web ? "앱(Google Play) 구독으로 플러스 사용 중" : !web ? (me.freeUntil > now ? "출시 혜택으로 플러스 사용 중" : "선물받은 플러스 사용 중") : "플러스 사용 중"}</dd>`;
      html += `<dt>${me.renews ? "다음 결제" : "끝나는 날"}</dt><dd>${date(me.renews ? me.nextChargeAt : me.plusUntil)}</dd>`;
      if (web && me.plan && P.plans[me.plan]) html += `<dt>요금제</dt><dd>${P.plans[me.plan].label} ${P.plans[me.plan].price}</dd>`;
      if (web && me.card) html += `<dt>카드</dt><dd>${esc(me.card)}</dd>`;
      html += `</dl>`;
      if (web && me.renews) html += `<button type="button" class="btn" data-act="cancel">멤버십 해지 (다음 결제부터 멈춤)</button>`;
      else if (web) html += `<p>${me.plan === "yearly" ? "1년 이용권이라 자동으로 다시 결제되지 않아요." : "자동 결제가 꺼져 있어요."} ${date(me.plusUntil)}까지 쓸 수 있어요.</p>${me.canResume ? '<button type="button" class="btn primary" data-act="resume">자동 결제 다시 켜기</button>' : ""}`;
      else if (!play) html += `<p>무료 기간이 끝나도 자동으로 결제되지 않아요.</p>`;
      else html += `<p class="fine">구독 관리와 해지는 Google Play 의 정기 결제에서 할 수 있어요.</p>`;
      box.innerHTML = html;
    } else if (!P.ready() && !me.canJoin) {   // canJoin: 열기 전에 시험하는 계정(Worker 의 PAY_TESTERS)
      box.replaceChildren(priceBox());
      return;
    } else {
      html += `<form class="join" novalidate><fieldset><legend>요금제를 골라 주세요</legend>`;
      html += ["yearly", "monthly"].map((k, i) => {
        const x = P.plans[k];
        return `<label class="plan"><input type="radio" name="plan" value="${k}"${i === 0 ? " checked" : ""}><span><b>${x.label} ${x.price}</b><small>${x.pay}${x.note ? " · " + x.note : ""}</small></span></label>`;
      }).join("") + `</fieldset>`;
      html += `<label class="f">이름<input name="name" autocomplete="name" maxlength="30" required></label>`;
      html += `<label class="f">휴대전화 번호<input name="phone" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="13" placeholder="01012345678" required></label>`;
      html += `<p class="fine">이름과 번호는 결제에 필요해서 결제 회사인 페이앱에 전달돼요. 카드 정보는 다음 화면에서 페이앱에 직접 입력해요. <a href="/privacy" target="_blank" rel="noopener">개인정보처리방침</a></p>`;
      html += `<label class="agree"><input type="checkbox" name="agree"> <span>월간은 해지할 때까지 매달 자동으로 결제되고 이 화면에서 언제든 해지할 수 있는 것, 연간은 한 번 결제하고 1년 뒤 끝나는 것, <a href="/refund" target="_blank" rel="noopener">환불 정책</a>을 확인했어요.</span></label>`;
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

  // 결제 화면에서 돌아왔을 때: 서버가 페이앱의 결제 통보를 받을 때까지 기다린다
  async function finish() {
    if (!new URLSearchParams(location.search).get("pay")) return;
    history.replaceState(null, "", location.pathname);
    box.innerHTML = "<p>결제를 확인하는 중이에요. 잠시만 기다려 주세요…</p>";
    busy = true;
    for (let t = 0; t < 30; t += 3) {
      let me = null;
      try { me = await api("/me"); } catch (e) {}
      const s = me && me.signup && me.signup.status;
      if (s === "paid") { tell("nd:purchase", me.signup.plan, me.signup.id); say(`가입했어요! ${date(me.plusUntil)}까지 플러스를 쓸 수 있어요.${me.renews ? ` 다음 결제일은 ${date(me.nextChargeAt)}이에요.` : ""} 앱에서도 같은 계정으로 로그인하면 켜져요.`, true); break; }
      if (t >= 27) say("결제가 아직 확인되지 않았어요. 결제를 마쳤다면 다시 결제하지 말고 잠시 뒤에 이 화면을 새로고침해 주세요. 그만뒀다면 결제된 것은 없어요.");
      await new Promise((ok) => setTimeout(ok, 3000));
    }
    busy = false;
  }

  let started = false, last = null;
  onUser(async (u) => {
    last = u;
    if (!u) { say(""); paintLogin(); return; }
    if (!started) { started = true; await finish(); }
    // 멤버십으로 바로 온 신규 가입자도 결제 선택 전에 무료 기간을 먼저 확인한다.
    try { await member(); }
    catch {
      // 회원 조회 장애 중에도 기존 구독을 관리할 수 있어야 한다.
      const me = await api("/me").catch(() => null);
      if (last !== u) return;
      if (me && me.plusUntil > Date.now()) paint(me, u);
      else box.innerHTML = '<p>무료 혜택을 확인하지 못했어요. <a href="">다시 시도하기</a></p>';
      return;
    }
    if (last !== u) return;
    if (!busy) load(u);
  });
  // 결제 화면에서 '뒤로'로 돌아오면 멈춘 화면이 그대로 나오므로 다시 그린다
  window.addEventListener("pageshow", (e) => { if (e.persisted && last && !busy) load(last); });
}
