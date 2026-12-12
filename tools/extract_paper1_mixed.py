"""Extract Odisha Police Constable Paper 1 Mixed Mock Tests (01-05) into staged JSON."""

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

PDF_DIR = ROOT / "private-data" / "pdfs" / "paper1-mixed"
OUT_PATH = ROOT / "private-data" / "imports" / "paper1-mixed" / "tests.json"

SECTION_TITLES = {
    "A": "Section A — General Knowledge",
    "B": "Section B — Basic Computer Knowledge",
    "C": "Section C — Arithmetic",
    "D": "Section D — Reasoning",
    "E": "Section E — Odia Language",
    "F": "Section F — English Language",
}

SKIP_LINE_PREFIXES = (
    "ODISHA POLICE CONSTABLE",
    "PAPER 1",
    "MOCK TEST",
    "ଓଡ଼ିଶା ପୋଲିସ କନଷ୍ଟେବଳ ମକ୍",
    "Total Questions:",
    "Instructions (",
    "deducted for each wrong answer",
    "ପାଇଁ ୦.୨୫ ନମ୍ବର କଟାଯିବ",
    "ANSWER KEY",
    "Q. Ans Q. Ans",
    "SELECTED EXPLANATIONS",
    "QUICK NOTES",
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
    # Collapse decomposed nukta letters back to precomposed Odia syllables
    text = text.replace("ଡ\u0b3c", "ଡ଼").replace("ଢ\u0b3c", "ଢ଼")
    # Clean spaces before punctuation that sometimes appear after parentheses
    text = re.sub(r"\s+([,?;:!।\)])", r"\1", text)
    text = re.sub(r"\(\s+", "(", text)
    text = re.sub(r" {2,}", " ", text)
    return text.strip()


def extract_aligned_pages(pdf_path: Path) -> list[list[tuple[str, float]]]:
    pages_out: list[list[tuple[str, float]]] = []
    doc = pdfium.PdfDocument(str(pdf_path))
    with pdfplumber.open(str(pdf_path)) as pdf:
        if len(pdf.pages) != len(doc):
            raise RuntimeError(f"Page count mismatch in {pdf_path.name}")
        for pno in range(len(pdf.pages)):
            chars = pdf.pages[pno].chars
            p_rows: list[tuple[str, float]] = []
            cur: list[str] = []
            min_x: float | None = None
            prev_c = None
            for c in chars:
                t = c["text"]
                if prev_c and abs(c["top"] - prev_c["top"]) > 5.0 and cur:
                    joined = "".join(cur).strip()
                    if joined:
                        p_rows.append((joined, min_x or 0.0))
                    cur = []
                    min_x = None
                    prev_c = None
                if t == " ":
                    if cur and cur[-1] != " ":
                        cur.append(" ")
                    continue
                if prev_c and c["x0"] - prev_c["x1"] > 14.0 and cur and cur[-1] != " ":
                    cur.append(" ")
                cur.append(t)
                if min_x is None or c["x0"] < min_x:
                    min_x = float(c["x0"])
                prev_c = c
            if cur:
                joined = "".join(cur).strip()
                if joined:
                    p_rows.append((joined, min_x or 0.0))

            tp = doc[pno].get_textpage()
            i_lines = [l.strip() for l in tp.get_text_range(0, tp.count_chars()).splitlines() if l.strip()]
            if len(p_rows) != len(i_lines):
                raise RuntimeError(
                    f"Line count mismatch in {pdf_path.name} p{pno+1}: plumber={len(p_rows)} vs pdfium={len(i_lines)}"
                )
            aligned: list[tuple[str, float]] = []
            for (p_text, row_x), i_text in zip(p_rows, i_lines):
                clean = normalize_odia(dp_align_spaces(p_text, i_text))
                aligned.append((clean, row_x))
            pages_out.append(aligned)
    return pages_out


def is_skip_line(text: str) -> bool:
    for pref in SKIP_LINE_PREFIXES:
        if text.startswith(pref):
            return True
    if re.match(r"^MOCK TEST\s*[–-]\s*\d+\s+Page\s+\d+", text):
        return True
    return False


def format_bilingual_prompt(prompt_lines: list[str]) -> str:
    """Keep English stem together and Odia translation directly on the line below."""
    if len(prompt_lines) <= 1:
        return prompt_lines[0] if prompt_lines else ""

    # Separate contiguous non-Odia/English lead lines from trailing Odia translation lines
    has_odia = [bool(re.search(r"[\u0b00-\u0b7f]", ln)) for ln in prompt_lines]
    if any(has_odia) and not all(has_odia):
        # Find transition from English lines to Odia translation lines
        split_idx = next((idx for idx, flag in enumerate(has_odia) if flag), len(prompt_lines))
        en_part = " ".join(prompt_lines[:split_idx]).strip()
        or_part = " ".join(prompt_lines[split_idx:]).strip()
        if en_part and or_part:
            return f"{en_part}\n{or_part}"
    return " ".join(prompt_lines).strip()


def section_for_qnum(qnum: int) -> str:
    if 1 <= qnum <= 20:
        return SECTION_TITLES["A"]
    if 21 <= qnum <= 35:
        return SECTION_TITLES["B"]
    if 36 <= qnum <= 55:
        return SECTION_TITLES["C"]
    if 56 <= qnum <= 70:
        return SECTION_TITLES["D"]
    if 71 <= qnum <= 85:
        return SECTION_TITLES["E"]
    if 86 <= qnum <= 100:
        return SECTION_TITLES["F"]
    raise ValueError(f"Unexpected question number: {qnum}")


def parse_mock(mock_num: int) -> dict:
    pdf_path = PDF_DIR / f"Mock_Test_{mock_num:02d}.pdf"
    pages = extract_aligned_pages(pdf_path)

    # Locate Answer Key page (100 questions end right before it)
    key_pno = next(i for i, pg in enumerate(pages) if any(ln.startswith("ANSWER KEY") for ln, _ in pg))

    # 1. Parse Questions (pages 0 .. key_pno - 1)
    questions: list[dict] = []
    cur_q: dict | None = None
    in_options = False
    last_left_opt: str | None = None
    last_right_opt: str | None = None
    expected_qnum = 1

    for pno in range(key_pno):
        for text, min_x in pages[pno]:
            if is_skip_line(text):
                continue
            sec_m = re.match(r"^SECTION\s*[–-]\s*([A-F])\s*:", text)
            if sec_m:
                continue

            q_m = re.match(r"^(\d{1,3})\.\s+(.+)$", text)
            if q_m and int(q_m.group(1)) == expected_qnum:
                if cur_q is not None:
                    questions.append(cur_q)
                cur_q = {
                    "num": expected_qnum,
                    "section": section_for_qnum(expected_qnum),
                    "prompt_lines": [q_m.group(2).strip()],
                    "options": {},
                }
                expected_qnum += 1
                in_options = False
                last_left_opt = None
                last_right_opt = None
                continue

            if cur_q is None:
                continue

            opt_matches = list(re.finditer(r"\(([A-D])\)\s*", text))
            if opt_matches and (text.lstrip().startswith("(") or in_options):
                in_options = True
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
                target_lbl = last_left_opt if min_x < 250.0 else last_right_opt
                if not target_lbl:
                    target_lbl = last_right_opt or last_left_opt
                if not target_lbl:
                    raise RuntimeError(f"Orphan option line in Mock {mock_num} Q{cur_q['num']}: {text}")
                cur_q["options"][target_lbl] = f"{cur_q['options'][target_lbl]} {text}".strip()
            else:
                cur_q["prompt_lines"].append(text)

    if cur_q is not None:
        questions.append(cur_q)

    if len(questions) != 100 or [q["num"] for q in questions] != list(range(1, 101)):
        raise RuntimeError(f"Mock {mock_num} extracted {len(questions)} questions")

    # 2. Parse Answer Key (page key_pno)
    key_text = "\n".join(ln for ln, _ in pages[key_pno])
    pairs = re.findall(r"\b(\d{1,3})\s*\(([A-D])\)", key_text)
    answer_key = {int(q): ans for q, ans in pairs}
    if len(answer_key) != 100 or set(answer_key.keys()) != set(range(1, 101)):
        raise RuntimeError(f"Mock {mock_num} answer key incomplete: got {len(answer_key)} items")

    # 3. Parse Explanations & Quick Notes (pages key_pno + 1 .. end)
    explanations: dict[int, tuple[str, str]] = {}
    cur_exp_q: int | None = None
    cur_exp_ans: str | None = None
    cur_exp_lines: list[str] = []

    for pno in range(key_pno + 1, len(pages)):
        for text, _ in pages[pno]:
            if is_skip_line(text):
                continue
            em = re.match(r"^Q\.(\d{1,3})\s*\(([A-D])\)\s*(.+)$", text)
            if em:
                if cur_exp_q is not None and cur_exp_ans is not None:
                    explanations[cur_exp_q] = (cur_exp_ans, " ".join(cur_exp_lines).strip())
                cur_exp_q = int(em.group(1))
                cur_exp_ans = em.group(2)
                cur_exp_lines = [em.group(3).strip()]
            elif cur_exp_q is not None:
                cur_exp_lines.append(text)
    if cur_exp_q is not None and cur_exp_ans is not None:
        explanations[cur_exp_q] = (cur_exp_ans, " ".join(cur_exp_lines).strip())

    # 4. Assemble staged questions & validate every option, key, and glyph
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
            if ": " in exp_body:
                head, detail = exp_body.split(": ", 1)
                explanation = f"Answer: ({correct_lbl}) {head.strip()}\n{detail.strip()}"
            else:
                explanation = f"Answer: ({correct_lbl}) {opts[correct_lbl]}\n{exp_body}"
        else:
            explanation = f"Answer: ({correct_lbl}) {opts[correct_lbl]}"

        prompt = format_bilingual_prompt(q["prompt_lines"])
        # Guard against zero bytes or missing glyph artifacts
        for chk in [prompt, explanation, *opts.values()]:
            if "\x00" in chk or "\ufffd" in chk:
                raise RuntimeError(f"Corrupt glyph found in Mock {mock_num} Q{qnum}: {chk}")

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
            }
        )

    return {
        "slug": slug,
        "title": f"Mixed Mock Test – {mock_num:02d}",
        "description": (
            f"Odisha Police Constable Mixed Chapter Mock Test {mock_num:02d}: 100 bilingual MCQs "
            "(General Knowledge, Computer, Arithmetic, Reasoning, Odia Language, and English Language) · +1 / -0.25 · 120 mins."
        ),
        "durationMins": 120,
        "totalMarks": 100,
        "negativeMarks": 0.25,
        "questions": staged_questions,
    }


def main() -> None:
    tests = [parse_mock(i) for i in range(1, 6)]
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps({"tests": tests}, ensure_ascii=False, indent=2), encoding="utf-8")
    total_qs = sum(len(t["questions"]) for t in tests)
    print(f"Wrote {len(tests)} tests / {total_qs} questions to {OUT_PATH.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
