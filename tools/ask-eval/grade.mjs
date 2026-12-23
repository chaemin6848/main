// 답 하나를 자동으로 채점한다 (AI 를 쓰지 않음). 뜻이 정말 맞는지는 사람이 results 를 읽고 본다.
const HAN = /[가-힣]/g, JP = /[ぁ-んァ-ヶ一-龯々]/g, KANJI = "一-龯々";
const n = (s, re) => (s.match(re) || []).length;

export function grade(item, raw, dict) {
  const off = /^\s*\[OFF\]/.test(raw), text = raw.replace(/^\s*\[OFF\]\s*/, "");
  const f = [];
  if (item.off) return { fails: off ? [] : ["주제 밖인데 답함"], chars: text.length, badReadings: [] };
  if (off) return { fails: ["받아야 할 질문을 거절"], chars: text.length, badReadings: [] };
  const plain = text.replace(/[((][ぁ-んァ-ヶー・、\s]+[))]/g, "").replace(/\*\*/g, "");   // 읽기와 꾸밈을 뺀 글 (借(か)りた → 借りた)
  for (const p of item.must) if (!new RegExp(p).test(text) && !new RegExp(p).test(plain)) f.push(`빠짐: ${p}`);
  for (const p of item.not) if (new RegExp(p).test(text)) f.push(`틀린 말: ${p}`);
  // 설명이 한국어인가: 첫 줄에 한글이 있고, 한글 없이 긴 일본어만 이어지는 줄이 절반을 넘지 않음
  const lines = text.split("\n").map((s) => s.trim()).filter(Boolean);
  const jpOnly = lines.filter((l) => n(l, JP) >= 12 && n(l, HAN) < 3).length;
  if (jpOnly > lines.length / 2 || n(text, HAN) < 25) f.push("설명이 일본어");
  // 읽기를 뺀 글자 수. 버튼 질문은 대화·비교라 조금 길어도 됨
  const chars = plain.length;
  if (chars > (item.long ? 420 : 320)) f.push(`김: ${chars}자`);
  if (/^#{1,6}\s|^\s*\|.*\||```/m.test(text)) f.push("모양: 제목·표·코드");
  if (/([ぁ-んァ-ヶー]{2,})[((]\1[))]/.test(text)) f.push("가나에 같은 읽기");
  if (new RegExp(`[${KANJI}]`).test(text) && !/[((][ぁ-んー]+/.test(text)) f.push("읽기 없음");
  if (/\b(Wait|Hmm|Let me|Actually|I need|I should|Correct)\b|\(정정\)|바로잡아요\.$/m.test(text)) f.push("혼잣말이 섞임");
  // 「단어(읽기)」를 단어장과 맞춰 봄. 단어장에 읽기가 하나만 있는 말은 틀리지 않아도 걸릴 수 있어 점수에 넣지 않고 따로 모은다
  const badReadings = [];
  for (const m of text.matchAll(new RegExp(`([${KANJI}][${KANJI}ぁ-ん]*)[((]([ぁ-んー]+)[))]`, "g"))) {
    if (m[1].length === 1 && /[ぁ-ん]/.test(text[m.index + m[0].length] || "")) continue;   // 食(た)べる 처럼 한 글자에 단 것
    const hits = dict.words.get(m[1]);
    if (hits && !hits.some((h) => h.reading.split(/[;/・、\s]+/).includes(m[2]))) badReadings.push(`${m[1]}(${m[2]}) ≠ ${hits.map((h) => h.reading).join("/")}`);
  }
  return { fails: f, chars, badReadings };
}
