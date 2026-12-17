/* 히라가나·가타카나 단원 자료 (window.NDKana)
   - 급수처럼 "HIRA"(히라가나)·"KATA"(가타카나) 두 묶음, 단원은 행(줄) 순서: 기본 50음 → 탁음·반탁음 → 요음
   - 글자 하나가 단어 하나: { level, word:"あ", reading:"a"(로마자), korean:"아"(한글 소리), kana:true }
   - 단원 학습(외우기 → 사지선다 → 뜻 맞추기 → 입력)은 일본어 단어 단원과 같은 흐름 (/shared/unitsteps.js, quizsession.js) */
(function () {
  // [히라가나, 로마자, 한글 소리] — 같은 소리가 둘인 글자(じ/ぢ, ず/づ, お/を)는 로마자로 구별한다
  const ROWS = {
    a: [["あ", "a", "아"], ["い", "i", "이"], ["う", "u", "우"], ["え", "e", "에"], ["お", "o", "오"]],
    ka: [["か", "ka", "카"], ["き", "ki", "키"], ["く", "ku", "쿠"], ["け", "ke", "케"], ["こ", "ko", "코"]],
    sa: [["さ", "sa", "사"], ["し", "shi", "시"], ["す", "su", "스"], ["せ", "se", "세"], ["そ", "so", "소"]],
    ta: [["た", "ta", "타"], ["ち", "chi", "치"], ["つ", "tsu", "츠"], ["て", "te", "테"], ["と", "to", "토"]],
    na: [["な", "na", "나"], ["に", "ni", "니"], ["ぬ", "nu", "누"], ["ね", "ne", "네"], ["の", "no", "노"]],
    ha: [["は", "ha", "하"], ["ひ", "hi", "히"], ["ふ", "fu", "후"], ["へ", "he", "헤"], ["ほ", "ho", "호"]],
    ma: [["ま", "ma", "마"], ["み", "mi", "미"], ["む", "mu", "무"], ["め", "me", "메"], ["も", "mo", "모"]],
    ya: [["や", "ya", "야"], ["ゆ", "yu", "유"], ["よ", "yo", "요"]],
    ra: [["ら", "ra", "라"], ["り", "ri", "리"], ["る", "ru", "루"], ["れ", "re", "레"], ["ろ", "ro", "로"]],
    wa: [["わ", "wa", "와"], ["を", "wo", "오"], ["ん", "n", "응"]],
    ga: [["が", "ga", "가"], ["ぎ", "gi", "기"], ["ぐ", "gu", "구"], ["げ", "ge", "게"], ["ご", "go", "고"]],
    za: [["ざ", "za", "자"], ["じ", "ji", "지"], ["ず", "zu", "즈"], ["ぜ", "ze", "제"], ["ぞ", "zo", "조"]],
    da: [["だ", "da", "다"], ["ぢ", "di", "지"], ["づ", "du", "즈"], ["で", "de", "데"], ["ど", "do", "도"]],
    ba: [["ば", "ba", "바"], ["び", "bi", "비"], ["ぶ", "bu", "부"], ["べ", "be", "베"], ["ぼ", "bo", "보"]],
    pa: [["ぱ", "pa", "파"], ["ぴ", "pi", "피"], ["ぷ", "pu", "푸"], ["ぺ", "pe", "페"], ["ぽ", "po", "포"]]
  };
  // 요음: 자음 줄의 い단 글자 + 작은 ゃゅょ
  const YOON1 = [["き", "ky", "캬", "큐", "쿄"], ["し", "sh", "샤", "슈", "쇼"], ["ち", "ch", "챠", "츄", "쵸"], ["に", "ny", "냐", "뉴", "뇨"],
    ["ひ", "hy", "햐", "휴", "효"], ["み", "my", "먀", "뮤", "묘"], ["り", "ry", "랴", "류", "료"]];
  const YOON2 = [["ぎ", "gy", "갸", "규", "교"], ["じ", "j", "자", "주", "조"], ["び", "by", "뱌", "뷰", "뵤"], ["ぴ", "py", "퍄", "퓨", "표"]];
  const yoon = (list) => list.flatMap(([k, r, a, u, o]) => [[k + "ゃ", r + "a", a], [k + "ゅ", r + "u", u], [k + "ょ", r + "o", o]]);
  // [제목(급수 이름 뒤), 묶음(유형), 글자들]
  const LESSONS = [
    ["あ행·か행", "기본 글자", [...ROWS.a, ...ROWS.ka]],
    ["さ행·た행", "기본 글자", [...ROWS.sa, ...ROWS.ta]],
    ["な행·は행", "기본 글자", [...ROWS.na, ...ROWS.ha]],
    ["ま행·や행", "기본 글자", [...ROWS.ma, ...ROWS.ya]],
    ["ら행·わ행·ん", "기본 글자", [...ROWS.ra, ...ROWS.wa]],
    ["が행·ざ행", "탁음·반탁음", [...ROWS.ga, ...ROWS.za]],
    ["だ행·ば행·ぱ행", "탁음·반탁음", [...ROWS.da, ...ROWS.ba, ...ROWS.pa]],
    ["きゃ·しゃ·ちゃ…", "요음", yoon(YOON1)],
    ["ぎゃ·じゃ·びゃ·ぴゃ", "요음", yoon(YOON2)]
  ];
  const toKata = (s) => s.replace(/[\u3041-\u3096]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
  const NAMES = { HIRA: "히라가나", KATA: "가타카나" };
  function build(level) {
    const kata = level === "KATA";
    return LESSONS.map(([title, topic, chars]) => ({
      title: kata ? toKata(title).replace(/行/g, "행") : title,
      topic,
      words: chars.map(([kana, romaji, korean]) => ({ level, word: kata ? toKata(kana) : kana, reading: romaji, korean, kana: true }))
    }));
  }
  const cache = {};
  const lessons = (level) => (NAMES[level] ? (cache[level] = cache[level] || build(level)) : null);
  window.NDKana = {
    LEVELS: ["HIRA", "KATA"],
    name: (level) => NAMES[level] || level,
    is: (level) => !!NAMES[level],
    lessons,
    words: () => ["HIRA", "KATA"].flatMap((lv) => lessons(lv).flatMap((L) => L.words)),
    label: (w) => `${w.korean} · ${w.reading}`   // 문제·보기에 쓰는 소리: "아 · a"
  };
})();
