// 단어 한 장: 로그인하면 내 단어장·학습 완료 체크·맞힌 개수·튜토리얼 숨김을 계정에 저장해 기기 사이에 맞춘다.
// 퀴즈(/japanese/)와 그 단어장 탭이 같은 칸을 함께 쓴다. 동작은 /shared/sync.js 참고.
import { syncTool } from "/shared/sync.js";
syncTool("wordcard", [
  { name: "saved", type: "set", local: "nihongodic_my_words" },
  { name: "checked", type: "set", local: "nihongodic_checked_words", pack: true },
  { name: "wrong", type: "set", local: "nihongodic_wrong_words" },   // 모르는 단어 (퀴즈에서 틀린 단어)
  { name: "steps", type: "set", local: "nihongodic_unit_steps", pack: true },   // 단원 학습 테스트 통과 기록 (/shared/unitsteps.js)
  { name: "review", type: "set", local: "nihongodic_review", pack: true },   // 오늘 복습 일정 "단계|날짜|단어" (/shared/unitsteps.js)
  { name: "score", type: "max", cookie: "nihongodic_correct_answers" },
  { name: "tutorial", type: "flag", local: "nihongodic_tutorial_hidden" },
]);
import "/shared/plusweb.js";   // 계정의 플러스(웹 멤버십·앱 구독) 기록을 받아 둔다
import "/shared/tokensync.js";   // 토큰을 계정 하나로 맞추고, 관리자가 준 토큰을 받는다
