# 기록 옮기기 (nihongodic.com → lumipomi.com)

게임(제1당·금배지·길드·포켓몬 도감)을 lumipomi.com으로 옮기면서, 로그인하지 않은 사람의 브라우저 기록을 넘기는 장치.

- `public/move/` (nihongodic.com/move/): 옛 도메인 저장소에서 그 게임 키만 골라 새 주소의 `#lumimove=` 뒤에 붙여 돌려보낸다. 돌아갈 곳은 lumipomi.com, www.lumipomi.com, jeildang.lumipomi.com만 허용. **지우지 말 것**(리다이렉트에서도 뺀다).
- `tools/lumimove/lumimove.js`: lumipomi.com 쪽 게임 페이지 `<head>`에 게임 스크립트보다 먼저 넣는다. 사본을 lumipomi 쪽 공용 폴더에 두고 `data-game`으로 게임을 고른다.
- 자동으로 들르는 건 nihongodic.com 옛 주소에서 301로 온 사람(`?from=nihongodic`)뿐이고, 한 브라우저에서 한 번만.
- 게임별 키: 제1당 `party1:*`·`jd-*`, 금배지 `geumbaeji*`, 도감 `dex-*`·`frlg-*`·`rs-*`·`bw-*`·`b2w2-*`, 길드 IndexedDB `/userfs`. 새 저장 키를 만들면 `public/move/move.js`의 GAMES도 고친다.
