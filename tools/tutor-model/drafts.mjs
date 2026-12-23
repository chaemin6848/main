// 학습 자료 초안: 공개 모델(Gemma 4 26B, Apache 2.0)이 질문을 만들고 서버와 같은 지시문으로 답한다. 사람이 확인하기 전에는 학습에 쓰지 않는다.
//   OPEN_URL=http://127.0.0.1:8080 PART=0 PARTS=5 node tools/tutor-model/drafts.mjs
// 고쳐서 claude/ 가지에 올리면 .github/workflows/tutor-drafts.yml 이 돌려 drafts/ 에 커밋한다.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { grade } from "../ask-eval/grade.mjs";
import { VARIANTS, dict, tidy, bad } from "../ask-eval/variants.mjs";

const GRAMMAR = {
  N5: "〜てください 〜てもいい 〜てはいけない 〜たい 〜ましょう 〜ないでください 〜から(이유) 〜前に 〜後で 〜ながら",
  N4: "〜てしまう 〜ておく 〜てみる 〜ようになる 〜ことができる 〜なければならない 〜たら 〜ば 〜なら 〜と(조건) 〜ようだ 〜らしい 〜はずだ 〜つもりだ 〜てあげる 〜てくれる 〜てもらう 〜すぎる 〜やすい 〜にくい",
  N3: "〜ために 〜ように 〜うちに 〜たびに 〜ついでに 〜として 〜について 〜によって 〜に対して 〜とは限らない 〜べきだ 〜っぽい 〜がち 〜おかげで 〜せいで 〜ことにする 〜ことになる 〜最中に 〜たばかり 〜まま",
  N2: "〜かねる 〜かねない 〜ものだ 〜ことだ 〜に違いない 〜に過ぎない 〜どころか 〜ばかりか 〜次第 〜つつある 〜ざるを得ない 〜てならない 〜一方だ 〜あげく 〜末に 〜からには 〜にしては 〜わりに 〜をめぐって 〜に応じて",
  N1: "〜ずにはいられない 〜にほかならない 〜や否や 〜そばから 〜ともなると 〜をものともせず 〜なりに 〜んばかりに 〜極まりない 〜に足る",
};
const PAIRS = {
  N5: "寒い/冷たい 知る/分かる 話す/言う 見る/見える 全部/みんな 大きい/大きな",
  N4: "思う/考える 開く/開ける 学ぶ/習う 借りる/貸す うち/家 急に/突然 特に/特別に やっと/ついに",
  N3: "怖い/恐ろしい 悲しい/寂しい 直す/治す 準備/用意 経験/体験 結局/ついに 最近/この頃 せっかく/わざわざ 絶対に/必ず 触る/触れる",
  N2: "余計/余分 徐々に/次第に 案外/意外 あいにく/残念ながら 発展/発達 確保/保障 きっかけ/契機 いきなり/とたんに",
  N1: "概ね/概して 免れる/逃れる 促す/勧める 著しい/甚だしい",
};
const PARTICLE = "を に で へ と も から まで より や の か ね よ だけ しか ずつ".split(" ");
const KEIGO = "전화를 처음 받을 때|상사가 자리에 없다고 알릴 때|손님에게 기다려 달라고 할 때|회의 일정을 미룰 때|이메일 첫인사|이메일 끝인사|자료를 봐 달라고 부탁할 때|선물을 건넬 때|집에 초대받았을 때|명함을 주고받을 때|부탁을 거절할 때|가게 점원이 쓰는 말|면접에서 자기소개|「いただく」와 「くださる」|「伺う」의 쓰임|「拝見する」의 쓰임|「召し上がる」와 「いただく」|「させていただく」를 많이 쓰는 것|「お疲れ様です」의 쓰임|「申し訳ございません」의 쓰임|「存じております」의 쓰임|이중 경어".split("|");
const SAY = "길을 물을 때|식당에서 주문할 때|병원에서 증상을 말할 때|호텔에서 체크인할 때|친구와 약속을 바꿀 때|물건을 교환할 때|아르바이트를 쉬고 싶을 때|집을 구할 때|생일을 축하할 때|날씨 얘기를 할 때|감기에 걸렸다고 할 때|전철에서 물건을 잃어버렸을 때|메뉴를 추천해 달라고 할 때|취미를 말할 때|고마움을 전할 때|사과할 때|응원할 때|택배를 받을 때|사진을 찍어 달라고 할 때|예약을 취소할 때".split("|");
const IDIOM = "気になる 気が進まない 気を遣う 目がない 耳が痛い 口が堅い 顔が広い 手が離せない 足を引っ張る 腹が立つ 腕を磨く 肩を持つ 首を長くする 水に流す 油を売る 一石二鳥 十人十色 石の上にも三年 猿も木から落ちる 花より団子 お世話になる よろしくお願いします 仕方がない 懐かしい もったいない".split(" ");
const READ = "明日 昨日 一人 下手 時計 果物 八百屋 風邪 部屋 今朝 眼鏡 七夕 土産 真面目 相撲 為替 雪崩 田舎 息子 迷子".split(" ");

// [종류, 급수, 씨앗, 질문을 어떻게 만들지]
const each = (o) => Object.entries(o).flatMap(([lv, s]) => s.split(" ").map((x) => [lv, x]));
const LV = ["N5", "N4", "N3", "N2"];
const all = [
  ...each(GRAMMAR).map(([lv, x]) => ["문법", lv, x, `일본어 문법 「${x}」의 뜻이나 쓰임, 헷갈리는 점 가운데 하나를 묻는 질문`]),
  ...each(GRAMMAR).filter((_, i) => i % 2 === 0).map(([lv, x], i) => ["첨삭", lv, x, i % 3 === 2
    ? `문법 「${x}」를 넣어 바르고 자연스럽게 쓴 일본어 문장 하나를 「」 안에 보여 주고, 맞는지 묻는 질문`
    : `문법 「${x}」를 쓰다가 한국인이 자주 하는 실수가 하나 들어간 일본어 문장을 「」 안에 보여 주고, 맞는지 묻는 질문. 틀렸다는 사실은 말하지 않는다`]),
  ...each(PAIRS).map(([lv, x]) => ["뉘앙스", lv, x, `「${x.split("/").join("」와 「")}」의 차이를 묻는 질문`]),
  ...PARTICLE.map((x) => ["조사", "N5", x, `일본어 조사 「${x}」의 쓰임 가운데 한국인이 헷갈리는 점 하나를 묻는 질문. 헷갈리는 짧은 일본어 예를 하나 넣는다`]),
  ...KEIGO.map((x) => ["경어", "N2", x, `일본어 경어에 관한 질문. 주제: ${x}`]),
  ...SAY.map((x, i) => ["작문", LV[i % 4], x, `한국어 문장 하나를 일본어로 어떻게 말하는지 묻는 질문. 상황: ${x}. 옮길 한국어 문장을 큰따옴표 안에 넣는다`]),
  ...IDIOM.map((x) => ["해석", "N3", x, `「${x}」가 무슨 뜻이고 언제 쓰는지 묻는 질문. 가끔은 글자 그대로의 뜻이냐고 묻는다`]),
  ...READ.map((x) => ["읽기", "N4", x, `「${x}」를 어떻게 읽는지 묻는 질문`]),
];
const exam = JSON.parse(readFileSync(new URL("../ask-eval/questions.json", import.meta.url), "utf8")).map((q) => q.q).join("\n");
const bare = (x) => x.replace(/〜|\(.*\)/g, "");
const seeds = all.filter(([kind, , x]) => kind === "조사" || kind === "작문" || kind === "경어" || !x.split("/").every((y) => bare(y).length > 1 && exam.includes(bare(y))));

const URL_ = process.env.OPEN_URL, PART = Number(process.env.PART || 0), PARTS = Number(process.env.PARTS || 1);
const mine = seeds.map((s, i) => [i, ...s]).filter(([i]) => i % PARTS === PART);
if (!URL_) { console.log(`초안 ${seeds.length}개. OPEN_URL 이 없어 목록만 셈`); process.exit(0); }

async function say(messages, temperature, seed) {
  const r = await fetch(`${URL_}/v1/chat/completions`, {
    method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(290000),
    body: JSON.stringify({ messages, max_tokens: 700, temperature, seed, chat_template_kwargs: { enable_thinking: false } }),
  });
  const c = (await r.json()).choices?.[0];
  if (!c || c.finish_reason !== "stop") throw new Error(`답이 끝나지 않음 ${r.status}`);
  return c.message.content.trim();
}
const ASK = (how, level) => `한국어를 쓰는 일본어 학습자(${level})가 휴대폰 채팅창에 선생님에게 보낼 질문을 하나만 쓴다.
질문 내용: ${how}
- 실제 사람이 짧게 치듯이 한국어로 한 문장, 많아도 두 문장. 60자 안팎.
- 한국어로 자연스럽게. 일본어는 「」 안에만.
- 답이나 설명, 인사, 따옴표로 감싸기, 번호는 쓰지 않는다. 질문만 쓴다.`;

const rows = [];
const dir = new URL("./drafts/", import.meta.url);
mkdirSync(dir, { recursive: true });
for (const [i, kind, level, seed, how] of mine) {
  const id = `d${String(i + 1).padStart(3, "0")}`;
  try {
    const q = (await say([{ role: "user", content: ASK(how, level) }], 0.8, i + 1)).replace(/^["“]|["”]$/g, "").trim();
    const m = [{ role: "user", content: q }];
    let a, v;
    for (let n = 1; n <= 2; n++) {   // 모양이 어긋나면 한 번 더
      a = tidy(await say([{ role: "system", content: VARIANTS.now.system(m, level) }, ...m], n === 1 ? 0.3 : 0.7, n));
      v = grade({ must: [], not: [], off: false }, a, dict);
      v.fails = v.fails.filter((f) => f !== "설명이 일본어");
      if (bad(a)) v.fails.push("한국어 설명이 모자람");
      if (!v.fails.length && !v.badReadings.length) break;
    }
    rows.push({ id, kind, q, a, level, source: "gemma", by: "gemma-4-26b-a4b", seed, notes: [...v.fails, ...v.badReadings.map((b) => `읽기 확인: ${b}`)] });
    console.log(id, kind, q, v.fails.join(" / "));
  } catch (e) { console.log(id, "실패", String(e).slice(0, 100)); }
  writeFileSync(new URL(`part${PART}.jsonl`, dir), rows.map((r) => JSON.stringify(r) + "\n").join(""));
}
console.log(`${rows.length}/${mine.length}`);
