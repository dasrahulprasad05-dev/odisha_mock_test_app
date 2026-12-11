"""Extract, spell-check/fix, validate, and merge Odia Chapters 7-9 PDFs into private-data/imports/odia-ousssc/questions.json."""

import json
import re
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".deps"))
import pdfplumber

PDF_CONFIGS = [
    ("ch7", 7, "ବିପରୀତାର୍ଥକ ଶବ୍ଦ", "Odia_Ch07_Antonyms_300MCQ.pdf"),
    ("ch8", 8, "ସମୋଚ୍ଚାରିତ ଭିନ୍ନାର୍ଥକ ଶବ୍ଦ", "Odia_Ch08_Homophones_300MCQ.pdf"),
    ("ch9", 9, "ଅନେକାର୍ଥବୋଧକ ଶବ୍ଦ", "Odia_Ch09_WordsManyMeanings_300MCQ.pdf"),
]

def chars_to_words(chars_in_row, split_gap=3.5):
    row = sorted(chars_in_row, key=lambda c: c["x0"])
    words = []
    cur = []
    cur_x0 = None
    cur_top = None
    max_x1 = None
    for c in row:
        txt = c["text"]
        if txt == " ":
            if cur:
                words.append({"x0": round(cur_x0, 1), "top": round(cur_top, 1), "text": "".join(cur)})
                cur = []
                cur_x0 = None
                max_x1 = None
            continue
        cur_str = "".join(cur)
        is_badge = bool(
            cur
            and (
                (cur_x0 < 75 and cur_str.isdigit() and (not txt.isascii() or txt in "“‘("))
                or ((75 <= cur_x0 <= 95 or 320 <= cur_x0 <= 338) and cur_str in ("A", "B", "C", "D") and not txt.isascii())
                or (txt == "“" and cur_str.isdigit())
            )
        )
        if cur and (is_badge or (c["x0"] - max_x1) > split_gap):
            words.append({"x0": round(cur_x0, 1), "top": round(cur_top, 1), "text": cur_str})
            cur = []
            cur_x0 = None
            max_x1 = None
        if not cur:
            cur_x0 = c["x0"]
            cur_top = c["top"]
            max_x1 = c["x1"]
        else:
            max_x1 = max(max_x1, c["x1"])
        cur.append(txt)
    if cur:
        words.append({"x0": round(cur_x0, 1), "top": round(cur_top, 1), "text": "".join(cur)})
    return words

def join_row_bucketed(wlist):
    if not wlist:
        return ""
    rows = []
    for w in sorted(wlist, key=lambda item: (item["top"], item["x0"])):
        if rows and abs(w["top"] - rows[-1][0]["top"]) <= 6.0:
            rows[-1].append(w)
        else:
            rows.append([w])
    ordered = []
    for r in rows:
        r.sort(key=lambda item: item["x0"])
        ordered.extend(item["text"] for item in r)
    return " ".join(ordered)

def parse_clean_cards(tag: str, ppath: str):
    pages_blocks = []
    ans_text_pages = []
    ans_started = False
    with pdfplumber.open(ppath) as pdf:
        for i, p in enumerate(pdf.pages):
            txt = p.extract_text() or ""
            if not ans_started and "(Answer Key)" in txt:
                ans_started = True
            if ans_started:
                ans_text_pages.append((i + 1, p))
                continue
            if i == 0:
                continue
            lines = []
            for c in sorted(p.chars, key=lambda x: (round(x["top"] / 4) * 4, x["x0"])):
                if c["top"] > 790:
                    continue
                if i == 1 and c["top"] < 85:
                    continue
                if lines and abs(c["top"] - lines[-1][0]["top"]) <= 4.0:
                    lines[-1].append(c)
                else:
                    lines.append([c])
            words = []
            for row in lines:
                words.extend(chars_to_words(row, split_gap=3.5))
            pages_blocks.append((i + 1, float(p.width), words))

        parsed_q = {}
        for pg, width, words in pages_blocks:
            badges = sorted(
                [w for w in words if re.fullmatch(r"\d{1,3}", w["text"]) and w["x0"] < 75 and 1 <= int(w["text"]) <= 300],
                key=lambda w: w["top"],
            )
            for bi, bw in enumerate(badges):
                y_min = bw["top"] - 14.0
                y_max = badges[bi + 1]["top"] - 14.0 if bi + 1 < len(badges) else 795.0
                bwords = sorted([w for w in words if w is not bw and y_min <= w["top"] < y_max], key=lambda w: (w["top"], w["x0"]))
                markers = [w for w in bwords if w["text"] in ("A", "B", "C", "D") and (75 <= w["x0"] <= 95 or 320 <= w["x0"] <= 338)]
                if len(markers) != 4:
                    raise ValueError(f"{tag} p{pg} Q{bw['text']}: markers={markers}")
                opt_top = min(w["top"] for w in markers) - 6.0
                prompt_words = [w for w in bwords if w["top"] < opt_top]
                opt_words = [w for w in bwords if w["top"] >= opt_top and w not in markers]
                by_lbl = {m["text"]: m for m in markers}
                is_stacked = by_lbl["B"]["x0"] < 200
                opts = {}
                if is_stacked:
                    ordered = sorted(markers, key=lambda m: m["top"])
                    for idx_m, m in enumerate(ordered):
                        ymin = m["top"] - 6.0
                        ymax = ordered[idx_m + 1]["top"] - 6.0 if idx_m + 1 < len(ordered) else 9999.0
                        ws = [w for w in opt_words if ymin <= w["top"] < ymax]
                        opts[m["text"]] = join_row_bucketed(ws)
                else:
                    mid = width / 2.0
                    c_min = by_lbl["C"]["top"] - 6.0
                    d_min = by_lbl["D"]["top"] - 6.0
                    opts["A"] = join_row_bucketed([w for w in opt_words if w["x0"] < mid and w["top"] < c_min])
                    opts["C"] = join_row_bucketed([w for w in opt_words if w["x0"] < mid and w["top"] >= c_min])
                    opts["B"] = join_row_bucketed([w for w in opt_words if w["x0"] >= mid and w["top"] < d_min])
                    opts["D"] = join_row_bucketed([w for w in opt_words if w["x0"] >= mid and w["top"] >= d_min])
                parsed_q[int(bw["text"])] = {
                    "prompt": join_row_bucketed(prompt_words),
                    "options": opts,
                    "page": pg,
                }

        exp_lines = []
        for pg, p in ans_text_pages:
            lines = []
            for c in sorted(p.chars, key=lambda x: (round(x["top"] / 6.5) * 6.5, x["x0"])):
                if c["top"] > 790:
                    continue
                if lines and abs(c["top"] - lines[-1][0]["top"]) <= 6.5:
                    lines[-1].append(c)
                else:
                    lines.append([c])
            for row in lines:
                ln = " ".join(w["text"] for w in chars_to_words(row, split_gap=3.5)).strip()
                if ln and not re.match(r"^Odia\s*·\s*Chapter", ln):
                    exp_lines.append(ln)
        exp_text = "\n".join(exp_lines)
        ans_pairs = {int(k): v for k, v in re.findall(r"\b(\d{1,3})\s*[·.]\s*([ABCD])\b", exp_text)}
        exps = {}
        for m in re.finditer(r"(?ms)^Q(\d{1,3})\.\s*[^\n]*\(([ABCD])\)\s*([^\n]*)\n(.*?)(?=^Q\d{1,3}\.|\Z)", exp_text):
            qn = int(m.group(1))
            exps[qn] = {"ans": m.group(2), "ans_text": m.group(3).strip(), "exp": m.group(4).strip()}

    assert set(parsed_q) == set(range(1, 301))
    assert set(ans_pairs) == set(range(1, 301))
    assert set(exps) == set(range(1, 301))
    assert all(ans_pairs[i] == exps[i]["ans"] for i in range(1, 301))
    return {"questions": parsed_q, "exps": exps}

def normalize_odia_unicode(s: str, tag: str) -> str:
    # Handle decomposed nukta before pre-base reordering
    s = s.replace("\u0b21\u0b47\u0b3c", "\u0b5c\u0b47").replace("\u0b22\u0b47\u0b3c", "\u0b5d\u0b47")
    s = s.replace("\u0b21\u0b3c", "\u0b5c").replace("\u0b22\u0b3c", "\u0b5d")
    s = s.replace("\u0b47\u0b22\u0b3c", "\u0b47\u0b5d").replace("\u0b47\u0b21\u0b3c", "\u0b47\u0b5c")
    s = unicodedata.normalize("NFKC", s)
    s = s.replace("ଆଡେ଼", "ଆଡ଼େ").replace("ଛାଡେ଼", "ଛାଡ଼େ").replace("ବଢେ଼", "ବଢ଼େ")

    c_or_null = r"[\u0b15-\u0b39\u0b5c\u0b5d\u0b5f\x00](?:\u0b4d[\u0b15-\u0b39\u0b5c\u0b5d\u0b5f\x00])*"
    def repl_e(m):
        c = m.group(1)
        trail = m.group(2) or ""
        if trail == "\u0b3e":
            return c + "\u0b4b"
        if trail == "\u0b57":
            return c + "\u0b4c"
        if trail == "\u0b56":
            return c + "\u0b48"
        return c + "\u0b47"
    s = re.sub(rf"\u0b47({c_or_null})([\u0b3e\u0b56\u0b57])?", repl_e, s)
    s = s.replace("\u0b47\u0b57", "\u0b4c").replace("\u0b47\u0b56", "\u0b48")
    # Post-reordering nukta cleanup + precompose nukta after NFKC
    s = s.replace("\u0b21\u0b47\u0b3c", "\u0b5c\u0b47").replace("\u0b22\u0b47\u0b3c", "\u0b5d\u0b47")
    s = s.replace("\u0b21\u0b3c", "\u0b5c").replace("\u0b22\u0b3c", "\u0b5d")
    s = s.replace("ଆଡେ଼", "ଆଡ଼େ").replace("ଛାଡେ଼", "ଛାଡ଼େ").replace("ବଢେ଼", "ବଢ଼େ")
    return re.sub(r"\s+", " ", s).strip()

PHRASE_FIXES_PRE = [
    ("େଭ\x00ରବ", "ଭୈରବ"),
    ("ଭେ\x00ରବ", "ଭୈରବ"),
    ("‘ଅ’ ବା ‘ଅନ’୍ ଉପସଗ \x00େଯାଗ କେଲ ଶବ୍ଦର ଅଥ \x00ସାଧାରଣତଃ କିପରି ହଏ\x00?", "‘ଅ’ ବା ‘ଅନ୍’ ଉପସର୍ଗ ଯୋଗ କଲେ ଶବ୍ଦର ଅର୍ଥ ସାଧାରଣତଃ କିପରି ହୁଏ?"),
    ("‘ସ’ୁ ଉପସଗ\x00ଯୁକ୍ତ ଶବ୍ଦର ବପିରୀତ ଶବ୍ଦେର ସାଧାରଣତଃ େକଉ ଁଉପସଗ \x00ଥାଏ?", "‘ସୁ’ ଉପସର୍ଗଯୁକ୍ତ ଶବ୍ଦର ବିପରୀତ ଶବ୍ଦରେ ସାଧାରଣତଃ କେଉଁ ଉପସର୍ଗ ଥାଏ?"),
    ("‘ନରି୍’ ଉପସଗ \x00େଯାଗେର ‘ଆଶା’ ର ବପିରୀତ ଶବ୍ଦ େକଉଁଟି?", "‘ନିର୍’ ଉପସର୍ଗ ଯୋଗରେ ‘ଆଶା’ ର ବିପରୀତ ଶବ୍ଦ କେଉଁଟି?"),
    ("ଆଦ ି – ଅନତ୍", "ଆଦି – ଅନ୍ତ"),
    ("ସେ ଏକ ଉଚ୍ଚ କୁଳ ର ସ\x00ାନ।", "ସେ ଏକ ଉଚ୍ଚ କୁଳ ର ସନ୍ତାନ।"),
    ("େସ ଏକ ଉଚ୍ଚ କୁଳ ର ସ\x00ାନ।", "ସେ ଏକ ଉଚ୍ଚ କୁଳ ର ସନ୍ତାନ।"),
    ("େସ ଏକ ଉଚ୍ଚ ______ ର ସ\x00ାନ।", "ସେ ଏକ ଉଚ୍ଚ ______ ର ସନ୍ତାନ।"),
    ("ସେ ଏକ ଉଚ୍ଚ ______ ର ସ\x00ାନ।", "ସେ ଏକ ଉଚ୍ଚ ______ ର ସନ୍ତାନ।"),
    ("ଆ\x00ାନ", "ଆହ୍ୱାନ"),
    ("ଆ\x00ାଦନ", "ଆଚ୍ଛାଦନ"),
    ("ଆ\x00ା ", "ଆତ୍ମା "),
    ("ମନେ ରଖ\x00 ୁ ।", "ମନେ ରଖନ୍ତୁ ।"),
    ("\x00ାଡ଼ି", "ଛାଡ଼ି"),
    ("\x00ାଡ଼ି", "ଛାଡ଼ି"),
    ("ଅକ୍ଷର \x00ାନ", "ଅକ୍ଷର ଜ୍ଞାନ"),
]

PHRASE_FIXES_POST = [
    ("ନମିନ୍ମଧୟ୍ରୁକେଉଁଯୋଡ଼ିବପିରୀତାଥ\x00କଶବ୍ଦର", "ନିମ୍ନ ମଧ୍ୟରୁ କେଉଁ ଯୋଡ଼ି ବିପରୀତାର୍ଥକ ଶବ୍ଦର"),
    ("ନମିନ୍ମଧୟ୍ରୁକେଉଁଯୋଡ଼ିବପିରୀତାଥ\x00କଶବ୍ଦର?", "ନିମ୍ନ ମଧ୍ୟରୁ କେଉଁ ଯୋଡ଼ି ବିପରୀତାର୍ଥକ ଶବ୍ଦର?"),
    ("ରବପିରୀତାଥ\x00କଶବ୍ଦକେଉଁଟି", "ର ବିପରୀତାର୍ଥକ ଶବ୍ଦ କେଉଁଟି"),
    ("ସତୟ୍ → ଅସତୟ୍, ଆବଶୟ୍କ → ଅନାବଶୟ୍କ।", "ସତ୍ୟ → ଅସତ୍ୟ, ଆବଶ୍ୟକ → ଅନାବଶ୍ୟକ।"),
    ("ଯେପରି: ସତୟ୍", "ଯେପରି: ସତ୍ୟ"),
    ("କେଉ ଁଉପସଗ", "କେଉଁ ଉପସର୍ଗ"),
    ("କେଉ ଁଯୋଡ଼ି", "କେଉଁ ଯୋଡ଼ି"),
    ("କେଉଁ ଁଯୋଡ଼ି", "କେଉଁ ଯୋଡ଼ି"),
    ("ଯେଉ ଁଶବ୍ଦର", "ଯେଉଁ ଶବ୍ଦର"),
    ("ଯେଉଁ ଁଶବ୍ଦର", "ଯେଉଁ ଶବ୍ଦର"),
    ("”\x00", "”"),
    ("ଉଦୟ – ଅସତ୍", "ଉଦୟ – ଅସ୍ତ"),
    ("‘ଉଦୟ’ ↔ ‘ଅସତ୍’", "‘ଉଦୟ’ ↔ ‘ଅସ୍ତ’"),
    ("ଅକ୍ଷର ସ୍ଥାନ", "ଅକ୍ଷର ଜ୍ଞାନ"),
]

CH7_WORD_MAP = {
    "ଅଥ\x00": "ଅର୍ଥ",
    "ଅଥ\x00ର": "ଅର୍ଥର",
    "ଅଧ\x00କ": "ଅଧିକ",
    "ଅଧମ\x00": "ଅଧର୍ମ",
    "ଅନ\x00": "ଅନୁ",
    "ଅନ\x00କୂଳ": "ଅନୁକୂଳ",
    "ଅନ\x00ଜ": "ଅନୁଜ",
    "ଅନ\x00ଦାର": "ଅନୁଦାର",
    "ଅନ\x00ବ\x00ର": "ଅନୁର୍ବର",
    "ଅନ\x00ରାଗ": "ଅନୁରାଗ",
    "ଅନ\x00ିିତ": "ଅନିଶ୍ଚିତ",
    "ଅନଚିଛ୍ା": "ଅନିଚ୍ଛା",
    "ଅନଚିଛ୍ୁକ": "ଅନିଚ୍ଛୁକ",
    "ଅନତ୍": "ଅନ୍ତ",
    "ଅନତ୍ମ\x00ଖୁୀ": "ଅନ୍ତର୍ମୁଖୀ",
    "ଅନଧ୍କାର": "ଅନ୍ଧକାର",
    "ଅନାବଶୟ୍କ": "ଅନାବଶ୍ୟକ",
    "ଅନୟ୍": "ଅନ୍ୟ",
    "ଅନୟ୍ାୟ": "ଅନ୍ୟାୟ",
    "ଅପର୍କାଶ": "ଅପ୍ରକାଶ",
    "ଅପର୍ିୟ": "ଅପ୍ରିୟ",
    "ଅବଶିୱ୍ାସ": "ଅବିଶ୍ୱାସ",
    "ଅମତୃ": "ଅମୃତ",
    "ଅଳପ୍": "ଅଳ୍ପ",
    "ଅଳସଆୁ": "ଅଳସୁଆ",
    "ଅଶାନତ୍": "ଅଶାନ୍ତ",
    "ଅସତକ\x00": "ଅସତର୍କ",
    "ଅସତୟ୍": "ଅସତ୍ୟ",
    "ଅସନ୍ଦୁର": "ଅସୁନ୍ଦର",
    "ଅସପ୍ଷଟ୍": "ଅସ୍ପଷ୍ଟ",
    "ଅସବୁଧିା": "ଅସୁବିଧା",
    "ଅସଭୟ୍": "ଅସଭ୍ୟ",
    "ଅସମପ୍ଣୂ\x00ଣ୍": "ଅସମ୍ପୂର୍ଣ୍ଣ",
    "ଅସମଭ୍ବ": "ଅସମ୍ଭବ",
    "ଅସମମ୍ତ": "ଅସମ୍ମତ",
    "ଅସରୁ": "ଅସୁର",
    "ଅସସ୍ଥୁ": "ଅସୁସ୍ଥ",
    "ଅସୱ୍ସ୍ଥ": "ଅସ୍ୱସ୍ଥ",
    "ଅସୱ୍ୀକାର": "ଅସ୍ୱୀକାର",
    "ଆକଷ\x00ଣ": "ଆକର୍ଷଣ",
    "ଆଦ\x00ର୍": "ଆର୍ଦ୍ର",
    "ଆଧୁନକି": "ଆଧୁନିକ",
    "ଆବଶୟ୍କ": "ଆବଶ୍ୟକ",
    "ଆଭୟ୍ନତ୍ରୀଣ": "ଆଭ୍ୟନ୍ତରୀଣ",
    "ଆରମଭ୍": "ଆରମ୍ଭ",
    "ଆଳସୟ୍": "ଆଳସ୍ୟ",
    "ଆଶୀବ\x00ାଦ": "ଆଶୀର୍ବାଦ",
    "ଆସତ୍ିକ": "ଆସ୍ତିକ",
    "ଇଚଛ୍ା": "ଇଚ୍ଛା",
    "ଇଚଛ୍ୁକ": "ଇଚ୍ଛୁକ",
    "ଉ\x00ାନ": "ଉତ୍ଥାନ",
    "ଉଜ\x00ୱ୍ଳ": "ଉଜ୍ଜ୍ୱଳ",
    "ଉତତ୍ମ": "ଉତ୍ତମ",
    "ଉତତ୍ର": "ଉତ୍ତର",
    "ଉତସ୍ାହ": "ଉତ୍ସାହ",
    "ଉଦଧ୍ତ": "ଉଦ୍ଧତ",
    "ଉଦଭ୍ବ": "ଉଦ୍ଭବ",
    "ଉଦୟ୍ମ": "ଉଦ୍ୟମ",
    "ଉଦୟ୍ମୀ": "ଉଦ୍ୟମୀ",
    "ଉନନ୍ତି": "ଉନ୍ନତି",
    "ଉପସଗ\x00ଯୁକ୍ତ": "ଉପସର୍ଗଯୁକ୍ତ",
    "ଉବ\x00ର": "ଉର୍ବର",
    "ଉଷଣ୍": "ଉଷ୍ଣ",
    "କକ\x00ଶ": "କର୍କଶ",
    "କଠନି": "କଠିନ",
    "କମ": "କମ୍",
    "କଷଟ୍କର": "କଷ୍ଟକର",
    "କହନତ୍ି": "କହନ୍ତି",
    "କୁତସ୍ିତ": "କୁତ୍ସିତ",
    "କୃଷଣ୍": "କୃଷ୍ଣ",
    "କେଉ": "କେଉଁ",
    "ଗୁପତ୍": "ଗୁପ୍ତ",
    "ଛାତର୍": "ଛାତ୍ର",
    "ଜନମ୍": "ଜନ୍ମ",
    "ଜୀବତି": "ଜୀବିତ",
    "ତତପ୍ରତା": "ତତ୍ପରତା",
    "ତୀବର୍": "ତୀବ୍ର",
    "ତୟ୍ାଗ": "ତ୍ୟାଗ",
    "ଥଣଡ୍ା": "ଥଣ୍ଡା",
    "ଦନି": "ଦିନ",
    "ଦବିା": "ଦିବା",
    "ଦରିଦର୍": "ଦରିଦ୍ର",
    "ଦୀଘ\x00": "ଦୀର୍ଘ",
    "ଦୁଗ\x00ନଧ୍": "ଦୁର୍ଗନ୍ଧ",
    "ଦୁଗ\x00ମ": "ଦୁର୍ଗମ",
    "ଦୁଜ\x00ନ": "ଦୁର୍ଜନ",
    "ଦୁଦ\x00ନି": "ଦୁର୍ଦିନ",
    "ଦୁନ\x00ାମ": "ଦୁର୍ନାମ",
    "ଦୁବ\x00ଳ": "ଦୁର୍ବଳ",
    "ଦୁଭ\x00ାଗ୍ୟ": "ଦୁର୍ଭାଗ୍ୟ",
    "ଦୁମ\x00ତି": "ଦୁର୍ମତି",
    "ଦୁଲ\x00ଭ": "ଦୁର୍ଲଭ",
    "ଦେ୍ୱଷ": "ଦ୍ୱେଷ",
    "ଦୟାଳ\x00": "ଦୟାଳୁ",
    "ଧମ\x00": "ଧର୍ମ",
    "ଧୱ୍ଂସ": "ଧ୍ୱଂସ",
    "ନ\x00ହେଁ": "ନୁହେଁ",
    "ନ\x00ି\x00ୟ": "ନିର୍ଦ୍ଦୟ",
    "ନ\x00ି\x00ୟତା": "ନିର୍ଦ୍ଦୟତା",
    "ନ\x00ିିତ": "ନିଶ୍ଚିତ",
    "ନଃିସୱ୍ାଥ\x00": "ନିଃସ୍ୱାର୍ଥ",
    "ନକ\x00": "ନର୍କ",
    "ନକିଟ": "ନିକଟ",
    "ନକିୃଷଟ୍": "ନିକୃଷ୍ଟ",
    "ନଗି\x00ମ": "ନିର୍ଗମ",
    "ନଗିୁ\x00ଣ": "ନିର୍ଗୁଣ",
    "ନଜି\x00ୀବ": "ନିର୍ଜୀବ",
    "ନଞଥ\x00କ": "ନଞର୍ଥକ",
    "ନନ୍ଦିା": "ନିନ୍ଦା",
    "ନବି\x00ଳ": "ନିର୍ବଳ",
    "ନମର୍": "ନମ୍ର",
    "ନମର୍ତା": "ନମ୍ରତା",
    "ନମି\x00ାଣ": "ନିର୍ମାଣ",
    "ନମିନ୍": "ନିମ୍ନ",
    "ନରାିକାର": "ନିରାକାର",
    "ନରାିଶା": "ନିରାଶା",
    "ନରିକ୍ଷର": "ନିରକ୍ଷର",
    "ନରିପରାଧ": "ନିରପରାଧ",
    "ନରିୁତସ୍ାହ": "ନିରୁତ୍ସାହ",
    "ନରି୍": "ନିର୍",
    "ନଲି\x00ଜଜ୍": "ନିର୍ଲଜ୍ଜ",
    "ନଶୱ୍ର": "ନଶ୍ୱର",
    "ନଷିକ୍ାମ": "ନିଷ୍କାମ",
    "ନଷିଠ୍ୁର": "ନିଷ୍ଠୁର",
    "ନଷିଠ୍ୁରତା": "ନିଷ୍ଠୁରତା",
    "ନଷିର୍\x00ଭ": "ନିଷ୍ପ୍ରଭ",
    "ନାସତ୍ିକ": "ନାସ୍ତିକ",
    "ନେି\x00\x00ାଷ": "ନିର୍ଦ୍ଦୋଷ",
    "ନେିବ\x00ାଧ": "ନିର୍ବୋଧ",
    "ନୟ୍ାୟ": "ନ୍ୟାୟ",
    "ପ\x00ାତ": "ପଶ୍ଚାତ",
    "ପ\x00ିମ": "ପଶ୍ଚିମ",
    "ପବୂ\x00": "ପୂର୍ବ",
    "ପରା୍ଚୀନ": "ପ୍ରାଚୀନ",
    "ପରିଶର୍ମ": "ପରିଶ୍ରମ",
    "ପରିଶର୍ମୀ": "ପରିଶ୍ରମୀ",
    "ପର୍": "ପ୍ର",
    "ପର୍କାଶ": "ପ୍ରକାଶ",
    "ପର୍କାଶୟ୍": "ପ୍ରକାଶ୍ୟ",
    "ପର୍ଚୁର": "ପ୍ରଚୁର",
    "ପର୍ତିକୂଳ": "ପ୍ରତିକୂଳ",
    "ପର୍ତିଶବ୍ଦ": "ପ୍ରତିଶବ୍ଦ",
    "ପର୍ତୟ୍କ୍ଷ": "ପ୍ରତ୍ୟକ୍ଷ",
    "ପର୍ଦାନ": "ପ୍ରଦାନ",
    "ପର୍ବେଶ": "ପ୍ରବେଶ",
    "ପର୍ଳୟ": "ପ୍ରଳୟ",
    "ପର୍ଶଂସା": "ପ୍ରଶଂସା",
    "ପର୍ଶସତ୍": "ପ୍ରଶସ୍ତ",
    "ପର୍ସ୍ଥାନ": "ପ୍ରସ୍ଥାନ",
    "ପର୍ିୟ": "ପ୍ରିୟ",
    "ପୁଣୟ୍": "ପୁଣ୍ୟ",
    "ପେ୍ରମ": "ପ୍ରେମ",
    "ବକିଷ\x00ଣ": "ବିକର୍ଷଣ",
    "ବକି୍ରୟ": "ବିକ୍ରୟ",
    "ବଚିେ୍ଛଦ": "ବିଚ୍ଛେଦ",
    "ବଜ\x00ନ": "ବର୍ଜନ",
    "ବଜିୟ": "ବିଜୟ",
    "ବଦଧ୍": "ବଦ୍ଧ",
    "ବଦିୱ୍ାନ": "ବିଦ୍ୱାନ",
    "ବଧିବା": "ବିଧବା",
    "ବନଧ୍ନ": "ବନ୍ଧନ",
    "ବନଧ୍ୁର": "ବନ୍ଧୁର",
    "ବନାିଶ": "ବିନାଶ",
    "ବନିୀତ": "ବିନୀତ",
    "ବନିୟ": "ବିନୟ",
    "ବପିରୀତ": "ବିପରୀତ",
    "ବପିରୀତାଥ\x00କ": "ବିପରୀତାର୍ଥକ",
    "ବଫିଳ": "ବିଫଳ",
    "ବରାିଗ": "ବିରାଗ",
    "ବରିକ୍ତ": "ବିରକ୍ତ",
    "ବରିହ": "ବିରହ",
    "ବଶିୱ୍ାସ": "ବିଶ୍ୱାସ",
    "ବଷି": "ବିଷ",
    "ବଷିମ": "ବିଷମ",
    "ବଷିାଦ": "ବିଷାଦ",
    "ବସିତ୍ୃତ": "ବିସ୍ତୃତ",
    "ବସିମ୍ରଣ": "ବିସ୍ମରଣ",
    "ବହତ\x00": "ବହୁତ",
    "ବହମି\x00ଖୁୀ": "ବହିର୍ମୁଖୀ",
    "ବୁଝାନତ୍ି": "ବୁଝାନ୍ତି",
    "ବୁଦଧ୍\x00ମାନ": "ବୁଦ୍ଧିମାନ",
    "ବୃଦଧ୍": "ବୃଦ୍ଧ",
    "ବେିଦଶ": "ବିଦେଶ",
    "ବେିଦଶୀ": "ବିଦେଶୀ",
    "ବେିଭଦ": "ବିଭେଦ",
    "ବେିଯାଗ": "ବିଯୋଗ",
    "ବେିଶଷ": "ବିଶେଷ",
    "ବୟ୍ଷଟ୍ି": "ବ୍ୟଷ୍ଟି",
    "ବୟ୍ୟ": "ବ୍ୟୟ",
    "ଭାସକ୍ର": "ଭାସ୍କର",
    "ଭିନନ୍": "ଭିନ୍ନ",
    "ମକୁ୍ତ": "ମୁକ୍ତ",
    "ମକୁ୍ତି": "ମୁକ୍ତି",
    "ମଖୂ\x00": "ମୂର୍ଖ",
    "ମତୃ": "ମୃତ",
    "ମତୃୁୟ୍": "ମୃତ୍ୟୁ",
    "ମଦୃୁ": "ମୃଦୁ",
    "ମଧୟ୍ରୁ": "ମଧ୍ୟରୁ",
    "ମସଣୃ": "ମସୃଣ",
    "ମିତର୍": "ମିତ୍ର",
    "ମିଥୟ୍ା": "ମିଥ୍ୟା",
    "ଯୁଦଧ୍": "ଯୁଦ୍ଧ",
    "ଯେଉ": "ଯେଉଁ",
    "ରାତର୍ି": "ରାତ୍ରି",
    "ଲଜଜ୍ାଶୀଳ": "ଲଜ୍ଜାଶୀଳ",
    "ଲମବ୍ା": "ଲମ୍ବା",
    "ଶତର୍ୁ": "ଶତ୍ରୁ",
    "ଶାନତ୍": "ଶାନ୍ତ",
    "ଶାନତ୍ି": "ଶାନ୍ତି",
    "ଶାଶୱ୍ତ": "ଶାଶ୍ୱତ",
    "ଶିଷୟ୍": "ଶିଷ୍ୟ",
    "ଶୁଷକ୍": "ଶୁଷ୍କ",
    "ଶେ୍ରଷଠ୍": "ଶ୍ରେଷ୍ଠ",
    "ସଂକୀଣ\x00ଣ୍": "ସଂକୀର୍ଣ୍ଣ",
    "ସଆୁଶା": "ସୁଆଶା",
    "ସକ୍ଷୂମ୍": "ସୂକ୍ଷ୍ମ",
    "ସଖୁ": "ସୁଖ",
    "ସଖୁୀ": "ସୁଖୀ",
    "ସଗୁନଧ୍": "ସୁଗନ୍ଧ",
    "ସଗୁମ": "ସୁଗମ",
    "ସଜଜ୍ନ": "ସଜ୍ଜନ",
    "ସତ": "ସତ୍",
    "ଅସତ": "ଅସତ୍",
    "ସତକ\x00": "ସତର୍କ",
    "ସତ୍ୁତି": "ସ୍ତୁତି",
    "ସତୟ୍": "ସତ୍ୟ",
    "ସଦୁନି": "ସୁଦିନ",
    "ସନଧ୍ୟ୍ା": "ସନ୍ଧ୍ୟା",
    "ସନାୁମ": "ସୁନାମ",
    "ସନ୍ଦୁର": "ସୁନ୍ଦର",
    "ସପ୍ଷଟ୍": "ସ୍ପଷ୍ଟ",
    "ସବୁଧିା": "ସୁବିଧା",
    "ସଭୟ୍": "ସଭ୍ୟ",
    "ସମପ୍ଣୂ\x00ଣ୍": "ସମ୍ପୂର୍ଣ୍ଣ",
    "ସମଭ୍ବ": "ସମ୍ଭବ",
    "ସମମ୍ତ": "ସମ୍ମତ",
    "ସମମ୍ାନ": "ସମ୍ମାନ",
    "ସମଷଟ୍ି": "ସମଷ୍ଟି",
    "ସମାଥ\x00କ": "ସମାର୍ଥକ",
    "ସମାପତ୍ି": "ସମାପ୍ତି",
    "ସମୁତି": "ସୁମତି",
    "ସମୁଧୁର": "ସୁମଧୁର",
    "ସମ୍ରଣ": "ସ୍ମରଣ",
    "ସଯୂ\x00ୟ୍": "ସୂର୍ଯ୍ୟ",
    "ସଲୁଭ": "ସୁଲଭ",
    "ସଷୃଟ୍ି": "ସୃଷ୍ଟି",
    "ସେ୍ନହ": "ସ୍ନେହ",
    "ସୌଭାଗ୍ୟ": "ସୌଭାଗ୍ୟ",
    "ସୱ୍ଗ": "ସ୍ୱର୍ଗ",
    "ସୱ୍ଗ\x00": "ସ୍ୱର୍ଗ",
    "ସୱ୍ଦେଶ": "ସ୍ୱଦେଶ",
    "ସୱ୍ଦେଶୀ": "ସ୍ୱଦେଶୀ",
    "ସୱ୍ସ୍ଥ": "ସ୍ୱସ୍ଥ",
    "ସୱ୍ାଥ\x00ପର": "ସ୍ୱାର୍ଥପର",
    "ସୱ୍ାଧୀନ": "ସ୍ୱାଧୀନ",
    "ସୱ୍ୀକାର": "ସ୍ୱୀକାର",
    "ହଏ\x00": "ହୁଏ",
    "ହଷ": "ହର୍ଷ",
    "ହଷ\x00": "ହର୍ଷ",
    "ହାଲ\x00କା": "ହାଲୁକା",
    "ହ୍ରସୱ୍": "ହ୍ରସ୍ୱ",
    "‘ଅନ’୍": "‘ଅନ୍’",
    "‘ସ’ୁ": "‘ସୁ’",
    "‘ନରି୍’": "‘ନିର୍’",
}

CH8_WORD_MAP = {
    "\x00ା\x00ି": "କ୍ରାନ୍ତି",
    "\x00ାକ୍ତର": "ଡାକ୍ତର",
    "\x00ାଙ୍କୁଣୀ": "ଢାଙ୍କୁଣୀ",
    "\x00ାଡ଼ି": "ଛାଡ଼ି",
    "\x00ାତ୍ର": "ଛାତ୍ର",
    "\x00ାନ": "ସ୍ଥାନ",
    "\x00ି\x00ା": "ଛିଣ୍ଡା",
    "\x00ୁଞ୍ଚି": "ଛୁଞ୍ଚି",
    "\x00େନ୍": "ଟ୍ରେନ୍",
    "\x00େହ": "ସ୍ନେହ",
    "\x00ୋତ": "ସ୍ରୋତ",
    "ଅ\x00ି": "ଅଛି",
    "ଅତିଥ\x00ଙ୍କୁ": "ଅତିଥିଙ୍କୁ",
    "ଅଥ\x00": "ଅର୍ଥ",
    "ଅଥ\x00ରେ": "ଅର୍ଥରେ",
    "ଅନ\x00": "ଅନ୍ୟ",
    "ଅନୁପ\x00ିତିର": "ଅନୁପସ୍ଥିତିର",
    "ଅୁତଳନୀୟ": "ଅତୁଳନୀୟ",
    "ଆ\x00େ": "ଆଡ଼େ",
    "ଆକାଶୁର": "ଆକାଶରୁ",
    "ଆସ\x00ା": "ଆସନ୍ତା",
    "ଉ\x00ାନୀଚା": "ଉଚ୍ଚାନୀଚା",
    "ଉ\x00ାରଣ": "ଉଚ୍ଚାରଣ",
    "କ\x00ଳ": "କୂଳ",
    "କନ\x00ା": "କନ୍ୟା",
    "କରାଯାଉଥ\x00ବା": "କରାଯାଉଥିବା",
    "କା\x00ି": "କାନ୍ତି",
    "କାଯ\x00\x00": "କାର୍ଯ୍ୟ",
    "କୁରଥ\x00ଲେ": "କରୁଥିଲେ",
    "କେଉ\x00": "କେଉଁ",
    "କ୍ରା\x00ି": "କ୍ରାନ୍ତି",
    "ଖାଦ\x00": "ଖାଦ୍ୟ",
    "ଖୋଜିଲ\x00": "ଖୋଜିଲି",
    "ଗ\x00ାର": "ଗାଁର",
    "ଗୁୁରଙ୍କ": "ଗୁରୁଙ୍କ",
    "ଜ\x00ି\x00ଲା": "ଜନ୍ମିଲା",
    "ତପସ\x00ା": "ତପସ୍ୟା",
    "ତାଲ\x00କା": "ତାଲିକା",
    "ଥ\x00ବା": "ଥିବା",
    "ଥ\x00ଲା": "ଥିଲା",
    "ଥ\x00ଲେ": "ଥିଲେ",
    "ଦୀଘ\x00କାଳ": "ଦୀର୍ଘକାଳ",
    "ଦୁ\x00ହଙ୍କ": "ଦୁହିଁଙ୍କ",
    "ଦେଖ\x00": "ଦେଖି",
    "ଧ\x00ମଧାମରେ": "ଧୂମଧାମରେ",
    "ଧମ\x00": "ଧର୍ମ",
    "ନା\x00ହ": "ନାହିଁ",
    "ନି\x00\x00": "ନିମ୍ନ",
    "ପ\x00ଜା": "ପୂଜା",
    "ପ\x00ବ\x00ୁର": "ପୂର୍ବରୁ",
    "ପ\x00ରଣ": "ପୂରଣ",
    "ପ\x00ିବା": "ପଡ଼ିବା",
    "ପାଇ\x00": "ପାଇଁ",
    "ପିନ୍ଧି\x00ି": "ପିନ୍ଧିଛି",
    "ପୁଣ\x00": "ପୁଣ୍ୟ",
    "ପ୍ରତେ\x00କ": "ପ୍ରତ୍ୟେକ",
    "ବ\x00\x00": "ବର୍ଣ୍ଣ",
    "ବ\x00କ୍ତ\x00": "ବ୍ୟକ୍ତି",
    "ବ\x00ବହୃତ": "ବ୍ୟବହୃତ",
    "ବ\x00ାକରଣରେ": "ବ୍ୟାକରଣରେ",
    "ବ\x00ୁ": "ବନ୍ଧୁ",
    "ବ\x00ୁର": "ବନ୍ଧୁର",
    "ବନ\x00ାରେ": "ବନ୍ୟାରେ",
    "ବହୁ\x00ି": "ବହୁଛି",
    "ବା\x00ିନେବା": "ବାଛିନେବା",
    "ବାକ\x00": "ବାକ୍ୟ",
    "ବାକ\x00ର": "ବାକ୍ୟର",
    "ବାକ\x00ରେ": "ବାକ୍ୟରେ",
    "ବୁଲ\x00ବାକୁ": "ବୁଲିବାକୁ",
    "ବୋଲ\x00": "ବୋଲି",
    "ଭ\x00ନ୍ନ": "ଭିନ୍ନ",
    "ଭ\x00ନ୍ନାଥ\x00କ": "ଭିନ୍ନାର୍ଥକ",
    "ଭଳ\x00": "ଭଳି",
    "ମଧ୍ୟୁର": "ମଧ୍ୟରୁ",
    "ମନ୍ଦିରୁର": "ମନ୍ଦିରରୁ",
    "ମିଳ\x00ଲା": "ମିଳିଲା",
    "ଯୋଗ\x00": "ଯୋଗ୍ୟ",
    "ଯୋଗାଭ\x00ାସ": "ଯୋଗାଭ୍ୟାସ",
    "ର\x00\x00": "ରଜ୍ଜୁ",
    "ରହ\x00ି": "ରହନ୍ତି",
    "ରାଜ\x00": "ରାଜ୍ୟ",
    "ଶ\x00ନ\x00\x00ାନ": "ଶୂନ୍ୟସ୍ଥାନ",
    "ସ\x00ଚୀ": "ସୂଚୀ",
    "ସ\x00ତ": "ସୂତ",
    "ସ\x00ଯ\x00\x00": "ସୂର୍ଯ୍ୟ",
    "ସ\x00ଯ\x00\x00ର": "ସୂର୍ଯ୍ୟର",
    "ସ\x00ାନ": "ସନ୍ତାନ",
    "ସ\x00ାହରେ": "ସପ୍ତାହରେ",
    "ସବ\x00ଦା": "ସର୍ବଦା",
    "ସମ\x00େ": "ସମସ୍ତେ",
    "ସାରଥ\x00": "ସାରଥି",
    "ସାହାଯ\x00": "ସାହାଯ୍ୟ",
    "ସ୍ୱଗ\x00ର": "ସ୍ୱର୍ଗର",
    "ସ୍ୱା\x00\x00": "ସ୍ୱାସ୍ଥ୍ୟ",
    "ହେୁତ": "ହେତୁ",
    "ୁଭଲ": "ଭୁଲ",
    "ୁର": "ରୁ",
}

CH9_WORD_MAP = {
    "\x00ାକ": "ଡାକ",
    "\x00ାକରେ": "ଡାକରେ",
    "\x00ାକିଲେ": "ଡାକିଲେ",
    "\x00ାକ୍ତର": "ଡାକ୍ତର",
    "\x00ାଙ୍କ": "ତାଙ୍କ",
    "\x00ାନ": "ସ୍ଥାନ",
    "\x00ାଳ": "ଡାଳ",
    "\x00େଣା": "ଡେଣା",
    "\x00ୋର": "ଡୋର",
    "ଅ\x00ିର": "ଅଗ୍ନିର",
    "ଅଥ\x00": "ଅର୍ଥ",
    "ଅଥ\x00ରେ": "ଅର୍ଥରେ",
    "ଅନ\x00": "ଅନ୍ୟ",
    "ଅନ\x00ମାନଙ୍କର": "ଅନ୍ୟମାନଙ୍କର",
    "ଅନେକାଥ\x00ବୋଧକ": "ଅନେକାର୍ଥବୋଧକ",
    "ଅଭ\x00ମାନ": "ଅଭିମାନ",
    "ଅଳ\x00": "ଅଳି",
    "ଆ\x00ା": "ଆତ୍ମା",
    "ଆ\x00ାନ": "ଆହ୍ୱାନ",
    "ଆିସଲା": "ଆସିଲା",
    "ଇ\x00ା": "ଇଚ୍ଛା",
    "ଉ\x00ାହ": "ଉତ୍ସାହ",
    "ଉ\x00ିଲା": "ଉଡ଼ିଲା",
    "ଏକାଧ\x00କ": "ଏକାଧିକ",
    "କତ୍ତ\x00ବ\x00": "କର୍ତ୍ତବ୍ୟ",
    "କନ\x00ା": "କନ୍ୟା",
    "କାଯ\x00\x00": "କାର୍ଯ୍ୟ",
    "କେଉ\x00": "କେଉଁ",
    "କେଉ\x00ଟି": "କେଉଁଟି",
    "ଖାଦ\x00": "ଖାଦ୍ୟ",
    "ଖେଳାଳ\x00ଙ୍କ": "ଖେଳାଳିଙ୍କ",
    "ଗ\x00ାରେ": "ଗାଁରେ",
    "ଗଜ\x00ନ": "ଗର୍ଜନ",
    "ଗୁ\x00ାୁର": "ଗୁମ୍ଫାରୁ",
    "ଘୋ\x00ା": "ଘୋଡ଼ା",
    "ଛା\x00େ": "ଛାଡ଼େ",
    "ଜାଳ\x00ବା": "ଜାଳିବା",
    "ଝ\x00ିପ\x00ିଲା": "ଝଡ଼ିପଡ଼ିଲା",
    "ଝଗ\x00ା": "ଝଗଡ଼ା",
    "ଝଗ\x00ାର": "ଝଗଡ଼ାର",
    "ଥ\x00ଲା": "ଥିଲା",
    "ଥ\x00ଲେ": "ଥିଲେ",
    "ଥଳ\x00ର": "ଥଳିର",
    "ଦଉ\x00ି": "ଦଉଡ଼ି",
    "ଦାୟ\x00ତ୍ୱ": "ଦାୟିତ୍ୱ",
    "ଦୀପାବଳ\x00ରେ": "ଦୀପାବଳିରେ",
    "ଧନୁୁର": "ଧନୁରୁ",
    "ଧମ\x00": "ଧର୍ମ",
    "ଧା\x00ମକ": "ଧାର୍ମିକ",
    "ନା\x00ହ": "ନାହିଁ",
    "ନାହ\x00": "ନାହିଁ",
    "ନି\x00\x00": "ନିମ୍ନ",
    "ନିଷ୍କଷ\x00": "ନିଷ୍କର୍ଷ",
    "ପ\x00\x00ର": "ପଦ୍ମର",
    "ପ\x00ିଲା": "ପଡ଼ିଲା",
    "ପବ\x00ତ": "ପର୍ବତ",
    "ପା\x00\x00": "ପାର୍ଶ୍ୱ",
    "ପାଇ\x00": "ପାଇଁ",
    "ପାଖୁ\x00ା": "ପାଖୁଡ଼ା",
    "ପାଳ\x00ବା": "ପାଳିବା",
    "ପ୍ରତେ\x00କ": "ପ୍ରତ୍ୟେକ",
    "ଫମୁ\x00ଲା": "ଫର୍ମୁଲା",
    "ଫଳୁଥ\x00ବା": "ଫଳୁଥିବା",
    "ବ\x00\x00": "ବର୍ଣ୍ଣ",
    "ବ\x00ବହୃତ": "ବ୍ୟବହୃତ",
    "ବ\x00ାଇଲେ": "ବଞ୍ଚାଇଲେ",
    "ବ\x00ାଙ୍କର": "ବ୍ୟାଙ୍କର",
    "ବ\x00ିଲା": "ବଢ଼ିଲା",
    "ବ\x00େ": "ବଢ଼େ",
    "ବନ୍ଧୁଠାୁର": "ବନ୍ଧୁଠାରୁ",
    "ବଷ\x00ରେ": "ବର୍ଷରେ",
    "ବାକ\x00": "ବାକ୍ୟ",
    "ବାକ\x00ର": "ବାକ୍ୟର",
    "ବାକ\x00ରେ": "ବାକ୍ୟରେ",
    "ବି\x00\x00": "ବିଷ୍ଣୁ",
    "ବି\x00ାସ": "ବିଶ୍ୱାସ",
    "ବିଦ\x00ା": "ବିଦ୍ୟା",
    "ଭ\x00ଷିତ": "ଭୂଷିତ",
    "ଭାଗ\x00": "ଭାଗ୍ୟ",
    "ମ\x00ଳ": "ମୂଳ",
    "ମ\x00ଳକଥା": "ମୂଳକଥା",
    "ମଧ୍ୟୁର": "ମଧ୍ୟରୁ",
    "ମନ୍ତବ\x00": "ମନ୍ତବ୍ୟ",
    "ମିଳୁନା\x00ହ": "ମିଳୁନାହିଁ",
    "ମୃୁତ\x00": "ମୃତ୍ୟୁ",
    "ଯେଉ\x00": "ଯେଉଁ",
    "ଯୋ\x00ି": "ଯୋଡ଼ି",
    "ଯୋଗାଭ\x00ାସ": "ଯୋଗାଭ୍ୟାସ",
    "ରଖ\x00ଲେ": "ରଖିଲେ",
    "ଲ\x00ପି": "ଲିପି",
    "ଲେଖ\x00ବା": "ଲେଖିବା",
    "ଲେଖ\x00ଲା": "ଲେଖିଲା",
    "ସ\x00ତା": "ସୂତା",
    "ସ\x00ତ୍ର": "ସୂତ୍ର",
    "ସ\x00ଯ\x00\x00": "ସୂର୍ଯ୍ୟ",
    "ସ\x00ଯ\x00\x00ର": "ସୂର୍ଯ୍ୟର",
    "ସ\x00ାନ": "ସମ୍ମାନ",
    "ସ\x00ାହର": "ସପ୍ତାହର",
    "ସଂଖ\x00ାର": "ସଂଖ୍ୟାର",
    "ସଂଖ\x00ାରେ": "ସଂଖ୍ୟାରେ",
    "ସତ\x00": "ସତ୍ୟ",
    "ସମ\x00ହ": "ସମୂହ",
    "ିସଂହ": "ସିଂହ",
    "ୁଝଲୁଛି": "ଝୁଲୁଛି",
    "ୁତମ": "ତୁମ",
}

def clean_text(raw: str, tag: str) -> str:
    s = raw
    for a, b in PHRASE_FIXES_PRE:
        s = s.replace(a, b)
    s = re.sub(r"([”’])([\u0b3e-\u0b4d]+)", r"\2\1", s)
    s = normalize_odia_unicode(s, tag)
    for a, b in PHRASE_FIXES_POST:
        a_norm = a.replace("\u0b21\u0b3c", "\u0b5c").replace("\u0b22\u0b3c", "\u0b5d")
        b_norm = b.replace("\u0b21\u0b3c", "\u0b5c").replace("\u0b22\u0b3c", "\u0b5d")
        s = s.replace(a_norm, b_norm).replace(a, b_norm)
    s = re.sub(r"“\s+([^”]+?)\s+”", r"“\1”", s)
    s = re.sub(r"\s+\?", "?", s)
    wmap = {"ch7": CH7_WORD_MAP, "ch8": CH8_WORD_MAP, "ch9": CH9_WORD_MAP}[tag]
    parts = re.split(r"([\s“”‘’().,:;?!—–/\-]+)", s)
    out = []
    for p in parts:
        if not p or re.fullmatch(r"[\s“”‘’().,:;?!—–/\-]+", p):
            out.append(p)
            continue
        has_danda = p.endswith("।")
        core = p[:-1] if has_danda else p
        fixed = wmap.get(core, wmap.get(p, core))
        if has_danda and not fixed.endswith("।"):
            fixed += "।"
        out.append(fixed)
    res = "".join(out)
    res = res.replace("\u0b21\u0b47\u0b3c", "\u0b5c\u0b47").replace("\u0b22\u0b47\u0b3c", "\u0b5d\u0b47")
    res = res.replace("\u0b21\u0b3c", "\u0b5c").replace("\u0b22\u0b3c", "\u0b5d")
    res = re.sub(r"\s+", " ", res).strip()
    return res

def main() -> None:
    out_path = ROOT / "private-data" / "imports" / "odia-ousssc" / "questions.json"
    existing = json.loads(out_path.read_text(encoding="utf-8"))
    kept_chapters = [c for c in existing.get("chapters", []) if c["chapterNo"] <= 6]
    kept_questions = [q for q in existing.get("questions", []) if q["chapterNo"] <= 6]

    for tag, ch_no, ch_title, pdf_name in PDF_CONFIGS:
        ppath = ROOT / "private-data" / "pdfs" / "odia" / pdf_name
        raw_data = parse_clean_cards(tag, str(ppath))
        leftover_null, bad_vowel, bad_ans_match, dups = [], [], [], []
        seen = {}
        new_qs = []

        for qno_int in sorted(raw_data["questions"].keys()):
            q = raw_data["questions"][qno_int]
            e = raw_data["exps"][qno_int]
            prompt = clean_text(q["prompt"], tag)
            opts = {lbl: clean_text(q["options"][lbl], tag) for lbl in "ABCD"}
            ans_text = clean_text(e["ans_text"], tag)
            exp_text = clean_text(e["exp"], tag)
            if tag == "ch7" and qno_int == 153 and opts["A"] == "ଅସତ୍":
                opts["A"] = "ଅସ୍ତ"
                if ans_text == "ଅସତ୍":
                    ans_text = "ଅସ୍ତ"
            if opts[e["ans"]] != ans_text:
                bad_ans_match.append((qno_int, e["ans"], opts[e["ans"]], ans_text))
            if len(set(opts.values())) != 4:
                dups.append((qno_int, "repeated option", opts))
            fp = (prompt, tuple(sorted(opts.values())))
            if fp in seen:
                dups.append((qno_int, f"dup of Q{seen[fp]}", prompt))
            else:
                seen[fp] = qno_int
            for txt in [prompt, *opts.values(), ans_text, exp_text]:
                if "\x00" in txt:
                    leftover_null.append((qno_int, txt))
                for tok in re.split(r"[\s“”‘’().,:;?!—–/\-।]+", txt):
                    if tok and (
                        re.match(r"^[\u0b3e-\u0b4d]", tok)
                        or re.search(r"[\u0b3e-\u0b4c]\u0b47", tok)
                        or re.search(r"[\u0b3e-\u0b4c][\u0b3e-\u0b4c]", tok)
                        or "\u0b3c" in tok
                    ):
                        bad_vowel.append((qno_int, tok))
            assert exp_text, f"Empty explanation in {tag} Q{qno_int}"
            new_qs.append({
                "id": f"odia-ch{ch_no:02d}-q{qno_int:03d}",
                "chapterNo": ch_no,
                "position": qno_int,
                "prompt": prompt,
                "answer": e["ans"],
                "explanation": exp_text,
                "options": [{"label": lbl, "text": opts[lbl]} for lbl in "ABCD"],
            })

        print(f"=== {tag} === nulls={len(leftover_null)}, bad_vowel={len(bad_vowel)}, bad_ans={len(bad_ans_match)}, dups={len(dups)}")
        assert len(new_qs) == 300 and not (leftover_null or bad_vowel or bad_ans_match or dups)
        kept_chapters.append({"chapterNo": ch_no, "chapter": ch_title, "total": len(new_qs), "sourceFile": pdf_name})
        kept_questions.extend(new_qs)

    kept_chapters.sort(key=lambda c: c["chapterNo"])
    kept_questions.sort(key=lambda q: (q["chapterNo"], q["position"]))
    existing["chapters"] = kept_chapters
    existing["questions"] = kept_questions
    out_path.write_text(json.dumps(existing, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"WRITTEN {out_path}: {len(kept_chapters)} chapters, {len(kept_questions)} questions")


if __name__ == "__main__":
    main()
