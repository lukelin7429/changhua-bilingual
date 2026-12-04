#!/usr/bin/env python3
"""Azure Neural Voice clips for Sijhou Junior High's Listening Challenge words.

One mp3 per word and per example sentence, named by a hash of the text, so the
same sentence is never recorded twice and a reworded one gets a new name (safe
to serve with immutable caching).

Pipeline: Azure Speech REST (en-US neural voice) -> ffmpeg (trim silence,
normalise loudness, mono 48kbps) -> learn/audio/, same as tools/gen_audio.py.

    set -a; . ~/.config/changhua/azure-tts.env; set +a
    python3 tools/gen_sijhou_listening_audio.py
    python3 tools/upload_audio_r2.py --dir learn/audio   # REQUIRED to publish

The clips live in R2 only (learn/audio/ is not in git and not in the Pages
artifact) and worker/worker.js serves /learn/audio/<hash>.mp3 from there.
The hash map is written to tools/data/sijhou-listening-audio.json so the page
can reference the files and a rerun can tell what changed.
"""
import hashlib, json, os, pathlib, shutil, subprocess, sys, urllib.request

VOICE = "en-US-JennyNeural"      # same voice as the Guosheng weekly sentences
WORD_RATE = "-15%"               # single words: slow enough to copy
SENTENCE_RATE = "-5%"
OUT_DIR = pathlib.Path("learn/audio")
MAP_FILE = pathlib.Path("tools/data/sijhou-listening-audio.json")

# One entry per issue. Eight words chosen to cover all five questions; the first
# example of each is the line from the recording, the second is campus life at
# Sijhou. Run with --issue 02 to record only that issue's words.
ISSUES = {}

# Issue 01 — "Teacher Morgan Gets a Scooter License" (test taken 2026-10-02).
ISSUES["01"] = [
    {"w": "license", "zh": "駕照", "pos": "n.", "ipa": "[ˈlaɪsəns]", "q": "Q1 · Q3",
     "ex": [("I have spent most of my time studying for the scooter license test.",
             "我大部分的時間都在準備機車駕照考試。"),
            ("In Taiwan, you must be eighteen to get a scooter license.",
             "在台灣，要滿十八歲才能考機車駕照。")]},
    {"w": "scooter", "zh": "機車", "pos": "n.", "ipa": "[ˈskutɚ]", "q": "Q1",
     "ex": [("At scooter school, we practiced riding scooters.",
             "在駕訓班，我們練習騎機車。"),
            ("Many teachers ride a scooter to Sijhou Junior High every morning.",
             "很多老師每天早上騎機車來溪州國中。")]},
    {"w": "practice", "zh": "練習", "pos": "v.", "ipa": "[ˈpræktɪs]", "q": "—",
     "ex": [("We would practice riding scooters every evening.",
             "我們每天晚上練習騎機車。"),
            ("The basketball team practices on the court after school.",
             "籃球隊放學後在球場練習。")]},
    {"w": "nervous", "zh": "緊張的", "pos": "adj.", "ipa": "[ˈnɝvəs]", "q": "Q2",
     "ex": [("The day of the test, I was a little bit nervous.",
             "考試那天，我有一點點緊張。"),
            ("I feel nervous before the English listening test.",
             "英語聽力測驗前，我會很緊張。")]},
    {"w": "confident", "zh": "有信心的", "pos": "adj.", "ipa": "[ˈkɑnfədənt]", "q": "Q2",
     "ex": [("I was a little bit nervous, but mostly confident.",
             "我有一點點緊張，但更多的是自信。")
            ,("Practice every day, and you will feel confident in English.",
             "每天練習，你對英文就會有信心。")]},
    {"w": "pass", "zh": "通過（考試）", "pos": "v.", "ipa": "[pæs]", "q": "Q3",
     "ex": [("I took the test, and I passed!",
             "我去考試，結果通過了！"),
            ("Study hard, and you will pass the exam.",
             "用功讀書，你就會通過考試。")]},
    {"w": "visit", "zh": "造訪、去玩", "pos": "v.", "ipa": "[ˈvɪzɪt]", "q": "Q4",
     "ex": [("I really want to visit Sun Moon Lake.",
             "我很想去日月潭。"),
            ("American teachers visit Sijhou Junior High every year.",
             "美國老師每年都會來溪州國中。")]},
    {"w": "travel", "zh": "旅行", "pos": "v.", "ipa": "[ˈtrævəl]", "q": "Q5",
     "ex": [("I plan to travel with my friends all across Taiwan.",
             "我打算和朋友們一起環遊台灣。"),
            ("In summer, many students travel with their families.",
             "暑假時，很多學生和家人一起去旅行。")]},
]

# Issue 02 — "A Trip to Kaohsiung" (test taken 2026-10-30).
ISSUES["02"] = [
    {"w": "roommate", "zh": "室友", "pos": "n.", "ipa": "[ˈrumˌmet]", "q": "Q1",
     "ex": [("Last weekend, my roommates and I went to Kaohsiung.",
             "上週末，我和室友們去了高雄。"),
            ("Our teachers from America share an apartment, so they are roommates.",
             "來自美國的老師們住同一間公寓，所以他們是室友。")]},
    {"w": "MRT", "zh": "捷運", "pos": "n.", "ipa": "[ˌɛm ɑr ˈti]", "q": "Q2",
     "ex": [("We took the HSR to Zuoying, then rode the MRT to our hotel.",
             "我們搭高鐵到左營，再搭捷運到飯店。"),
            ("Changhua has no MRT yet, so we take the train or a bus.",
             "彰化還沒有捷運，所以我們搭火車或公車。")]},
    {"w": "ferry", "zh": "渡輪", "pos": "n.", "ipa": "[ˈfɛri]", "q": "Q3",
     "ex": [("To get to the beach, we took a ferry.",
             "要到海灘，我們搭了渡輪。"),
            ("A ferry carries people across the water to Cijin Island.",
             "渡輪載著人們渡海到旗津。")]},
    {"w": "beach", "zh": "海灘", "pos": "n.", "ipa": "[bitʃ]", "q": "Q3",
     "ex": [("After lunch, we went to the beach and swam in the ocean.",
             "午餐後，我們去海灘，還在海裡游泳。"),
            ("Sijhou has no beach, but the Zhuoshui River is close by.",
             "溪州沒有海灘，但濁水溪就在附近。")]},
    {"w": "sunny", "zh": "晴朗的", "pos": "adj.", "ipa": "[ˈsʌni]", "q": "Q4",
     "ex": [("It was very hot and sunny at the beach.",
             "海灘上非常熱，陽光很強。"),
            ("On a sunny morning, we have the flag ceremony outside.",
             "天氣晴朗的早上，我們在戶外舉行升旗典禮。")]},
    {"w": "relaxing", "zh": "令人放鬆的", "pos": "adj.", "ipa": "[rɪˈlæksɪŋ]", "q": "—",
     "ex": [("We laid on the sand and listened to music. It was very relaxing!",
             "我們躺在沙灘上聽音樂，非常放鬆！"),
            ("Reading in the school library is relaxing.",
             "在學校圖書館看書很放鬆。")]},
    {"w": "night market", "zh": "夜市", "pos": "n.", "ipa": "[naɪt ˈmɑrkɪt]", "q": "Q5",
     "ex": [("Later, we went to the night market to get dinner.",
             "後來我們去夜市吃晚餐。"),
            ("My classmates and I eat fried chicken at the night market.",
             "我和同學們在夜市吃炸雞。")]},
    {"w": "dessert", "zh": "甜點", "pos": "n.", "ipa": "[dɪˈzɝt]", "q": "Q5",
     "ex": [("I had fried chicken for dinner, then ice cream for dessert.",
             "我晚餐吃炸雞，甜點吃冰淇淋。"),
            ("Pineapple cake is a popular Taiwanese dessert.",
             "鳳梨酥是很受歡迎的台灣甜點。")]},
]


# Issue 03 — "All About Thanksgiving" (test taken 2026-11-13).
ISSUES["03"] = [
    {"w": "Thanksgiving", "zh": "感恩節", "pos": "n.", "ipa": "[ˈθæŋksˌɡɪvɪŋ]", "q": "Q1",
     "ex": [("In America, Thanksgiving is a very popular holiday.",
             "在美國，感恩節是個非常受歡迎的節日。"),
            ("Our American teachers tell us about Thanksgiving every November.",
             "每年十一月，美國老師都會跟我們介紹感恩節。")]},
    {"w": "November", "zh": "十一月", "pos": "n.", "ipa": "[noˈvɛmbɚ]", "q": "Q2",
     "ex": [("We celebrate Thanksgiving every last week of November.",
             "我們每年都在十一月的最後一週慶祝感恩節。"),
            ("Our school sports day is in November.",
             "我們學校的運動會在十一月。")]},
    {"w": "celebrate", "zh": "慶祝", "pos": "v.", "ipa": "[ˈsɛləˌbret]", "q": "—",
     "ex": [("This year, I will celebrate Thanksgiving in Taiwan with all my new friends.",
             "今年我要在台灣，和我所有的新朋友一起過感恩節。"),
            ("At Sijhou Junior High, we celebrate the Moon Festival with mooncakes.",
             "在溪州國中，我們吃月餅慶祝中秋節。")]},
    {"w": "thankful", "zh": "感謝的、感恩的", "pos": "adj.", "ipa": "[ˈθæŋkfəl]", "q": "—",
     "ex": [("Thanksgiving is a time for the whole family to say what they are thankful for.",
             "感恩節是全家人說出自己感謝什麼的時候。"),
            ("I am thankful for my teachers and my classmates.",
             "我很感謝我的老師和同學。")]},
    {"w": "pumpkin pie", "zh": "南瓜派", "pos": "n.", "ipa": "[ˈpʌmpkɪn paɪ]", "q": "Q3",
     "ex": [("My favorite food to eat during Thanksgiving is pumpkin pie.",
             "我感恩節最喜歡吃的食物是南瓜派。"),
            ("Pumpkin pie is sweet, so many students like it.",
             "南瓜派很甜，所以很多學生都喜歡。")]},
    {"w": "football", "zh": "（美式）足球", "pos": "n.", "ipa": "[ˈfʊtˌbɔl]", "q": "Q4",
     "ex": [("After dinner, my family and I usually watch football on the TV.",
             "晚餐之後，我和家人通常會看電視上的美式足球。"),
            ("American football is not the same sport as soccer.",
             "美式足球和足球不是同一種運動。")]},
    {"w": "tradition", "zh": "傳統", "pos": "n.", "ipa": "[trəˈdɪʃən]", "q": "—",
     "ex": [("It is a tradition in America to watch football during Thanksgiving.",
             "感恩節看美式足球是美國的傳統。"),
            ("Eating zongzi at Dragon Boat Festival is a Taiwanese tradition.",
             "端午節吃粽子是台灣的傳統。")]},
    {"w": "windy", "zh": "風大的", "pos": "adj.", "ipa": "[ˈwɪndi]", "q": "Q5",
     "ex": [("The weather is usually pretty windy and cold in November.",
             "十一月的天氣通常又風大又冷。"),
            ("On windy mornings, we have the flag ceremony inside.",
             "風大的早上，我們在室內舉行升旗典禮。")]},
]

# Issue 04 — "Lukang Marathon" (test taken 2026-12-04).
ISSUES["04"] = [
    {"w": "marathon", "zh": "馬拉松", "pos": "n.", "ipa": "[ˈmɛrəˌθɑn]", "q": "Q1",
     "ex": [("About two weeks ago, I participated in the Lukang marathon.",
             "大約兩週前，我參加了鹿港馬拉松。"),
            ("Our P.E. teacher says a marathon is 42 kilometers long.",
             "體育老師說一場馬拉松有四十二公里長。")]},
    {"w": "participate", "zh": "參加", "pos": "v.", "ipa": "[pɑrˈtɪsəˌpet]", "q": "—",
     "ex": [("I look forward to participating in more races in the future.",
             "我期待以後參加更多比賽。"),
            ("Every class participates in the school sports day.",
             "每個班級都要參加學校運動會。")]},
    {"w": "wake up", "zh": "起床", "pos": "v.", "ipa": "[wek ʌp]", "q": "Q2",
     "ex": [("The race started at 6:00 a.m., so I had to wake up around 4:00 a.m.",
             "比賽早上六點開跑，所以我大約四點就得起床。"),
            ("I wake up at six thirty and ride my bike to school.",
             "我六點半起床，然後騎腳踏車上學。")]},
    {"w": "drive", "zh": "開車、騎車（載人）", "pos": "v.", "ipa": "[draɪv]", "q": "Q3",
     "ex": [("My friend and I drove from Yuanlin to Lukang, which took about 40 minutes.",
             "我和朋友從員林騎到鹿港，大約花了四十分鐘。"),
            ("It takes about 20 minutes to drive from Sijhou to Beidou.",
             "從溪州到北斗大約要二十分鐘。")]},
    {"w": "park", "zh": "停（車）", "pos": "v.", "ipa": "[pɑrk]", "q": "—",
     "ex": [("We first had to find a place to park, which was very hard because there were so many people.",
             "我們得先找地方停車，人太多了，非常難找。"),
            ("Teachers park their scooters next to the school gate.",
             "老師把機車停在校門口旁邊。")]},
    {"w": "snack", "zh": "點心、零食", "pos": "n.", "ipa": "[snæk]", "q": "Q4",
     "ex": [("We bought some small snacks for breakfast.",
             "我們買了一些小點心當早餐。"),
            ("We are not allowed to eat snacks during class.",
             "上課時間不可以吃零食。")]},
    {"w": "kilometer", "zh": "公里", "pos": "n.", "ipa": "[kɪˈlɑmətɚ]", "q": "Q5",
     "ex": [("I did not run the full marathon, which is 42 kilometers.",
             "我沒有跑全程馬拉松，全馬是四十二公里。"),
            ("Sijhou Junior High is about two kilometers from the train station.",
             "溪州國中離火車站大約兩公里。")]},
    {"w": "medal", "zh": "獎牌", "pos": "n.", "ipa": "[ˈmɛdəl]", "q": "—",
     "ex": [("After I completed the 5k, we were given medals and some food.",
             "跑完五公里後，我們拿到獎牌和一些食物。"),
            ("The winners of the sports day get a gold medal.",
             "運動會的冠軍可以拿到金牌。")]},
]


def text_hash(text: str) -> str:
    return hashlib.sha1(text.encode("utf-8")).hexdigest()[:12]


def xml_escape(text: str) -> str:
    return (text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
                .replace('"', "&quot;"))


def synth(text: str, rate: str, dest: pathlib.Path) -> None:
    key, region = os.environ.get("AZURE_SPEECH_KEY"), os.environ.get("AZURE_SPEECH_REGION")
    if not key or not region:
        sys.exit("Set AZURE_SPEECH_KEY / AZURE_SPEECH_REGION "
                 "(set -a; . ~/.config/changhua/azure-tts.env; set +a)")
    ssml = (f'<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US">'
            f'<voice name="{VOICE}"><prosody rate="{rate}">{xml_escape(text)}</prosody>'
            f'</voice></speak>')
    req = urllib.request.Request(
        f"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1",
        data=ssml.encode("utf-8"),
        headers={"Ocp-Apim-Subscription-Key": key,
                 "Content-Type": "application/ssml+xml",
                 "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
                 "User-Agent": "changhua-bilingual-tts/1.0"},
        method="POST")
    with urllib.request.urlopen(req, timeout=60) as r:
        dest.write_bytes(r.read())


def post(raw: pathlib.Path, out: pathlib.Path) -> None:
    """Trim silence at both ends, normalise loudness, encode mono 48k."""
    trim = ("silenceremove=start_periods=1:start_silence=0.05:start_threshold=-45dB,"
            "areverse,"
            "silenceremove=start_periods=1:start_silence=0.05:start_threshold=-45dB,"
            "areverse")
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", str(raw),
         "-af", f"{trim},loudnorm=I=-16:TP=-1.5:LRA=11,apad=pad_dur=0.15",
         "-ac", "1", "-ar", "44100", "-b:a", "48k", str(out)],
        check=True)


def main() -> None:
    issue = sys.argv[sys.argv.index("--issue") + 1] if "--issue" in sys.argv else "01"
    words = ISSUES[issue]
    print(f"issue {issue}: {len(words)} words")
    if not shutil.which("ffmpeg"):
        sys.exit("ffmpeg not found")
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    MAP_FILE.parent.mkdir(parents=True, exist_ok=True)
    raw_dir = OUT_DIR / ".sijhou-raw"
    raw_dir.mkdir(exist_ok=True)

    jobs = []                                   # (text, rate)
    for item in words:
        jobs.append((item["w"], WORD_RATE))
        jobs += [(en, SENTENCE_RATE) for en, _zh in item["ex"]]

    mapping = json.loads(MAP_FILE.read_text(encoding="utf-8")) if MAP_FILE.exists() else {}
    made = 0
    for i, (text, rate) in enumerate(jobs, 1):
        h = text_hash(text)
        mapping[text] = h
        dest = OUT_DIR / f"{h}.mp3"
        if dest.exists():
            print(f"[{i:>2}/{len(jobs)}] exists {h}  {text[:60]}")
            continue
        raw = raw_dir / f"{h}.raw.mp3"
        synth(text, rate, raw)
        post(raw, dest)
        raw.unlink()
        made += 1
        print(f"[{i:>2}/{len(jobs)}] made   {h}  {dest.stat().st_size:>6,}B  {text[:60]}")

    shutil.rmtree(raw_dir, ignore_errors=True)
    MAP_FILE.write_text(json.dumps(mapping, ensure_ascii=False, indent=2) + "\n",
                        encoding="utf-8")
    print(f"\n{made} new clip(s), {len(mapping)} total -> {MAP_FILE}")
    print("\n*** The clips are only on this machine. Publish them: ***")
    print("    python3 tools/upload_audio_r2.py --dir learn/audio\n")


if __name__ == "__main__":
    main()
