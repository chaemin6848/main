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
    "159": ["챔피언로드", "チャンピオンロード", "Victory Road"],
    "160": ["보라타운 포켓몬타워", "シオンタウン ポケモンタワー", "Pokémon Tower"],
    "161": ["포켓몬 저택", "ポケモンやしき", "Pokémon Mansion"],
    "162": ["사파리존", "サファリゾーン", "Safari Zone"],
    "233": ["석영고원", "セキエイこうげん", "Indigo Plateau"],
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




# ================= 공통 문구 도우미 =================
def mkT(v, reg, total, goal, ev, choice=None, extra=None, solo=False):
    """v=(한국어 'A·B', 일본어 'A・B', 영어 'A & B'), reg=(성도, ジョウト, Johto), ev=(제외 설명 3개 언어 또는 None)"""
    T = {}
    for i, lang in enumerate(("ko", "ja", "en")):
        vv, rr = v[i], reg[i]
        if lang == "ko":
            t = dict(title=f"{vv} 도감 채우기 | " + ("교환 진화·입수처 정리" if solo else "버전 전용·교환 진화 정리") + f" ({rr}도감 {total})", h1=f"{vv} {rr}도감 도우미")
            cnt = f"{rr}도감 {total}종 완성!" if goal == total else f"{rr}도감 {total}종 중 {goal}종 완성!"
        elif lang == "ja":
            t = dict(title=f"{vv} 図鑑埋め | " + ("通信進化・入手場所まとめ" if solo else "バージョン限定・通信進化まとめ") + f"（{rr}図鑑{total}）", h1=f"{vv} {rr}図鑑ヘルパー")
            cnt = f"の{rr}図鑑{total}匹コンプリート！" if goal == total else f"の{rr}図鑑{total}匹中{goal}匹コンプリート！"
        else:
            t = dict(title=f"{vv} Pokédex Completion Helper | " + ("Trade Evolutions & Locations" if solo else "Version Exclusives & Trade Evolutions") + f" ({rr} {total})", h1=f"{vv} {rr} Dex Helper")
            cnt = f" {rr} Dex complete: all {total}!" if goal == total else f" {rr} Dex complete: {goal} of {total}!"
        if solo:
            t.update(SOLO_T[i])
        if choice:
            t["choiceN"] = choice[i]
        for k, val in (extra or {}).items():
            t[k] = val[i]
        tail = (" " + ev[i]) if ev else ""
        sep = " " if lang == "ko" else ""
        t["done"] = "`${T}" + sep + cnt + tail + "`"
        T[lang] = t
    return T


SOLO_T = (
    dict(tradeN="통신 교환해야 진화해요. 친구와 교환했다가 돌려받으세요.", preN="전 단계가 아직 없어요. 아래 진행 순서대로 채우면 돼요.",
         exclT="", choiceN="아래는 하나만 고를 수 있어요. 나머지는 친구와 교환해 받으세요."),
    dict(tradeN="通信交換で進化します。友だちと交換して返してもらいましょう。", preN="進化前がまだいません。下の順番で埋めていきましょう。",
         exclT="", choiceN="下はどれか1つしか選べません。残りは友だちとの交換で手に入れましょう。"),
    dict(tradeN="Evolves by trading. Trade it with a friend and get it back.", preN="You don't have the earlier stage yet. Fill them in this order.",
         exclT="", choiceN="You can pick only one of these. Get the rest by trading with a friend."),
)
for _t in SOLO_T:
    del _t["exclT"]


STARTER_CHOICE = ("스타팅은 처음 고를 때 한 마리만 받아요. 다른 스타팅은 상대 세이브에서 고르세요.",
                  "御三家は最初に1匹だけもらえます。ほかの御三家は相手のセーブで選びましょう。",
                  "You get only one starter per save. Pick another one in the other save.")


def ext(ko, ja, en):
    return {"external": [f"이 게임 안에서는 못 잡아요 · {ko}", f"このソフトでは捕まえられない・{ja}", f"Not catchable in this game · {en}"]}


def V(id_, k, code, tag, ko, ja, en):
    return dict(id=id_, k=k, code=code, tag=tag, name=LANG3(ko, ja, en))


# ================= 레드·블루 =================
def rb(api):
    s = lambda *n: ids(api, *n)
    special = {k: "S" for k in s("bulbasaur", "charmander", "squirtle")}
    special.update({k: "C" for k in s("omanyte", "kabuto", "hitmonlee", "hitmonchan")})
    return dict(
        id="rb", title="레드·블루 관동도감", dex=["2"], vg=1,
        vers=[V("1", "r", "R", "R", "레드", "赤", "Red"), V("2", "b", "B", "B", "블루", "青", "Blue")],
        places=JOHTO, order=order_of(JOHTO), special=special, breed=False, auto_fill=True,
        loc={api.sid("mew"): ["event"]},
        place_extra=ext("다른 게임에서 데려오기", "ほかのソフトから連れてくる", "bring it from another game"),
        T=mkT(("레드·블루", "赤・青", "Red & Blue"), ("관동", "カントー", "Kanto"), 151, 150,
              ("뮤는 이벤트 배포 한정이라 목표에서 뺐어요.", "ミュウはイベント配布限定なので目標から除いています。", "Mew is event-only, so it isn't counted."),
              ("스타팅은 한 마리, 달맞이산 화석(투구·암나이트)과 격투도장(시라소몬·홍수몬)도 한쪽만 받아요. 나머지는 상대 세이브에서 고르세요.",
               "御三家は1匹、おつきみやまの化石（カブト・オムナイト）とかくとう道場（サワムラー・エビワラー）も片方だけです。残りは相手のセーブで選びましょう。",
               "You get one starter, one Mt. Moon fossil (Kabuto or Omanyte) and one Fighting Dojo prize (Hitmonlee or Hitmonchan) per save. Pick the others in the other save.")),
    )


# ================= 골드·실버 =================
def gs(api):
    s = lambda *n: ids(api, *n)
    special = {k: "S" for k in s("chikorita", "cyndaquil", "totodile")}
    return dict(
        id="gs", title="골드·실버 성도도감", dex=["3"], vg=3,
        vers=[V("4", "g", "G", "G", "골드", "金", "Gold"), V("5", "s", "S", "S", "실버", "銀", "Silver")],
        places=JOHTO, order=order_of(JOHTO), special=special, auto_fill=True,
        skip_locs={"148", "149", "150"},
        # PokéAPI 의 크리스탈 인카운터는 빠진 것이 있어 금·은 자리로 보충
        loc={**{k: ["event"] for k in s("mew", "celebi")}, **{k: ["contest"] for k in s("scyther", "pinsir")},
             api.sid("mareep"): [32, 42, 43], api.sid("vulpix"): [36, 37], api.sid("mankey"): [42],
             api.sid("girafarig"): [43], api.sid("remoraid"): ["R44_fish"]},
        place_extra={"contest": ["자연공원 벌레잡기대회 (화·목·토)", "しぜんこうえん むしとりたいかい（火・木・土）", "Bug-Catching Contest, National Park (Tue/Thu/Sat)"]} | ext("1세대(레드·블루·피카츄)에서 타임캡슐로 데려오기", "第1世代（赤・緑・青・ピカチュウ）からタイムカプセルで連れてくる", "bring it from Gen 1 via the Time Capsule"),
        T=mkT(("골드·실버", "金・銀", "Gold & Silver"), ("성도", "ジョウト", "Johto"), 251, 249,
              ("뮤·세레비는 이벤트 배포 한정이라 목표에서 뺐어요.", "ミュウ・セレビィはイベント配布限定なので目標から除いています。", "Mew and Celebi are event-only, so they aren't counted."),
              STARTER_CHOICE),
    )


# ================= 썬·문 / 울트라썬·울트라문 =================
def _alola(api, gid, title, dex, vg, vers, vname, total, events, ev_txt):
    s = lambda *n: ids(api, *n)
    special = {k: "S" for k in s("rowlet", "litten", "popplio")}
    loc = {k: ["event"] for k in s(*events)}
    return dict(
        id=gid, title=title, dex=[dex], vg=vg, vers=vers, places=ALOLA, order={}, special=special, loc=loc, auto_fill=True,
        place_extra=ext("다른 게임이나 포켓몬 뱅크에서 데려오기", "ほかのソフトやポケモンバンクから連れてくる", "bring it from another game or Pokémon Bank"),
        T=mkT(vname, ("알로라", "アローラ", "Alola"), total, total - len(events), ev_txt, STARTER_CHOICE),
    )


def sm(api):
    return _alola(api, "sm", "썬·문 알로라도감", "16", 17,
                  [V("27", "s", "S", "S", "썬", "サン", "Sun"), V("28", "m", "M", "M", "문", "ムーン", "Moon")],
                  ("썬·문", "サン・ムーン", "Sun & Moon"), 302, ("magearna", "marshadow"),
                  ("마기아나·마샤도는 이벤트 배포 한정이라 목표에서 뺐어요.", "マギアナ・マーシャドーはイベント配布限定なので目標から除いています。", "Magearna and Marshadow are event-only, so they aren't counted."))


def usum(api):
    return _alola(api, "usum", "울트라썬·울트라문 알로라도감", "21", 18,
                  [V("29", "us", "US", "S", "울트라썬", "ウルトラサン", "Ultra Sun"), V("30", "um", "UM", "M", "울트라문", "ウルトラムーン", "Ultra Moon")],
                  ("울트라썬·울트라문", "ウルトラサン・ウルトラムーン", "Ultra Sun & Ultra Moon"), 403, ("magearna", "marshadow", "zeraora"),
                  ("마기아나·마샤도·제라오라는 이벤트 배포 한정이라 목표에서 뺐어요.", "マギアナ・マーシャドー・ゼラオラはイベント配布限定なので目標から除いています。", "Magearna, Marshadow and Zeraora are event-only, so they aren't counted."))


# ================= 레츠고 피카츄·이브이 =================
def lgpe(api):
    s = lambda *n: ids(api, *n)
    loc = {api.sid("mew"): ["event"]}
    for k in s("meltan"):
        loc[k] = ["go"]
    return dict(
        id="lgpe", title="레츠고 피카츄·이브이 관동도감", dex=["26"], vg=19,
        vers=[V("31", "lp", "P", "P", "레츠고 피카츄", "ピカチュウ", "Let's Go, Pikachu!"), V("32", "le", "E", "E", "레츠고 이브이", "イーブイ", "Let's Go, Eevee!")],
        places=JOHTO, order=order_of(JOHTO), special={api.sid("meltan"): "X"}, loc=loc, auto_fill=True, breed=False,
        place_extra={"go": ["포켓몬 GO에서 GO파크로 데려오기", "ポケモンGOからGOパークへ連れてくる", "Bring it from Pokémon GO via GO Park"],
                     **ext("포켓몬 GO에서 데려오기", "ポケモンGOから連れてくる", "bring it from Pokémon GO")},
        T=mkT(("레츠고 피카츄·이브이", "ピカブイ", "Let's Go Pikachu & Eevee"), ("관동", "カントー", "Kanto"), 153, 152,
              ("뮤는 몬스터볼 Plus 배포 한정이라 목표에서 뺐어요.", "ミュウはモンスターボール Plus限定なので目標から除いています。", "Mew comes only with the Poké Ball Plus, so it isn't counted.")),
    )


GALAR = {k: [en, ja, en] for k, en, ja in [
    ("924", "Postwick", "ハロンタウン"), ("930", "Slumbering Weald", "まどろみの森"), ("918", "Motostoke", "エンジンシティ"),
    ("919", "Motostoke Outskirts", "エンジンシティ はずれ"), ("920", "Motostoke Riverbank", "エンジンリバーサイド"),
    ("928", "Rolling Fields", "うららか草原"), ("889", "Dappled Grove", "こもれび林"), ("947", "Watchtower Ruins", "見張り塔跡地"),
    ("892", "East Lake Axewell", "キバ湖・東"), ("949", "West Lake Axewell", "キバ湖・西"), ("878", "Axew's Eye", "キバ湖の瞳"),
    ("921", "North Lake Miloch", "ミロカロ湖・北"), ("933", "South Lake Miloch", "ミロカロ湖・南"), ("902", "Giant's Mirror", "巨人の鏡池"),
    ("903", "Giant's Seat", "巨人の腰掛け"), ("1041", "Giant's Cap", "巨人の帽子"), ("883", "Bridge Field", "ハシノマはらっぱ"),
    ("938", "Stony Wilderness", "ストーンズ原野"), ("890", "Dusty Bowl", "砂塵の窪地"), ("913", "Lake of Outrage", "げきりんの湖"),
    ("906", "Hammerlocke Hills", "ナックル丘陵"), ("905", "Hammerlocke", "ナックルシティ"), ("898", "Galar Mine", "ガラル鉱山"),
    ("899", "Galar Mine No. 2", "第二鉱山"), ("945", "Turffield", "ターフタウン"), ("909", "Hulbury", "バウタウン"),
    ("939", "Stow-on-Side", "ラテラルタウン"), ("904", "Glimwood Tangle", "ルミナスメイズの森"), ("880", "Ballonlea", "アラベスクタウン"),
    ("886", "Circhester", "キルクスタウン"), ("934", "Spikemuth", "スパイクタウン"), ("951", "Wyndon", "シュートシティ"),
    ("881", "Battle Tower", "バトルタワー")]}
ALOLA = {
    "1042": ["하우올리시티", "ハウオリシティ", "Hau'oli City"], "1045": ["말리에시티", "マリエシティ", "Malie City"],
    "1043": ["Verdant Cavern", "しげみのどうくつ", "Verdant Cavern"], "1044": ["Thrifty Megamart", "スーパー・メガやす", "Thrifty Megamart"],
    "1046": ["Dividing Peak Tunnel", "Dividing Peak Tunnel", "Dividing Peak Tunnel"], "1052": ["포켓리조트", "ポケリゾート", "Poké Pelago"],
}


# ================= 소드·실드 =================
def swsh(api):
    s = lambda *n: ids(api, *n)
    special = {k: "S" for k in s("grookey", "scorbunny", "sobble")}
    return dict(
        id="swsh", title="소드·실드 가라르도감", dex=["27"], vg=20,
        vers=[V("33", "sw", "SW", "W", "소드", "ソード", "Sword"), V("34", "sh", "SH", "H", "실드", "シールド", "Shield")],
        places=GALAR, order={}, special=special, auto_fill=True,
        place_extra=ext("다른 게임이나 포켓몬 HOME에서 데려오기", "ほかのソフトやポケモンHOMEから連れてくる", "bring it from another game or Pokémon HOME"),
        T=mkT(("소드·실드", "ソード・シールド", "Sword & Shield"), ("가라르", "ガラル", "Galar"), 400, 400, None, STARTER_CHOICE),
    )




# ================= 브릴리언트다이아몬드·샤이닝펄 (다이아몬드·펄 데이터를 바탕으로) =================
def bdsp(api):
    import build
    base, base_places = build.load_base("dp")
    return dict(
        id="bdsp", title="브릴리언트다이아몬드·샤이닝펄 신오도감", dex=["5"], vg=23,
        vers=[V("37", "bd", "BD", "D", "브릴리언트다이아몬드", "ブリリアントダイヤモンド", "Brilliant Diamond"),
              V("38", "sp", "SP", "P", "샤이닝펄", "シャイニングパール", "Shining Pearl")],
        places=SINNOH, order=order_of(SINNOH), evo_place=SINNOH_EVO, base=base, base_places=base_places,
        place_extra={"fossil": ["지하대동굴에서 화석 캐기 → 무쇠시티 복원", "地下大洞窟で化石を掘る → クロガネシティで復元", "Dig a fossil in the Grand Underground → revive in Oreburgh"],
                     "radar": ["포켓트레", "ポケトレ", "Poké Radar"]},
        T=mkT(("브릴리언트다이아몬드·샤이닝펄", "ブリリアントダイヤモンド・シャイニングパール", "Brilliant Diamond & Shining Pearl"), ("신오", "シンオウ", "Sinnoh"), 151, 150,
              ("마나피는 포켓몬 HOME에서만 데려올 수 있어 목표에서 뺐어요.", "マナフィはポケモンHOMEからしか連れてこられないので目標から除いています。", "Manaphy can only come from Pokémon HOME, so it isn't counted."),
              STARTER_CHOICE),
    )


# ================= 스칼렛·바이올렛 (PokéAPI 에 출현 정보가 없어 sv_areas.json 을 쓴다) =================
SV_PLACE_JA = {
    "poco_path": "Poco Path", "inlet_grotto": "Inlet Grotto", "asado_desert": "アサドさばく", "casseroya_lake": "オージャの湖",
    "glaseado_mountain": "ナッペ山", "area_zero": "エリアゼロ", "pokemon_league": "ポケモンリーグ",
}
SV_PLACE_KO = {"area_zero": "에어리어 제로", "pokemon_league": "포켓몬리그"}


def sv(api):
    import json, os, re
    d = json.load(open(os.path.join(os.path.dirname(__file__), "sv_areas.json"), encoding="utf-8"))
    names = {}
    for sid, n in api.sname.items():
        if "9" in n:
            names[n["9"].lower()] = sid
    custom, places, order = {}, {}, {}
    dirs = {"South": ("남", "南"), "East": ("동", "東"), "North": ("북", "北"), "West": ("서", "西")}
    nums = {"One": 1, "Two": 2, "Three": 3, "Four": 4, "Five": 5, "Six": 6}
    for i, a in enumerate(d["areas"]):
        key, en = "sv_" + a["key"], a["name"]
        if a["key"] == "starter":
            continue
        m = re.fullmatch(r"(South|East|North|West) Province \(Area (\w+)\)", en)
        m2 = re.fullmatch(r"(South|East|North|West) Paldean Sea", en)
        if m:
            k, j = dirs[m.group(1)]; n = nums[m.group(2)]
            places[key] = [f"{k}{n}번 에어리어", f"{j}{n}番エリア", en]
        elif m2:
            k, j = dirs[m2.group(1)]
            places[key] = [f"{k}쪽 팔데아해", f"{j}パルデア海", en]
        else:
            places[key] = [SV_PLACE_KO.get(a["key"], en), SV_PLACE_JA.get(a["key"], en), en]
        order[key] = i
        for name, sc, vi, water in a["enc"]:
            sid = names[name.lower()]
            tags = {"S"} if sc else {"V"} if vi else {"S", "V"}
            custom.setdefault(sid, {}).setdefault((key, "surf" if water else "walk"), set()).update(tags)
    s = lambda *n: ids(api, *n)
    special = {k: "S" for k in s("sprigatito", "fuecoco", "quaxly")}
    ver = {k: "S" for k in s("drifloon", "stunky", "skrelp", "armarouge")}
    ver.update({k: "V" for k in s("misdreavus", "ceruledge")})
    loc = {k: ["ruin"] for k in s("wo-chien", "chien-pao", "ting-lu", "chi-yu")}
    loc.update({k: ["legend"] for k in s("koraidon", "miraidon")})
    ver.update({api.sid("koraidon"): "S", api.sid("miraidon"): "V"})
    return dict(
        id="sv", title="스칼렛·바이올렛 팔데아도감", dex=["31"], vg=25,
        vers=[V("40", "sc", "S", "S", "스칼렛", "スカーレット", "Scarlet"), V("41", "vi", "V", "V", "바이올렛", "バイオレット", "Violet")],
        places=places, order=order, special=special, custom_enc=custom, auto_fill=True, ver=ver, loc=loc,
        place_extra={"ruin": ["팔데아 곳곳의 말뚝을 모두 뽑아 재앙의 사당 열기", "パルデア各地のくいを全部抜いて災いの祠を開ける", "Pull all the stakes around Paldea to open each Shrine of Ruin"],
                     "legend": ["이야기 중에 함께하고, 엔딩 후 제로라운지에서 다시 받기", "ストーリーで一緒に旅し、殿堂入り後にゼロラウンジで捕まえる", "Travels with you in the story; catch it in the Zero Lounge after the ending"]} | ext("테라 레이드나 다른 게임·포켓몬 HOME에서 데려오기", "テラレイドやほかのソフト・ポケモンHOMEから連れてくる", "get it from Tera Raids, another game or Pokémon HOME"),
        T=mkT(("스칼렛·바이올렛", "スカーレット・バイオレット", "Scarlet & Violet"), ("팔데아", "パルデア", "Paldea"), 400, 400, None, STARTER_CHOICE),
    )




# ================= 버전이 하나뿐인 게임 (dex.js SOLO 모드) =================
def yellow(api):
    s = lambda *n: ids(api, *n)
    special = {k: "C" for k in s("omanyte", "kabuto", "hitmonlee", "hitmonchan")}
    return dict(
        id="yellow", title="피카츄 관동도감", dex=["2"], vg=2,
        vers=[V("3", "y", "Y", "Y", "피카츄", "ピカチュウ", "Yellow")],
        places=JOHTO, order=order_of(JOHTO), special=special, breed=False, auto_fill=True,
        loc={api.sid("mew"): ["event"]},
        place_extra=ext("레드·블루(초록)와 통신 교환", "赤・緑・青と通信交換", "trade from Red or Blue"),
        T=mkT(("피카츄 버전", "ピカチュウ", "Yellow"), ("관동", "カントー", "Kanto"), 151, 150,
              ("뮤는 이벤트 배포 한정이라 목표에서 뺐어요.", "ミュウはイベント配布限定なので目標から除いています。", "Mew is event-only, so it isn't counted."), solo=True),
    )


def crystal(api):
    s = lambda *n: ids(api, *n)
    special = {k: "C" for k in s("chikorita", "cyndaquil", "totodile")}
    return dict(
        id="crystal", title="크리스탈 성도도감", dex=["3"], vg=4,
        vers=[V("6", "c", "C", "C", "크리스탈", "クリスタル", "Crystal")],
        places=JOHTO, order=order_of(JOHTO), special=special, auto_fill=True,
        skip_locs={"148", "149", "150"},
        # PokéAPI 의 크리스탈 인카운터는 빠진 것이 있어 금·은 자리로 보충
        loc={**{k: ["event"] for k in s("mew", "celebi")}, **{k: ["contest"] for k in s("scyther", "pinsir")},
             api.sid("mareep"): [32, 42, 43], api.sid("vulpix"): [36, 37], api.sid("mankey"): [42],
             api.sid("girafarig"): [43], api.sid("remoraid"): ["R44_fish"]},
        place_extra={"contest": ["자연공원 벌레잡기대회 (화·목·토)", "しぜんこうえん むしとりたいかい（火・木・土）", "Bug-Catching Contest, National Park (Tue/Thu/Sat)"]}
                    | ext("골드·실버나 1세대에서 데려오기", "金・銀や第1世代から連れてくる", "bring it from Gold/Silver or Gen 1"),
        T=mkT(("크리스탈", "クリスタル", "Crystal"), ("성도", "ジョウト", "Johto"), 251, 249,
              ("뮤·세레비는 이벤트 배포 한정이라 목표에서 뺐어요.", "ミュウ・セレビィはイベント配布限定なので目標から除いています。", "Mew and Celebi are event-only, so they aren't counted."), solo=True),
    )


def emerald(api):
    s = lambda *n: ids(api, *n)
    special = {k: "C" for k in s("treecko", "torchic", "mudkip", "lileep", "anorith", "latias", "latios")}
    return dict(
        id="emerald", title="에메랄드 호연도감", dex=["4"], vg=6,
        vers=[V("9", "e", "E", "E", "에메랄드", "エメラルド", "Emerald")],
        places={}, order={}, special=special, auto_fill=True,
        loc={k: ["event"] for k in s("jirachi", "deoxys")},
        place_extra=ext("루비·사파이어나 파이어레드·리프그린에서 데려오기", "ルビー・サファイアやファイアレッド・リーフグリーンから連れてくる", "bring it from Ruby/Sapphire or FireRed/LeafGreen"),
        T=mkT(("에메랄드", "エメラルド", "Emerald"), ("호연", "ホウエン", "Hoenn"), 202, 200,
              ("지라치·테오키스는 이벤트 배포 한정이라 목표에서 뺐어요.", "ジラーチ・デオキシスはイベント配布限定なので目標から除いています。", "Jirachi and Deoxys are event-only, so they aren't counted."), solo=True),
    )


def platinum(api):
    s = lambda *n: ids(api, *n)
    special = {k: "C" for k in s("turtwig", "chimchar", "piplup")}
    return dict(
        id="pt", title="플라티나 신오도감", dex=["6"], vg=9,
        vers=[V("14", "pt", "Pt", "P", "플라티나", "プラチナ", "Platinum")],
        places=SINNOH, order=order_of(SINNOH), evo_place=SINNOH_EVO, special=special, auto_fill=True, skip_locs={"188", "1092"},
        # PokéAPI 에 신오 쪽 기록이 없는 종은 다이아몬드·펄 자리로 보충
        loc={api.sid("misdreavus"): ["L8", "L40"], api.sid("murkrow"): ["L8", "L40"],
             api.sid("glameow"): [218, 222], api.sid("stunky"): [206, 214, 221]},
        place_extra=ext("다이아몬드·펄이나 GBA 게임에서 데려오기", "ダイヤモンド・パールやGBAソフトから連れてくる", "bring it from Diamond/Pearl or a GBA game"),
        T=mkT(("플라티나", "プラチナ", "Platinum"), ("신오", "シンオウ", "Sinnoh"), 210, 210, None, solo=True),
    )


GAMES = {"rb": rb, "yellow": yellow, "gs": gs, "crystal": crystal, "emerald": emerald, "dp": dp, "pt": platinum,
         "hgss": hgss, "xy": xy, "oras": oras, "sm": sm, "usum": usum, "lgpe": lgpe, "swsh": swsh, "bdsp": bdsp, "sv": sv}
