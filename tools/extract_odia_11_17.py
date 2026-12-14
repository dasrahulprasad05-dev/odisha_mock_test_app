"""Extract, normalize, pronunciation/spelling-validate, and merge Odia Chapters 11-15 & 17-22 PDFs."""

import argparse
import json
import logging
import re
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".deps"))

logging.getLogger("pdfminer").setLevel(logging.ERROR)

import pdfplumber
import pypdf
import pypdfium2 as pdfium

OUT_PATH = ROOT / "private-data" / "imports" / "odia-ousssc" / "questions.json"
PDF_DIR = ROOT / "private-data" / "pdfs" / "odia"

CHAPTER_CONFIGS = [
    ("ch11", 11, "ଅବ୍ୟୟ", "Odia_Ch11_Abyaya_300MCQ.pdf", "type_orange"),
    ("ch12", 12, "ଉପସର୍ଗ", "Odia_Ch12_Upasarga_300MCQ.pdf", "type_orange"),
    ("ch13", 13, "କ୍ରିୟା", "Odia_Ch13_Kriya_300MCQ.pdf", "type_nso"),
    ("ch14", 14, "ଣତ୍ୱ ବିଧି ଓ ଷତ୍ୱ ବିଧି", "Odia_Ch14_Natwa_Shatwa_Bidhi_300MCQ.pdf", "type_cards"),
    ("ch15", 15, "ସନ୍ଧି", "Odia_Ch15_Sandhi_300MCQ.pdf", "type_nso"),
    ("ch17", 17, "କୃଦନ୍ତ", "Odia_Ch17_Krudanta_300MCQ.pdf", "type_cards"),
    ("ch18", 18, "ତଦ୍ଧିତ", "Odia_Ch18_Taddhita_300MCQ.pdf", "type_cards"),
    ("ch19", 19, "ପଦ ପରିବର୍ତ୍ତନ", "Odia_Ch19_Pada_Paribartana_300MCQ.pdf", "type_nso"),
    ("ch20", 20, "ବାକ୍ୟ", "Odia_Ch20_Bakya_300MCQ.pdf", "type_nso"),
    ("ch21", 21, "ପ୍ରତ୍ୟକ୍ଷୋକ୍ତି ଓ ପରୋକ୍ଷୋକ୍ତି", "Odia_Ch21_Pratyakshokti_Parokshokti_300MCQ.pdf", "type_nso"),
    ("ch22", 22, "କ୍ରିୟାର ବାଚ୍ୟ", "Odia_Ch22_Kriyara_Bachya_300MCQ.pdf", "type_cards"),
]

# Audited overrides for NotoSansOriya subset CIDs shared across Ch13 & Ch15 PDFs.
NSO_CID_OVERRIDE = {
    0x16: "ଗ",
    0x17: "ଘ",
    0x24: "ଥ",
    0x25: "ଦ",
    0x29: "ଫ",
    0x2C: "ମ",
    0x2D: "ଯ",
    0x2F: "ଲ",
    0x30: "ଳ",
    0x3C: "ି",
    0x3D: "ି",
    0x45: "\uE001",  # pre-base E vowel sign (visual left)
    0x4A: "\uE002",  # right-wing split AI sign
    0x4B: "\uE002",  # right-wing split AI sign
    0x4C: "\uE003",  # right-wing split AU sign
    0x51: "\uE004",  # above-base reph (logical before preceding cluster)
    0x68: "\u25CC",  # dotted circle
    0x86: "ଶ୍ର",
    0xA1: "ନ",
    0xC4: "୍ଦ",
    0xCF: "୍ୱ",
    0x10D: "ଙ୍ଗ",
    0x110: "ଚ୍ଛ",
    0x116: "ଞ୍ଚ",
    0x122: "ଣ୍ଣ",
    0x125: "ତ୍ତ",
    0x132: "ଦ୍ଦ",
    0x133: "ଦ୍ଧ",
    0x135: "ଦ୍ୱ",
    0x13A: "ନ୍ତ",
    0x13E: "ନ୍ଦ",
    0x141: "ନ୍ଧ",
    0x146: "ପ୍ତ",
    0x15F: "ଲ୍ଲ",
    0x179: "ହ୍ନ",
    0x184: "\uE005",  # combined above-base reph + i-matra
    0x34F: "ଁ",
    0x350: "ଛ",
    0x363: "କ୍ର",
    0x36F: "ଢ଼",
    0x377: "ତ",
    # Additional audited CIDs shared across Ch19-21 NotoSansOriya subsets
    0x6C: "ଘ୍ର",
    0x73: "ଟ୍ର",
    0x7A: "ଦ୍ର",
    0xA2: "ପ",
    0x11F: "ଣ୍ଡ",
    0x126: "ତ୍ତ୍ୱ",
    0x128: "ତ୍ଥ",
    0x168: "ଷ୍ଟ୍ର",
    0x16A: "ଷ୍ଣ",
    0x170: "ସ୍ତ୍ର",
    0x176: "ସ୍ମ",
    0x180: "ହୃ",
    0x19F: "!",
    0x1CA: "“",
    0x1CB: "”",
    0x34E: "ଭ୍ର",
    0x368: "୯",
    0x378: "ତ୍କ",
}

C_SET = r"[\u0b15-\u0b39\u0b5c\u0b5d\u0b5f\u0b71]"
CLUSTER_RE = rf"{C_SET}(?:\u0b4d{C_SET})*"

# Sandhi/pronunciation normalizations: NotoSansOriya shares glyph 0x135 for ଦ୍ବ and ଦ୍ୱ.
ODIA_PRONUNCIATION_FIXES = [
    ("ଦ୍ୱାରା", "ଦ୍ୱାରା"),  # canonical keep
    ("ଉଦ୍ୱେଗ", "ଉଦ୍ବେଗ"),
    ("ଉଦ୍ୱୋଧନ", "ଉଦ୍ବୋଧନ"),
    ("ସଦ୍ୱ୍ୟବହାର", "ସଦ୍ବ୍ୟବହାର"),
    ("ଉଦ୍ୱୁଦ୍ଧ", "ଉଦ୍ବୁଦ୍ଧ"),
    ("ଉଦ୍ୱାହ", "ଉଦ୍ବାହ"),
    ("ଦ୍ୱିଜ", "ଦ୍ୱିଜ"),
    ("ଅନ୍ୱେଷଣ", "ଅନ୍ୱେଷଣ"),
    ("ସତ୍ଚରିତ୍ର", "ସତ୍ଚରିତ୍ର"),
    ("ଶରତ୍ଚନ୍ଦ୍ର", "ଶରତ୍ଚନ୍ଦ୍ର"),
    ("ଅନ୍ଧତ୍ବ", "ଅନ୍ଧତ୍ୱ"),
    ("ବୀରତ୍ବ", "ବୀରତ୍ୱ"),
    ("ତା ବା ତ୍ବ", "ତା ବା ତ୍ୱ"),
    ("ଗିାଲା", "ଗାଇଲା"),
]


def normalize_odia_common(s: str) -> str:
    """Clean invisible junk, precompose nukta consonants (ଡ଼/ଢ଼), fix vowel/chandrabindu order, and collapse spaces."""
    s = s.replace("\ufffe", "").replace("\uffff", "").replace("\x00", "").replace("\u25cc", "")
    # Collapse doubled Odia vowel signs (e.g. Ch21 distractor i-matra artifacts)
    s = re.sub(r"([\u0b3e-\u0b4c])\1+", r"\1", s)
    # Place chandrabindu after vowel sign (e.g. ମଁୁ -> ମୁଁ) so Android/Windows fonts render cleanly
    s = re.sub(r"\u0b01([\u0b3e-\u0b4c])", "\\1\u0b01", s)
    # Decomposed nukta cleanup (both direct and separated by vowel sign)
    s = s.replace("\u0b21\u0b47\u0b3c", "\u0b5c\u0b47").replace("\u0b22\u0b47\u0b3c", "\u0b5d\u0b47")
    s = s.replace("\u0b21\u0b3c", "\u0b5c").replace("\u0b22\u0b3c", "\u0b5d")
    s = unicodedata.normalize("NFC", s)
    s = s.replace("\u0b21\u0b3c", "\u0b5c").replace("\u0b22\u0b3c", "\u0b5d")
    s = re.sub(r"\s+।", "।", s)
    s = re.sub(r"\s+", " ", s).strip()
    s = re.sub(r"\s+([?!,:;।])", r"\1", s)
    for bad, good in ODIA_PRONUNCIATION_FIXES:
        if bad != good:
            s = s.replace(bad, good)
    return s.strip()


# ---------------------------------------------------------------------------
# PDFium + pdfplumber word-box extractor (Type Orange & Type Cards: Ch 11,12,14,17)
# ---------------------------------------------------------------------------
def _pb_word_intervals_by_row(pp):
    """Build contiguous visual non-space glyph spans from pdfplumber per visual line."""
    rows = []
    for c in sorted((c for c in pp.chars if c["text"] != " "), key=lambda ch: (round(((ch["top"] + ch["bottom"]) / 2.0) / 4.0) * 4.0, ch["x0"])):
        ym = (c["top"] + c["bottom"]) / 2.0
        if rows and abs(ym - rows[-1]["ym"]) <= 7.5:
            rows[-1]["chars"].append(c)
        else:
            rows.append({"ym": ym, "chars": [c]})
    out = []
    for r in rows:
        cs = sorted(r["chars"], key=lambda ch: ch["x0"])
        spans = []
        s0, s1 = None, None
        for ch in cs:
            if s0 is None:
                s0, s1 = ch["x0"], ch["x1"]
            elif ch["x0"] - s1 <= 2.2:
                if ch["x1"] > s1:
                    s1 = ch["x1"]
            else:
                spans.append((s0, s1))
                s0, s1 = ch["x0"], ch["x1"]
        if s0 is not None:
            spans.append((s0, s1))
        out.append((r["ym"], spans))
    return out


def extract_page_tokens_from_open(pp, doc_page, min_top: float = 0.0, max_top: float = 795.0):
    """Merge PDFium clean Odia Unicode stream with pdfplumber visual word intervals."""
    H = float(pp.height)
    W = float(pp.width)
    pb_spaces = [(c["x0"], c["x1"], (c["top"] + c["bottom"]) / 2.0) for c in pp.chars if c["text"] == " "]
    pb_rows = _pb_word_intervals_by_row(pp)
    tp = doc_page.get_textpage()
    n = tp.count_chars()
    p_chars = []
    for i in range(n):
        ch = tp.get_text_range(i, 1)
        if ch in (" ", "\r", "\n", "\t", "\ufffe", "\uffff"):
            continue
        box = tp.get_charbox(i)
        top = H - box[3]
        bottom = H - box[1]
        mid_y = (top + bottom) / 2.0
        if top < min_top or top > max_top:
            continue
        p_chars.append({"x0": box[0], "x1": box[2], "top": top, "mid_y": mid_y, "ch": ch})

    lines = []
    for c in p_chars:
        placed = False
        for ln in reversed(lines[-5:]):
            if abs(c["mid_y"] - ln[0]["mid_y"]) <= 7.5:
                ln.append(c)
                placed = True
                break
        if not placed:
            lines.append([c])

    tokens = []
    for ln in lines:
        y_mid = sum(c["mid_y"] for c in ln) / len(ln)
        y_top = min(c["top"] for c in ln)
        sp_xs = sorted(sx0 for sx0, sx1, sy in pb_spaces if abs(sy - y_mid) <= 7.5)
        row_spans = [sp for ym, spans in pb_rows if abs(ym - y_mid) <= 7.5 for sp in spans]
        buf = []
        max_x1 = -1e9
        for idx, c in enumerate(ln):
            if idx > 0:
                prev = ln[idx - 1]
                mid_prev = (prev["x0"] + prev["x1"]) / 2.0
                mid_cur = (c["x0"] + c["x1"]) / 2.0
                same_pb_span = any(a - 1.5 <= mid_prev <= b + 1.5 and a - 1.5 <= mid_cur <= b + 1.5 for a, b in row_spans)
                has_sp = any(prev["x0"] + 0.5 < sx0 < c["x0"] + 1.0 for sx0 in sp_xs)
                col_jump = (not same_pb_span) and ((c["x0"] - max_x1) > 2.2)
                if has_sp or col_jump:
                    tokens.append({"x0": buf[0]["x0"], "x1": max_x1, "top": y_top, "text": "".join(x["ch"] for x in buf)})
                    buf = []
                    max_x1 = -1e9
            buf.append(c)
            if c["x1"] > max_x1:
                max_x1 = c["x1"]
        if buf:
            tokens.append({"x0": buf[0]["x0"], "x1": max_x1, "top": y_top, "text": "".join(x["ch"] for x in buf)})
    return W, H, tokens


def join_tokens_by_row(tlist) -> str:
    if not tlist:
        return ""
    rows = []
    for t in sorted(tlist, key=lambda item: (item["top"], item["x0"])):
        if rows and abs(t["top"] - rows[-1][0]["top"]) <= 6.5:
            rows[-1].append(t)
        else:
            rows.append([t])
    out = []
    for r in rows:
        r.sort(key=lambda item: item["x0"])
        out.extend(item["text"] for item in r)
    return normalize_odia_common(" ".join(out))


def split_fused_badge_token(tokens, col2_min: float = 999.0):
    """If a badge number or option marker was fused to adjacent text, separate it cleanly."""
    out = []
    for t in tokens:
        txt = t["text"]
        m_num = re.fullmatch(r"(\d{1,3})([^\d.\-–%].*)", txt)
        m_opt = re.fullmatch(r"(\([ABCD]\))(.+)", txt)
        if m_opt:
            out.append({**t, "text": m_opt.group(1), "x1": t["x0"] + 14.0})
            out.append({**t, "x0": t["x0"] + 16.0, "text": m_opt.group(2)})
        elif m_num and (t["x0"] < 72.0 or (col2_min <= t["x0"] <= col2_min + 40.0)):
            out.append({**t, "text": m_num.group(1), "x1": t["x0"] + 10.0})
            out.append({**t, "x0": t["x0"] + 14.0, "text": m_num.group(2)})
        else:
            out.append(t)
    return out


def parse_type_orange(pdf_path: Path):
    """Parse Ch 11 & Ch 12 (55 pp): single-column orange cards pp 2..35, AK grid p 36, Explanations pp 36..55."""
    parsed_q = {}
    ak_page_idx = None
    doc = pdfium.PdfDocument(str(pdf_path))
    n_pages = len(doc)
    with pdfplumber.open(str(pdf_path)) as pdf:
        for pi in range(1, n_pages):
            raw_txt = doc[pi].get_textpage().get_text_range()
            if "Answer Key" in raw_txt or "ଉତ୍ତର ସୂଚୀ" in raw_txt:
                ak_page_idx = pi
                break

            W, H, tokens = extract_page_tokens_from_open(pdf.pages[pi], doc[pi], min_top=70.0 if pi == 1 else 25.0, max_top=790.0)
            tokens = split_fused_badge_token(tokens)
            badges = sorted(
                [t for t in tokens if re.fullmatch(r"\d{1,3}", t["text"]) and t["x0"] < 72.0 and 1 <= int(t["text"]) <= 300],
                key=lambda t: t["top"],
            )
            for bi, bw in enumerate(badges):
                y_min = bw["top"] - 14.0
                y_max = badges[bi + 1]["top"] - 14.0 if bi + 1 < len(badges) else 792.0
                bwords = sorted([t for t in tokens if t is not bw and y_min <= t["top"] < y_max], key=lambda t: (t["top"], t["x0"]))
                markers = [
                    t for t in bwords
                    if t["text"] in ("A", "B", "C", "D") and (72.0 <= t["x0"] <= 105.0 or 300.0 <= t["x0"] <= 345.0)
                ]
                if len(markers) != 4:
                    raise ValueError(f"{pdf_path.name} p{pi+1} Q{bw['text']}: markers={markers}")
                opt_top = min(m["top"] for m in markers) - 6.0
                prompt_words = [t for t in bwords if t["top"] < opt_top]
                opt_words = [t for t in bwords if t["top"] >= opt_top and t not in markers]
                by_lbl = {m["text"]: m for m in markers}
                mid = W / 2.0
                is_stacked = by_lbl["B"]["x0"] < 200.0
                opts = {}
                if is_stacked:
                    ordered = sorted(markers, key=lambda m: m["top"])
                    for im, m in enumerate(ordered):
                        ymin = m["top"] - 6.0
                        ymax = ordered[im + 1]["top"] - 6.0 if im + 1 < len(ordered) else 9999.0
                        opts[m["text"]] = join_tokens_by_row([t for t in opt_words if ymin <= t["top"] < ymax])
                else:
                    c_min = by_lbl["C"]["top"] - 6.0
                    d_min = by_lbl["D"]["top"] - 6.0
                    opts["A"] = join_tokens_by_row([t for t in opt_words if t["x0"] < mid and t["top"] < c_min])
                    opts["C"] = join_tokens_by_row([t for t in opt_words if t["x0"] < mid and t["top"] >= c_min])
                    opts["B"] = join_tokens_by_row([t for t in opt_words if t["x0"] >= mid and t["top"] < d_min])
                    opts["D"] = join_tokens_by_row([t for t in opt_words if t["x0"] >= mid and t["top"] >= d_min])
                parsed_q[int(bw["text"])] = {"prompt": join_tokens_by_row(prompt_words), "options": opts, "page": pi + 1}

        exp_lines = []
        for pi in range(ak_page_idx, n_pages):
            _, _, tokens = extract_page_tokens_from_open(pdf.pages[pi], doc[pi], min_top=20.0, max_top=790.0)
            rows = []
            for t in sorted(tokens, key=lambda x: (round(x["top"] / 5.0) * 5.0, x["x0"])):
                if rows and abs(t["top"] - rows[-1][0]["top"]) <= 6.5:
                    rows[-1].append(t)
                else:
                    rows.append([t])
            for r in rows:
                r.sort(key=lambda x: x["x0"])
                ln = normalize_odia_common(" ".join(x["text"] for x in r))
                if ln:
                    exp_lines.append(ln)
    doc.close()
    full_exp = "\n".join(exp_lines)
    ans_pairs = {int(k): v for k, v in re.findall(r"\b(\d{1,3})\s*[·.]\s*([ABCD])\b", full_exp)}
    exps = {}
    for m in re.finditer(r"(?ms)^Q(\d{1,3})\.\s*[^\n]*\(([ABCD])\)\s*([^\n]*)\n(.*?)(?=^Q\d{1,3}\.|\Z)", full_exp):
        qn = int(m.group(1))
        exps[qn] = {"ans": m.group(2), "ans_text": normalize_odia_common(m.group(3)), "exp": normalize_odia_common(m.group(4))}
    return parsed_q, ans_pairs, exps


def parse_type_cards(pdf_path: Path):
    """Parse Ch 14 & Ch 17 (30 pp): two-column cards pp 3..23/24, grid AK pp 24-26, Exp pp 26-30."""
    doc = pdfium.PdfDocument(str(pdf_path))
    n_pages = len(doc)

    ak_pages = []
    exp_start = None
    for pi in range(2, n_pages):
        raw_txt = doc[pi].get_textpage().get_text_range()
        if "Answer Key" in raw_txt or "ଉତ୍ତର ସୂଚୀ" in raw_txt:
            ak_pages.append(pi)
        elif ak_pages and ("Explanations" in raw_txt or "ବ୍ୟାଖ୍ୟା" in raw_txt):
            exp_start = pi
            break
    if exp_start is None:
        raise ValueError(f"Could not find Explanations start in {pdf_path.name}")
    ak_first = ak_pages[0]
    ak_all_pages = list(range(ak_first, exp_start))

    parsed_q = {}
    with pdfplumber.open(str(pdf_path)) as pdf:
        for pi in range(2, ak_first):
            W, H, tokens = extract_page_tokens_from_open(pdf.pages[pi], doc[pi], min_top=30.0, max_top=790.0)
            col_mid = W / 2.0
            tokens = split_fused_badge_token(tokens, col2_min=col_mid)
            # Remove full-width header/part banners across the entire page before splitting columns
            page_rows = defaultdict(list)
            for t in tokens:
                yk = next((k for k in page_rows if abs(k - t["top"]) <= 6.0), None)
                page_rows[t["top"] if yk is None else yk].append(t)
            full_banner_ys = [
                yk for yk, rtoks in page_rows.items()
                if re.search(
                    r"(?:^ଭାଗ\s+[AB]\s*·|^Part\s+[AB]\b|Questions\s+\d{1,3}\s*[–-])",
                    " ".join(x["text"] for x in sorted(rtoks, key=lambda x: x["x0"])),
                )
            ]
            tokens = [t for t in tokens if not any(abs(t["top"] - by) <= 7.0 for by in full_banner_ys)]
            for col_idx, col_filter in enumerate([lambda x: x < col_mid, lambda x: x >= col_mid]):
                ctokens = [t for t in tokens if col_filter(t["x0"])]
                # Remove column-scoped section sub-banners (e.g. 'ନିୟମ ଓ ଧାରଣା ... Q 1 – 28')
                col_rows = defaultdict(list)
                for t in ctokens:
                    yk = next((k for k in col_rows if abs(k - t["top"]) <= 6.0), None)
                    col_rows[t["top"] if yk is None else yk].append(t)
                banner_ys = []
                for yk, rtoks in col_rows.items():
                    rtxt = " ".join(x["text"] for x in sorted(rtoks, key=lambda x: x["x0"]))
                    if re.search(r"(?:^ଭାଗ\s+[AB]\s*·|Q\s+\d{1,3}\s*[–-])", rtxt):
                        banner_ys.append(yk)
                ctokens = [t for t in ctokens if not any(abs(t["top"] - by) <= 7.0 for by in banner_ys)]
                badge_x_max = 75.0 if col_idx == 0 else col_mid + 40.0
                badges = sorted(
                    [
                        t for t in ctokens
                        if re.fullmatch(r"\d{1,3}", t["text"]) and t["x0"] < badge_x_max and t["top"] > 40.0
                        and 1 <= int(t["text"]) <= 300
                        and not (pi == 2 and t["top"] < 155.0)
                    ],
                    key=lambda t: t["top"],
                )
                for bi, bw in enumerate(badges):
                    y_min = bw["top"] - 14.0
                    y_max = badges[bi + 1]["top"] - 14.0 if bi + 1 < len(badges) else 790.0
                    bwords = sorted([t for t in ctokens if t is not bw and y_min <= t["top"] < y_max], key=lambda t: (t["top"], t["x0"]))
                    markers = [t for t in bwords if t["text"] in ("(A)", "(B)", "(C)", "(D)")]
                    if len(markers) != 4:
                        raise ValueError(f"{pdf_path.name} p{pi+1} Q{bw['text']} col{col_idx}: markers={markers}")
                    opt_top = min(m["top"] for m in markers) - 5.0
                    prompt_words = [t for t in bwords if t["top"] < opt_top and not re.match(r"^(ଭାଗ|Part|Q\s*\d+|ନିୟମ|ସମ୍ବନ୍ଧ|ଉଚ୍ଚ|ମଧ୍ୟମ)", t["text"])]
                    opt_words = [t for t in bwords if t["top"] >= opt_top and t not in markers]
                    by_lbl = {m["text"].strip("()"): m for m in markers}
                    is_2x2 = abs(by_lbl["A"]["top"] - by_lbl["B"]["top"]) <= 5.0
                    opts = {}
                    if is_2x2:
                        mid_opt = (by_lbl["A"]["x0"] + by_lbl["B"]["x0"]) / 2.0 + 25.0
                        c_min = by_lbl["C"]["top"] - 5.0
                        d_min = by_lbl["D"]["top"] - 5.0
                        opts["A"] = join_tokens_by_row([t for t in opt_words if t["x0"] < mid_opt and t["top"] < c_min])
                        opts["C"] = join_tokens_by_row([t for t in opt_words if t["x0"] < mid_opt and t["top"] >= c_min])
                        opts["B"] = join_tokens_by_row([t for t in opt_words if t["x0"] >= mid_opt and t["top"] < d_min])
                        opts["D"] = join_tokens_by_row([t for t in opt_words if t["x0"] >= mid_opt and t["top"] >= d_min])
                    else:
                        ordered = sorted(markers, key=lambda m: m["top"])
                        for im, m in enumerate(ordered):
                            ymin = m["top"] - 5.0
                            ymax = ordered[im + 1]["top"] - 5.0 if im + 1 < len(ordered) else 9999.0
                            lbl = m["text"].strip("()")
                            opts[lbl] = join_tokens_by_row([t for t in opt_words if ymin <= t["top"] < ymax])
                    parsed_q[int(bw["text"])] = {"prompt": join_tokens_by_row(prompt_words), "options": opts, "page": pi + 1}

        ak_letters = []
        for pi in ak_all_pages:
            _, _, tokens = extract_page_tokens_from_open(pdf.pages[pi], doc[pi], min_top=30.0, max_top=790.0)
            all_rows = defaultdict(list)
            for t in tokens:
                yk = next((k for k in all_rows if abs(k - t["top"]) <= 6.0), None)
                if yk is None:
                    all_rows[t["top"]].append(t)
                else:
                    all_rows[yk].append(t)
            for yk in sorted(all_rows.keys()):
                full_row = sorted(all_rows[yk], key=lambda item: item["x0"])
                if any("ଭାଗ" in item["text"] or "Part" in item["text"] or "ଉତ୍ତର" in item["text"] for item in full_row):
                    continue
                letters = [item["text"] for item in full_row if item["text"] in ("A", "B", "C", "D")]
                ak_letters.extend(letters)
        ans_pairs = {i + 1: ak_letters[i] for i in range(len(ak_letters))}

        # Explanations: two columns on exp_start .. end
        exp_lines = []
        for pi in range(exp_start, n_pages):
            min_y = 95.0 if pi == exp_start else 25.0
            W, _, tokens = extract_page_tokens_from_open(pdf.pages[pi], doc[pi], min_top=min_y, max_top=790.0)
            col_mid = W / 2.0
            for col_pred in (lambda x: x < col_mid, lambda x: x >= col_mid):
                ctokens = [t for t in tokens if col_pred(t["x0"])]
                rows = []
                for t in sorted(ctokens, key=lambda x: (round(x["top"] / 5.0) * 5.0, x["x0"])):
                    if rows and abs(t["top"] - rows[-1][0]["top"]) <= 6.0:
                        rows[-1].append(t)
                    else:
                        rows.append([t])
                for r in rows:
                    r.sort(key=lambda x: x["x0"])
                    ln = normalize_odia_common(" ".join(x["text"] for x in r))
                    if ln and not re.match(r"^(ବ୍ୟାଖ୍ୟା|ଭାଗ|Odia)", ln):
                        exp_lines.append(ln)
    doc.close()
    full_exp = "\n".join(exp_lines)
    exps = {}
    for m in re.finditer(r"(?ms)^(\d{1,3})\.\s*\(([ABCD])\)\s*(.*?)(?=^\d{1,3}\.\s*\([ABCD]\)|\Z)", full_exp):
        qn = int(m.group(1))
        ans = m.group(2)
        body = normalize_odia_common(m.group(3))
        exps[qn] = {"ans": ans, "ans_text": body, "exp": body}
    return parsed_q, ans_pairs, exps


# ---------------------------------------------------------------------------
# NSO CID stream extractor (Ch 13 & Ch 15)
# ---------------------------------------------------------------------------
def build_nso_maps():
    nso_map = dict(NSO_CID_OVERRIDE)
    non_nso_maps = {}
    for tag, ch_no, title, fname, kind in CHAPTER_CONFIGS:
        if kind != "type_nso":
            continue
        r = pypdf.PdfReader(str(PDF_DIR / fname))
        for page in r.pages:
            for fk, fv in page["/Resources"].get("/Font", {}).items():
                fo = fv.get_object()
                bf = str(fo.get("/BaseFont")).split("+")[-1]
                if "/ToUnicode" not in fo:
                    continue
                tu = fo["/ToUnicode"].get_object().get_data().decode("latin1", errors="replace")
                mp = {}
                for m in re.finditer(r"<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]*)>", tu):
                    hx = m.group(2)
                    if hx:
                        mp[int(m.group(1), 16)] = bytes.fromhex(hx).decode("utf-16-be")
                for m in re.finditer(r"beginbfrange(.*?)endbfrange", tu, re.S):
                    for bm in re.finditer(r"<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>", m.group(1)):
                        s, e, d = int(bm.group(1), 16), int(bm.group(2), 16), int(bm.group(3), 16)
                        for c in range(s, e + 1):
                            mp[c] = chr(d + c - s)
                if "NSO" in bf:
                    for k, v in mp.items():
                        if k not in nso_map and v != "\uffff":
                            nso_map[k] = v
                else:
                    non_nso_maps.setdefault(bf, {}).update(mp)
    return nso_map, non_nso_maps


def reorder_nso(s: str) -> str:
    s = re.sub(r"([\u0b3f-\u0b43])((?:\u0b4d[\u0b15-\u0b39\u0b5f\u0b71])+)", r"\2\1", s)
    s = re.sub(rf"({CLUSTER_RE})(\u0b4d)?\uE004", lambda m: "\u0b30\u0b4d" + m.group(1) + (m.group(2) or ""), s)
    s = re.sub(rf"({CLUSTER_RE})\uE005", lambda m: "\u0b30\u0b4d" + m.group(1) + "\u0b3f", s)

    def repl_e(m):
        cl = m.group(1)
        tr = m.group(2) or ""
        if tr == "\u0b3e":
            return cl + "ୋ"
        if tr == "\uE002":
            return cl + "ୈ"
        if tr == "\uE003":
            return cl + "ୌ"
        return cl + "େ"

    s = re.sub(rf"\uE001({CLUSTER_RE})([\u0b3e\uE002\uE003])?", repl_e, s)
    assert not any(ch in s for ch in ("\uE001", "\uE002", "\uE003", "\uE004", "\uE005")), f"Leftover marker: {repr(s)}"
    return s


def extract_nso_spans(pdf_path: Path, page_idx: int, nso_map, non_nso_maps):
    r = pypdf.PdfReader(str(pdf_path))
    p = r.pages[page_idx]
    fdict = {"/" + str(fk).lstrip("/"): str(fv.get_object().get("/BaseFont")).split("+")[-1] for fk, fv in p["/Resources"].get("/Font", {}).items()}
    cs = p.get_contents().get_data().decode("latin1", errors="replace")
    spans = []
    cur_f = ""
    for bt in re.findall(r"BT(.*?)ET", cs, re.S):
        cur_x, cur_y = None, None
        buf = []
        # Iterate Tf, Tm, TJ, Tj sequentially inside BT block
        for m in re.finditer(
            r"/(\S+)\s+[\d.]+\s+Tf|1\s+0\s+0\s+-1\s+([\d.-]+)\s+([\d.-]+)\s+Tm|\[(.*?)\]\s*TJ|<([0-9a-fA-F]+)>\s*Tj",
            bt,
            re.S,
        ):
            if m.group(1):
                cur_f = fdict.get("/" + m.group(1), "")
            elif m.group(2):
                if buf and cur_x is not None:
                    txt = normalize_odia_common(reorder_nso("".join(buf)))
                    if txt:
                        spans.append({"x0": cur_x, "top": cur_y, "text": txt})
                    buf = []
                cur_x, cur_y = float(m.group(2)), float(m.group(3))
            else:
                blob = m.group(4) or ("<" + m.group(5) + ">")
                cids = [int(cm.group(1)[i : i + 4], 16) for cm in re.finditer(r"<([0-9a-fA-F]+)>", blob) for i in range(0, len(cm.group(1)), 4)]
                if "NSO" in cur_f:
                    buf.append("".join(nso_map.get(c, "") for c in cids if c != 0))
                else:
                    mp = non_nso_maps.get(cur_f, {})
                    buf.append("".join(mp.get(c, "") for c in cids if c != 0).replace("\uffff", ""))
        if buf and cur_x is not None:
            txt = normalize_odia_common(reorder_nso("".join(buf)))
            if txt:
                spans.append({"x0": cur_x, "top": cur_y, "text": txt})
    return spans


def parse_type_nso(pdf_path: Path, nso_map, non_nso_maps):
    r = pypdf.PdfReader(str(pdf_path))
    n_pages = len(r.pages)

    ak_pi = None
    for pi in range(2, n_pages):
        spans = extract_nso_spans(pdf_path, pi, nso_map, non_nso_maps)
        if any("Answer Key" in sp["text"] or "ଉତ୍ତର ସୂଚୀ" in sp["text"] for sp in spans):
            ak_pi = pi
            break
    if ak_pi is None:
        raise ValueError(f"AK page not found in {pdf_path.name}")

    parsed_q = {}
    col_mid = 397.0  # CSS 793.7 / 2
    for pi in range(2, ak_pi):
        spans = extract_nso_spans(pdf_path, pi, nso_map, non_nso_maps)
        # Exclude footer/header
        spans = [s for s in spans if 60.0 < s["top"] < 1055.0 and not re.match(r"^(ବିଭାଗ\s*\d+:|Odia Language)", s["text"])]
        for col_idx, col_pred in enumerate([lambda x: x < col_mid, lambda x: x >= col_mid]):
            cspans = [s for s in spans if col_pred(s["x0"])]
            bmin, bmax = (55.0, 82.0) if col_idx == 0 else (395.0, 445.0)
            badges = sorted(
                [s for s in cspans if re.fullmatch(r"\d{1,3}", s["text"]) and bmin <= s["x0"] <= bmax and 1 <= int(s["text"]) <= 300],
                key=lambda s: s["top"],
            )
            for bi, bw in enumerate(badges):
                y_min = bw["top"] - 20.0
                y_max = badges[bi + 1]["top"] - 20.0 if bi + 1 < len(badges) else 1060.0
                bwords = sorted([s for s in cspans if s is not bw and y_min <= s["top"] < y_max], key=lambda s: (s["top"], s["x0"]))
                # Markers A, B, C, D sit at x ~ 95 (col0) or x ~ 456 (col1)
                mmin, mmax = (90.0, 112.0) if col_idx == 0 else (430.0, 472.0)
                markers = [s for s in bwords if s["text"] in ("A", "B", "C", "D") and mmin <= s["x0"] <= mmax]
                if len(markers) not in (3, 4):
                    raise ValueError(f"{pdf_path.name} p{pi+1} Q{bw['text']} col{col_idx}: markers={markers}, bwords={bwords}")
                opt_top = min(m["top"] for m in markers) - 8.0
                prompt_words = [s for s in bwords if s["top"] < opt_top]
                opt_words = [s for s in bwords if s["top"] >= opt_top and s not in markers]
                markers.sort(key=lambda m: m["top"])
                opts = {}
                for im, m in enumerate(markers):
                    ymin = m["top"] - 8.0
                    ymax = markers[im + 1]["top"] - 8.0 if im + 1 < len(markers) else 9999.0
                    opts[m["text"]] = join_tokens_by_row([s for s in opt_words if ymin <= s["top"] < ymax])
                parsed_q[int(bw["text"])] = {"prompt": join_tokens_by_row(prompt_words), "options": opts, "page": pi + 1}

    # AK grid: pair every qno with right-adjacent letter on same y +- 5
    ak_spans = extract_nso_spans(pdf_path, ak_pi, nso_map, non_nso_maps)
    ak_nums = [s for s in ak_spans if re.fullmatch(r"\d{1,3}", s["text"]) and s["top"] > 110.0]
    ak_lets = [s for s in ak_spans if s["text"] in ("A", "B", "C", "D") and s["top"] > 110.0]
    ans_pairs = {}
    for ns in ak_nums:
        cands = [ls for ls in ak_lets if abs(ls["top"] - ns["top"]) <= 5.0 and 0 < ls["x0"] - ns["x0"] < 35.0]
        if len(cands) != 1:
            raise ValueError(f"{pdf_path.name} AK match failed for {ns}: {cands}")
        ans_pairs[int(ns["text"])] = cands[0]["text"]

    # Explanations: pages ak_pi+1 .. end (2 columns split at col_mid)
    exp_lines = []
    for pi in range(ak_pi + 1, n_pages):
        spans = extract_nso_spans(pdf_path, pi, nso_map, non_nso_maps)
        spans = [s for s in spans if 50.0 < s["top"] < 1055.0 and not re.match(r"^(💡|Odia Language)", s["text"])]
        for col_pred in (lambda x: x < col_mid, lambda x: x >= col_mid):
            cspans = [s for s in spans if col_pred(s["x0"])]
            rows = []
            for s in sorted(cspans, key=lambda x: (round(x["top"] / 5.0) * 5.0, x["x0"])):
                if rows and abs(s["top"] - rows[-1][0]["top"]) <= 6.0:
                    rows[-1].append(s)
                else:
                    rows.append([s])
            for row in rows:
                row.sort(key=lambda x: x["x0"])
                exp_lines.append(" ".join(x["text"] for x in row))
    full_exp = "\n".join(exp_lines)
    exps = {}
    for m in re.finditer(r"(?ms)^(\d{1,3})\.\s*\(([ABCD])\)\s*(.*?)(?=^\d{1,3}\.\s*\([ABCD]\)|\Z)", full_exp):
        qn = int(m.group(1))
        ans = m.group(2)
        raw_body = re.sub(r"\s+", " ", m.group(3)).strip()
        # Split ans_text — explanation when ' — ' present
        if " — " in raw_body:
            ans_t, exp_t = raw_body.split(" — ", 1)
            exp_full = f"{ans_t.strip()} — {exp_t.strip()}"
        else:
            ans_t = raw_body
            exp_full = raw_body
        exps[qn] = {"ans": ans, "ans_text": normalize_odia_common(ans_t), "exp": normalize_odia_common(exp_full)}
    return parsed_q, ans_pairs, exps


def audit_chapter(tag: str, kind: str, parsed_q, ans_pairs, exps):
    assert set(parsed_q) == set(range(1, 301)), f"{tag} missing Qs: {set(range(1,301)) - set(parsed_q)}"
    assert set(ans_pairs) == set(range(1, 301)), f"{tag} missing AK: {set(range(1,301)) - set(ans_pairs)}"
    assert set(exps) == set(range(1, 301)), f"{tag} missing Exps: {set(range(1,301)) - set(exps)}"

    ak_diff = [(q, ans_pairs[q], exps[q]["ans"]) for q in range(1, 301) if ans_pairs[q] != exps[q]["ans"]]
    ans_text_diff = []
    bad_opts = []
    dup_qs = []
    bad_unicode = []
    seen = {}

    for qn in range(1, 301):
        q = parsed_q[qn]
        e = exps[qn]
        opts = q["options"]
        if len(opts) not in (3, 4) or len(set(opts.values())) != len(opts) or any(not v for v in opts.values()):
            bad_opts.append((qn, opts))
        ans_l = ans_pairs[qn]
        # For type_orange & type_nso we have isolated ans_text; type_cards explains why directly without repeating option text
        if kind != "type_cards" and not opts[ans_l] == e["ans_text"] and not e["ans_text"].startswith(opts[ans_l]):
            ans_text_diff.append((qn, ans_l, opts[ans_l], e["ans_text"][:60]))
        fp = (q["prompt"], tuple(sorted(opts.values())))
        if fp in seen:
            dup_qs.append((qn, seen[fp], q["prompt"][:60]))
        else:
            seen[fp] = qn
        for txt in [q["prompt"], *opts.values(), e["exp"]]:
            if any(c in txt for c in ("\x00", "\ufffd", "\ufffe", "\uffff")):
                bad_unicode.append((qn, "ctrl/repl", txt[:80]))
            for tok in re.split(r"[\s“”‘’().,:;?!—–/\-।'\"+=\[\]→↔•·≈]+", txt):
                if not tok:
                    continue
                if tok in ("\u0b4d", "\u0b03", "\u0b01", "\u0b02"):
                    continue
                if re.match(r"^[\u0b3e-\u0b4d]", tok) or re.search(r"[\u0b3e-\u0b4c][\u0b3e-\u0b4c]", tok) or "\u0b3c" in tok:
                    bad_unicode.append((qn, f"vowel:{tok}", txt[:80]))

    print(
        f"[{tag}] 300/300 OK | ak_vs_exp={len(ak_diff)} | ans_text_diff={len(ans_text_diff)} "
        f"| bad_opts={len(bad_opts)} | dup_qs={len(dup_qs)} | bad_unicode={len(bad_unicode)}"
    )
    for label, items in [("ak_diff", ak_diff), ("ans_text_diff", ans_text_diff), ("bad_opts", bad_opts), ("dup_qs", dup_qs), ("bad_unicode", bad_unicode)]:
        for it in items[:10]:
            print(f"   {label}: {it}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    nso_map, non_nso_maps = build_nso_maps()
    existing = json.loads(OUT_PATH.read_text(encoding="utf-8"))
    target_chs = {c[1] for c in CHAPTER_CONFIGS}
    kept_chapters = [c for c in existing.get("chapters", []) if c["chapterNo"] not in target_chs]
    kept_questions = [q for q in existing.get("questions", []) if q["chapterNo"] not in target_chs]

    for tag, ch_no, title, fname, kind in CHAPTER_CONFIGS:
        ppath = PDF_DIR / fname
        if kind == "type_orange":
            pq, ak, exps = parse_type_orange(ppath)
        elif kind == "type_cards":
            pq, ak, exps = parse_type_cards(ppath)
        else:
            pq, ak, exps = parse_type_nso(ppath, nso_map, non_nso_maps)
        audit_chapter(tag, kind, pq, ak, exps)

        new_qs = []
        for qn in range(1, 301):
            new_qs.append({
                "id": f"odia-ch{ch_no:02d}-q{qn:03d}",
                "chapterNo": ch_no,
                "position": qn,
                "prompt": pq[qn]["prompt"],
                "answer": ak[qn],
                "explanation": exps[qn]["exp"],
                "options": [{"label": lbl, "text": pq[qn]["options"][lbl]} for lbl in "ABCD" if lbl in pq[qn]["options"]],
            })
        kept_chapters.append({"chapterNo": ch_no, "chapter": title, "total": len(new_qs), "sourceFile": fname})
        kept_questions.extend(new_qs)

    if args.dry_run:
        print("DRY RUN COMPLETE - no files modified.")
        return

    kept_chapters.sort(key=lambda c: c["chapterNo"])
    kept_questions.sort(key=lambda q: (q["chapterNo"], q["position"]))
    existing["chapters"] = kept_chapters
    existing["questions"] = kept_questions
    OUT_PATH.write_text(json.dumps(existing, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"WRITTEN {OUT_PATH}: {len(kept_chapters)} chapters, {len(kept_questions)} questions")


if __name__ == "__main__":
    main()
