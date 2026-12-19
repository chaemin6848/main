#!/usr/bin/env python3
"""도감 도우미 data.js 생성기 (4세대 DP·HGSS, 6세대 XY·ORAS)

PokéAPI CSV 폴더를 받아 public/pokemon/<게임>/data.js 를 만든다.
  CSV: https://github.com/PokeAPI/pokeapi/tree/master/data/v2/csv
  python3 tools/pokedex/build.py <csv 폴더> [dp hgss xy oras]

자동으로 뽑는 것: 도감 순서·이름(한·일·영)·진화 조건·야생/선물 입수처·버전 전용.
손으로 정한 것(games.py): 지명 번역, 스타팅·화석 선택지, 이벤트 한정,
교배 전용, 다른 게임에서 데려오기, PokéAPI 에 빠지거나 틀린 입수처.
형식은 public/pokemon/dex.js 맨 위 설명 참고.
"""
import csv, json, os, re, sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
KO, JA, JA_H, EN = "3", "11", "1", "9"

# ---------- 입수 방법 ----------
# 방법 키: (우선순위, 한국어, 일본어, 영어). walk 는 꼬리표 없이 장소 이름만.
MODES = {
    "walk": (0, "", "", ""),
    "gift": (1, "받기", "もらう", "gift"),
    "static": (1, "고정 심볼", "シンボル", "static encounter"),
    "fossil": (1, "화석 복원", "化石を復元", "fossil"),
    "egg": (2, "알 받기", "タマゴをもらう", "egg"),
    "surf": (3, "파도타기", "なみのり", "Surf"),
    "coins": (3, "게임코너 경품", "ゲームコーナーの景品", "Game Corner prize"),
    "fish": (4, "낚시", "釣り", "fishing"),
    "smash": (5, "바위깨기", "いわくだき", "Rock Smash"),
    "headbutt": (5, "박치기", "ずつき", "Headbutt"),
    "horde": (5, "무리 배틀", "群れバトル", "horde"),
    "dive": (5, "다이빙", "ダイビング", "Dive"),
    "honey": (6, "달콤한꿀 나무", "あまいミツの木", "Honey Tree"),
    "berry": (6, "나무열매", "きのみの木", "berry tree"),
    "trash": (6, "쓰레기통", "ゴミ箱", "trash can"),
    "safari": (6, "블록 배치", "ブロック配置", "with blocks"),
    "swarm": (7, "대량발생", "大量発生", "swarm"),
    "radar": (7, "포켓트레", "ポケトレ", "Poké Radar"),
    "radio": (7, "라디오 호연·신오 사운드", "ラジオ ホウエン・シンオウのおと", "radio Hoenn/Sinnoh Sound"),
    "contest": (7, "벌레잡기대회", "むしとりたいかい", "Bug-Catching Contest"),
    "sos": (6, "난입(SOS)", "乱入（SOS）", "SOS battle"),
    "scan": (7, "아일랜드 스캔", "アイランドスキャン", "Island Scan"),
    "raid": (7, "맥스 레이드", "マックスレイドバトル", "Max Raid"),
    "npctrade": (8, "NPC 교환", "ゲーム内交換", "in-game trade"),
}
METHOD_MODE = {
    "walk": "walk", "dark-grass": "walk", "grass-spots": "walk", "cave-spots": "walk",
    "yellow-flowers": "walk", "purple-flowers": "walk", "red-flowers": "walk", "rough-terrain": "walk",
    "bubble-spots": "surf", "bridge-spots": "walk", "super-rod-spots": "fish",
    "surf": "surf", "surf-spots": "surf", "old-rod": "fish", "good-rod": "fish", "super-rod": "fish",
    "feebas-tile-fishing": "fish", "rock-smash": "smash", "headbutt": "headbutt",
    "gift": "gift", "gift-egg": "egg", "only-one": "static", "static": "static", "pokeflute": "static",
    "squirt-bottle": "static", "devon-scope": "static", "wailmer-pail": "static",
    "honey-tree": "honey", "horde": "horde", "berry-piles": "berry", "seaweed": "dive",
    "npc-trade": "npctrade", "roaming-grass": "roam", "roaming-water": "roam",
    "bush": "walk", "dust-cloud": "walk", "shadow": "walk", "ambush": "walk",
    "trash-can": "trash", "berry-trees": "berry", "trash-can-ambush": "trash",
    "headbutt-high": "headbutt", "headbutt-low": "headbutt", "headbutt-normal": "headbutt",
    "bubbling-spots": "fish", "sos": "sos", "sos-from-bubbling-spot": "sos", "island-scan": "scan",
    "overworld": "walk", "overworld-special": "walk", "overworld-flying": "walk", "overworld-flying-special": "walk",
    "overworld-dirt": "walk", "overworld-water": "surf", "overworld-water-special": "surf",
    "wanderer": "walk", "wanderer-water": "surf", "max-raid": "raid",
    "ceiling-ambush": "walk", "ground-ambush": "walk", "rustling-bush-ambush": "walk", "sky-ambush": "walk",
}
SKIP_METHODS = {"pokemon-ranger"}
SKIP_COND = re.compile(r"^(slot2-(?!none)|friend-safari|other-event-|other-correct-password|save-data)")

ROAM = ["각지를 돌아다님 (배회)", "各地を徘徊", "roaming"]
TPL_ROUTE = ("{n}번도로", "{n}番道路", "Route {n}")


def zen(s):
    """일본어 지명 안의 숫자를 전각으로"""
    return s.translate(str.maketrans("0123456789", "０１２３４５６７８９"))


def jo(w, a, b):
    c = ord(w[-1])
    return w + (a if 0xAC00 <= c <= 0xD7A3 and (c - 0xAC00) % 28 else b)


class Api:
    def __init__(self, d):
        self.d = d
        R = self.rows
        self.species = {r["id"]: r for r in R("pokemon_species")}
        self.sname = defaultdict(dict)
        for r in R("pokemon_species_names"):
            self.sname[r["pokemon_species_id"]][r["local_language_id"]] = r["name"]
        self.dexnum = defaultdict(list)
        for r in R("pokemon_dex_numbers"):
            self.dexnum[r["pokedex_id"]].append((int(r["pokedex_number"]), r["species_id"]))
        self.evo = defaultdict(list)
        for r in R("pokemon_evolution"):
            self.evo[r["evolved_species_id"]].append(r)
        self.item, self.move, self.typen, self.locname = (defaultdict(dict) for _ in range(4))
        for r in R("item_names"):
            self.item[r["item_id"]][r["local_language_id"]] = r["name"]
        for r in R("move_names"):
            self.move[r["move_id"]][r["local_language_id"]] = r["name"]
        for r in R("type_names"):
            self.typen[r["type_id"]][r["local_language_id"]] = r["name"]
        for r in R("location_names"):
            self.locname[r["location_id"]][r["local_language_id"]] = r["name"]
        self.loc = {r["id"]: r for r in R("locations")}
        self.area = {r["id"]: r for r in R("location_areas")}
        self.slot = {r["id"]: r for r in R("encounter_slots")}
        self.meth = {r["id"]: r["identifier"] for r in R("encounter_methods")}
        cval = {r["id"]: r["identifier"] for r in R("encounter_condition_values")}
        self.econd = defaultdict(set)
        for r in R("encounter_condition_value_map"):
            self.econd[r["encounter_id"]].add(cval[r["encounter_condition_value_id"]])
        self.pokemon = {r["id"]: r for r in R("pokemon")}
        self.enc = R("encounters")
        self.ident = {r["identifier"]: r["id"] for r in R("pokemon_species")}

    def rows(self, name):
        with open(os.path.join(self.d, name + ".csv"), encoding="utf-8") as f:
            return list(csv.DictReader(f))

    def sid(self, ident):
        return self.ident[ident]

    def names(self, sid):
        n = self.sname[sid]
        return n.get(KO) or n[EN], n.get(JA_H) or n.get(JA) or n[EN], n[EN]

    def tri(self, table, key):
        n = table[key]
        en = n.get(EN, "?")
        return [n.get(KO) or en, n.get(JA_H) or n.get(JA) or en, en]


# ---------- 진화 ----------
def evo_cond(api, g, sid):
    """(진화 값, EVO 문구 또는 None). 진화 값은 숫자(레벨) 또는 EVO 키"""
    rows = api.evo.get(sid, [])
    ok = [r for r in rows if int(r["version_group_id"] or 0) <= g["vg"]]
    if not ok:
        return 0, None
    top = max(int(r["version_group_id"] or 0) for r in ok)
    ok = [r for r in ok if int(r["version_group_id"] or 0) == top]
    evo_place = g.get("evo_place", {})
    # 장소 진화는 이 게임 지방의 장소를 우선
    ok.sort(key=lambda r: (0 if r["location_id"] in evo_place else 1, int(r["id"])))
    r = ok[0]
    trig = r["evolution_trigger_id"]
    item = lambda i: api.tri(api.item, i)
    if trig == "2":
        if r["held_item_id"]:
            k, j, e = item(r["held_item_id"])
            return "trade_i" + r["held_item_id"], [f"{k} 지니고 교환", f"{j}を持たせて通信交換", f"Trade holding {e}"]
        if r["trade_species_id"]:
            k, j, e = api.names(r["trade_species_id"])
            return "trade_s" + r["trade_species_id"], [f"{jo(k, '과', '와')} 맞교환", f"{j}と通信交換", f"Trade for {e}"]
        return "trade", None
    if trig == "3":
        k, j, e = item(r["trigger_item_id"])
        key = "i" + r["trigger_item_id"]
        if r["gender_id"]:
            sym = "♀" if r["gender_id"] == "1" else "♂"
            return key + "g" + r["gender_id"], [f"{k} ({sym})", f"{j}（{sym}）", f"{e} ({sym})"]
        return key, [k, j, e]
    if trig == "4":
        return "e_shed", ["토중몬 진화 때 빈자리+몬스터볼", "ツチニンの進化時に空き＋モンスターボール", "Nincada evolving with a free slot + Poké Ball"]
    lv = r["minimum_level"]
    ko, ja, en, keyp = [], [], [], []
    def add(k, j, e, key):
        ko.append(k); ja.append(j); en.append(e); keyp.append(key)
    if r["minimum_happiness"]:
        add("친밀도", "なつき", "Friendship", "fr")
    if r["minimum_affection"]:
        add("포켓파를레 애정 ♥2 +", "ポケパルレ なかよし♥2＋", "Affection ♥2 +", "af")
    if r["minimum_beauty"]:
        add("아름다움 최대로", "うつくしさ最大で", "with max Beauty", "beauty")
    if r["held_item_id"]:
        k, j, e = item(r["held_item_id"]); add(f"{k} 지니고", f"{j}を持たせて", f"holding {e}", "h" + r["held_item_id"])
    if r["known_move_id"]:
        k, j, e = api.tri(api.move, r["known_move_id"]); add(f"{k} 배운 상태로", f"{j}を覚えて", f"knowing {e}", "m" + r["known_move_id"])
    if r["known_move_type_id"]:
        k, j, e = api.tri(api.typen, r["known_move_type_id"]); add(f"{k} 기술 배운 상태로", f"{j}わざを覚えて", f"knowing a {e} move", "mt" + r["known_move_type_id"])
    if r["location_id"]:
        k, j, e = evo_place.get(r["location_id"]) or api.tri(api.locname, r["location_id"])
        add(f"{k}에서", f"{j}で", f"at {e}", "l" + r["location_id"])
    if r["party_species_id"]:
        k, j, e = api.names(r["party_species_id"]); add(f"{jo(k, '과', '와')} 함께", f"{j}を手持ちに入れて", f"with {e} in party", "p" + r["party_species_id"])
    if r["party_type_id"]:
        k, j, e = api.tri(api.typen, r["party_type_id"]); add(f"{k} 타입과 함께", f"{j}タイプを手持ちに入れて", f"with a {e}-type in party", "pt" + r["party_type_id"])
    if r["needs_overworld_rain"] == "1":
        add("비 올 때", "雨の日に", "in rain", "rain")
    if r["turn_upside_down"] == "1":
        add("3DS를 거꾸로 들고", "3DSを逆さにして", "with the 3DS upside down", "ud")
    if r["gender_id"]:
        sym = "♀" if r["gender_id"] == "1" else "♂"; add(sym, sym, sym, "g" + r["gender_id"])
    if r["time_of_day"]:
        t = {"day": ("낮에", "昼に", "(day)"), "night": ("밤에", "夜に", "(night)")}[r["time_of_day"]]
        add(*t, r["time_of_day"])
    if not keyp:
        return (int(lv) if lv else 0), None
    if keyp == ["fr"]:
        return "e_Friendship", ["친밀도 레벨업", "なつき進化", "Friendship"]
    if keyp[0] == "fr" and len(keyp) == 2 and keyp[1] in ("day", "night"):
        t = {"day": ("낮", "昼", "day"), "night": ("밤", "夜", "night")}[keyp[1]]
        return "e_Friendship" + keyp[1], [f"친밀도 레벨업 ({t[0]})", f"なつき進化 ({t[1]})", f"Friendship ({t[2]})"]
    if lv:
        key = "e_lv" + lv + "_" + "_".join(keyp)
        return key, [f"Lv{lv} " + " ".join(ko), f"Lv{lv} " + "".join(ja), f"Lv. {lv} " + " ".join(en)]
    key = "e_" + "_".join(keyp)
    return key, [" ".join(ko) + " 레벨업", "".join(ja) + "レベルアップ", "level up " + " ".join(en)]


# ---------- 입수처 ----------
def route_no(api, locid):
    if locid not in api.loc:
        return None  # games.py 가 직접 만든 장소 키
    m = re.fullmatch(r"(?:[a-z]+-)?(?:sea-)?route-(\d+)", api.loc[locid]["identifier"])
    return int(m.group(1)) if m else None


def place_base(api, g, locid):
    if locid in g["places"]:
        return list(g["places"][locid])
    if locid not in api.loc:
        print(f"  ! 장소 이름 없음 {locid}", file=sys.stderr)
        return [locid, locid, locid]
    n = route_no(api, locid)
    if n is not None:
        return [TPL_ROUTE[0].format(n=n), zen(TPL_ROUTE[1].format(n=n)), TPL_ROUTE[2].format(n=n)]
    ko, ja, en = api.tri(api.locname, locid)
    if locid not in api.locname or KO not in api.locname[locid]:
        print(f"  ? 지명 번역 없음 {locid} {api.loc[locid]['identifier']} → {en}", file=sys.stderr)
    return [ko, zen(ja), en]


def gather(api, g):
    """종 → {(locid, mode): {버전 태그}}"""
    vers = {v["id"]: v["tag"] for v in g["vers"]}
    out = defaultdict(lambda: defaultdict(set))
    for e in api.enc:
        if e["version_id"] not in vers:
            continue
        meth = api.meth[api.slot[e["encounter_slot_id"]]["encounter_method_id"]]
        if meth in SKIP_METHODS:
            continue
        cond = api.econd.get(e["id"], set())
        if any(SKIP_COND.match(c) for c in cond):
            continue
        mode = METHOD_MODE.get(meth)
        if mode is None:
            print("  ? 방법", meth, file=sys.stderr)
            mode = "walk"
        if "swarm-yes" in cond: mode = "swarm"
        if "radar-on" in cond: mode = "radar"
        if cond & {"radio-hoenn", "radio-sinnoh"}: mode = "radio"
        if "bug-catching-contest-yes" in cond: mode = "contest"
        if any(c.startswith("coins-") for c in cond): mode = "coins"
        if any(c.endswith("-fossil") or c == "item-old-amber" for c in cond): mode = "fossil"
        if mode == "walk" and any(c.startswith("johto-safari-blocks-") and c != "johto-safari-blocks-inactive" for c in cond):
            mode = "safari"
        locid = api.area[e["location_area_id"]]["location_id"]
        if api.loc[locid]["identifier"].startswith("roaming-"):
            mode = "roam"
        if locid in g.get("skip_locs", ()):
            continue
        sid = api.pokemon[e["pokemon_id"]]["species_id"]
        out[sid][(locid, mode)].add(vers[e["version_id"]])
    return out


def tokens_for(api, g, enc, place_keys, maxn=3):
    items = sorted((6 if mode == "roam" else MODES[mode][0], g["order"].get(locid, 9999), int(locid) if locid.isdigit() else 0, locid, mode)
                   for (locid, mode) in enc)
    toks = []
    walked = {locid for (locid, mode) in enc if mode == "walk"}
    for *_, locid, mode in items:
        if mode == "horde" and locid in walked:
            continue  # 같은 곳 풀숲에서도 나오면 무리 배틀은 생략
        if mode == "roam":
            tok = "roam"
            place_keys["roam"] = ROAM
        else:
            n = route_no(api, locid)
            if n is not None and mode == "walk" and locid not in g["places"]:
                tok = n
            else:
                tok = (f"R{n}" if n is not None else f"L{locid}") + ("" if mode == "walk" else "_" + mode)
                if tok not in place_keys:
                    base = place_base(api, g, locid)
                    m = MODES[mode]
                    place_keys[tok] = base if mode == "walk" else [f"{base[0]} {m[1]}", f"{base[1]}（{m[2]}）", f"{base[2]} ({m[3]})"]
        if tok not in toks:
            toks.append(tok)
    if len(toks) > maxn:
        toks = toks[:maxn] + ["etc"]
    return toks


# ---------- 생성 ----------
def build(api, g):
    order = []
    for dex in g["dex"]:
        order += [sid for _, sid in sorted(api.dexnum[dex])]
    idx = {sid: i + 1 for i, sid in enumerate(order)}
    enc = gather(api, g)
    # PokéAPI 에 없는 게임(SV 등)은 games.py 가 입수처를 직접 준다: {종: {(장소 키, 방법): {버전 태그}}}
    for sid, extra in g.get("custom_enc", {}).items():
        for k, vs in extra.items():
            enc[sid][k] |= set(vs)
    for sid, extra in g.get("add_enc", {}).items():
        for (locid, mode), vs in extra.items():
            enc[sid][(locid, mode)] |= set(vs)
    for sid, keys in g.get("drop_enc", {}).items():
        for k in keys:
            if k == "*":
                enc[sid].clear()
            else:
                enc[sid].pop(k, None)
    # 바탕 데이터(예: ORAS 는 손으로 만든 루비·사파이어 data.js)가 있으면 입수처·버전·특수를 그대로 이어받는다
    base = g.get("base", {})
    place_keys = dict(g.get("base_places", {}))
    place_keys.update(g.get("place_extra", {}))
    evo_keys = {}
    special = g.get("special", {})

    avail = {}
    def av(sid):
        if sid not in avail:
            s = set()
            for vs in enc.get(sid, {}).values():
                s |= vs
            fr = api.species[sid]["evolves_from_species_id"]
            if fr and fr in idx:
                s |= av(fr)
            avail[sid] = s
        return set(avail[sid])

    rows = []
    for sid in order:
        no = idx[sid]
        ko, ja, en = api.names(sid)
        fr = api.species[sid]["evolves_from_species_id"]
        frn = idx.get(fr, 0) if fr else 0
        ev = 0
        if frn:
            ev, txt = g.get("evo_override", {}).get(sid) or evo_cond(api, g, sid)
            if txt:
                evo_keys[ev] = txt
        b = base.get(en)
        sp = special.get(sid, b[2] if b else "")
        if sid in g.get("loc", {}):
            loc = list(g["loc"][sid])
        elif b:
            loc = list(b[0])
        else:
            loc = tokens_for(api, g, enc[sid], place_keys) if enc.get(sid) else []
        if not frn and not loc and not sp and g.get("auto_fill"):
            # 입수처가 없는 기본형: 진화형을 얻을 수 있으면 교배, 아니면 다른 게임에서
            kids = [k for k in order if api.species[k]["evolves_from_species_id"] == sid]
            if g.get("breed", True) and any(enc.get(k) or g.get("loc", {}).get(k) for k in kids):
                sp = "B"
            else:
                sp, loc = "X", ["external"]
        if sp == "B" and not loc:
            child = next(s for s in order if api.species[s]["evolves_from_species_id"] == sid)
            k = "breed" + str(no)
            ck, cj, ce = api.names(child)
            place_keys[k] = [f"{ck} 교배 (키우미집)", f"{cj}を預けてタマゴ", f"Breed {ce} at the Day Care"]
            loc = [k]
        if len(g["vers"]) == 1:
            ver = ""  # 버전이 하나뿐인 게임
        elif sid in g.get("ver", {}):
            ver = g["ver"][sid]
        elif b:
            ver = b[1]
        else:
            a = av(sid)
            ver = a.pop() if len(a) == 1 and sp not in ("S", "X", "B") else ""
            if ver and frn and av(fr) == {ver}:
                ver = ""  # 전 단계에서 물려받는다
        if not frn and not loc and not sp:
            print(f"  ! 입수처 없음 {no} {en} ({sid})", file=sys.stderr)
        row = [no, ko, ja, en, frn, ev]
        if loc or ver or sp:
            row.append(loc)
        if ver or sp:
            row.append(ver)
        if sp:
            row.append(sp)
        rows.append(row)

    used = set()
    for r in rows:
        if len(r) > 6:
            for t in r[6]:
                if isinstance(t, str):
                    used.add(t.split(":")[1] if t.startswith("T:") else t)
    for t in used - {"etc", "x2", "rare", "event"}:
        if t not in place_keys:
            print(f"  ! PLACE 없음 {t}", file=sys.stderr)
    return rows, {k: v for k, v in place_keys.items() if k in used}, evo_keys


def load_base(gid):
    """손으로 만든 data.js 를 node 로 읽어 {영어 이름: (입수처, 버전, 특수)}, PLACE 로"""
    import subprocess
    path = os.path.join(ROOT, "public", "pokemon", gid, "data.js")
    src = ("global.window={};require(process.argv[1]);const G=window.GAME;"
           "process.stdout.write(JSON.stringify({D:G.D,PLACE:G.PLACE}))")
    data = json.loads(subprocess.check_output(["node", "-e", src, path]))
    rows = {r[3]: (r[6] if len(r) > 6 else [], r[7] if len(r) > 7 else "", r[8] if len(r) > 8 else "") for r in data["D"]}
    return rows, data["PLACE"]


def js(v):
    return json.dumps(v, ensure_ascii=False, separators=(",", ":"))


def write(g, rows, places, evo_keys):
    out = [f"/* {g['title']} 데이터 (형식은 ../dex.js 맨 위 설명 참고)",
           "   tools/pokedex/build.py 가 PokéAPI 데이터와 tools/pokedex/games.py 설정으로 만들었어요. 고칠 때는 설정을 고치고 다시 돌려 주세요.",
           "   한국어·일본어 지명이 확실하지 않은 곳은 영어 이름으로 두었어요. */",
           "window.GAME={",
           f'id:"{g["id"]}",storeKey:"{g["id"]}-dex-helper-v1",cookie:"{g["id"]}_dex",']
    if g.get("SUB"):
        out.append("SUB:" + js(g["SUB"]) + ",")
    out.append("vers:" + js([{k: v[k] for k in ("k", "code", "tag", "name")} for v in g["vers"]]) + ",")
    out += ["D:[", ",\n".join(js(r) for r in rows), "],"]
    out += ["PLACE:{", ",\n".join(f" {k}:{js(v)}" for k, v in places.items()), "},"]
    out += ["EVO:{", ",\n".join(f" {k}:{js(v)}" for k, v in evo_keys.items()), "},"]
    items = {}
    for k, v in evo_keys.items():
        if k.startswith("trade_i"):
            items[k] = [v[0].split(" 지니고")[0], v[1].split("を持たせ")[0], v[2].replace("Trade holding ", "")]
    if items:
        out += ["ITEM:{", ",\n".join(f" {k}:{js(v)}" for k, v in items.items()), "},"]
    tl = []
    for lang in ("ko", "ja", "en"):
        t = g["T"][lang]
        body = ",".join(f"{k}:{js(v)}" for k, v in t.items() if k != "done")
        tl.append(f" {lang}:{{{body},done:T=>{t['done']}}}")
    out += ["T:{", ",\n".join(tl), "}", "};"]
    path = os.path.join(ROOT, "public", "pokemon", g["id"], "data.js")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(out) + "\n")
    print(f"{g['id']}: {len(rows)}종 → {os.path.relpath(path, ROOT)}")


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    api = Api(sys.argv[1])
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import games
    for gid in sys.argv[2:] or list(games.GAMES):
        g = games.GAMES[gid](api)
        write(g, *build(api, g))


if __name__ == "__main__":
    main()
