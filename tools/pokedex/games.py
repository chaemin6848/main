"""게임별 설정 (build.py 가 읽는다).

각 함수는 api(PokéAPI 표)를 받아 설정 dict 를 돌려준다.
  dex      : PokéAPI pokedex id 목록 (여러 개면 이어 붙인다. 칼로스처럼)
  vg       : version_group id (진화 조건을 그 시점 기준으로 고른다)
  vers     : 두 버전. id 는 PokéAPI version id
  places   : location id → [한국어, 일본어, 영어]. 없으면 PokéAPI 이름(한국어가 없으면 영어)
  special  : 종 id → S(스타팅 택1) C(화석 등 택1) B(교배) X(다른 게임에서)
  loc      : 종 id → 입수처 토큰을 통째로 지정
  ver      : 종 id → 버전 태그를 직접 지정("" 이면 공통)
  add_enc / drop_enc : PokéAPI 입수처 보태기·빼기
"""

LANG3 = lambda ko, ja, en: {"ko": ko, "ja": ja, "en": en}


def ids(api, *names):
    return [api.sid(n) for n in names]


def order_of(places):
    """지명 순서(입수처를 고를 때 앞쪽 우선): 도로 → places 에 적은 순서"""
    o = {}
    for i, k in enumerate(places):
        o[k] = 100 + i
    return o


# ================= 다이아몬드·펄 =================
SINNOH = {
    "58": ["떡잎마을", "フタバタウン", "Twinleaf Town"],
    "26": ["진실호수", "シンジこ", "Lake Verity"],
    "15": ["무쇠게이트", "クロガネゲート", "Oreburgh Gate"],
    "168": ["무쇠시티", "クロガネシティ", "Oreburgh City"],
    "6": ["무쇠탄광", "クロガネたんこう", "Oreburgh Mine"],
    "175": ["꽃향기마을 꽃밭", "ソノオのはなばたけ", "Floaroma Meadow"],
    "7": ["골짜기 발전소", "たにまのはつでんしょ", "Valley Windworks"],
    "8": ["영원의 숲", "ハクタイのもり", "Eterna Forest"],
    "25": ["숲의 양옥집", "もりのようかん", "Old Chateau"],
    "2": ["영원시티", "ハクタイシティ", "Eterna City"],
    "9": ["Fuego Ironworks", "タタラせいてつじょ", "Fuego Ironworks"],
    "20": ["Wayward Cave", "まよいのどうくつ", "Wayward Cave"],
    "10": ["천관산", "テンガンざん", "Mt. Coronet"],
    "169": ["연고시티", "ヨスガシティ", "Hearthome City"],
    "40": ["Lost Tower", "ロストタワー", "Lost Tower"],
    "12": ["Solaceon Ruins", "ズイのいせき", "Solaceon Ruins"],
    "22": ["Ruin Maniac Cave", "いせきマニアのあな", "Ruin Maniac Cave"],
    "180": ["Maniac Tunnel", "マニアトンネル", "Maniac Tunnel"],
    "14": ["Ravaged Path", "あれたぬけみち", "Ravaged Path"],
    "29": ["Valor Lakefront", "リッシこのほとり", "Valor Lakefront"],
    "23": ["Trophy Garden", "ポケモンだいすきクラブの庭", "Trophy Garden"],
    "3": ["Pastoria City", "ノモセシティ", "Pastoria City"],
    "11": ["대습원", "だいしつげん", "Great Marsh"],
    "59": ["Celestic Town", "カンナギタウン", "Celestic Town"],
    "1": ["운하시티", "ミオシティ", "Canalave City"],
    "24": ["강철섬", "こうてつじま", "Iron Island"],
    "27": ["입지호수", "リッシこ", "Lake Valor"],
    "30": ["Acuity Lakefront", "エイチこのほとり", "Acuity Lakefront"],
    "28": ["예지호수", "エイチこ", "Lake Acuity"],
    "171": ["선단시티", "キッサキシティ", "Snowpoint City"],
    "19": ["Snowpoint Temple", "キッサキしんでん", "Snowpoint Temple"],
    "172": ["창기둥", "やりのはしら", "Spear Pillar"],
    "4": ["물가시티", "ナギサシティ", "Sunyshore City"],
    "13": ["챔피언로드", "チャンピオンロード", "Victory Road"],
    "5": ["포켓몬리그", "ポケモンリーグ", "Pokémon League"],
    "60": ["Resort Area", "リゾートエリア", "Resort Area"],
    "16": ["Stark Mountain", "ハードマウンテン", "Stark Mountain"],
    "178": ["Sendoff Spring", "おくりのいずみ", "Sendoff Spring"],
    "18": ["Turnback Cave", "もどりのどうくつ", "Turnback Cave"],
    "179": ["Flower Paradise", "はなのらくえん", "Flower Paradise"],
    "183": ["Newmoon Island", "しんげつじま", "Newmoon Island"],
}
SINNOH_EVO = {
    "10": SINNOH["10"], "8": SINNOH["8"], "48": ["217번도로", "２１７番道路", "Route 217"],
}


def dp(api):
    s = lambda *n: ids(api, *n)
    special = {k: "S" for k in s("turtwig", "chimchar", "piplup")}
    return dict(
        id="dp", title="다이아몬드·펄 신오도감", dex=["5"], vg=8,
        vers=[
            dict(id="12", k="d", code="D", tag="D", name=LANG3("다이아몬드", "ダイヤモンド", "Diamond")),
            dict(id="13", k="p", code="P", tag="P", name=LANG3("펄", "パール", "Pearl")),
        ],
        places=SINNOH, order=order_of(SINNOH), evo_place=SINNOH_EVO,
        skip_locs={"188", "1092"},
        special=special,
        loc={api.sid("manaphy"): ["event"], api.sid("cranidos"): ["fossil"], api.sid("shieldon"): ["fossil"]},
        ver={api.sid("cranidos"): "D", api.sid("shieldon"): "P"},
        place_extra={"fossil": ["지하통로에서 화석 캐기 → 무쇠시티 복원", "ちかつうろで化石を掘る → クロガネシティで復元", "Dig a fossil in the Underground → revive in Oreburgh"]},
        T={
            "ko": dict(title="다이아몬드·펄 도감 채우기 | 버전 전용·교환 진화 정리 (신오도감 151)", h1="다이아몬드·펄 신오도감 도우미",
                       choiceN="스타팅은 처음 고를 때 한 마리만 받아요. 다른 스타팅은 상대 세이브에서 고르세요.",
                       done="`${T} 신오도감 151종 중 150종 완성! 마나피는 이벤트 배포 한정이라 목표에서 뺐어요.`"),
            "ja": dict(title="ダイヤモンド・パール 図鑑埋め | バージョン限定・通信進化まとめ（シンオウ図鑑151）", h1="ダイヤモンド・パール シンオウ図鑑ヘルパー",
                       choiceN="御三家は最初に1匹だけもらえます。ほかの御三家は相手のセーブで選びましょう。",
                       done="`${T}のシンオウ図鑑151匹中150匹コンプリート！マナフィはイベント配布限定なので目標から除いています。`"),
            "en": dict(title="Diamond & Pearl Pokédex Completion Helper | Version Exclusives & Trade Evolutions (Sinnoh 151)", h1="Diamond & Pearl Sinnoh Dex Helper",
                       choiceN="You get only one starter per save. Pick another one in the other save.",
                       done="`${T} Sinnoh Dex complete: 150 of 151! Manaphy is event-only, so it isn't counted.`"),
        },
    )


# ================= 하트골드·소울실버 =================
JOHTO = {
    "84": ["연두마을", "ワカバタウン", "New Bark Town"],
    "69": ["무궁시티", "ヨシノシティ", "Cherrygrove City"],
    "153": ["도라지시티", "キキョウシティ", "Violet City"],
    "138": ["모다피의 탑", "マダツボミのとう", "Sprout Tower"],
    "135": ["알프의 유적", "アルフのいせき", "Ruins of Alph"],
    "141": ["연결동굴", "つながりのどうくつ", "Union Cave"],
    "228": ["고동마을", "ヒワダタウン", "Azalea Town"],
    "137": ["야돈의 우물", "ヤドンのいど", "Slowpoke Well"],
    "78": ["너도밤나무숲", "ウバメのもり", "Ilex Forest"],
    "229": ["금빛시티", "コガネシティ", "Goldenrod City"],
    "83": ["자연공원", "しぜんこうえん", "National Park"],
    "75": ["인주시티", "エンジュシティ", "Ecruteak City"],
    "66": ["불탄탑", "やけたとう", "Burned Tower"],
    "139": ["방울탑", "スズのとう", "Bell Tower"],
    "85": ["진청시티", "アサギシティ", "Olivine City"],
    "70": ["쪽빛시티", "タンバシティ", "Cianwood City"],
    "243": ["사파리존 게이트", "サファリゾーンゲート", "Safari Zone Gate"],
    "814": ["사파리존", "サファリゾーン", "Safari Zone"],
    "81": ["절구산", "スリバチやま", "Mt. Mortar"],
    "79": ["분노의 호수", "いかりのみずうみ", "Lake of Rage"],
    "237": ["로켓단 아지트", "ロケット団アジト", "Team Rocket HQ"],
    "77": ["Ice Path", "こおりのぬけみち", "Ice Path"],
    "65": ["Blackthorn City", "フスベシティ", "Blackthorn City"],
    "74": ["Dragon's Den", "りゅうのあな", "Dragon's Den"],
    "72": ["Dark Cave", "くらやみのほらあな", "Dark Cave"],
    "156": ["소용돌이섬", "うずまきじま", "Whirl Islands"],
    "140": ["Tohjo Falls", "トージョウのたき", "Tohjo Falls"],
    "152": ["챔피언로드", "チャンピオンロード", "Victory Road"],
    "248": ["Embedded Tower", "うめこまれたとう", "Embedded Tower"],
    "247": ["Sinjoh Ruins", "シントいせき", "Sinjoh Ruins"],
    "86": ["태초마을", "マサラタウン", "Pallet Town"],
    "154": ["상록시티", "トキワシティ", "Viridian City"],
    "155": ["상록숲", "トキワのもり", "Viridian Forest"],
    "231": ["회색시티", "ニビシティ", "Pewter City"],
    "80": ["달맞이산", "おつきみやま", "Mt. Moon"],
    "68": ["블루시티", "ハナダシティ", "Cerulean City"],
    "73": ["디그다의 굴", "ディグダのあな", "Diglett's Cave"],
    "151": ["갈색시티", "クチバシティ", "Vermilion City"],
    "87": ["돌산터널", "イワヤマトンネル", "Rock Tunnel"],
    "158": ["무인발전소", "むじんはつでんしょ", "Power Plant"],
    "67": ["무지개시티", "タマムシシティ", "Celadon City"],
    "234": ["노랑시티", "ヤマブキシティ", "Saffron City"],
    "76": ["연분홍시티", "セキチクシティ", "Fuchsia City"],
    "136": ["쌍둥이섬", "ふたごじま", "Seafoam Islands"],
    "71": ["홍련섬", "グレンじま", "Cinnabar Island"],
    "82": ["은빛산", "シロガネやま", "Mt. Silver"],
    "147": ["블루시티동굴", "ハナダのどうくつ", "Cerulean Cave"],
}


def hgss(api):
    s = lambda *n: ids(api, *n)
    special = {k: "S" for k in s("chikorita", "cyndaquil", "totodile")}
    special.update({k: "B" for k in s("pichu", "cleffa", "igglybuff", "smoochum", "elekid", "magby")})
    special.update({k: "C" for k in s("bulbasaur", "charmander", "squirtle")})
    loc = {k: ["event"] for k in s("mew", "celebi")}
    return dict(
        id="hgss", title="하트골드·소울실버 성도도감", dex=["7"], vg=10,
        vers=[
            dict(id="15", k="hg", code="HG", tag="H", name=LANG3("하트골드", "ハートゴールド", "HeartGold")),
            dict(id="16", k="ss", code="SS", tag="S", name=LANG3("소울실버", "ソウルシルバー", "SoulSilver")),
        ],
        places=JOHTO, order=order_of(JOHTO), evo_place={},
        skip_locs={"148", "149", "150", "1093"},
        special=special, loc=loc,
        T={
            "ko": dict(title="하트골드·소울실버 도감 채우기 | 버전 전용·교환 진화 정리 (성도도감 256)", h1="하트골드·소울실버 성도도감 도우미",
                       choiceN="성도 스타팅(치코리타·브케인·리아코)과 레드를 이긴 뒤 오박사에게 받는 관동 스타팅(이상해씨·파이리·꼬부기)은 각각 한 마리만 받아요. 나머지는 상대 세이브에서 고르세요.",
                       done="`${T} 성도도감 256종 중 254종 완성! 뮤·세레비는 이벤트 배포 한정이라 목표에서 뺐어요.`"),
            "ja": dict(title="ハートゴールド・ソウルシルバー 図鑑埋め | バージョン限定・通信進化まとめ（ジョウト図鑑256）", h1="ハートゴールド・ソウルシルバー ジョウト図鑑ヘルパー",
                       choiceN="ジョウトの御三家（チコリータ・ヒノアラシ・ワニノコ）と、レッドに勝ったあとオーキド博士からもらうカントーの御三家（フシギダネ・ヒトカゲ・ゼニガメ）は、それぞれ1匹だけです。残りは相手のセーブで選びましょう。",
                       done="`${T}のジョウト図鑑256匹中254匹コンプリート！ミュウ・セレビィはイベント配布限定なので目標から除いています。`"),
            "en": dict(title="HeartGold & SoulSilver Pokédex Completion Helper | Version Exclusives & Trade Evolutions (Johto 256)", h1="HeartGold & SoulSilver Johto Dex Helper",
                       choiceN="You get one Johto starter (Chikorita, Cyndaquil, Totodile) and, after beating Red, one Kanto starter from Prof. Oak (Bulbasaur, Charmander, Squirtle) per save. Pick the others in the other save.",
                       done="`${T} Johto Dex complete: 254 of 256! Mew and Celebi are event-only, so they aren't counted.`"),
        },
    )




# ================= X·Y =================
def xy(api):
    s = lambda *n: ids(api, *n)
    special = {k: "S" for k in s("chespin", "fennekin", "froakie")}
    special.update({k: "C" for k in s("bulbasaur", "charmander", "squirtle", "tyrunt", "amaura")})
    # 야생에는 진화형만 나오고(전 단계는 프렌드사파리 등) 교배로 얻는 종
    special.update({k: "B" for k in s(
        "pichu", "igglybuff", "wynaut", "bonsly", "munchlax", "diglett", "magnemite", "gastly", "voltorb",
        "spinarak", "swinub", "poochyena", "lotad", "surskit", "makuhita", "buizel", "patrat", "purrloin",
        "timburr", "zorua", "gothita", "deino", "wooper", "sandshrew", "spearow", "hoothoot", "shuppet", "teddiursa")})
    loc = {k: ["event"] for k in s("diancie", "hoopa", "volcanion")}
    loc[api.sid("aerodactyl")] = ["amber"]
    n1 = len(api.dexnum["12"]); n2 = len(api.dexnum["13"]); n3 = len(api.dexnum["14"])
    return dict(
        id="xy", title="X·Y 칼로스도감", dex=["12", "13", "14"], vg=15,
        SUB=[[1, n1, LANG3("센트럴", "セントラル", "Central")],
             [n1 + 1, n1 + n2, LANG3("코스트", "コースト", "Coastal")],
             [n1 + n2 + 1, n1 + n2 + n3, LANG3("마운틴", "マウンテン", "Mountain")]],
        vers=[
            dict(id="23", k="x", code="X", tag="X", name=LANG3("X", "X", "X")),
            dict(id="24", k="y", code="Y", tag="Y", name=LANG3("Y", "Y", "Y")),
        ],
        places={"1121": ["나무열매 농장", "きのみばたけ", "Berry Fields"]}, order={}, evo_place={},
        special=special, loc=loc,
        place_extra={"amber": ["비밀의호박 (반짝임의 동굴) → 가라마을 화석연구소 복원", "ひみつのコハク（かがやきのどうくつ）→ コウジンタウンの化石研究所で復元", "Old Amber (Glittering Cave) → revive at Ambrette Town"]},
        T={
            "ko": dict(title="X·Y 도감 채우기 | 버전 전용·교환 진화 정리 (칼로스도감 457)", h1="X·Y 칼로스도감 도우미",
                       choiceN="칼로스 스타팅, 미르시티에서 받는 관동 스타팅(이상해씨·파이리·꼬부기), 반짝임의 동굴 화석(티고라스·아마루스)은 각각 하나만 받아요. 나머지는 상대 세이브에서 고르세요.",
                       breedN="야생에서는 진화형만 나와요(전 단계는 프렌드사파리 등). 키우미집에 진화형을 맡기면 알로 얻어요.",
                       done="`${T} 칼로스도감 457종 중 454종 완성! 디안시·후파·볼케니온은 이벤트 배포 한정이라 목표에서 뺐어요.`"),
            "ja": dict(title="X・Y 図鑑埋め | バージョン限定・通信進化まとめ（カロス図鑑457）", h1="X・Y カロス図鑑ヘルパー",
                       choiceN="カロスの御三家、ミアレシティでもらうカントーの御三家（フシギダネ・ヒトカゲ・ゼニガメ）、かがやきのどうくつの化石（チゴラス・アマルス）は、それぞれ1つだけです。残りは相手のセーブで選びましょう。",
                       breedN="野生では進化後しか出ません（進化前はフレンドサファリなど）。育て屋に進化後を預けるとタマゴで手に入ります。",
                       done="`${T}のカロス図鑑457匹中454匹コンプリート！ディアンシー・フーパ・ボルケニオンはイベント配布限定なので目標から除いています。`"),
            "en": dict(title="X & Y Pokédex Completion Helper | Version Exclusives & Trade Evolutions (Kalos 457)", h1="X & Y Kalos Dex Helper",
                       choiceN="You get one Kalos starter, one Kanto starter in Lumiose City (Bulbasaur, Charmander, Squirtle) and one Glittering Cave fossil (Tyrunt or Amaura) per save. Pick the others in the other save.",
                       breedN="Only the evolved form appears in the wild (the earlier stage is in the Friend Safari, etc.). Leave the evolved form at the Day Care to get an Egg.",
                       done="`${T} Kalos Dex complete: 454 of 457! Diancie, Hoopa and Volcanion are event-only, so they aren't counted.`"),
        },
    )


# ================= 오메가루비·알파사파이어 =================
def oras(api):
    import build
    base, base_places = build.load_base("rs")
    s = lambda *n: ids(api, *n)
    special = {k: "B" for k in s("budew", "chingling")}
    loc = {
        api.sid("deoxys"): ["deltaspace"],
        api.sid("latias"): ["southern"], api.sid("latios"): ["southern"],
        api.sid("budew"): ["breedRoselia"], api.sid("chingling"): ["breedChimecho"],
    }
    ver = {api.sid("latias"): "", api.sid("latios"): ""}
    return dict(
        id="oras", title="오메가루비·알파사파이어 호연도감", dex=["15"], vg=16,
        vers=[
            dict(id="25", k="or", code="OR", tag="R", name=LANG3("오메가루비", "オメガルビー", "Omega Ruby")),
            dict(id="26", k="as", code="AS", tag="S", name=LANG3("알파사파이어", "アルファサファイア", "Alpha Sapphire")),
        ],
        places={}, order={}, evo_place={},
        base=base, base_places=base_places,
        special=special, loc=loc, ver=ver,
        place_extra={
            "deltaspace": ["에피소드 델타 후 레쿠쟈를 타고 우주에서", "エピソードデルタ後 レックウザに乗って宇宙で", "In space riding Rayquaza after the Delta Episode"],
            "southern": ["남쪽 외딴섬 (무한의피리로 받는 쪽은 이야기 중, 다른 쪽은 전당 등록 후)", "みなみのことう（むげんのふえでもらう方はストーリー中、もう片方は殿堂入り後）", "Southern Island (one comes with the Eon Flute in the story, the other after the Hall of Fame)"],
            "breedRoselia": ["로젤리아에게 꽃향로를 지니게 하고 교배", "ロゼリアに おはなのおこうを持たせてタマゴ", "Breed Roselia holding Rose Incense"],
            "breedChimecho": ["치렁에게 맑은향로를 지니게 하고 교배", "チリーンに きよめのおこうを持たせてタマゴ", "Breed Chimecho holding Pure Incense"],
        },
        T={
            "ko": dict(title="오메가루비·알파사파이어 도감 채우기 | 버전 전용·교환 진화 정리 (호연도감 211)", h1="ORAS 호연도감 도우미",
                       choiceN="스타팅은 처음 고를 때만, 화석(뿌리·발톱)은 한쪽만 받아요. 다른 쪽은 상대 세이브에서 고르세요. 스타팅 세 번째 계열은 새 세이브나 친구 교환이 필요해요.",
                       done="`${T} 호연도감 211종 중 210종 완성! 지라치는 이벤트 배포 한정이라 목표에서 뺐어요.`"),
            "ja": dict(title="オメガルビー・アルファサファイア 図鑑埋め | バージョン限定・通信進化まとめ（ホウエン図鑑211）", h1="ORAS ホウエン図鑑ヘルパー",
                       choiceN="御三家は最初に選ぶときだけ、化石（ねっこ・ツメ）は片方だけもらえます。もう片方は相手のセーブで選びましょう。御三家の3系統目には新しいセーブか友だちとの交換が必要です。",
                       done="`${T}のホウエン図鑑211匹中210匹コンプリート！ジラーチはイベント配布限定なので目標から除いています。`"),
            "en": dict(title="Omega Ruby & Alpha Sapphire Pokédex Completion Helper | Version Exclusives & Trade Evolutions (Hoenn 211)", h1="ORAS Hoenn Dex Helper",
                       choiceN="You only get one starter and one fossil (Root or Claw) per save. Pick the other one in the other save. The third starter line needs a new save or a friend.",
                       done="`${T} Hoenn Dex complete: 210 of 211! Jirachi is event-only, so it isn't counted.`"),
        },
    )


GAMES = {"dp": dp, "hgss": hgss, "xy": xy, "oras": oras}
