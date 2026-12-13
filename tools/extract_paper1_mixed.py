"""Extract Odisha Police Constable Paper 1 Mixed Mock Tests (01-32) into staged JSON + PNG crops."""

from __future__ import annotations

import json
import re
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".deps"))

import pdfplumber  # noqa: E402
import pypdfium2 as pdfium  # noqa: E402
from pdfminer.converter import PDFPageAggregator  # noqa: E402
from pdfminer.pdfinterp import PDFPageInterpreter, PDFResourceManager  # noqa: E402
from pdfminer.pdfpage import PDFPage  # noqa: E402
from PIL import Image  # noqa: E402

PDF_DIR = ROOT / "private-data" / "pdfs" / "paper1-mixed"
MEDIA_DIR = ROOT / "private-data" / "question-images" / "full-mocks" / "mixed"
OUT_PATH = ROOT / "private-data" / "imports" / "paper1-mixed" / "tests.json"

SUPERSCRIPT_DIGITS = str.maketrans("0123456789", "⁰¹²³⁴⁵⁶⁷⁸⁹")

SERIES_1_SECTIONS = {
    "A": "Section A — General Knowledge",
    "B": "Section B — Basic Computer Knowledge",
    "C": "Section C — Arithmetic",
    "D": "Section D — Reasoning",
    "E": "Section E — Odia Language",
    "F": "Section F — English Language",
}

SERIES_2_SECTIONS = {
    "A": "Section A — Odia Language",
    "B": "Section B — English Language",
    "C": "Section C — General Knowledge & Current Affairs",
    "D": "Section D — Quantitative Aptitude",
    "E": "Section E — Reasoning",
    "F": "Section F — Basic Computer Literacy",
}

SKIP_LINE_PREFIXES = (
    "ODISHA POLICE CONSTABLE",
    "COMPETITIVE EXAM SERIES",
    "PAPER 1",
    "MOCK TEST",
    "ଓଡ଼ିଶା ପୋଲିସ କନଷ୍ଟେବଳ ମକ୍",
    "Total Questions:",
    "Instructions (",
    "deducted for each wrong answer",
    "be deducted for each wrong answer",
    "ପାଇଁ ୦.୨୫ ନମ୍ବର କଟାଯିବ",
    "ପ୍ରତ୍ୟେକ ଭୁଲ୍ ଉତ୍ତର ପାଇଁ",
    "Syllabus followed:",
    "Section Subject Questions",
    "ANSWER KEY",
    "Q. Ans Q. Ans",
    "SELECTED EXPLANATIONS",
    "QUICK NOTES",
    "SOLUTIONS —",
    "— End of Mock Test",
)


def fix_pre_e_simple(text: str) -> str:
    return re.sub(r"\u0b47([\u0b15-\u0b39\u0b5c-\u0b5f])", "\\1\u0b47", text)


def dp_align_spaces(p_line: str, i_line: str) -> str:
    """Keep literal word spaces from pdfplumber while taking exact Unicode glyphs from PDFium."""
    if not re.search(r"[\u0b00-\u0b7f]", i_line):
        return i_line
    p = fix_pre_e_simple(p_line)
    q = i_line
    n, m = len(p), len(q)
    inf = 10**9
    dp = [[inf] * (m + 1) for _ in range(n + 1)]
    bt = [[0] * (m + 1) for _ in range(n + 1)]
    dp[0][0] = 0
    for i in range(1, n + 1):
        dp[i][0] = dp[i - 1][0] + (3.0 if p[i - 1] == " " else 2.0)
        bt[i][0] = 2
    for j in range(1, m + 1):
        dp[0][j] = dp[0][j - 1] + (0.05 if q[j - 1] == " " else 5.0)
        bt[0][j] = 3
    for i in range(1, n + 1):
        pi = p[i - 1]
        is_null_prev = i >= 2 and p[i - 2] == "\x00"
        for j in range(1, m + 1):
            qj = q[j - 1]
            if pi == qj:
                c = 0.0
            elif pi == "\x00" and ("\u0b00" <= qj <= "\u0b7f"):
                c = 0.2
            elif pi == " " or qj == " ":
                c = 10.0
            else:
                c = 2.0
            best = dp[i - 1][j - 1] + c
            op = 1

            cp = dp[i - 1][j] + (1.5 if pi == " " else (0.3 if pi == "\x00" else 1.2))
            if cp < best:
                best = cp
                op = 2

            is_null_ctx = (pi == "\x00") or is_null_prev
            cq_cost = 0.05 if qj == " " else (0.2 if is_null_ctx and ("\u0b00" <= qj <= "\u0b7f") else 2.5)
            cq = dp[i][j - 1] + cq_cost
            if cq < best:
                best = cq
                op = 3

            dp[i][j] = best
            bt[i][j] = op

    out: list[str] = []
    i, j = n, m
    while i > 0 or j > 0:
        op = bt[i][j]
        if op == 1:
            out.append(q[j - 1])
            i -= 1
            j -= 1
        elif op == 2:
            if p[i - 1] == " ":
                out.append(" ")
            i -= 1
        else:
            if q[j - 1] != " ":
                out.append(q[j - 1])
            j -= 1
    return re.sub(r" {2,}", " ", "".join(reversed(out))).strip()


def normalize_odia(text: str) -> str:
    text = unicodedata.normalize("NFC", text)
    text = text.replace("ଡ\u0b3c", "ଡ଼").replace("ଢ\u0b3c", "ଢ଼")
    text = re.sub(r"\s+([,।\)])", r"\1", text)
    text = re.sub(r"\(\s+", "(", text)
    text = re.sub(r" {2,}", " ", text)
    return text.strip()


def plumber_rows_for_page(page: pdfplumber.page.Page) -> list[tuple[str, float, float, float]]:
    """Build (text, min_x, top, bottom) rows in PDF stream order, preserving superscripts."""
    chars = page.chars
    rows: list[list[dict]] = []
    cur: list[dict] = []
    prev_c = None
    for c in chars:
        if prev_c and abs(c["top"] - prev_c["top"]) > 5.0 and cur:
            rows.append(cur)
            cur = []
            prev_c = None
        cur.append(c)
        prev_c = c
    if cur:
        rows.append(cur)

    out: list[tuple[str, float, float, float]] = []
    for r in rows:
        non_ws = [c for c in r if c["text"].strip()]
        if not non_ws:
            continue
        max_size = max(float(c["size"]) for c in non_ws)
        base_top = max(float(c["top"]) for c in non_ws if float(c["size"]) >= max_size - 0.8)
        parts: list[str] = []
        pc = None
        for c in r:
            t = c["text"]
            if t == " ":
                if parts and parts[-1] != " ":
                    parts.append(" ")
                continue
            if pc and c["x0"] - pc["x1"] > 14.0 and parts and parts[-1] != " ":
                parts.append(" ")
            if t.isdigit() and float(c["size"]) <= max_size - 1.2 and float(c["top"]) <= base_top - 1.5:
                parts.append(t.translate(SUPERSCRIPT_DIGITS))
            else:
                parts.append(t)
            pc = c
        joined = "".join(parts).strip()
        if joined:
            out.append(
                (
                    joined,
                    min(float(c["x0"]) for c in non_ws),
                    min(float(c["top"]) for c in non_ws),
                    max(float(c["bottom"]) for c in non_ws),
                )
            )
    return out


def preprocess_pdfium_text(raw: str) -> list[str]:
    # Collapse exponent-only splits such as "3\r\n45?" -> "3⁴⁵?" and "3\r\n45 ର" -> "3⁴⁵ ର"
    fixed = re.sub(
        r"(\b\d)\r?\n(\d{1,3})(\??(?:\s+ର\b|\s|$))",
        lambda m: f"{m.group(1)}{m.group(2).translate(SUPERSCRIPT_DIGITS)}{m.group(3)}",
        raw,
    )
    return [ln.strip() for ln in fixed.splitlines() if ln.strip()]


def odia_skeleton(s: str) -> str:
    return "".join(ch for ch in s if ("\u0b05" <= ch <= "\u0b39") or ("\u0b5c" <= ch <= "\u0b61") or ch.isdigit())


def match_plumber_row(
    i_line: str,
    p_rows: list[tuple[str, float, float, float]],
    cursor: int,
) -> tuple[int, tuple[str, float, float, float] | None]:
    if not p_rows:
        return cursor, None
    i_has_odia = bool(re.search(r"[\u0b00-\u0b7f]", i_line))
    if cursor < len(p_rows) and len(p_rows) == 1:
        return cursor + 1, p_rows[0]

    # Try exact sequential match when counts are close, or fuzzy skeleton search in nearby window
    best_idx = min(cursor, len(p_rows) - 1)
    best_score = -1.0
    i_skel = odia_skeleton(i_line)
    i_ascii = re.sub(r"[^a-zA-Z0-9]", "", i_line)[:18]
    start = max(0, cursor - 2)
    end = min(len(p_rows), cursor + 6)
    for idx in range(start, end):
        pt = p_rows[idx][0]
        score = 0.0
        if idx == cursor:
            score += 0.5
        if i_has_odia and (re.search(r"[\u0b00-\u0b7f]", pt) or "\x00" in pt):
            p_skel = odia_skeleton(pt)
            common = sum(1 for ch in set(i_skel) if ch in p_skel)
            score += 2.0 + common - 0.1 * abs(len(p_skel) - len(i_skel))
        elif i_ascii and re.sub(r"[^a-zA-Z0-9]", "", pt)[:18] == i_ascii:
            score += 5.0
        if score > best_score:
            best_score = score
            best_idx = idx
    return best_idx + 1, p_rows[best_idx]


class ActualTextDevice(PDFPageAggregator):
    """Extract PDF text in stream order while honoring UTF-16BE /ActualText spans."""

    def __init__(self, rsrcmgr: PDFResourceManager) -> None:
        super().__init__(rsrcmgr, laparams=None)
        self._stack: list[int] = []
        self._suppress = 0
        self._cur_box: list | None = None
        self.items: list[tuple[float, float, float, float, str]] = []

    def begin_tag(self, tag, props=None) -> None:
        at: str | None = None
        if isinstance(props, dict) and "ActualText" in props:
            raw = props["ActualText"]
            if isinstance(raw, bytes):
                if raw.startswith(b"\xfe\xff"):
                    at = raw[2:].decode("utf-16-be", errors="replace")
                else:
                    at = raw.decode("latin1", errors="replace")
            else:
                at = str(raw)
            at = at.lstrip("\ufeff")
        self._stack.append(self._suppress)
        if at is not None and self._suppress == 0:
            self._suppress += 1
            self._cur_box = [None, None, None, None, at]
        elif self._suppress > 0:
            self._suppress += 1

    def end_tag(self) -> None:
        self._stack.pop()
        if self._suppress > 0:
            self._suppress -= 1
            if self._suppress == 0 and self._cur_box and self._cur_box[0] is not None:
                x0, x1, y0, eff_sz, txt = self._cur_box
                self.items.append((x0, x1, y0, eff_sz, txt))
                self._cur_box = None

    def render_char(self, matrix, font, fontsize, scaling, rise, cid, ncs, graphicstate):
        adv = super().render_char(matrix, font, fontsize, scaling, rise, cid, ncs, graphicstate)
        ch = font.to_unichr(cid)
        x0, y0 = float(matrix[4]), float(matrix[5])
        x1 = x0 + float(adv)
        eff_sz = float(fontsize) * max(abs(float(matrix[0])), abs(float(matrix[3])), 1.0)
        if self._suppress > 0 and self._cur_box is not None:
            if self._cur_box[0] is None:
                self._cur_box[0], self._cur_box[1], self._cur_box[2], self._cur_box[3] = x0, x1, y0, eff_sz
            else:
                self._cur_box[0] = min(self._cur_box[0], x0)
                self._cur_box[1] = max(self._cur_box[1], x1)
        else:
            self.items.append((x0, x1, y0, eff_sz, ch))
        return adv


def extract_actualtext_pages(pdf_path: Path) -> tuple[list[list[dict]], pdfium.PdfDocument, pdfplumber.PDF]:
    """Extract clean logical rows from LibreOffice/FreeSerif PDFs via /ActualText."""
    doc = pdfium.PdfDocument(str(pdf_path))
    pdf = pdfplumber.open(str(pdf_path))
    if len(pdf.pages) != len(doc):
        raise RuntimeError(f"Page count mismatch in {pdf_path.name}")

    pages_out: list[list[dict]] = []
    rsrc = PDFResourceManager()
    with pdf_path.open("rb") as fp:
        for pno, miner_page in enumerate(PDFPage.get_pages(fp)):
            page_h = float(pdf.pages[pno].height)
            dev = ActualTextDevice(rsrc)
            PDFPageInterpreter(rsrc, dev).process_page(miner_page)

            rows: list[list[tuple[float, float, float, float, str]]] = []
            cur: list[tuple[float, float, float, float, str]] = []
            prev_top: float | None = None
            for x0, x1, y0, eff_sz, txt in dev.items:
                top = page_h - y0
                if prev_top is not None and abs(top - prev_top) > 5.0 and cur:
                    rows.append(cur)
                    cur = []
                    prev_top = None
                cur.append((x0, x1, top, eff_sz, txt))
                prev_top = top
            if cur:
                rows.append(cur)

            aligned: list[dict] = []
            for r in rows:
                non_ws = [it for it in r if it[4].strip()]
                if not non_ws:
                    continue
                max_size = max(it[3] for it in non_ws)
                base_top = max(it[2] for it in non_ws if it[3] >= max_size - 0.8)
                parts: list[str] = []
                prev_item: tuple[float, float, float, float, str] | None = None
                for it in r:
                    x0, x1, top, eff_sz, txt = it
                    if txt == " ":
                        if parts and parts[-1] != " ":
                            parts.append(" ")
                        continue
                    if prev_item is not None and x0 - prev_item[1] > 10.0 and parts and parts[-1] != " ":
                        parts.append(" ")
                    if txt.isdigit() and eff_sz <= max_size - 1.2 and top <= base_top - 1.5:
                        parts.append(txt.translate(SUPERSCRIPT_DIGITS))
                    else:
                        parts.append(txt)
                    prev_item = it

                clean = normalize_odia("".join(parts))
                if clean:
                    aligned.append(
                        {
                            "text": clean,
                            "min_x": min(it[0] for it in non_ws),
                            "top": min(it[2] for it in non_ws),
                            "bottom": max(it[2] + it[3] for it in non_ws),
                        }
                    )
            pages_out.append(aligned)
    return pages_out, doc, pdf


def extract_aligned_pages(pdf_path: Path) -> tuple[list[list[dict]], pdfium.PdfDocument, pdfplumber.PDF]:
    pdf = pdfplumber.open(str(pdf_path))
    if pdf.pages and not any("NotoSansOriya" in c.get("fontname", "") for c in pdf.pages[0].chars):
        pdf.close()
        return extract_actualtext_pages(pdf_path)

    doc = pdfium.PdfDocument(str(pdf_path))
    if len(pdf.pages) != len(doc):
        raise RuntimeError(f"Page count mismatch in {pdf_path.name}")

    pages_out: list[list[dict]] = []
    for pno in range(len(pdf.pages)):
        p_rows = plumber_rows_for_page(pdf.pages[pno])
        tp = doc[pno].get_textpage()
        i_lines = preprocess_pdfium_text(tp.get_text_range(0, tp.count_chars()))

        aligned: list[dict] = []
        if len(p_rows) == len(i_lines):
            pairs = list(zip(p_rows, i_lines))
        else:
            pairs = []
            cursor = 0
            for i_text in i_lines:
                cursor, matched = match_plumber_row(i_text, p_rows, cursor)
                pairs.append((matched or (i_text, 0.0, 0.0, 0.0), i_text))

        for (p_text, row_x, top, bot), i_text in pairs:
            clean = normalize_odia(dp_align_spaces(p_text, i_text))
            aligned.append({"text": clean, "min_x": row_x, "top": top, "bottom": bot})
        pages_out.append(aligned)
    return pages_out, doc, pdf


def is_skip_line(text: str) -> bool:
    for pref in SKIP_LINE_PREFIXES:
        if text.startswith(pref):
            return True
    if re.match(r"^MOCK TEST\s*[–-]\s*\d+\s+Page\s+\d+", text):
        return True
    if re.match(r"^Page\s+\d+\s+of\s+\d+", text):
        return True
    if re.match(r"^\(Q\.\d+\s*[–-]\s*Q\.\d+\)$", text):
        return True
    if re.match(r"^[A-F]\s+.+\s+Q\.\d+\s*[–-]\s*Q\.\d+\s*\(\d+\)$", text):
        return True
    return False


def format_bilingual_prompt(prompt_lines: list[str]) -> str:
    if len(prompt_lines) <= 1:
        return prompt_lines[0] if prompt_lines else ""
    has_odia = [bool(re.search(r"[\u0b00-\u0b7f]", ln)) for ln in prompt_lines]
    if any(has_odia) and not all(has_odia):
        split_idx = next((idx for idx, flag in enumerate(has_odia) if flag), len(prompt_lines))
        en_part = " ".join(prompt_lines[:split_idx]).strip()
        or_part = " ".join(prompt_lines[split_idx:]).strip()
        if en_part and or_part:
            return f"{en_part}\n{or_part}"
    return " ".join(prompt_lines).strip()


def section_for_qnum(qnum: int, series: int) -> str:
    if series == 1:
        if 1 <= qnum <= 20:
            return SERIES_1_SECTIONS["A"]
        if 21 <= qnum <= 35:
            return SERIES_1_SECTIONS["B"]
        if 36 <= qnum <= 55:
            return SERIES_1_SECTIONS["C"]
        if 56 <= qnum <= 70:
            return SERIES_1_SECTIONS["D"]
        if 71 <= qnum <= 85:
            return SERIES_1_SECTIONS["E"]
        if 86 <= qnum <= 100:
            return SERIES_1_SECTIONS["F"]
    else:
        if 1 <= qnum <= 15:
            return SERIES_2_SECTIONS["A"]
        if 16 <= qnum <= 30:
            return SERIES_2_SECTIONS["B"]
        if 31 <= qnum <= 55:
            return SERIES_2_SECTIONS["C"]
        if 56 <= qnum <= 70:
            return SERIES_2_SECTIONS["D"]
        if 71 <= qnum <= 85:
            return SERIES_2_SECTIONS["E"]
        if 86 <= qnum <= 100:
            return SERIES_2_SECTIONS["F"]
    raise ValueError(f"Unexpected question number: {qnum}")


def crop_question_image(
    doc: pdfium.PdfDocument,
    plumber_pdf: pdfplumber.PDF,
    page_idx: int,
    y_start: float,
    y_limit: float,
    out_path: Path,
) -> None:
    pg = plumber_pdf.pages[page_idx]
    shapes = [
        s
        for s in (pg.rects + pg.curves + pg.lines)
        if float(s["top"]) >= y_start - 8.0
        and float(s["bottom"]) <= y_limit - 2.0
        and (float(s["x1"]) - float(s["x0"])) < 490.0
    ]
    lines_in_band = [
        l
        for l in (pg.extract_text_lines() or [])
        if float(l["top"]) >= y_start - 2.0 and float(l["bottom"]) <= y_limit - 2.0
    ]
    if not shapes and not lines_in_band:
        raise RuntimeError(f"Empty crop region p{page_idx + 1} y={y_start:.1f}..{y_limit:.1f}")

    top_candidates = [float(s["top"]) for s in shapes] + [float(l["top"]) for l in lines_in_band]
    bot_candidates = [float(s["bottom"]) for s in shapes] + [float(l["bottom"]) for l in lines_in_band]
    crop_y0 = max(y_start - 1.0, min(top_candidates) - 4.0)
    crop_y1 = min(y_limit - 2.0, max(bot_candidates) + 6.0)

    scale = 3.0
    pil_full: Image.Image = doc[page_idx].render(scale=scale).to_pil()
    left_px = max(0, int(35 * scale))
    right_px = min(pil_full.width, int(560 * scale))
    top_px = max(0, int(crop_y0 * scale))
    bot_px = min(pil_full.height, int(crop_y1 * scale))

    cropped = pil_full.crop((left_px, top_px, right_px, bot_px)).convert("P", palette=Image.Palette.ADAPTIVE, colors=64)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    cropped.save(out_path, format="PNG", optimize=True)


def parse_mock(mock_num: int, series: int) -> dict:
    pdf_path = PDF_DIR / f"Mock_Test_{mock_num:02d}.pdf"
    pages, doc, plumber_pdf = extract_aligned_pages(pdf_path)
    try:
        key_pno = next(i for i, pg in enumerate(pages) if any(row["text"].startswith("ANSWER KEY") for row in pg))

        questions: list[dict] = []
        cur_q: dict | None = None
        in_options = False
        last_left_opt: str | None = None
        last_right_opt: str | None = None
        expected_qnum = 1

        # Shared context state (Reading passage for Q29-30, DI table for Q69-70 in series 2)
        in_passage = False
        passage_lines: list[str] = []
        shared_passage: str | None = None
        in_odia_passage = False
        odia_passage_lines: list[str] = []
        odia_passage: str | None = None
        table_media: dict | None = None
        table_intro_en: str | None = None
        table_intro_or: str | None = None
        in_table_caption = False
        table_caption_end_y: tuple[int, float] | None = None

        # Track question visual bounds for figure crops (Q81-Q85 in series 2)
        q_visual_bounds: dict[int, dict] = {}

        for pno in range(key_pno):
            pg_rows = pages[pno]
            for r_idx, row in enumerate(pg_rows):
                text = row["text"]
                min_x = row["min_x"]

                if is_skip_line(text):
                    continue

                if re.match(r"^SECTION\s*[–-]\s*([A-F])\s*:", text):
                    if cur_q is not None and cur_q["num"] in q_visual_bounds and q_visual_bounds[cur_q["num"]].get("limit") is None:
                        if q_visual_bounds[cur_q["num"]]["page"] == pno:
                            q_visual_bounds[cur_q["num"]]["limit"] = row["top"]
                    in_passage = False
                    in_odia_passage = False
                    in_table_caption = False
                    continue

                if text.startswith("ପରିଚ୍ଛେଦ:"):
                    in_odia_passage = True
                    odia_passage_lines = [text]
                    odia_passage = None
                    in_options = False
                    continue

                if text.startswith("Read the passage and answer"):
                    in_passage = True
                    passage_lines = []
                    continue

                if text.startswith("Study the table below and answer"):
                    in_table_caption = True
                    table_intro_en = text
                    table_intro_or = None
                    table_caption_end_y = (pno, row["bottom"])
                    continue

                q_m = re.match(r"^(\d{1,3})\.\s+(.+)$", text)
                if q_m and int(q_m.group(1)) == expected_qnum:
                    qnum = expected_qnum
                    if in_passage:
                        shared_passage = re.sub(r"(\w)-\s+(\w)", r"\1-\2", " ".join(passage_lines)).strip()
                        in_passage = False
                    if in_odia_passage:
                        odia_passage = " ".join(odia_passage_lines).strip()
                        in_odia_passage = False
                    if in_table_caption:
                        in_table_caption = False
                        if table_caption_end_y is not None:
                            tbl_pno, tbl_start_y = table_caption_end_y
                            key = f"question-images/full-mocks/mixed/mock-{mock_num:02d}-q069.png"
                            crop_question_image(doc, plumber_pdf, tbl_pno, tbl_start_y + 2.0, row["top"], ROOT / "private-data" / key)
                            table_media = {
                                "storageKey": key,
                                "mimeType": "image/png",
                                "altText": f"Mock Test {mock_num:02d} Quantitative Aptitude data table for Q.69 and Q.70",
                                "position": 0,
                            }

                    if cur_q is not None:
                        if cur_q["num"] in q_visual_bounds and q_visual_bounds[cur_q["num"]].get("limit") is None:
                            if q_visual_bounds[cur_q["num"]]["page"] == pno:
                                q_visual_bounds[cur_q["num"]]["limit"] = row["top"]
                        questions.append(cur_q)

                    cur_q = {
                        "num": qnum,
                        "section": section_for_qnum(qnum, series),
                        "prompt_lines": [q_m.group(2).strip()],
                        "options": {},
                        "passage": (
                            odia_passage
                            if odia_passage is not None
                            else (shared_passage if (series == 2 and qnum in (29, 30)) else None)
                        ),
                        "table_media": table_media if (series == 2 and qnum in (69, 70)) else None,
                        "table_intro": (
                            f"{table_intro_en}\n{table_intro_or}"
                            if (series == 2 and qnum in (69, 70) and table_intro_en and table_intro_or)
                            else None
                        ),
                    }
                    if series == 2 and 81 <= qnum <= 85:
                        q_visual_bounds[qnum] = {"page": pno, "start": row["bottom"], "limit": None}

                    odia_passage = None
                    expected_qnum += 1
                    in_options = False
                    last_left_opt = None
                    last_right_opt = None
                    continue

                if in_passage:
                    passage_lines.append(text)
                    continue
                if in_odia_passage:
                    odia_passage_lines.append(text)
                    continue

                if in_table_caption:
                    if re.search(r"[\u0b00-\u0b7f]", text) and text.endswith("):"):
                        table_intro_or = text
                        table_caption_end_y = (pno, row["bottom"])
                    continue

                if cur_q is None:
                    continue

                # Ignore figure-box isolated glyphs like "→ → → ?", "mirror", "water" on Q81-Q85
                if series == 2 and 81 <= cur_q["num"] <= 85 and in_options is False:
                    if re.fullmatch(r"[→?:\s]+|mirror|water", text):
                        continue

                # Only enter/parse options when a line starts with (A)-(D) or already in options and contains option markers
                starts_with_opt = bool(re.match(r"^\s*\(([A-D])\)", text))
                opt_matches = list(re.finditer(r"\(([A-D])\)\s*", text))
                if opt_matches and starts_with_opt:
                    in_options = True
                    # Pure image option row: "(A) (B) (C) (D)"
                    if re.fullmatch(r"(?:\([A-D]\)\s*){2,4}", text):
                        for lbl in re.findall(r"\(([A-D])\)", text):
                            cur_q["options"][lbl] = f"Figure ({lbl})"
                        continue
                    for idx, m in enumerate(opt_matches):
                        lbl = m.group(1)
                        start = m.end()
                        end = opt_matches[idx + 1].start() if idx + 1 < len(opt_matches) else len(text)
                        val = text[start:end].strip()
                        cur_q["options"][lbl] = val
                        if lbl in ("A", "C"):
                            last_left_opt = lbl
                        else:
                            last_right_opt = lbl
                    continue

                if in_options:
                    # For series 2 Q81-85, skip stray figure labels if options already populated
                    if series == 2 and 81 <= cur_q["num"] <= 85:
                        continue
                    target_lbl = last_left_opt if min_x < 250.0 else last_right_opt
                    if not target_lbl:
                        target_lbl = last_right_opt or last_left_opt
                    if not target_lbl:
                        raise RuntimeError(f"Orphan option line in Mock {mock_num} Q{cur_q['num']}: {text}")
                    cur_q["options"][target_lbl] = f"{cur_q['options'][target_lbl]} {text}".strip()
                else:
                    cur_q["prompt_lines"].append(text)
                    if cur_q["num"] in q_visual_bounds:
                        q_visual_bounds[cur_q["num"]]["start"] = row["bottom"]

        if cur_q is not None:
            questions.append(cur_q)

        # Crop Q81-Q85 vector diagrams for series 2
        fig_media_by_q: dict[int, dict] = {}
        if series == 2:
            for qnum in range(81, 86):
                b = q_visual_bounds[qnum]
                y_lim = b["limit"] if b["limit"] is not None else 808.0
                key = f"question-images/full-mocks/mixed/mock-{mock_num:02d}-q{qnum:03d}.png"
                crop_question_image(doc, plumber_pdf, b["page"], b["start"] + 2.0, y_lim, ROOT / "private-data" / key)
                fig_media_by_q[qnum] = {
                    "storageKey": key,
                    "mimeType": "image/png",
                    "altText": f"Mock Test {mock_num:02d} Q.{qnum} question diagram and answer figures (A) to (D)",
                    "position": 0,
                }

        if len(questions) != 100 or [q["num"] for q in questions] != list(range(1, 101)):
            raise RuntimeError(f"Mock {mock_num} extracted {len(questions)} questions")

        # Answer Key page (stop before SOLUTIONS on the same page!)
        key_lines = []
        for row in pages[key_pno]:
            if row["text"].startswith("SOLUTIONS"):
                break
            key_lines.append(row["text"])
        pairs = re.findall(r"\b(\d{1,3})\s*\(([A-D])\)", "\n".join(key_lines))
        answer_key = {int(q): ans for q, ans in pairs}
        if len(answer_key) != 100 or set(answer_key.keys()) != set(range(1, 101)):
            raise RuntimeError(f"Mock {mock_num} answer key incomplete: got {len(answer_key)} items")

        # Explanations / Solutions (starts on key_pno if SOLUTIONS present, plus subsequent pages)
        explanations: dict[int, tuple[str, str]] = {}
        cur_exp_q: int | None = None
        cur_exp_ans: str | None = None
        cur_exp_lines: list[str] = []
        in_solutions = False

        for pno in range(key_pno, len(pages)):
            for row in pages[pno]:
                text = row["text"]
                if pno == key_pno:
                    if text.startswith("SOLUTIONS"):
                        in_solutions = True
                        continue
                    if not in_solutions:
                        continue
                if is_skip_line(text):
                    continue
                em = re.match(r"^Q\.(\d{1,3})\s*\(([A-D])\)\s*(.*)$", text)
                if em:
                    if cur_exp_q is not None and cur_exp_ans is not None:
                        explanations[cur_exp_q] = (cur_exp_ans, " ".join(cur_exp_lines).strip())
                    cur_exp_q = int(em.group(1))
                    cur_exp_ans = em.group(2)
                    rest = em.group(3).strip()
                    cur_exp_lines = [rest] if rest else []
                elif cur_exp_q is not None:
                    cur_exp_lines.append(text)
        if cur_exp_q is not None and cur_exp_ans is not None:
            explanations[cur_exp_q] = (cur_exp_ans, " ".join(cur_exp_lines).strip())

        staged_questions = []
        slug = f"paper-1-mixed-{mock_num:02d}"
        for q in questions:
            qnum = q["num"]
            opts = q["options"]
            if set(opts.keys()) != {"A", "B", "C", "D"}:
                raise RuntimeError(f"Mock {mock_num} Q{qnum} missing options: {list(opts.keys())}")
            correct_lbl = answer_key[qnum]
            if qnum in explanations:
                exp_ans, exp_body = explanations[qnum]
                if exp_ans != correct_lbl:
                    raise RuntimeError(
                        f"Mock {mock_num} Q{qnum} explanation key {exp_ans} != answer key {correct_lbl}"
                    )
                if exp_body.startswith(":"):
                    detail = exp_body.lstrip(":").strip()
                    explanation = f"Answer: ({correct_lbl}) {opts[correct_lbl]}\n{detail}"
                elif ": " in exp_body:
                    head, detail = exp_body.split(": ", 1)
                    explanation = f"Answer: ({correct_lbl}) {head.strip()}\n{detail.strip()}"
                else:
                    explanation = f"Answer: ({correct_lbl}) {opts[correct_lbl]}\n{exp_body}"
            else:
                explanation = f"Answer: ({correct_lbl}) {opts[correct_lbl]}"

            prompt = format_bilingual_prompt(q["prompt_lines"])
            if q.get("passage"):
                prefix = "" if q["passage"].startswith("ପରିଚ୍ଛେଦ:") else "Read the passage and answer:\n"
                prompt = f"{prefix}{q['passage']}\n\n{prompt}"
            elif q.get("table_intro"):
                prompt = f"{q['table_intro']}\n\n{prompt}"

            for chk in [prompt, explanation, *opts.values()]:
                if "\x00" in chk or "\ufffd" in chk:
                    raise RuntimeError(f"Corrupt glyph found in Mock {mock_num} Q{qnum}: {chk}")

            media_list = []
            if qnum in fig_media_by_q:
                media_list.append(fig_media_by_q[qnum])
            elif q.get("table_media"):
                media_list.append(q["table_media"])

            staged_questions.append(
                {
                    "id": f"{slug}-q{qnum:03d}",
                    "position": qnum,
                    "section": q["section"],
                    "prompt": prompt,
                    "focusWord": None,
                    "explanation": explanation,
                    "isOriginal": False,
                    "marks": 1,
                    "options": [
                        {"label": lbl, "text": opts[lbl], "isCorrect": lbl == correct_lbl}
                        for lbl in ("A", "B", "C", "D")
                    ],
                    **({"media": media_list} if media_list else {}),
                }
            )
    finally:
        plumber_pdf.close()

    return {
        "slug": slug,
        "title": f"Mixed Mock Test – {mock_num:02d}",
        "description": (
            f"Odisha Police Constable Mixed Chapter Mock Test {mock_num:02d}: 100 bilingual MCQs "
            "(Odia, English, GK, Arithmetic/Quantitative Aptitude, Reasoning, and Computer) · +1 / -0.25 · 120 mins."
        ),
        "durationMins": 120,
        "totalMarks": 100,
        "negativeMarks": 0.25,
        "questions": staged_questions,
    }


def main() -> None:
    specs = (
        [(i, 1) for i in range(1, 6)]
        + [(6, 2), (7, 2)]
        + [(8, 1), (9, 1), (10, 1)]
        + [(11, 2), (12, 2)]
        + [(13, 1), (14, 1), (15, 1), (16, 1), (17, 1), (18, 1)]
        + [(19, 2), (20, 2)]
        + [(21, 1), (22, 1), (23, 1), (24, 1), (25, 1)]
        + [(26, 2), (27, 2)]
        + [(28, 1), (29, 1), (30, 1), (31, 1), (32, 1)]
    )
    tests = [parse_mock(mock_num, series) for mock_num, series in specs]
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps({"tests": tests}, ensure_ascii=False, indent=2), encoding="utf-8")
    total_qs = sum(len(t["questions"]) for t in tests)
    print(f"Wrote {len(tests)} tests / {total_qs} questions to {OUT_PATH.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
