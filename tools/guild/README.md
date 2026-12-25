# 길드 게임 자동 플레이

밸런스를 재는 도구다. 사이트에는 들어가지 않는다.

```bash
godot --headless --main-pack game.pck -s tools/guild/autoplay.gd -- seed=1 days=60   # index.pck.gz 를 푼 파일로
godot --headless --path <guild-project> -s <이 폴더>/autoplay.gd -- seed=1 days=60    # 원본으로
```

- 임시 HOME 에서 돌린다(진짜 저장을 덮지 않게).
- `P@` 줄: 침공 전날, 가장 센 4명과 가장 약한 4명이 여러 침공 설정에서 이기는 비율과 쓰러진 사람 수
- `END` 줄: 끝난 날의 등급, 자원, 침공 승패
- 던전 주인은 레벨이 되면 이긴 것으로 치고, 파견을 쉬지 않고 보내므로 사람보다 빠르다.
