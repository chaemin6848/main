/* 퀴즈 공통 (단어 한 장 /japanese, 単語一枚 /korean, Wordcard /en/japanese·/en/korean).
   1) 단원 학습:  ?level=N5&lesson=3&quiz=type|pick|meaning   (외우기: quiz=study → 플래시카드 #flash-card, 알아요·아직이에요)
      단원(짝 단어장과 같은 정의 /japanese/lessons.js)의 단어를 그 방식으로 한 번에 다 낸다(못 맞힌 단어가 남으면 그 단어만 다시). 결과에 따라 다음 단계(사지선다 → 뜻 맞추기 → 입력)로 이끌고,
      세 방식을 다 통과하면 단원이 완벽(済)해진다. 기록은 /shared/unitsteps.js (cfg.steps). quiz 가 없는 예전 주소는 첫 테스트(사지선다).
   2) 따로 테스트: 급수·방식·문제 수(10·20·50·계속)를 골라 푼다. 단원 진도에는 넣지 않는다. "계속"이면 끝없이 랜덤(페이지가 낸다).
   3) 모아서 풀기: ?mode=wrong (모르는 단어: 틀리면 넣고 맞히면 뺀다), ?mode=saved (내 단어장). 고른 방식으로 푼다.
      모르는 단어는 한 번에 BATCH(20)개까지, 결과에서 "남은 N개 이어서"로 계속한다.
      ?mode=review 오늘 복습: 외운 단어 중 복습 날이 된 것 (/shared/unitsteps.js 간격 반복), 한 번에 20개. 학습 진도 탭 맨 위 #review-card 에서 시작
   뒤로 가기: 탭 화면에서 단원·외우기로 들어가면 기록을 하나 쌓는다(안드로이드 앱의 뒤로 버튼이 앱을 닫지 않고 그 탭으로 온다).
      학습 진도가 아닌 탭으로 옮길 때도 하나 쌓아서, 뒤로 가면 학습 진도로 온다. 단원 안에서 단계를 옮길 때는 바꿔 쓴다.
   정해진 단어를 섞어 한 번씩 내고, 다 풀면 결과(맞힌 수·다시 볼 단어)와 다음 행동 버튼을 보여 준다.

   const S = NDQuizSession.create({
     lang: "ko" | "ja" | "en", words, levelName(level),
     lessons(level) → [{ title, words, all? }],      // words: 문제로 낼 단어, all: 단어장 단원의 전체 단어(진도 계산)
     wordKey(word), keys: { saved, wrong, prefs }, store: { read(key) → Set, save(key, Set) },
     wordbook: "/japanese/?tab=words",            // 이 페이지의 단어장 탭 주소: 결과의 "단어장에서 보기" (+ #level=…&lesson=…)
     wordList() → NDWordList 설정,                  // 단어장 탭에 그릴 목록 (/shared/wordlist.js mount 설정 + placeholder·searchLabel)
     steps: NDSteps.create(...),                    // 단원 학습 단계 기록 (/shared/unitsteps.js)
     missed(word) → { head, headLang, sub },        // 결과의 다시 볼 단어 한 줄
     onStart(session),                              // 급수 버튼 표시 등
     show(word),                                    // 문제 하나를 화면에 (뱃지·진행 글자는 여기서 쓴다). 방식은 S.mode
     onMode(),                                      // 방식을 바꿨을 때: 지금 문제를 새 방식으로 다시 보인다
     onTab(tab),                                    // (선택) 탭 화면으로 옮기거나 돌아온 뒤
     today: { title, unit(name), flip, go, goNote(카드 수), free(tier) }, // (선택) 처음 온 사람의 첫 화면에 단어 카드 한 장(#today-card)을 보인다. 글자는 페이지가 준다
     random(level)                                  // 따로 테스트로 (문제 수가 정해져 있으면 새 테스트, 계속이면 랜덤)
   });
   페이지는 S.active 일 때 다음 문제를 S.next()로 받고, 답을 확인하면 S.record(word, correct)를 부른다.
   사지선다·뜻 맞추기 보기는 S.choices(word, label(word) → 글자, lang, onPick(correct))로 #choices 에 그린다.
   필요한 칸: #quiz-card, #session-result, #level-badge, #word-count, #next-button(첫 글자 칸), #feedback, #choices
   있으면 쓰는 칸: #mode-buttons, #count-buttons, #test-controls, #path-card, #unit-bar, #wrong-link·#wrong-count

   4) 레벨 테스트: N5~N1 급수마다 단어 5개씩 뜻을 고른다(쉬운 급수부터, "모르겠어요" 보기 있음). 한 급수에서 2개 이하면 거기서 멈춘다.
      4개 이상 맞힌 급수가 N5부터 이어지는 데까지가 "내 단어 수준", 그 다음 급수가 시작 추천. 결과는 이 기기에 (keys.prefs + "_placement").
      모르는 단어 목록·단원 진도에는 넣지 않는다. 처음 온 사람(결과도, 연 단원도 없음)에게는 학습 탭에 레벨 테스트로 가는 줄(#level-hint)을 보인다.

   화면 (.app-shell 의 data-view). 위쪽 탭(#home-tabs)으로 앞의 넷을 오간다:
     home   학습(주소 없이 들어오면 누구나 여기): 오늘의 한 장 또는 이어서 하기(#path-card) · 급수별 진도(#level-progress, 펼치면 단원별 문제)  주소 없음
     quiz   테스트: 레벨 테스트 카드(#place-card)와 따로 테스트(급수·방식·문제 수와 시작 버튼, #test-controls). 레벨 테스트를 안 봤으면 위, 봤으면 아래   ?tab=quiz
     words  단어장: 단원·외우기 체크·★·모르는 단어·검색 (#words-card, /shared/wordlist.js)   ?tab=words
     level  위와 똑같은 테스트 탭. 레벨 테스트 카드가 보이는 데까지 내려가 준다   ?tab=level
     write  한자 쓰기: 급수별 한자를 골라 써 본다(#write-card, /shared/kanjiwrite.js)   ?tab=write  일본어 단어장에서 kanjiwrite.js 를 불렀을 때만
     unit   단원 학습: 단계 줄(#unit-bar) + 퀴즈 카드                              ?level=&lesson=&quiz=
     test   따로 테스트·모아서 풀기·레벨 테스트 푸는 중: 테스트 줄(#test-bar) + 퀴즈 카드   ?level=N3, ?mode=wrong|saved
   #home-tabs·#place-card·#level-progress·#test-bar·시작 버튼은 없으면 여기서 만든다 (페이지 HTML은 그대로 둬도 된다) */
(function () {
  const TEXT = {
    ko: { lesson: (lv, i, t) => `${lv} · ${i}단원${t ? ` ${t}` : ""}`, wrong: "모르는 단어", saved: "내 단어장", again: "다시",
      score: (c, n) => (c === n ? "모두 맞혔어요!" : `${n}문제 중 ${c}개 맞혔어요`), missed: (n) => `다시 볼 단어 ${n}개 · 모르는 단어에 모아 뒀어요`,
      retry: (n) => `틀린 ${n}개 다시 풀기`, nextLesson: "다음 단원 →", wordbook: "단어장에서 보기", random: "따로 테스트로",
      next: "다음 단어 ", result: "결과 보기 ", emptyWrong: "모르는 단어가 아직 없어요. 틀린 단어와 외우기에서 ‘아직이에요’로 넘긴 단어가 여기에 모여요.", emptySaved: "내 단어장이 비어 있어요.",
      count: (n) => (n ? `${n}문제` : "계속"), test: (lv) => `${lv} 테스트`, newTest: "새 테스트", backUnit: "단원 목록으로",
      flashFlip: "카드를 누르면 뜻이 보여요", flashKnow: "알아요", flashAgain: "아직이에요", flashTally: (k, a) => `알아요 ${k} · 아직 ${a}`,
      flashRoundEnd: (k, a) => `이번에 ${k}개를 외웠어요. ${a}개가 남았어요.`, flashMore: (a) => `남은 ${a}장 다시 →`, flashDone: "이 단원 단어를 다 외웠어요!",
      flashReview: "처음부터 다시 보기", flashReviewAll: (n) => `다 외운 단원이라 ${n}장을 모두 다시 봐요.`, flashUnchecked: (n, k) => `아직 안 외운 ${n}장만 나와요. 외운 ${k}장은 빼 두었어요.`, flashKeys: "← 아직이에요 · → 알아요 · 스페이스로 뒤집기 · ⌫ 이전 단어", flashPrev: "이전 단어",
      flashSwipe: "← 밀면 아직이에요 · 밀면 알아요 →", flashListKnow: (n) => `알아요 ${n}`, flashListAgain: (n) => `아직이에요 ${n} · 모르는 단어에 모아 뒀어요`,
      nextStep: (s) => `다음 단계: ${s} →`, redo: "이 방식 처음부터 다시",
      leftNext: (n) => `못 맞힌 ${n}개 다시 풀기 →`, left: (n) => `이 방식으로 아직 못 맞힌 단어가 ${n}개 남았어요. 그 단어만 다시 풀어 다 맞히면 통과예요.`,
      plusLock: "플러스", reviewFreeDone: (n) => `오늘 무료 복습 ${n}개를 다 했어요. 남은 단어는 내일 이어서 하거나 플러스로 더 복습할 수 있어요.`, reviewMore: "플러스로 더 복습하기 →",
      review: "오늘 복습", reviewDue: (n) => `오늘 복습할 단어 ${n}개`, reviewGo: (n) => `${n}개 복습하기 →`,
      reviewLead: "외운 단어를 1·3·7·14·30일 간격으로 다시 확인해요. 맞히면 다음 복습이 멀어지고, 틀리면 내일 다시 나와요.",
      reviewNone: (n) => `오늘 복습은 끝났어요. 외운 단어 ${n}개가 다음 복습을 기다려요.`, reviewEmpty: "오늘 복습할 단어가 없어요. 외운 단어가 날짜에 맞춰 여기에 나와요.",
      more: (n) => `남은 ${n}개 이어서 →`, perfect: "이 단원을 완벽하게 익혔어요!", studyNext: "다음 단원 외우기 →",
      passed: (s) => `${s} 통과!`, pathTitle: "단원 학습", pathLead: "단원마다 단어를 외우고, 세 가지 테스트로 완벽하게 익혀요.",
      pathResume: "이어서 하기", pathStart: (lv) => `${lv} 1단원부터 시작해요`, pathStudy: "단어 외우기 →", pathList: "단원 목록 →",
      tokenCost: (n) => `단원당 🪙${n}`, tokenOpen: (h) => `열림 · ${h}시간`, tokenChip: (n) => `🪙 토큰 ${n}`, tokenWhat: "토큰 받는 법과 쓰는 법", plusBtn: "플러스", plusBtnPrice: (p) => `플러스 ${p}/월`, plusWhat: "플러스 멤버십: 토큰 없이 모든 단원·광고 없음",
      streakGain: (d, g) => `연속 ${d}일째 공부했어요! 토큰 ${g}개를 받았어요.`,
      pathDone: "완벽", unitNow: "단원 학습 중", stepsLabel: "학습 순서",
      progressTitle: "급수별 진도", progressRow: (p, n) => `${n}단원 중 ${p}단원 완벽`, progressNext: (i) => `다음 ${i}단원`, unitNo: (i) => `${i}단원`, unitsOf: (lv) => `${lv} 단원 목록`,
      testLead: "단원 진도와 상관없이 급수·방식·문제 수를 골라 바로 풀어요.", testStart: "테스트 시작 →", home: "← 따로 테스트",
      testName: "따로 테스트", savedLink: (n) => `내 단어장 ${n}개 풀기 →`,
      tabsLabel: "학습 화면", tabWrite: "한자 쓰기", tabHome: "학습", tabTest: "테스트", tabLevel: "레벨 테스트", tabWords: "단어장",
      wordsLead: "단원을 열어 단어를 외우고, ☆를 눌러 내 단어장에 모아요. 검색하면 모든 급수에서 사전처럼 찾아볼 수 있어요.", wordsLevel: "급수", wordsSaved: "내 단어장", wordsWrong: "모르는 단어",
      placeTitle: "레벨 테스트", placeLead: (a, b) => `${a}부터 ${b}까지 급수마다 단어 5개씩 뜻을 골라요. 지금 내 단어 수준과 어느 단원부터 시작하면 좋을지 알려줘요.`,
      placeNote: "최대 25문제 · 모르는 단어는 '모르겠어요'를 고르세요", placeStart: "레벨 테스트 시작 →",
      placeLast: (d) => `지난 결과 · ${d}`, placeLevel: (lv) => `내 단어 수준: ${lv}`, placeNone: (lv) => `${lv} 단어부터 차근차근 익혀요`,
      placeRec: (lv) => `${lv} 단원부터 시작하면 좋아요.`, placeTop: (lv) => `${lv} 단어까지 잘 알고 있어요. ${lv} 단원으로 빈틈을 채워요.`,
      placeGo: (lv, i) => `${lv} ${i}단원부터 시작 →`, placeRetry: "다시 보기", placeToHome: "학습 화면 보기",
      placeMiss: "괜찮아요. 정답을 보고 다음 단어로 넘어가요.", dunno: "모르겠어요", placeBack: "← 레벨 테스트",
      placeWhat: (a, b) => `${a}~${b} 단어 뜻 고르기`, placeNotTested: "안 봄", locale: "ko-KR" },
    ja: { lesson: (lv, i, t) => `${lv} · 第${i}課${t ? ` ${t}` : ""}`, wrong: "わからない単語", saved: "マイ単語帳", again: "もう一度",
      score: (c, n) => (c === n ? "全問正解です！" : `${n}問中 ${c}問正解`), missed: (n) => `見直す単語 ${n}語 · わからない単語に集めました`,
      retry: (n) => `間違えた${n}語をもう一度`, nextLesson: "次の課 →", wordbook: "単語帳で見る", random: "テストだけ解く",
      next: "次の単語 ", result: "結果を見る ", emptyWrong: "わからない単語はまだありません。間違えた単語と、カードで「まだ」にした単語がここに集まります。", emptySaved: "マイ単語帳は空です。",
      count: (n) => (n ? `${n}問` : "続ける"), test: (lv) => `${lv} テスト`, newTest: "新しいテスト", backUnit: "課の一覧へ",
      flashFlip: "カードをタップすると意味が出ます", flashKnow: "覚えた", flashAgain: "まだ", flashTally: (k, a) => `覚えた ${k} · まだ ${a}`,
      flashRoundEnd: (k, a) => `今回${k}語覚えました。残りは${a}語です。`, flashMore: (a) => `残り${a}枚をもう一度 →`, flashDone: "この課の単語を全部覚えました！",
      flashReview: "最初からもう一度", flashReviewAll: (n) => `全部覚えた課なので、${n}枚をすべてもう一度見ます。`, flashUnchecked: (n, k) => `まだ覚えていない${n}枚だけ出します。覚えた${k}枚は外しました。`, flashKeys: "← まだ · → 覚えた · スペースでめくる · ⌫ 前の単語", flashPrev: "前の単語",
      flashSwipe: "← スワイプでまだ · スワイプで覚えた →", flashListKnow: (n) => `覚えた ${n}`, flashListAgain: (n) => `まだ ${n} · わからない単語に集めました`,
      nextStep: (s) => `次の段階：${s} →`, redo: "この方式を最初から",
      leftNext: (n) => `まだの${n}語をもう一度 →`, left: (n) => `この方式でまだ正解していない単語が${n}語あります。その単語だけもう一度解いて全部正解すれば合格です。`,
      plusLock: "プラス", reviewFreeDone: (n) => `今日の無料の復習${n}語が終わりました。残りは明日続けるか、プラスでもっと復習できます。`, reviewMore: "プラスでもっと復習する →",
      review: "今日の復習", reviewDue: (n) => `今日の復習 ${n}語`, reviewGo: (n) => `${n}語を復習する →`,
      reviewLead: "覚えた単語を1・3・7・14・30日おきにもう一度確かめます。正解すると次の復習が先になり、間違えると明日また出ます。",
      reviewNone: (n) => `今日の復習は終わりました。覚えた${n}語が次の復習を待っています。`, reviewEmpty: "今日復習する単語はありません。覚えた単語が日にちに合わせてここに出ます。",
      more: (n) => `残り${n}語を続ける →`, perfect: "この課は完璧です！", studyNext: "次の課を覚える →",
      passed: (s) => `${s} 合格！`, pathTitle: "課で学ぶ", pathLead: "課ごとに単語を覚えて、3つのテストで完璧にしましょう。",
      pathResume: "続きから", pathStart: (lv) => `${lv} 第1課から始めましょう`, pathStudy: "単語を覚える →", pathList: "課の一覧 →",
      tokenCost: (n) => `1課 🪙${n}`, tokenOpen: (h) => `解放中 · ${h}時間`, tokenChip: (n) => `🪙 トークン ${n}`, tokenWhat: "トークンのもらい方と使い方", plusBtn: "プラス", plusBtnPrice: (p) => `プラス ${p}/月`, plusWhat: "プラス会員: トークンなしで全課・広告なし",
      streakGain: (d, g) => `${d}日連続の学習です！トークンを${g}個もらいました。`,
      pathDone: "完璧", unitNow: "課で学習中", stepsLabel: "学習の順番",
      progressTitle: "レベル別の進み具合", progressRow: (p, n) => `${n}課中 ${p}課 完璧`, progressNext: (i) => `次は第${i}課`, unitNo: (i) => `第${i}課`, unitsOf: (lv) => `${lv} の課の一覧`,
      testLead: "課の進み具合とは別に、レベル・方式・問題数を選んですぐ解けます。", testStart: "テストを始める →", home: "← 戻る",
      testName: "テストだけ解く", savedLink: (n) => `マイ単語帳 ${n}語を解く →`,
      tabsLabel: "学習の画面", tabWrite: "漢字", tabHome: "進み具合", tabTest: "テスト", tabLevel: "レベルテスト", tabWords: "単語帳",
      wordsLead: "課を開いて単語を覚え、☆でマイ単語帳に集めましょう。検索すれば全レベルから辞書のように引けます。", wordsLevel: "レベル", wordsSaved: "マイ単語帳", wordsWrong: "わからない単語",
      placeTitle: "レベルテスト", placeLead: (a, b) => `${a}から${b}まで、レベルごとに5語ずつ意味を選びます。今の単語レベルと、どの課から始めればよいかがわかります。`,
      placeNote: "最大25問 · わからない単語は「わからない」を選んでください", placeStart: "レベルテストを始める →",
      placeLast: (d) => `前回の結果 · ${d}`, placeLevel: (lv) => `今の単語レベル：${lv}`, placeNone: (lv) => `${lv}の単語から少しずつ覚えましょう`,
      placeRec: (lv) => `${lv}の課から始めるのがおすすめです。`, placeTop: (lv) => `${lv}の単語までよく知っています。${lv}の課で仕上げましょう。`,
      placeGo: (lv, i) => `${lv} 第${i}課から始める →`, placeRetry: "もう一度受ける", placeToHome: "進み具合を見る",
      placeMiss: "大丈夫です。正解を見て次の単語へ進みましょう。", dunno: "わからない", placeBack: "← レベルテスト",
      placeWhat: (a, b) => `${a}〜${b}の単語の意味を選ぶ`, placeNotTested: "未受験", locale: "ja-JP" },
    en: { lesson: (lv, i, t) => `${lv} · Lesson ${i}${t ? `: ${t}` : ""}`, wrong: "Missed words", saved: "My words", again: "again",
      score: (c, n) => (c === n ? "All correct!" : `You got ${c} of ${n}`), missed: (n) => `${n} to review · added to Missed words`,
      retry: (n) => `Retry ${n} missed`, nextLesson: "Next lesson →", wordbook: "See in word list", random: "Just take a test",
      next: "Next word ", result: "See results ", emptyWrong: "No missed words yet. Words you get wrong, and cards you mark Still learning, are collected here.", emptySaved: "My words is empty.",
      count: (n) => (n ? `${n} questions` : "Endless"), test: (lv) => `${lv} test`, newTest: "New test", backUnit: "Back to lessons",
      flashFlip: "Tap the card to see the meaning", flashKnow: "Know it", flashAgain: "Still learning", flashTally: (k, a) => `Know ${k} · Learning ${a}`,
      flashRoundEnd: (k, a) => `You learned ${k} this time. ${a} to go.`, flashMore: (a) => `Go through the ${a} left →`, flashDone: "You know every word in this lesson!",
      flashReview: "Start over", flashReviewAll: (n) => `You know them all, so here are all ${n} cards again.`, flashUnchecked: (n, k) => `Showing the ${n} cards you don't know yet. The ${k} you know are set aside.`, flashKeys: "← Still learning · → Know it · Space to flip · ⌫ Previous", flashPrev: "Previous",
      flashSwipe: "← Swipe: still learning · Swipe: know it →", flashListKnow: (n) => `Know it ${n}`, flashListAgain: (n) => `Still learning ${n} · added to Missed words`,
      nextStep: (s) => `Next step: ${s} →`, redo: "Redo this step",
      leftNext: (n) => `Retry the ${n} left →`, left: (n) => `${n} ${n === 1 ? "word" : "words"} left to get right this way. Get ${n === 1 ? "it" : "them"} right to pass.`,
      plusLock: "Plus", reviewFreeDone: (n) => `You've done today's ${n} free reviews. Continue tomorrow, or review more with Plus.`, reviewMore: "Review more with Plus →",
      review: "Today's review", reviewDue: (n) => `${n} ${n === 1 ? "word" : "words"} to review today`, reviewGo: (n) => `Review ${n} →`,
      reviewLead: "Words you've learned come back after 1, 3, 7, 14 and 30 days. Get one right and the next review is further off; miss it and it's back tomorrow.",
      reviewNone: (n) => `You're done for today. ${n} learned ${n === 1 ? "word is" : "words are"} waiting for the next review.`, reviewEmpty: "Nothing to review today. Words you've learned show up here when they're due.",
      more: (n) => `Continue with ${n} more →`, perfect: "You've mastered this lesson!", studyNext: "Study the next lesson →",
      passed: (s) => `${s} passed!`, pathTitle: "Learn by lesson", pathLead: "Study each lesson's words, then master them with three kinds of test.",
      pathResume: "Pick up where you left off", pathStart: (lv) => `Start with ${lv} lesson 1`, pathStudy: "Study the words →", pathList: "All lessons →",
      tokenCost: (n) => `🪙${n} per lesson`, tokenOpen: (h) => `Open · ${h}h`, tokenChip: (n) => `🪙 ${n} tokens`, tokenWhat: "How tokens work", plusBtn: "Plus", plusBtnPrice: (p) => `Plus ${p}/mo`, plusWhat: "Plus: every lesson without tokens, no ads",
      streakGain: (d, g) => `${d}-day streak! You got ${g} ${g === 1 ? "token" : "tokens"}.`,
      pathDone: "Mastered", unitNow: "Lesson in progress", stepsLabel: "Steps",
      progressTitle: "Progress by level", progressRow: (p, n) => `${p} of ${n} lessons mastered`, progressNext: (i) => `Next: lesson ${i}`, unitNo: (i) => `Lesson ${i}`, unitsOf: (lv) => `${lv} lessons`,
      testLead: "Pick a level, a mode and how many questions. Tests don't change your lesson progress.", testStart: "Start the test →", home: "← Test settings",
      testName: "Test", savedLink: (n) => `Practice ${n} saved words →`,
      tabsLabel: "Screens", tabWrite: "Kanji", tabHome: "Progress", tabTest: "Test", tabLevel: "Level test", tabWords: "Word list",
      wordsLead: "Open a lesson to study its words, and tap ☆ to save words to My words. Search to look words up across all levels.", wordsLevel: "Level", wordsSaved: "My words", wordsWrong: "Missed words",
      placeTitle: "Level test", placeLead: (a, b) => `Pick the meaning of 5 words from each level, ${a} to ${b}. You'll see your vocabulary level and which lessons to start with.`,
      placeNote: "Up to 25 questions · Choose \"I don't know\" for words you don't know", placeStart: "Start the level test →",
      placeLast: (d) => `Last result · ${d}`, placeLevel: (lv) => `Your vocabulary level: ${lv}`, placeNone: (lv) => `Start with ${lv} words`,
      placeRec: (lv) => `Start with the ${lv} lessons.`, placeTop: (lv) => `You know words up to ${lv}. Use the ${lv} lessons to fill the gaps.`,
      placeGo: (lv, i) => `Start ${lv} lesson ${i} →`, placeRetry: "Take it again", placeToHome: "See progress",
      placeMiss: "That's fine. Check the answer and move on.", dunno: "I don't know", placeBack: "← Level test",
      placeWhat: (a, b) => `Meanings of ${a}–${b} words`, placeNotTested: "—", locale: "en-US" }
  };
  const LEVELS = ["N5", "N4", "N3", "N2", "N1"];
  const MODES = ["pick", "meaning", "type"], COUNTS = [10, 20, 50, 0];
  const BATCH = 20;   // 모르는 단어·오늘 복습을 한 번에 푸는 수
  // 이용 단계 (/shared/unitsteps.js 의 window.NDPlus): 웹 무료·앱 무료는 단어 단원을 토큰으로 열고 오늘 복습은 하루 몇 개까지. 플러스·다른 단어장은 모두 열림
  const PLUS = () => window.NDPlus;
  // 단원을 열 수 있는지 (웹 무료·앱 무료 단계, /shared/unitsteps.js). 단어 단원은 토큰으로 24시간 연다: 아직 안 열었으면
  // 토큰 창을 띄우고 true(멈춤), 창에서 열면 again() 으로 이어서 간다. 완벽(done)한 단원은 토큰 없이. 가나 단원도 토큰으로
    const lockedLevel = (level, i, again, done) => {
      const P = PLUS();
      if (!P) return false;
      if (P.locked(level)) { P.ask("level"); return true; }
      if (i == null || !P.unitOk) return false;
      const id = `${level}:${i}`;
      if (P.unitOk(id, done)) return false;
      if (P.open) P.open(id, again); else P.ask("daily");
      return true;
    };
  const reviewBatch = () => (PLUS() ? PLUS().reviewBatch(BATCH) : BATCH);
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, text = "") => { const n = document.createElement(tag); Object.assign(n, props); if (text) n.textContent = text; return n; };
  function shuffle(list) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  function create(cfg) {
    const T = TEXT[cfg.lang] || TEXT.en;
    const ST = cfg.steps ? cfg.steps.text : null;
    const modeName = (m) => (ST ? ST[m] : m);
    let session = null;
    let flash = null;   // 외우기 플래시카드: { level, lesson, queue, index, known, again, history(이전 단어용), flipped, done, note, enter(들어오는 움직임) }
    let view = "home";   // home | words | quiz | level | unit | test | flash(외우기 카드) (위 설명)
    // 한자 쓰기 탭은 단어에 한자가 있고 /shared/kanjiwrite.js 를 부른 페이지(일본어 단어장)에만
    const KW = window.NDKanjiWrite && cfg.words.some((w) => w && window.NDKanjiWrite.has(w.word)) ? window.NDKanjiWrite : null;
    // 단원 학습이 있는 묶음: 기본은 급수(N5~N1). 일본어 단어장은 히라가나·가타카나(HIRA·KATA)를 앞에 더한다 (cfg.unitLevels)
    const UNIT_LEVELS = cfg.unitLevels || LEVELS;
    const TABS = { home: "", words: "?tab=words", quiz: "?tab=quiz", level: "?tab=level", ...(KW ? { write: "?tab=write" } : {}) };
    const isTab = (v) => Object.prototype.hasOwnProperty.call(TABS, v);
    const urlTab = () => { const t = new URLSearchParams(location.search).get("tab"); return t && t !== "home" && isTab(t) ? t : ""; };
    // 레벨 테스트 결과 (이 기기에만): { known: "N4"|"", start: "N3", at, scores: { N5: [맞힌 수, 문제 수], ... } } (예전에 건너뛴 사람은 { skipped: true })
    const PLACE_N = 5;
    const placeKey = cfg.keys.placement || `${cfg.keys.prefs}_placement`;
    const readPlace = () => { try { const p = JSON.parse(localStorage.getItem(placeKey) || "null"); return p && typeof p === "object" ? p : null; } catch (e) { return null; } };
    const savePlace = (p) => { try { localStorage.setItem(placeKey, JSON.stringify(p)); } catch (e) {} };
    const passes = (c, n) => c >= Math.ceil(n * 0.8);
    const readSet = (kind) => cfg.store.read(cfg.keys[kind]);
    const byKeys = (keys) => cfg.words.filter((w) => keys.has(cfg.wordKey(w)));
    const nextLabel = (text) => { const b = $("next-button"); if (b && b.firstChild) b.firstChild.textContent = text; };
    const lessonOf = (level, i) => cfg.lessons(level)[i - 1];
    // 단원 진도는 단어장과 같은 단어 목록으로 센다 (퀴즈에 안 나오는 단어까지: lessons()가 all 을 주면 그것)
    const unitWords = (level, i) => { const L = lessonOf(level, i); return L ? L.all || L.words : []; };
    const perfectUnit = (level, i) => { const ws = cfg.steps ? unitWords(level, i) : []; return !!ws.length && cfg.steps.summary(ws).perfect; };
    const unitLocked = (level, i, again) => lockedLevel(level, i, again, perfectUnit(level, i));
    // 토큰을 쓰는 단계인지 (웹 무료·앱 무료이고 단원 학습이 있는 단어장)
    const tokensOn = () => !!(cfg.steps && PLUS() && PLUS().tokens && PLUS().wallet && Number.isFinite(PLUS().tokens()));
    const lessonTitle = (level, i) => { const L = lessonOf(level, i); return T.lesson(cfg.levelName(level), i, L && L.title); };
    const lessonHref = (level, i, mode) => `?level=${level}&lesson=${i}&quiz=${mode}`;
    // 외우기는 플래시카드 (?level=N5&lesson=3&quiz=study). 단어장 탭의 단원 목록은 그대로 단어 목록
    const studyHref = (level, i) => lessonHref(level, i, "study");

    /* ---------- 방식·문제 수 (이 기기에만 기억) ---------- */
    const prefs = (() => {
      try {
        // 방식은 직접 고른 적이 있을 때(mv)만 기억한다. 고른 적 없으면 사지선다부터 (12월 13일 전에는 입력이 기본이었고, 급수만 골라도 그 기본값이 저장됐다)
        const p = JSON.parse(localStorage.getItem(cfg.keys.prefs) || "{}"), chose = p.mv === 1 && MODES.includes(p.mode);
        return { mode: chose ? p.mode : "pick", mv: chose ? 1 : 0, count: COUNTS.includes(p.count) ? p.count : 20, level: LEVELS.includes(p.level) ? p.level : "N5" };
      } catch (e) { return { mode: "pick", mv: 0, count: 20, level: "N5" }; }
    })();
    let mode = prefs.mode;
    const savePrefs = () => { try { localStorage.setItem(cfg.keys.prefs, JSON.stringify(prefs)); } catch (e) {} };
    function setMode(m, remember) {
      if (!MODES.includes(m)) return;
      mode = m;
      if (remember) { prefs.mode = m; prefs.mv = 1; savePrefs(); }
      document.querySelectorAll("#mode-buttons [data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === m)));
    }
    // 따로 테스트 설정 버튼. onCount: 문제 수를 바꿨을 때 (페이지가 새 테스트를 시작)
    function controls(onCount) {
      const mb = $("mode-buttons"), cb = $("count-buttons");
      if (mb && ST) {
        mb.replaceChildren(...MODES.map((m) => {
          const b = el("button", { type: "button", className: "mode-btn", title: ST[m + "Desc"] }, ST[m]);
          b.dataset.mode = m; b.setAttribute("aria-pressed", String(m === mode));
          b.addEventListener("click", () => {
            if (m === mode) return;
            setMode(m, true);
            if (session && session.kind === "test") { session.mode = m; session.title = `${T.test(cfg.levelName(session.level))} · ${modeName(m)}`; $("level-badge").textContent = session.title; }
            cfg.onMode();
          });
          return b;
        }));
      }
      if (cb) {
        cb.replaceChildren(...COUNTS.map((n) => {
          const b = el("button", { type: "button", className: "count-btn" }, T.count(n));
          b.dataset.count = String(n); b.setAttribute("aria-pressed", String(n === prefs.count));
          b.addEventListener("click", () => {
            if (n === prefs.count) return;
            prefs.count = n; savePrefs();
            cb.querySelectorAll("[data-count]").forEach((x) => x.setAttribute("aria-pressed", String(Number(x.dataset.count) === n)));
            onCount();
          });
          return b;
        }));
      }
    }

    function start(s) {
      const queue = s.ordered ? [...s.words] : shuffle(s.words);
      if (!queue.length) return false;
      flash = null;
      session = { ...s, queue, index: -1, correct: 0, missed: [], place: {}, shown: 0 };
      view = s.unit ? "unit" : "test";
      if (s.mode) setMode(s.mode, false);
      showResult(false);
      paintChrome();
      cfg.onStart(session);
      // 앱 사용 통계(tango.js → Firebase Analytics)와 웹 통계(google-tags.js → Google Analytics)가 듣는다
      try { window.dispatchEvent(new CustomEvent("nd:session-start", { detail: { kind: s.kind, unit: !!s.unit, level: s.level || "", lesson: s.lesson == null ? -1 : s.lesson, mode: s.mode || mode || "", count: queue.length } })); } catch (e) {}
      next();
      return true;
    }
    // 단원 학습은 단원 단어를 한 번에 다 낸다 (/shared/unitsteps.js). left 면 그 방식으로 아직 못 맞힌 단어만. 주소에 방식이 없으면 첫 테스트(사지선다)
    function startLesson(level, i, m, left) {
      const L = lessonOf(level, i);
      if (!L || unitLocked(level, i, () => { go(lessonHref(level, i, m)); startLesson(level, i, m, left); window.scrollTo({ top: 0 }); })) return false;
      const unit = !!cfg.steps, md = MODES.includes(m) ? m : unit ? NDSteps.MODES[0] : "type";
      if (!unit) return start({ kind: "lesson", unit, mode: md, level, lesson: i, title: lessonTitle(level, i), words: L.words });
      cfg.steps.setLast(level, i);
      const words = left ? cfg.steps.words(md, L.words, true) : [];
      return start({ kind: "lesson", unit, mode: md, level, lesson: i, title: `${lessonTitle(level, i)} · ${modeName(md)}${words.length ? ` · ${T.again}` : ""}`, words: words.length ? words : cfg.steps.words(md, L.words) });
    }
    // 주소 바꾸기: 탭 화면에서 단원·외우기로 들어가면 기록을 하나 쌓고(뒤로 가기 → 그 탭), 단원 안·테스트 중에는 바꿔 쓴다
    function go(url) {
      try {
        if (!session && !flash && isTab(view)) history.pushState({ ndUnit: true }, "", url);
        else history.replaceState(history.state, "", url);
      } catch (e) {}
    }
    function goLesson(level, i, m, left) { if (unitLocked(level, i, () => { goLesson(level, i, m, left); window.scrollTo({ top: 0 }); })) return false; go(lessonHref(level, i, m)); return startLesson(level, i, m, left); }
    // 따로 테스트: 그 급수에서 문제 수만큼 뽑는다. 문제 수가 "계속"(0)이면 false → 페이지가 끝없이 랜덤으로 낸다
    function startTest(level) {
      if (PLUS() && PLUS().testLocked(level)) { PLUS().ask("test"); return true; }
      view = "test";
      if (LEVELS.includes(level) && prefs.level !== level) { prefs.level = level; savePrefs(); }
      if (new URLSearchParams(location.search).get("level") !== level || /lesson|mode/.test(location.search)) history.replaceState(history.state, "", `?level=${level}`);
      if (!prefs.count) { if (session) leave(); paintChrome(); return false; }
      const pool = cfg.words.filter((w) => w.level === level);
      return start({ kind: "test", level, mode, title: `${T.test(cfg.levelName(level))} · ${modeName(mode)}`, words: shuffle(pool).slice(0, prefs.count) });
    }
    // 레벨 테스트: 쉬운 급수부터 5개씩, 뜻 맞추기로
    function startPlacement() {
      const words = [];
      LEVELS.forEach((lv) => words.push(...shuffle(cfg.words.filter((w) => w.level === lv)).slice(0, PLACE_N)));
      note("");
      try { if (history.state && history.state.ndTest) history.replaceState({ ndTest: true }, "", "?tab=level"); else history.pushState({ ndTest: true }, "", "?tab=level"); } catch (e) {}
      const ok = start({ kind: "placement", mode: "meaning", ordered: true, title: T.placeTitle, words });
      window.scrollTo({ top: 0 });
      return ok;
    }
    // 처음 온 사람: 레벨 테스트를 보거나 건너뛴 적도, 연 단원도 없다
    const firstVisit = () => !readPlace() && !(cfg.steps && cfg.steps.last());
    // 주소로 시작. 시작했으면 true. ?mode=wrong 인데 비어 있으면 안내만 남기고 false
    function fromUrl() {
      const p = new URLSearchParams(location.search);
      const level = UNIT_LEVELS.includes(p.get("level")) ? p.get("level") : "";
      const lesson = p.get("lesson") || "", kind = p.get("mode");
      // 잠긴 급수의 단원 주소(앱 플러스)면 구독 창을 띄우고 학습 진도 탭으로
      if (level && /^\d{1,3}$/.test(lesson) && unitLocked(level, Number(lesson), () => (p.get("quiz") === "study" && cfg.steps ? goFlash(level, Number(lesson)) : goLesson(level, Number(lesson), p.get("quiz"))))) { history.replaceState(history.state, "", location.pathname); view = "home"; paintChrome(); return false; }
      if (level && /^\d{1,3}$/.test(lesson) && p.get("quiz") === "study" && cfg.steps && startFlash(level, Number(lesson))) return true;
      if (level && /^\d{1,3}$/.test(lesson) && startLesson(level, Number(lesson), p.get("quiz"))) return true;
      if (kind === "wrong" && startWrong()) return true;
      if (kind === "review" && startReview()) return true;
      if (kind === "review") { note(""); history.replaceState(history.state, "", location.pathname); view = "home"; paintChrome(); return false; }
      if (kind === "saved" && start({ kind: "saved", mode, title: T.saved, words: byKeys(readSet("saved")) })) return true;
      if (kind === "wrong" || kind === "saved") {
        note(kind === "wrong" ? T.emptyWrong : T.emptySaved);
        history.replaceState(history.state, "", location.pathname + TABS.quiz); view = "quiz"; paintChrome(); return false;
      }
      if (urlLevel()) view = "test";
      else {
        view = urlTab() || "home";
      }
      paintChrome();
      if (view === "level") toPlace();
      return false;
    }
    // 모르는 단어: 섞어서 BATCH 개까지.  오늘 복습: 오래 밀린 단어부터 BATCH 개 (unitsteps.js reviewDue)
    function startWrong() { return start({ kind: "wrong", mode, title: T.wrong, words: shuffle(byKeys(readSet("wrong"))).slice(0, BATCH) }); }
    function startReview() {
      if (!cfg.steps || !cfg.steps.reviewDue) return false;
      const n = reviewBatch();
      if (n <= 0) { if (PLUS()) PLUS().ask("review"); return false; }
      return start({ kind: "review", mode, title: T.review, words: cfg.steps.reviewDue(cfg.words).slice(0, n) });
    }
    const reviewLeft = () => (cfg.steps && cfg.steps.reviewDue ? cfg.steps.reviewDue(cfg.words).length : 0);
    const urlLevel = () => { const lv = new URLSearchParams(location.search).get("level"); return LEVELS.includes(lv) ? lv : ""; };
    function leave() {
      session = null; flash = null; setMode(prefs.mode, false); showResult(false); nextLabel(T.next); paintChrome();
    }
    // 탭 화면으로 (학습 진도·따로 테스트·레벨 테스트): 퀴즈 카드를 숨긴다
    // opts.click: 위쪽 탭을 눌렀다  opts.pop: 뒤로 가기로 왔다(주소는 이미 바뀌었다)  opts.then: 화면을 그린 뒤 할 일
    // 단원·외우기(기록을 쌓고 들어온 곳)에서 탭으로 나가면 기록을 하나 되돌린다: 뒤로 가기를 한 번 더 눌러도 같은 화면이 다시 나오지 않게
    let backTo = null;
    function showTab(tab, opts = {}) {
      if (!isTab(tab)) tab = "home";
      const st = history.state || {};
      // 쌓고 들어온 곳(단원·외우기, 또는 학습 진도에서 옮긴 탭)에서 나가면 기록을 되돌린다. 그리는 것은 popstate 가
      if (!opts.pop && (st.ndUnit || (tab === "home" && st.ndTab && location.search))) {
        backTo = { tab, then: opts.then };
        try { history.back(); } catch (e) {}
        setTimeout(() => { if (backTo) { const b = backTo; backTo = null; showTab(b.tab, { then: b.then, pop: true }); } }, 500);
        return;
      }
      session = null; flash = null; view = tab;
      setMode(prefs.mode, false); showResult(false); nextLabel(T.next); pickLevel(prefs.level);
      const url = location.pathname + TABS[tab];
      if (location.pathname + location.search !== url) {
        if (opts.click && tab !== "home" && !st.ndTab) history.pushState({ ndTab: true }, "", url);   // 첫 탭 이동만 쌓는다: 뒤로 가기 한 번이면 처음 화면으로
        else history.replaceState(tab !== "home" && st.ndTab ? st : null, "", url);
      }
      paintChrome();
      window.scrollTo({ top: 0 });
      if (tab === "level") toPlace();
      if (opts.then) opts.then();
      if (cfg.onTab) cfg.onTab(tab);
    }
    // 레벨 테스트 결과가 있으면 카드가 따로 테스트 아래에 있으므로 거기까지 내려간다
    const placed = () => !!(readPlace() || {}).scores;
    function toPlace() { const pc = $("place-card"); if (pc && placed()) pc.scrollIntoView({ block: "start" }); }
    function home() { showTab("home"); }
    // 테스트 줄의 돌아가기: 레벨 테스트면 레벨 테스트 화면, 나머지는 따로 테스트 화면
    function goHome() {
      const back = session && session.kind === "placement" ? "level" : session && session.kind === "review" ? "home" : "quiz";
      if (history.state && history.state.ndTest) history.back(); else showTab(back);
    }
    // 홈에서 고른 급수 (테스트는 시작 버튼을 눌러야 시작)
    function pickLevel(level) {
      if (!LEVELS.includes(level)) return;
      const shut = (lv) => !!(PLUS() && PLUS().testLocked(lv));
      // 이 단계에서 잠긴 급수는 고르지 않고 안내 창을 띄운다 (예전에 고른 급수가 잠겼으면 열린 첫 급수로)
      if (shut(level)) { if (prefs.level === level || shut(prefs.level)) level = LEVELS.find((lv) => !shut(lv)) || level; else { PLUS().ask("test"); return; } }
      prefs.level = level; savePrefs();
      document.querySelectorAll("#level-buttons .level-btn").forEach((b) => {
        const on = b.dataset.level === level; b.classList.toggle("active", on); b.setAttribute("aria-pressed", String(on));
        b.classList.toggle("is-locked", shut(b.dataset.level)); if (shut(b.dataset.level)) b.title = `🔒 ${T.plusLock}`; else b.removeAttribute("title");
      });
    }
    function note(text) { const n = ensureNote(); n.textContent = text; n.hidden = !text; }
    function ensureNote() {
      let n = $("home-note");
      if (!n) { n = el("p", { id: "home-note", className: "home-note" }); n.hidden = true; const tc = $("test-controls"); if (tc) tc.append(n); }
      return n;
    }
    // 다음 문제를 띄운다. 다 풀었으면 결과를 보이고 null
    function next() {
      session.index += 1;
      if (session.index >= session.queue.length) { session.shown = session.queue.length; showResult(true); return null; }
      // 레벨 테스트: 한 급수를 다 풀었는데 많이 틀렸으면 더 어려운 급수는 보지 않는다
      if (session.kind === "placement" && session.index > 0) {
        const prev = session.queue[session.index - 1].level;
        if (session.queue[session.index].level !== prev) {
          const n = session.queue.filter((w) => w.level === prev).length;
          if ((session.place[prev] || 0) <= Math.floor(n * 0.4)) { session.shown = session.index; showResult(true); return null; }
        }
      }
      const word = session.queue[session.index];
      $("level-badge").textContent = session.title;
      $("word-count").textContent = `${session.index + 1} / ${session.queue.length}`;
      nextLabel(session.index + 1 === session.queue.length ? T.result : T.next);
      cfg.show(word);
      return word;
    }
    // 답 확인 결과: 틀리면 모르는 단어에 넣고, 맞히면 뺀다 (따로 테스트에서도). 단원 학습이면 그 방식의 통과 기록도 남긴다
    function record(word, correct) {
      if (session && session.kind === "placement") {
        if (correct) { session.correct += 1; session.place[word.level] = (session.place[word.level] || 0) + 1; }
        else if (!session.missed.includes(word)) session.missed.push(word);
        return;
      }
      const set = readSet("wrong"), key = cfg.wordKey(word);
      if (correct === set.has(key)) { if (correct) set.delete(key); else set.add(key); cfg.store.save(cfg.keys.wrong, set); }
      if (session) {
        if (correct) session.correct += 1; else if (!session.missed.includes(word)) session.missed.push(word);
        if (session.unit) cfg.steps.record(session.mode, word, correct);
        if (session.kind === "review" && PLUS()) PLUS().usedReview();
      }
      if (cfg.steps && cfg.steps.reviewAnswer) cfg.steps.reviewAnswer(word, correct);
      updateLink();
    }
    // 답하지 않고 넘김: 이번 결과의 다시 볼 단어에만 넣는다. 단원 학습이면 그 방식은 아직 통과하지 못한 것으로
    function skip(word) {
      if (!session || !word) return;
      if (!session.missed.includes(word)) session.missed.push(word);
      if (session.unit) cfg.steps.record(session.mode, word, false);
      if (session.kind === "review") { cfg.steps.reviewAnswer(word, false); if (PLUS()) PLUS().usedReview(); }   // 오늘 복습에서 넘긴 단어는 내일 다시
    }
    function updateLink() {
      const link = $("wrong-link"); if (!link) return;
      const n = byKeys(readSet("wrong")).length;
      link.hidden = !n; $("wrong-count").textContent = n;
      let saved = $("saved-link");
      if (!saved && link.parentNode) { saved = el("a", { id: "saved-link", href: "?mode=saved" }); link.parentNode.append(saved); }
      if (saved) { const k = byKeys(readSet("saved")).length; saved.hidden = !k; saved.textContent = T.savedLink(k); }
    }

    /* ---------- 사지선다·뜻 맞추기 보기 ---------- */
    // 오답 셋: 정답 단어와 같은 급수의 전체 단어에서 고른다 (12월 12일: 단원·이번 문제 안에서만 고르지 않는다).
    // 그 급수에서 셋이 안 채워질 때만 전체에서. 보기 글자가 서로 겹치지 않게
    const levelWords = new Map();
    const wordsOf = (lv) => { if (!levelWords.has(lv)) levelWords.set(lv, cfg.words.filter((w) => w.level === lv)); return levelWords.get(lv); };
    function choices(word, label, lang, onPick) {
      const box = $("choices"), right = label(word), used = new Set([right]), wrong = [];
      const take = (w) => { const t = w && w !== word ? label(w) : ""; if (t && !used.has(t)) { used.add(t); wrong.push(w); } };
      // 급수 안에서 무작위로 몇 번 뽑아 보고, 모자라면 섞어서 끝까지 훑는다 (급수 → 전체)
      // cfg.similar(word): 먼저 볼 보기 후보 (가나는 같은 단원 글자)
      for (const pool of [...(cfg.similar ? [cfg.similar(word) || []] : []), wordsOf(word.level), cfg.words]) {
        for (let k = 0; k < 60 && wrong.length < 3 && pool.length; k++) take(pool[Math.floor(Math.random() * pool.length)]);
        if (wrong.length < 3) for (const w of shuffle(pool)) { if (wrong.length >= 3) break; take(w); }
        if (wrong.length >= 3) break;
      }
      box.replaceChildren(...shuffle([word, ...wrong]).map((w, i) => {
        const b = el("button", { type: "button", className: "choice", lang });
        const n = el("span", { className: "choice-no" }, String(i + 1)); n.setAttribute("aria-hidden", "true");
        b.append(n, document.createTextNode(label(w)));
        if (w === word) b.dataset.right = "1";
        b.addEventListener("click", () => {
          if (box.dataset.done) return;
          box.dataset.done = "1";
          box.querySelectorAll(".choice").forEach((x) => { x.disabled = true; if (x.dataset.right) x.classList.add("is-right"); });
          if (w !== word) b.classList.add("is-wrong");
          onPick(w === word);
          if (w !== word) placeMiss();
        });
        return b;
      }));
      // 레벨 테스트: 찍지 않도록 "모르겠어요" 보기 (숫자 5)
      if (session && session.kind === "placement") {
        const d = el("button", { type: "button", className: "choice choice-dunno" });
        const n = el("span", { className: "choice-no" }, String(box.children.length + 1)); n.setAttribute("aria-hidden", "true");
        d.append(n, document.createTextNode(T.dunno));
        d.addEventListener("click", () => {
          if (box.dataset.done) return;
          box.dataset.done = "1";
          box.querySelectorAll(".choice").forEach((x) => { x.disabled = true; if (x.dataset.right) x.classList.add("is-right"); });
          onPick(false); placeMiss();
        });
        box.append(d);
      }
      delete box.dataset.done;
      box.hidden = false;
    }
    function placeMiss() { if (session && session.kind === "placement") { const f = $("feedback"); if (f) f.textContent = T.placeMiss; } }
    // 보기는 숫자 1~4로도 고른다 (입력칸에 쓰는 중이면 무시)
    document.addEventListener("keydown", (event) => {
      const box = $("choices");
      if (!box || box.hidden || box.dataset.done || event.altKey || event.ctrlKey || event.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
      const b = box.querySelectorAll(".choice")[Number(event.key) - 1];
      if (b) { event.preventDefault(); b.click(); }
    });

    /* ---------- 화면 틀: 단원 학습 중이면 단계 줄, 아니면 단원 학습 안내 + 따로 테스트 설정 ---------- */
    // 외우기 → 사지선다 → 뜻 맞추기 → 입력 단계 칩. 외우기는 플래시카드로, 테스트는 그 방식으로 바로 시작
    function stepChips(level, i, current) {
      const m = cfg.steps.summary(unitWords(level, i));
      const ol = el("ol", { className: "unit-chips" });
      ol.setAttribute("aria-label", T.stepsLabel);
      NDSteps.STEPS.forEach((k, idx) => {
        const text = `${m.done[k] ? "✓" : idx + 1} ${ST[k]}`;
        const a = el("a", { className: "unit-chip", href: k === "study" ? studyHref(level, i) : lessonHref(level, i, k) }, text);
        a.addEventListener("click", (e) => { e.preventDefault(); if (k === "study") goFlash(level, i); else goLesson(level, i, k); window.scrollTo({ top: 0 }); });
        if (m.done[k]) a.classList.add("is-done");
        if (k === current) a.setAttribute("aria-current", "step");
        const li = el("li"); li.append(a); ol.append(li);
      });
      return { ol, summary: m };
    }
    // 없는 칸은 만든다: 급수별 진도(이어서 하기 카드 뒤), 테스트 줄(퀴즈 카드 앞), 시작 버튼(따로 테스트 설정 안)
    const shell = document.querySelector(".app-shell");
    function setupLayout() {
      const path = $("path-card"), tc = $("test-controls"), card = $("quiz-card"), anchor = path || tc;
      if (anchor && !$("home-tabs")) {
        const nav = el("nav", { id: "home-tabs", className: "home-tabs" });
        nav.setAttribute("aria-label", T.tabsLabel);
        // 따로 테스트와 레벨 테스트는 한 탭(테스트)에 함께
        [["home", T.tabHome], ["words", T.tabWords], ...(KW ? [["write", T.tabWrite]] : []), ["quiz", T.tabTest]].forEach(([tab, text]) => {
          const a = el("a", { className: "home-tab", href: location.pathname + TABS[tab] }, text);
          a.dataset.tab = tab;
          a.addEventListener("click", (e) => { e.preventDefault(); note(""); showTab(tab, { click: true }); });
          nav.append(a);
        });
        anchor.before(nav);
      }
      // 오늘의 한 장: 탭보다 위. 아직 단원을 연 적 없는 사람에게만 (paintToday)
      if (cfg.today && cfg.steps && $("home-tabs") && !$("today-card")) {
        const dc = el("section", { id: "today-card", className: "today-card" });
        dc.setAttribute("aria-label", cfg.today.title); dc.hidden = true;
        $("home-tabs").before(dc);
      }
      if (anchor && !$("words-card")) {
        const wc = el("section", { id: "words-card", className: "path-card words-card" });
        wc.setAttribute("aria-label", T.tabWords); wc.hidden = true;
        anchor.before(wc);
      }
      if (anchor && KW && !$("write-card")) {
        const kc = el("section", { id: "write-card", className: "path-card write-card" });
        kc.setAttribute("aria-label", T.tabWrite); kc.hidden = true;
        anchor.before(kc);
      }
      if (anchor && !$("place-card")) {
        const pc = el("section", { id: "place-card", className: "path-card place-card" });
        pc.setAttribute("aria-label", T.placeTitle); pc.hidden = true;
        anchor.before(pc);
      }
      if (cfg.steps && cfg.steps.reviewCount && path && !$("review-card")) {
        const rc = el("section", { id: "review-card", className: "path-card review-card" });
        rc.setAttribute("aria-label", T.review); rc.hidden = true;
        path.before(rc);
      }
      if (cfg.steps && !$("level-progress") && (path || tc)) {
        const box = el("section", { id: "level-progress", className: "level-progress" });
        box.setAttribute("aria-label", T.progressTitle); box.hidden = true;
        if (path) path.after(box); else tc.before(box);
        // 처음 온 사람: 자기 수준부터 알고 싶으면 레벨 테스트로
        const hint = el("button", { type: "button", id: "level-hint", className: "level-hint" });
        hint.append(el("b", {}, T.placeTitle), el("span", {}, T.placeWhat(cfg.levelName(LEVELS[0]), cfg.levelName(LEVELS[LEVELS.length - 1]))));
        hint.addEventListener("click", () => showTab("level", { click: true }));
        hint.hidden = true; box.before(hint);
      }
      if (!$("test-bar") && card) { const bar = el("section", { id: "test-bar", className: "test-bar" }); bar.hidden = true; card.before(bar); }
      if (tc && !$("test-start")) {
        const title = tc.querySelector(".controls-title");
        if (title && !tc.querySelector(".controls-lead")) title.after(el("p", { className: "controls-lead" }, T.testLead));
        const row = el("div", { className: "test-start-row" });
        const go = el("button", { type: "button", id: "test-start", className: "path-go test-start" }, T.testStart);
        go.addEventListener("click", () => {
          const level = prefs.level;
          if (PLUS() && PLUS().testLocked(level)) { PLUS().ask("test"); return; }
          note("");
          try { history.pushState({ ndTest: true }, "", `?level=${level}`); } catch (e) {}
          cfg.random(level);
          window.scrollTo({ top: 0 });
        });
        row.append(go);
        const links = tc.querySelector(".session-links");
        if (links) links.before(row); else tc.append(row);
      }
      pickLevel(prefs.level);
    }
    // 뒤로 가기로 주소가 비면 학습 홈으로 (시작 버튼이 기록을 하나 쌓는다)
    // 앞으로 가기로 단원·외우기 주소에 오면 그 화면을 다시 연다
    // 앱 플러스 구독이 시작되거나 끝나면 학습 진도 탭의 🔒·오늘 복습 카드를 다시 그린다 (app/tango.js 가 알린다)
    window.addEventListener("nd:plus-changed", () => { if (view === "home" && !session && !flash) paintChrome(); });
    window.addEventListener("popstate", () => {
      if (backTo) { const b = backTo; backTo = null; showTab(b.tab, { then: b.then, pop: true }); return; }
      const p = new URLSearchParams(location.search);
      const lv = p.get("level"), no = Number(p.get("lesson")), q = p.get("quiz");
      if (cfg.steps && UNIT_LEVELS.includes(lv) && no && lessonOf(lv, no)) {
        if (q === "study") { if (!(flash && flash.level === lv && flash.lesson === no)) startFlash(lv, no); }
        else if (!(session && session.unit && session.level === lv && session.lesson === no && session.mode === q)) startLesson(lv, no, q);
        window.scrollTo({ top: 0 });
        return;
      }
      if (p.has("level") || p.has("lesson") || p.has("mode")) return;
      const tab = urlTab() || "home";
      if (session || flash || view !== tab) showTab(tab, { pop: true });
    });
    function paintChrome() {
      const unit = !!(session && session.unit);
      if (unit) view = "unit"; else if (session) view = "test"; else if (flash) view = "flash";
      const atTab = isTab(view), atHome = view === "home";
      if (shell) shell.dataset.view = view;
      const bar = $("unit-bar"), tc = $("test-controls"), path = $("path-card"), prog = $("level-progress"), tb = $("test-bar"), card = $("quiz-card");
      const tabs = $("home-tabs"), pc = $("place-card"), wc = $("words-card"), kc = $("write-card");
      document.querySelectorAll(".app-shell > .hero").forEach((h) => { h.hidden = !atTab; });
      if (tabs) {
        tabs.hidden = !atTab;
        tabs.querySelectorAll("[data-tab]").forEach((a) => { const on = a.dataset.tab === (view === "level" ? "quiz" : view); a.classList.toggle("is-on", on); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
      }
      const testTab = view === "quiz" || view === "level";
      if (tc) tc.hidden = !testTab;
      // 테스트 탭: 주소(?tab=quiz·level)와 상관없이 같은 화면. 레벨 테스트를 아직 안 봤으면 그 카드가 위
      if (testTab && tc && pc && tc.parentNode === pc.parentNode) { if (!placed()) { if (pc.nextElementSibling !== tc) tc.before(pc); } else if (tc.nextElementSibling !== pc) tc.after(pc); }
      if (card) card.hidden = atTab || view === "flash";
      paintFlash();
      if (pc) { pc.hidden = !testTab; if (!pc.hidden) paintPlace(); }
      if (wc) { wc.hidden = view !== "words"; if (!wc.hidden) paintWords(); }
      if (kc) { kc.hidden = view !== "write"; if (!kc.hidden) KW.paintTab(kc, { lang: cfg.lang, words: cfg.words, levels: LEVELS, levelName: cfg.levelName, lessons: cfg.lessons }); }
      const rc = $("review-card");
      if (rc) { rc.hidden = !atHome || !paintReview(); if (path) { if (rc.classList.contains("is-clear")) path.after(rc); else path.before(rc); } }   // 오늘 복습이 끝났으면 이어서 하기가 먼저
      const dc = $("today-card"), today = !!dc && atHome && paintToday();
      if (dc) dc.hidden = !today;
      if (path) { path.hidden = !atHome || !cfg.steps || today; if (!path.hidden) paintPath(); }
      const hint = $("level-hint");
      if (hint) hint.hidden = !atHome || !firstVisit();
      if (prog) { prog.hidden = !atHome || !cfg.steps; if (!prog.hidden) paintProgress(); }
      if (atTab) updateLink();
      if (tb) { tb.hidden = view !== "test"; if (!tb.hidden) paintTestBar(); }
      if (!bar) return;
      const at = unit ? { level: session.level, lesson: session.lesson, step: session.mode } : flash ? { level: flash.level, lesson: flash.lesson, step: "study" } : null;
      bar.hidden = !at;
      if (!at) { bar.replaceChildren(); return; }
      const top = el("div", { className: "unit-bar-top" });
      const back = el("a", { className: "unit-bar-back", href: location.pathname }, `← ${T.backUnit}`);
      back.addEventListener("click", (e) => { e.preventDefault(); openUnits(at.level, at.lesson); });
      top.append(el("span", { className: "unit-bar-label" }, T.unitNow), back);
      bar.replaceChildren(top, el("strong", { className: "unit-bar-title" }, lessonTitle(at.level, at.lesson)), stepChips(at.level, at.lesson, at.step).ol);
    }
    // 따로 테스트 중 위쪽 줄: 무엇을 푸는지 + 학습 홈으로
    function paintTestBar() {
      const tb = $("test-bar");
      if (session && session.kind === "placement") {
        const back = el("button", { type: "button", className: "unit-bar-back test-bar-home" }, T.placeBack);
        back.addEventListener("click", goHome);
        const top = el("div", { className: "unit-bar-top" });
        top.append(el("span", { className: "unit-bar-label" }, T.placeTitle), back);
        tb.replaceChildren(top, el("strong", { className: "unit-bar-title" }, T.placeWhat(cfg.levelName(LEVELS[0]), cfg.levelName(LEVELS[LEVELS.length - 1]))));
        return;
      }
      const what = session && session.kind !== "test" ? `${session.kind === "wrong" ? T.wrong : session.kind === "review" ? T.review : T.saved} · ${modeName(mode)}`
        : `${cfg.levelName(session ? session.level : prefs.level)} · ${modeName(mode)} · ${T.count(prefs.count)}`;
      const back = el("button", { type: "button", className: "unit-bar-back test-bar-home" }, T.home);
      back.addEventListener("click", goHome);
      const top = el("div", { className: "unit-bar-top" });
      top.append(el("span", { className: "unit-bar-label" }, T.testName), back);
      tb.replaceChildren(top, el("strong", { className: "unit-bar-title" }, what));
    }
    // 급수별 진도: 단원 몇 개를 완벽하게 했는지 + 단계까지 센 막대. 급수를 누르면 그 자리에서 단원 목록이 펼쳐지고,
    // 단원마다 외우기·사지선다·뜻 맞추기·입력 칸을 눌러 바로 푼다 (외우기는 플래시카드)
    let openLevel = "";
    function paintProgress() {
      const box = $("level-progress");
      const list = el("div", { className: "level-rows" });
      const last = cfg.steps.last();
      UNIT_LEVELS.forEach((level) => {
        const ls = cfg.lessons(level) || [];
        if (!ls.length) return;
        let perfect = 0, part = 0, nextNo = 0;
        const sums = ls.map((L) => cfg.steps.summary(L.all || L.words));
        sums.forEach((m, idx) => { if (m.perfect) perfect += 1; else if (!nextNo) nextNo = idx + 1; part += m.ratio; });
        const open = openLevel === level, panelId = `level-units-${level}`;
        const section = el("section", { className: "level-group" + (open ? " is-open" : "") });
        const row = el("button", { type: "button", className: "level-row" + (perfect === ls.length ? " is-done" : "") });
        row.dataset.level = level;
        row.setAttribute("aria-expanded", String(open));
        row.setAttribute("aria-controls", panelId);
        const track = el("span", { className: "lesson-bar" }), fill = el("i");
        fill.style.width = `${Math.round((part / ls.length) * 100)}%`; track.append(fill);
        const text = el("span", { className: "level-row-text" });
        text.append(el("strong", {}, cfg.levelName(level)), el("span", { className: "level-row-meta" }, T.progressRow(perfect, ls.length) + (nextNo && perfect ? ` · ${T.progressNext(nextNo)}` : "") + (tokensOn() && PLUS().TOKEN_COST[level] ? ` · ${T.tokenCost(PLUS().TOKEN_COST[level])}` : "")));
        const mark = el("span", { className: "topic-mark" }, open ? "−" : "+"); mark.setAttribute("aria-hidden", "true");
        row.append(text, mark, track);
        row.addEventListener("click", () => {
          openLevel = open ? "" : level;
          paintProgress();
          const again = box.querySelector(`.level-row[data-level="${level}"]`); if (again) again.focus({ preventScroll: true });
        });
        section.append(row);
        if (open) {
          // 지금 할 단원: 이 급수에서 마지막으로 연 단원이 완벽하지 않으면 그것, 아니면 완벽하지 않은 첫 단원
          const cur = last && last.level === level && sums[last.lesson - 1] && !sums[last.lesson - 1].perfect ? last.lesson : nextNo;
          const ol = el("ol", { id: panelId, className: "unit-rows" });
          ol.setAttribute("aria-label", T.unitsOf(cfg.levelName(level)));
          ls.forEach((L, idx) => {
            const i = idx + 1, m = sums[idx];
            const li = el("li", { className: "unit-row" + (m.perfect ? " is-done" : "") + (i === cur ? " is-current" : "") });
            li.dataset.unit = String(i);
            const head = el("div", { className: "unit-row-head" });
            head.append(el("span", { className: "unit-row-no" }, T.unitNo(i)), el("strong", { className: "unit-row-title" }, L.title || ""));
            if (m.perfect) head.append(el("span", { className: "path-done" }, T.pathDone));
            else if (tokensOn() && PLUS().unitOpen(`${level}:${i}`)) head.append(el("span", { className: "path-open" }, T.tokenOpen(Math.max(1, Math.ceil((PLUS().openUntil(`${level}:${i}`) - Date.now()) / 3600000)))));
            li.append(head, stepChips(level, i, m.perfect ? "" : m.next).ol);
            ol.append(li);
          });
          section.append(ol);
        }
        list.append(section);
      });
      const head = el("div", { className: "path-head" });
      head.append(el("h2", {}, T.progressTitle));
      // 토큰 (웹 무료·앱 무료): 지금 가진 수. 누르면 받는 법·쓰는 법
      if (tokensOn()) {
        const chip = el("button", { type: "button", className: "token-chip", title: T.tokenWhat }, T.tokenChip(PLUS().tokens()));
        chip.setAttribute("aria-label", `${T.tokenChip(PLUS().tokens())} · ${T.tokenWhat}`);
        chip.addEventListener("click", () => PLUS().wallet());
        head.append(chip);
      }
      // 멤버십 버튼 (12월 18일 채민 님 "멤버십 구매 버튼을 보기 쉬운 위치에"): 학습 진도 탭 맨 위, 토큰 옆.
      // 웹 무료 → /japanese/plus/ (결제 키가 없으면 그 페이지가 "준비 중"), 무료 앱 → Play 구독 창(앱엔 웹 가격·링크 없음), 플러스면 없음
      const plusBtn = plusButton();
      if (plusBtn) head.append(plusBtn);
      box.replaceChildren(head, list);
    }
    function plusButton() {
      const P = PLUS(), t = P && P.tier ? P.tier() : "none";
      if (t !== "web" && t !== "app") return null;
      const pay = window.NDPay;
      let b;
      if (t === "web") {
        b = el("a", { className: "plus-btn", href: "/japanese/plus/", title: T.plusWhat },
          pay && pay.ready && pay.ready() && pay.plans && pay.plans.monthly ? T.plusBtnPrice(pay.plans.monthly.price) : T.plusBtn);
      } else {
        b = el("button", { type: "button", className: "plus-btn", title: T.plusWhat }, T.plusBtn);
        b.addEventListener("click", () => P.ask("plus"));
      }
      b.setAttribute("aria-label", `${b.textContent} · ${T.plusWhat}`);
      return b;
    }
    // 단원 목록 (이어서 하기의 "단원 목록", 단원 학습의 "단원 목록으로"): 학습 진도 탭에서 그 급수를 펼치고 그 단원으로 내려간다
    function openUnits(level, lesson) {
      openLevel = UNIT_LEVELS.includes(level) ? level : "";
      const reveal = () => {
        const row = lesson && document.querySelector(`#level-progress #level-units-${openLevel} [data-unit="${lesson}"]`);
        const target = row || document.querySelector(`#level-progress .level-row[data-level="${openLevel}"]`);
        if (target) target.scrollIntoView({ block: "center" });
        const focus = target && (target.querySelector("a, button") || target);
        if (focus) focus.focus({ preventScroll: true });
      };
      if (session || flash || view !== "home") showTab("home", { then: reveal }); else { paintChrome(); reveal(); }
    }
    /* ---------- 외우기: 플래시카드 (퀴즈렛처럼) ----------
       카드 앞면은 단어, 누르면 뒷면(읽기·뜻·영어 뜻). "알아요"면 그 단어를 외웠어요로 저장하고 이번 판에서 빠진다.
       "아직이에요"면 남겨 두었다가, 한 바퀴가 끝나면 남은 카드만 다시 돈다. 모두 "알아요"가 되면 외우기 단계 끝.
       처음에는 아직 안 외운 단어만 나온다(다 외운 단원이면 전체를 다시 본다). 카드 글자는 단어장 탭과 같은 cfg.wordList().row */
    let rowOf = null;
    const cardRow = (w) => { if (!rowOf) rowOf = cfg.wordList ? cfg.wordList().row : (x) => ({ head: x.word || "", sub: x.reading || "" }); return rowOf(w); };
    // 카드 앞면의 큰 단어: 글자 수(--n)에 맞춰 크기를 정해 한 줄에 들어가게 (style.css .flash-head)
    const bigWord = (r) => { const h = el("span", { className: "flash-head", lang: r.headLang || "" }, r.head); h.style.setProperty("--n", String([...String(r.head)].length)); return h; };
    // 시작할 급수 1단원은 언제 열어도(새로고침·이어서 하기 포함) 첫 화면에서 본 오늘의 한 장부터 낸다
    function startFlash(level, i, full) {
      const words = unitWords(level, i);
      if (!words.length || unitLocked(level, i, () => { go(studyHref(level, i)); startFlash(level, i, full); window.scrollTo({ top: 0 }); })) return false;
      cfg.steps.setLast(level, i);
      session = null; showResult(false);
      const open = full ? [] : words.filter((w) => !cfg.steps.isLearned(w));
      const queue = open.length ? open : [...words];
      const first = cfg.today && !full && i === 1 && level === startLevel() ? todayWord(words) : null;
      if (first && queue.includes(first)) { queue.splice(queue.indexOf(first), 1); queue.unshift(first); }
      const note = full ? "" : open.length && open.length < words.length ? T.flashUnchecked(open.length, words.length - open.length) : !open.length ? T.flashReviewAll(words.length) : "";
      flash = { level, lesson: i, queue, index: 0, known: 0, again: [], history: [], flipped: false, done: false, note, enter: "" };
      view = "flash";
      paintChrome();
      try { window.dispatchEvent(new CustomEvent("nd:session-start", { detail: { kind: "flash", unit: true, level, lesson: i, mode: "study", count: queue.length } })); } catch (e) {}
      return true;
    }
    function goFlash(level, i, full) { if (unitLocked(level, i, () => goFlash(level, i, full))) return false; go(studyHref(level, i)); const ok = startFlash(level, i, full); window.scrollTo({ top: 0 }); return ok; }
    /* 움직임: 뒤집기는 카드 속(.flash-inner)이 Y축으로 돈다. 넘기기는 카드가 고른 쪽(알아요 → 오른쪽, 아직이에요 → 왼쪽)으로 날아가고
       다음 카드가 뒤에서 올라온다. 손가락으로 끌면 카드가 따라온다. 동작 줄이기 설정이면 움직임 없이 바로 바뀐다 */
    const calm = () => !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    let flashBusy = false;
    function flyOut(dir, then) {
      const face = document.querySelector("#flash-card .flash-face");
      if (face) { face.setAttribute("data-lean", dir > 0 ? "know" : "again"); face.setAttribute("data-side", dir > 0 ? "know" : "again"); face.style.setProperty("--lean", "1"); markButtons(dir > 0 ? "know" : "again"); }
      if (!face || calm()) { if (face && calm()) { flashBusy = true; setTimeout(() => { flashBusy = false; then(); }, 180); return; } then(); return; }
      flashBusy = true;
      face.style.transition = "transform .26s ease-in, opacity .26s ease-in";
      face.style.transform = `translateX(${dir * 115}%) rotate(${dir * 14}deg)`;
      face.style.opacity = "0";
      setTimeout(() => { flashBusy = false; then(); }, 260);
    }
    function flashAnswer(known) {
      if (!flash || flash.done || flashBusy || flash.index >= flash.queue.length) return;
      const w = flash.queue[flash.index];
      flyOut(known ? 1 : -1, () => {
        flash.history.push({ known, was: cfg.steps.isLearned(w), wasWrong: inWrong(w) });   // 이전 단어로 돌아가면 이 기록으로 되돌린다
        cfg.steps.learn(w, known);
        if (!known) setWrong(w, true);   // 아직이에요 → 모르는 단어에도 넣는다 (알아요는 빼지 않는다: 모르는 단어는 퀴즈에서 맞혀야 빠진다)
        if (known) flash.known += 1; else flash.again.push(w);
        flash.index += 1; flash.flipped = false; flash.enter = "next";
        if (flash.index >= flash.queue.length) paintChrome(); else paintFlash(true);   // 한 바퀴 끝: 단계 줄(외우기 ✓)도 새로
      });
    }
    // 이전 단어: 한 장 뒤로 가며 그 카드에 매긴 알아요·아직이에요를 되돌린다(외웠어요 표시도 매기기 전으로). 한 바퀴 안에서만
    function flashPrev() {
      if (!flash || flashBusy || !flash.history.length) return;
      const atEnd = flash.index >= flash.queue.length;
      const h = flash.history.pop();
      flash.index -= 1;
      cfg.steps.learn(flash.queue[flash.index], h.was);
      if (h.wasWrong !== undefined) setWrong(flash.queue[flash.index], h.wasWrong);
      if (h.known) flash.known -= 1; else flash.again.pop();
      flash.flipped = false; flash.done = false; flash.enter = h.known ? "back-right" : "back-left";
      if (atEnd) paintChrome(); else paintFlash(true);
    }
    // 모르는 단어(wrong) 칸: 외우기 카드의 아직이에요도 여기에 모은다
    function inWrong(w) { return !!(cfg.keys.wrong && readSet("wrong").has(cfg.wordKey(w))); }
    function setWrong(w, on) {
      if (!cfg.keys.wrong) return;
      const set = readSet("wrong"), key = cfg.wordKey(w);
      if (on === set.has(key)) return;
      if (on) set.add(key); else set.delete(key);
      cfg.store.save(cfg.keys.wrong, set);
      updateLink();
    }
    // 끄는 동안·넘기는 동안 고르는 쪽 버튼에 불을 켠다 (어느 쪽으로 기록되는지 보이게)
    function markButtons(side) {
      const box = $("flash-card"); if (!box) return;
      const k = box.querySelector(".flash-know"), a = box.querySelector(".flash-again");
      if (k) k.classList.toggle("is-lean", side === "know");
      if (a) a.classList.toggle("is-lean", side === "again");
    }
    function flashFlip() {
      if (!flash || flashBusy || flash.index >= flash.queue.length) return;
      flash.flipped = !flash.flipped;
      const face = document.querySelector("#flash-card .flash-face");
      if (!face) { paintFlash(true); return; }
      face.classList.toggle("is-flipped", flash.flipped);
      face.setAttribute("aria-pressed", String(flash.flipped));
      const [fr, bk] = face.querySelectorAll(".flash-side");
      if (fr) fr.setAttribute("aria-hidden", String(flash.flipped));
      if (bk) bk.setAttribute("aria-hidden", String(!flash.flipped));
    }
    function paintFlash(keepFocus) {
      const card = $("quiz-card");
      let box = $("flash-card");
      if (!flash || view !== "flash") { if (box) { box.hidden = true; box.replaceChildren(); } return; }
      if (!box) { box = el("section", { id: "flash-card", className: "flash-card" }); box.setAttribute("aria-live", "polite"); if (card) card.after(box); else document.querySelector("main").append(box); }
      box.hidden = false;
      const f = flash, total = f.queue.length;
      // 한 바퀴 끝
      if (f.index >= total) {
        const end = el("div", { className: "flash-end" });
        const actions = el("div", { className: "result-actions" });
        const btn = (text, primary, onClick) => { const b = el("button", { type: "button", className: primary ? "next-button" : "result-button" }, text); b.addEventListener("click", onClick); actions.append(b); return b; };
        if (f.again.length) {
          end.append(el("p", { className: "reveal-label" }, ST.study), el("strong", { className: "flash-end-title" }, T.flashRoundEnd(f.known, f.again.length)));
          btn(T.flashMore(f.again.length), true, () => { flash = { ...f, queue: shuffle(f.again), index: 0, known: 0, again: [], history: [], flipped: false, note: "", enter: "next" }; paintFlash(); window.scrollTo({ top: 0 }); });
        } else {
          f.done = true;
          if (!f.told) { f.told = true; try { window.dispatchEvent(new CustomEvent("nd:session-done", { detail: { kind: "flash", unit: true, passed: true, level: f.level, lesson: f.lesson, mode: "study", correct: f.known, total } })); } catch (e) {} }
          end.append(el("p", { className: "reveal-label" }, ST.study), el("strong", { className: "flash-end-title" }, T.flashDone));
          const m = cfg.steps.summary(unitWords(f.level, f.lesson));
          const step = m.next && m.next !== "study" ? m.next : m.perfect ? "" : NDSteps.MODES[0];
          if (step) btn(T.nextStep(ST[step]), true, () => { goLesson(f.level, f.lesson, step); window.scrollTo({ top: 0 }); });
          else if (lessonOf(f.level, f.lesson + 1)) btn(T.studyNext, true, () => goFlash(f.level, f.lesson + 1));
          btn(T.flashReview, false, () => goFlash(f.level, f.lesson, true));
        }
        const back = btn(T.backUnit, false, () => openUnits(f.level, f.lesson));
        // 이번 바퀴에 매긴 것: 알아요·아직이에요로 나눈 단어 목록 (history[i] 가 queue[i] 의 답)
        const marks = f.history.map((h, i) => ({ w: f.queue[i], known: h.known }));
        const list = (known) => {
          const ws = marks.filter((m) => m.known === known).map((m) => m.w);
          if (!ws.length) return null;
          const sec = el("div", { className: "flash-list " + (known ? "is-know" : "is-again") });
          sec.append(el("p", { className: "flash-list-title" }, known ? T.flashListKnow(ws.length) : T.flashListAgain(ws.length)));
          const ul = el("ul");
          ws.forEach((w) => { const r = cardRow(w), li = el("li"); li.append(el("span", { className: "flash-list-head", lang: r.headLang || "" }, r.head)); if (r.meaning) li.append(el("span", { className: "flash-list-meaning" }, r.meaning)); ul.append(li); });
          sec.append(ul);
          return sec;
        };
        [list(false), list(true)].forEach((sec) => { if (sec) end.append(sec); });
        if (f.history.length) { const pv = el("button", { type: "button", className: "flash-prev flash-prev-end" }, "‹ " + T.flashPrev); pv.addEventListener("click", flashPrev); end.append(pv); }
        end.append(actions);
        box.replaceChildren(end);
        const first = actions.querySelector("button") || back;
        if (first) first.focus({ preventScroll: true });
        return;
      }
      const w = f.queue[f.index], r = cardRow(w);
      const meta = el("div", { className: "flash-meta" });
      const prev = el("button", { type: "button", className: "flash-prev" }, "‹ " + T.flashPrev);
      prev.disabled = !f.history.length;
      prev.addEventListener("click", flashPrev);
      meta.append(prev, el("span", { className: "flash-pos" }, `${f.index + 1} / ${total}`), el("span", { className: "flash-tally" }, T.flashTally(f.known, f.again.length)));
      const bar = el("span", { className: "flash-progress" }), fill = el("i"); fill.style.width = `${Math.round((f.index / total) * 100)}%`; bar.append(fill);
      // 앞면·뒷면을 함께 그려 두고 .is-flipped 로 돌린다 (뒤집을 때 다시 그리지 않아야 움직임이 보인다)
      const face = el("button", { type: "button", className: "flash-face" + (f.flipped ? " is-flipped" : "") + (f.enter && !calm() ? " enter-" + f.enter : "") });
      f.enter = "";
      face.setAttribute("aria-pressed", String(f.flipped));
      const inner = el("span", { className: "flash-inner" });
      const front = el("span", { className: "flash-side flash-front" });
      front.append(bigWord(r), el("span", { className: "flash-hint" }, T.flashFlip));
      const back = el("span", { className: "flash-side flash-backside" });
      back.append(el("span", { className: "flash-head flash-head-small", lang: r.headLang || "" }, r.head));
      const backBox = el("span", { className: "flash-back" });
      if (r.sub && r.sub !== r.head) backBox.append(el("span", { className: "flash-sub", lang: r.subLang || "" }, r.sub));
      if (r.meaning) backBox.append(el("span", { className: "flash-meaning" }, r.meaning));
      if (r.small) backBox.append(el("span", { className: "flash-small" }, r.small));
      back.append(backBox);
      front.setAttribute("aria-hidden", String(f.flipped)); back.setAttribute("aria-hidden", String(!f.flipped));
      inner.append(front, back); face.append(inner);
      // 끄는 쪽 도장: 오른쪽으로 밀면 "알아요", 왼쪽이면 "아직이에요" (뒤집혀도 바로 보이게 .flash-inner 밖에 둔다)
      const stampKnow = el("span", { className: "flash-stamp flash-stamp-know" }, "✓ " + T.flashKnow);
      const stampAgain = el("span", { className: "flash-stamp flash-stamp-again" }, "↺ " + T.flashAgain);
      stampKnow.setAttribute("aria-hidden", "true"); stampAgain.setAttribute("aria-hidden", "true");
      face.append(stampKnow, stampAgain);
      // 누르면 뒤집기, 끌면 카드가 따라오고 60px 넘게 옆으로 놓으면 알아요(→)·아직이에요(←)
      let sx = null, sy = null, dx = 0, drag = false, swiped = false;
      const snap = () => { face.style.transition = "transform .2s ease-out"; face.style.transform = ""; face.removeAttribute("data-lean"); face.removeAttribute("data-side"); face.style.removeProperty("--lean"); markButtons(""); };
      face.addEventListener("pointerdown", (e) => { if (flashBusy) return; sx = e.clientX; sy = e.clientY; dx = 0; drag = false; swiped = false; });
      face.addEventListener("pointermove", (e) => {
        if (sx == null) return;
        dx = e.clientX - sx; const dy = e.clientY - sy;
        if (!drag && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) { drag = true; try { face.setPointerCapture(e.pointerId); } catch (_) {} face.style.transition = "none"; }
        if (!drag) return;
        face.style.transform = `translateX(${dx}px) rotate(${dx / 20}deg)`;
        // 도장은 밀수록 진해지고 60px(넘어가는 선)에서 다 보인다
        face.setAttribute("data-side", dx > 0 ? "know" : "again");
        face.style.setProperty("--lean", String(Math.min(1, Math.abs(dx) / 60)));
        if (Math.abs(dx) > 60) face.setAttribute("data-lean", dx > 0 ? "know" : "again"); else face.removeAttribute("data-lean");
        markButtons(Math.abs(dx) > 60 ? (dx > 0 ? "know" : "again") : "");
      });
      face.addEventListener("pointerup", (e) => {
        if (sx == null) return;
        dx = e.clientX - sx; const dy = e.clientY - sy; sx = null;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { swiped = true; flashAnswer(dx > 0); }
        else if (drag) { swiped = true; snap(); }
        drag = false;
      });
      face.addEventListener("pointercancel", () => { sx = null; drag = false; snap(); });
      face.addEventListener("click", () => { if (swiped) { swiped = false; return; } flashFlip(); });
      const actions = el("div", { className: "flash-actions" });
      const again = el("button", { type: "button", className: "flash-again" }, "← " + T.flashAgain);
      const know = el("button", { type: "button", className: "flash-know" }, T.flashKnow + " →");
      again.addEventListener("click", () => flashAnswer(false));
      know.addEventListener("click", () => flashAnswer(true));
      actions.append(again, know);
      const parts = [meta, bar];
      if (f.note && f.index === 0) parts.push(el("p", { className: "flash-note" }, f.note));
      parts.push(face, actions);
      // 한자가 있는 일본어 단어는 "한자 써 보기" (/shared/kanjiwrite.js 가 있는 페이지만)
      const KW = window.NDKanjiWrite;
      if (KW && r.headLang === "ja" && (KW.has(r.head) || r.kana)) {
        KW.addStyle();
        const write = el("button", { type: "button", className: "flash-write" }, KW.text(cfg.lang)[r.kana ? "kanaButton" : "button"]);
        write.addEventListener("click", () => KW.open({ word: r.head, reading: r.sub, meaning: r.meaning, lang: cfg.lang, kana: r.kana, returnFocus: write }));
        parts.push(write);
      }
      parts.push(el("p", { className: "flash-keys" }, T.flashKeys), el("p", { className: "flash-swipe" }, T.flashSwipe));
      box.replaceChildren(...parts);
      if (keepFocus) face.focus({ preventScroll: true });
    }
    // 키보드: ← 아직이에요, → 알아요, ⌫ 이전 단어 (스페이스·엔터는 카드 버튼이 뒤집는다)
    document.addEventListener("keydown", (e) => {
      if (!flash || view !== "flash" || e.altKey || e.ctrlKey || e.metaKey) return;
      if (window.NDKanjiWrite && window.NDKanjiWrite.isOpen()) return;   // 한자 써 보기 창이 떠 있는 동안은 카드를 넘기지 않는다
      if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || "")) return;
      if (e.key === "Backspace") { e.preventDefault(); flashPrev(); return; }
      if (flash.index >= flash.queue.length) return;
      if (e.key === "ArrowRight") { e.preventDefault(); flashAnswer(true); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); flashAnswer(false); }
    });
    // 외우기 링크(?…&quiz=study)는 새로 불러오지 않고 바로 카드로
    document.addEventListener("click", (e) => {
      const a = e.target && e.target.closest && e.target.closest('a[href*="quiz=study"]');
      if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || !cfg.steps) return;
      const q = new URLSearchParams(a.getAttribute("href").split("?")[1] || ""), lv = q.get("level"), no = Number(q.get("lesson"));
      if (!UNIT_LEVELS.includes(lv) || !lessonOf(lv, no)) return;
      e.preventDefault(); goFlash(lv, no);
    });
    /* ---------- 단어장 탭: 예전 단어장 페이지(/wordbook·/tangocho·/en/wordbook/…)를 여기로 합쳤다 ----------
       단원 카드(주제별 묶음)·외우기 체크·★ 내 단어장·모르는 단어·검색은 /shared/wordlist.js 가 그린다.
       페이지는 cfg.wordList() 로 그 설정(단어·저장 키·행 글자·검색 대상)을 넘긴다. 처음 이 탭을 열 때 한 번만 만든다.
       단원은 주소 # (#level=N5&lesson=3) 로 열린다: ${cfg.wordbook}#… 링크가 바로 그 단원 창으로 온다 */
    let wordList = null;
    function paintWords() {
      if (wordList) { wordList.refresh(); return; }   // 퀴즈를 풀고 돌아오면 외운 단어·단계 표시를 새로 읽는다
      if (!cfg.wordList || !window.NDWordList) return;
      const wl = cfg.wordList();
      const box = $("words-card");
      const head = el("div", { className: "path-head" });
      head.append(el("h2", {}, T.tabWords));
      const levels = el("div", { className: "level-buttons words-levels" });
      levels.setAttribute("role", "group"); levels.setAttribute("aria-label", T.wordsLevel);
      const btn = (level, text, on) => { const b = el("button", { type: "button", className: "level-btn" + (on ? " active" : "") }, text); b.dataset.level = level; return b; };
      wl.levels.forEach((lv, i) => levels.append(btn(lv, cfg.levelName(lv), i === 0)));
      levels.append(btn("saved", T.wordsSaved));
      if (wl.keys.wrong) levels.append(btn("wrong", T.wordsWrong));
      const tools = el("div", { className: "list-tools" });
      const input = el("input", { type: "search", id: "search", placeholder: wl.placeholder || "", autocomplete: "off" });
      input.setAttribute("aria-label", wl.searchLabel || wl.placeholder || "");
      input.setAttribute("autocapitalize", "off"); input.setAttribute("spellcheck", "false");
      tools.append(input);
      const count = el("p", { className: "list-count", id: "list-count" });
      const list = el("ul", { className: "vocabulary-list", id: "vocabulary-list" });
      box.replaceChildren(head, el("p", { className: "path-lead" }, T.wordsLead), levels, tools, count, list);
      wordList = NDWordList.mount(Object.assign({}, wl, { root: box }));
    }
    // 오늘 복습 카드 (학습 진도 탭 맨 위): 복습할 단어가 있으면 시작 버튼, 다 했으면 한 줄. 외운 단어가 없으면 숨긴다(false)
    function paintReview() {
      const box = $("review-card"), c = cfg.steps.reviewCount(cfg.words);
      if (!c.total) { box.replaceChildren(); return false; }
      const head = el("div", { className: "path-head" });
      box.classList.toggle("is-clear", !c.due);
      head.append(el("h2", {}, T.review));
      if (!c.due) { box.replaceChildren(head, el("p", { className: "path-lead" }, T.reviewNone(c.total))); return true; }
      const row = el("div", { className: "path-row" }), n = reviewBatch();
      if (n <= 0) {
        const more = el("a", { className: "path-go", href: "?mode=review" }, T.reviewMore);
        more.addEventListener("click", (e) => { e.preventDefault(); PLUS().ask("review"); });
        row.append(el("strong", { className: "path-title" }, T.reviewDue(c.due)), more);
        box.replaceChildren(head, el("p", { className: "path-lead" }, T.reviewFreeDone(PLUS().FREE_REVIEW)), row);
        return true;
      }
      const go = el("a", { className: "path-go", href: "?mode=review" }, T.reviewGo(Math.min(c.due, n)));
      go.addEventListener("click", (e) => {
        e.preventDefault(); note("");
        try { history.pushState({ ndTest: true }, "", "?mode=review"); } catch (err) {}
        if (!startReview()) showTab("home");
        window.scrollTo({ top: 0 });
      });
      row.append(el("strong", { className: "path-title" }, T.reviewDue(c.due)), go);
      box.replaceChildren(head, el("p", { className: "path-lead" }, T.reviewLead), row);
      return true;
    }
    // 단원 학습 안내 카드: 마지막으로 연 단원의 다음 단계로 바로 가거나, 처음이면 N5 1단원부터
    // 처음 시작할 급수: 레벨 테스트를 봤으면 추천 급수, 아니면 N5
    const startLevel = () => { const r = readPlace(); return r && LEVELS.includes(r.start) && lessonOf(r.start, 1) ? r.start : "N5"; };
    // 오늘의 한 장: 시작할 급수 1단원에서 날마다 다른 단어 하나. 누르면 읽기·뜻이 보이고, 시작하면 그 단어부터 외우기 카드로
    // (첫 번째는 토큰 없이, NDPlus.openFirst). 단원을 연 적이 있으면 false → "이어서 하기"가 그 자리를 맡는다
    let todayShown = !!(window.NDTodayEarly && window.NDTodayEarly.shown);   // 자료를 받는 동안 이미 뒤집어 봤으면 그대로
    const todayWord = (words) => { const now = new Date(); return words[Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 864e5) % words.length]; };
    function paintToday() {
      const D = cfg.today, last = cfg.steps.last();
      if (last && lessonOf(last.level, last.lesson)) return false;
      const level = startLevel(), words = unitWords(level, 1);
      if (!words.length) return false;
      const word = todayWord(words), r = cardRow(word);
      const head = el("div", { className: "today-head" });
      head.append(el("h2", {}, D.title), el("span", { className: "today-unit" }, D.unit(cfg.levelName(level))));
      const face = el("button", { type: "button", className: "today-face" });
      const answer = el("span", { className: "today-answer" });
      if (r.sub && r.sub !== r.head) answer.append(el("span", { className: "flash-sub", lang: r.subLang || "" }, r.sub));
      answer.append(el("span", { className: "flash-meaning" }, r.meaning));
      const hint = el("span", { className: "flash-hint" }, D.flip);
      const flip = () => { answer.hidden = !todayShown; hint.hidden = todayShown; face.setAttribute("aria-expanded", String(todayShown)); };
      face.append(bigWord(r), hint, answer);
      face.addEventListener("click", () => { todayShown = !todayShown; flip(); });
      flip();
      const go = el("button", { type: "button", className: "path-go today-go" }, D.go);
      go.append(el("small", {}, D.goNote(words.length)));
      go.addEventListener("click", () => {
        if (PLUS() && PLUS().openFirst) PLUS().openFirst(`${level}:1`);
        goFlash(level, 1);
      });
      const parts = [head, face, go], free = D.free(PLUS() && PLUS().tier ? PLUS().tier() : "none");
      if (free) parts.push(el("p", { className: "today-free" }, free));
      const box = $("today-card"), early = window.NDTodayEarly;
      box.replaceChildren(...parts); box.removeAttribute("data-early");
      // 자료를 받는 동안 이미 시작을 눌렀으면 바로 카드로
      if (early && early.go) { early.go = false; setTimeout(() => go.click(), 0); }
      return true;
    }
    function paintPath() {
      const box = $("path-card");
      const head = el("div", { className: "path-head" });
      const body = [head];
      let last = cfg.steps.last();
      if (last && !lessonOf(last.level, last.lesson)) last = null;
      const listBtn = el("button", { type: "button", className: "path-list" }, T.pathList);
      head.append(el("h2", {}, T.pathTitle), listBtn);
      const row = el("div", { className: "path-row" });
      if (!last) {
        // 레벨 테스트를 봤으면 추천 급수부터
        const r = readPlace(), lv = startLevel();
        listBtn.addEventListener("click", () => openUnits(lv, 1));
        body.push(el("p", { className: "path-lead" }, r && r.scores ? (r.known === r.start ? T.placeTop(cfg.levelName(lv)) : T.placeRec(cfg.levelName(lv))) : T.pathLead));
        row.append(el("strong", { className: "path-title" }, T.pathStart(cfg.levelName(lv))));
        if (lessonOf(lv, 1)) row.append(el("a", { className: "path-go", href: studyHref(lv, 1) }, T.pathStudy));
        body.push(row);
      } else {
        let { level, lesson } = last;
        let m = cfg.steps.summary(unitWords(level, lesson));
        // 다 끝낸 단원이면 다음 단원으로 안내한다
        if (m.perfect && lessonOf(level, lesson + 1)) { lesson += 1; m = cfg.steps.summary(unitWords(level, lesson)); }
        listBtn.addEventListener("click", () => openUnits(level, lesson));
        body.push(el("p", { className: "path-lead" }, T.pathResume));
        row.append(el("strong", { className: "path-title" }, lessonTitle(level, lesson)));
        if (m.perfect) row.append(el("span", { className: "path-done" }, T.pathDone));
        else if (m.next === "study") row.append(el("a", { className: "path-go", href: studyHref(level, lesson) }, T.pathStudy));
        else {
          const go = el("a", { className: "path-go", href: lessonHref(level, lesson, m.next) }, `${ST[m.next]} →`);
          go.addEventListener("click", (e) => { e.preventDefault(); goLesson(level, lesson, m.next); window.scrollTo({ top: 0 }); });
          row.append(go);
        }
        body.push(row, stepChips(level, lesson, m.next).ol);
      }
      box.replaceChildren(...body);
    }

    /* ---------- 레벨 테스트 결과 ---------- */
    function placeResult(s) {
      const shown = s.queue.slice(0, s.shown || s.queue.length), scores = {};
      let known = "", streak = true;
      LEVELS.forEach((lv) => {
        const n = shown.filter((w) => w.level === lv).length;
        if (!n) { streak = false; return; }
        const c = s.place[lv] || 0;
        scores[lv] = [c, n];
        if (streak && passes(c, n)) known = lv; else streak = false;
      });
      const i = LEVELS.indexOf(known);
      let startLv = known ? LEVELS[Math.min(i + 1, LEVELS.length - 1)] : "N5";
      if (!lessonOf(startLv, 1)) startLv = known || "N5";
      return { known, start: startLv, at: Date.now(), scores };
    }
    // 그 급수에서 아직 완벽하지 않은 첫 단원
    function firstOpen(level) {
      const ls = cfg.lessons(level) || [];
      if (!cfg.steps) return 1;
      const k = ls.findIndex((L) => !cfg.steps.summary(L.all || L.words).perfect);
      return k < 0 ? 1 : k + 1;
    }
    function placeSummary(r) {
      const out = [el("h2", { className: "place-level" }, r.known ? T.placeLevel(cfg.levelName(r.known)) : T.placeNone(cfg.levelName(r.start)))];
      if (r.known) out.push(el("p", { className: "place-rec" }, r.known === r.start ? T.placeTop(cfg.levelName(r.known)) : T.placeRec(cfg.levelName(r.start))));
      const rows = el("ol", { className: "place-rows" });
      LEVELS.forEach((lv) => {
        const sc = r.scores && r.scores[lv];
        const li = el("li", { className: sc ? (passes(sc[0], sc[1]) ? "is-pass" : "is-miss") : "is-skip" });
        li.append(el("strong", {}, cfg.levelName(lv)), el("span", {}, sc ? `${sc[0]} / ${sc[1]}` : T.placeNotTested));
        rows.append(li);
      });
      out.push(rows);
      return out;
    }
    const fmtDate = (at) => { try { return new Date(at).toLocaleDateString(T.locale, { month: "long", day: "numeric" }); } catch (e) { return ""; } };
    // 레벨 테스트 화면: 처음이면 안내(+건너뛰기), 봤으면 지난 결과와 다시 보기
    function paintPlace() {
      const box = $("place-card"), r = readPlace();
      const lo = cfg.levelName(LEVELS[0]), hi = cfg.levelName(LEVELS[LEVELS.length - 1]);
      const head = el("div", { className: "path-head" });
      head.append(el("h2", {}, T.placeTitle));
      const body = [head], row = el("div", { className: "place-actions" });
      if (r && r.scores) {
        const lesson = firstOpen(r.start);
        body.push(el("p", { className: "path-lead" }, T.placeLast(fmtDate(r.at))), ...placeSummary(r));
        const again = el("button", { type: "button", className: "result-button" }, T.placeRetry);
        again.addEventListener("click", startPlacement);
        row.append(el("a", { className: "path-go", href: studyHref(r.start, lesson) }, T.placeGo(cfg.levelName(r.start), lesson)), again);
      } else {
        body.push(el("p", { className: "path-lead" }, T.placeLead(lo, hi)), el("p", { className: "place-note" }, T.placeNote));
        const go = el("button", { type: "button", className: "path-go place-start" }, T.placeStart);
        go.addEventListener("click", startPlacement);
        row.append(go);
      }
      body.push(row);
      box.replaceChildren(...body);
    }

    function showResult(show) {
      const card = $("quiz-card"), box = $("session-result");
      card.classList.toggle("is-done", show); box.hidden = !show;
      if (!show) { box.replaceChildren(); return; }
      const s = session, total = s.queue.length;
      if (s.kind === "placement") {
        const r = placeResult(s), lesson = firstOpen(r.start);
        savePlace(r); prefs.level = r.start; savePrefs(); pickLevel(r.start);
        box.replaceChildren(el("p", { className: "reveal-label" }, T.placeTitle), ...placeSummary(r));
        const actions = el("div", { className: "result-actions" });
        const go = el("a", { className: "next-button", href: studyHref(r.start, lesson) }, T.placeGo(cfg.levelName(r.start), lesson));
        const again = el("button", { type: "button", className: "result-button" }, T.placeRetry);
        again.addEventListener("click", startPlacement);
        const toHome = el("button", { type: "button", className: "result-button" }, T.placeToHome);
        toHome.addEventListener("click", () => showTab("home"));
        actions.append(go, again, toHome); box.append(actions);         // 교재 추천(쿠팡 파트너스, 웹 무료 단계만): 시작 추천 급수의 교재 (/shared/books.js)
        if (window.NDBooks) window.NDBooks.slot(box, r.start);
        go.focus();
        return;
      }
      box.replaceChildren(el("p", { className: "reveal-label" }, s.title), el("h2", {}, T.score(s.correct, total)));
      let m = null, ok = false;
      if (s.unit) {
        // 단원 학습: 단원 단어를 그 방식으로 다 맞혔으면 그 단계 통과 (unitsteps.js). 단계 줄을 새 기록으로 다시 그리고,
        // 못 맞힌 단어가 남았으면 그 단어만 다시 풀게, 통과했으면 다음 단계로 이끈다
        paintChrome();
        const chips = stepChips(s.level, s.lesson, s.mode);
        m = chips.summary;
        ok = !!m.done[s.mode];
        if (m.perfect) {
          const p = el("p", { className: "unit-perfect" }, T.perfect);
          const stamp = el("span", { className: "done-badge" }, "済"); stamp.setAttribute("aria-hidden", "true");
          p.append(stamp); box.append(p);
        } else if (ok) box.append(el("p", { className: "unit-passed" }, T.passed(ST[s.mode])));
        else box.append(el("p", { className: "unit-round" }, T.left(Math.max(1, m.total - m.passed[s.mode]))));
        // 연속 학습: 그날 처음 단계를 통과하면 연속 날을 세고, 이틀째부터 토큰을 준다 (/shared/unitsteps.js)
        if (ok && tokensOn() && PLUS().studied) {
          const g = PLUS().studied();
          if (g && g.gained) box.append(el("p", { className: "unit-streak" }, T.streakGain(g.streak, g.gained)));
        }
        box.append(chips.ol);
      }
      if (s.missed.length) {
        const ul = el("ul", { className: "missed-list" });
        s.missed.forEach((w) => { const mm = cfg.missed(w), li = el("li"); li.append(el("strong", { lang: mm.headLang || "" }, mm.head), el("span", {}, mm.sub || "")); ul.append(li); });
        box.append(el("p", { className: "missed-title" }, T.missed(s.missed.length)), ul);
      }
      const actions = el("div", { className: "result-actions" });
      const button = (text, primary, onClick) => { const b = el("button", { type: "button", className: primary ? "next-button" : "result-button" }, text); b.addEventListener("click", onClick); actions.append(b); return b; };
      const link = (text, primary, href) => { const a = el("a", { className: primary ? "next-button" : "result-button", href }, text); actions.append(a); return a; };
      let first = null;
      // 틀린 것만 다시 풀기는 따로 테스트·모아서 풀기에서만. 단원 학습은 아래에서 그 방식으로 아직 못 맞힌 단어만 다시 낸다
      if (s.missed.length && !s.unit) first = button(T.retry(s.missed.length), true, () => start({ ...s, title: `${s.title} · ${T.again}`, words: s.missed }));
      if (s.unit) {
        if (!ok) {
          const n = cfg.steps.words(s.mode, unitWords(s.level, s.lesson), true).length;
          const b = button(T.leftNext(n), true, () => { goLesson(s.level, s.lesson, s.mode, true); window.scrollTo({ top: 0 }); }); first = b;
        } else if (m.perfect) {
          if (lessonOf(s.level, s.lesson + 1)) { const a = link(T.studyNext, true, studyHref(s.level, s.lesson + 1)); first = a; }
        } else if (m.next && m.next !== "study" && m.next !== s.mode) {
          const b = button(T.nextStep(ST[m.next]), true, () => { goLesson(s.level, s.lesson, m.next); window.scrollTo({ top: 0 }); }); first = b;
        } else {
          const b = button(T.redo, true, () => goLesson(s.level, s.lesson, s.mode)); first = b;
        }
        const back = link(T.backUnit, false, location.pathname);
        back.addEventListener("click", (e) => { e.preventDefault(); openUnits(s.level, s.lesson); });
        first = first || back;
        button(T.random, false, () => { const level = s.level; leave(); cfg.random(level); });
      } else {
        if (s.kind === "lesson" && lessonOf(s.level, s.lesson + 1)) {
          const b = button(T.nextLesson, !first, () => { history.replaceState(history.state, "", `?level=${s.level}&lesson=${s.lesson + 1}`); startLesson(s.level, s.lesson + 1, s.mode); });
          first = first || b;
        }
        if (s.kind === "test") { const b = button(T.newTest, !first, () => { if (!startTest(s.level)) cfg.random(s.level); }); first = first || b; }
        // 모르는 단어·오늘 복습은 한 번에 20개: 남았으면 이어서
        const left = s.kind === "review" ? reviewLeft() : s.kind === "wrong" ? byKeys(readSet("wrong")).filter((w) => !s.missed.includes(w)).length : 0;
        if (left) { const b = button(T.more(left), !first, () => { if (s.kind === "review" ? startReview() : startWrong()) window.scrollTo({ top: 0 }); }); first = first || b; }
        let back;
        if (s.kind === "review") back = button(T.placeToHome, false, () => showTab("home"));
        else {
          const hash = s.kind === "lesson" ? `#level=${s.level}&lesson=${s.lesson}` : s.kind === "test" ? `#level=${s.level}` : `#level=${s.kind}`;
          back = link(T.wordbook, false, cfg.wordbook + hash);
        }
        first = first || back;
        if (s.kind !== "test") button(T.random, false, () => { const level = s.level || urlLevel() || "N5"; leave(); cfg.random(level); });
      }
      box.append(actions);
      // 광고: 웹 무료 단계면 결과 아래 광고 칸(/shared/webads.js). 앱은 결과가 나올 때 전면 광고를 셀 수 있게 알린다(tango.js)
      if (window.NDAds) window.NDAds.slot(box, "result");
      // 교재 추천(쿠팡 파트너스, 웹 무료 단계만): 이 결과의 급수 교재 (/shared/books.js)
      if (window.NDBooks) window.NDBooks.slot(box, s.level || prefs.level);
      try { window.dispatchEvent(new CustomEvent("nd:session-done", { detail: { kind: s.kind, unit: !!s.unit, passed: ok, level: s.level || "", lesson: s.lesson == null ? -1 : s.lesson, mode: s.mode || mode || "", correct: s.correct, total: s.queue.length } })); } catch (e) {}
      first.focus();
    }
    setupLayout();
    return {
      get active() { return !!session; }, get mode() { return mode; }, get kind() { return session ? session.kind : ""; },
      get count() { return prefs.count; }, get atHome() { return isTab(view); }, get level() { return prefs.level; }, get view() { return view; },
      fromUrl, urlLevel, next, record, skip, leave, home, showTab, startPlacement, pickLevel, updateLink, startTest, choices, controls, paintChrome
    };
  }

  window.NDQuizSession = { create };
})();
