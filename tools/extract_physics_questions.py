#!/usr/bin/env python3
"""Extract supplied Odisha Police Communication Constable Physics PDFs into a validated private question bank."""

from __future__ import annotations

import json
import re
import sys
import unicodedata
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".deps"))

try:
    import pdfplumber
except ImportError as exc:
    raise SystemExit("Install PDF tooling with: python -m pip install --target .deps pdfplumber") from exc

PDF_DIR = ROOT / "private-data" / "pdfs" / "physics"
OUT_DIR = ROOT / "private-data" / "imports" / "physics-comm"

CHAPTER_SPECS = [
    {
        "chapterNo": 3,
        "chapter": "Magnetic Effects of Current and Magnetism",
        "layout": "v1",
        "pdf": PDF_DIR / "Physics_Ch3_Magnetic_Effects_300_MCQ.pdf",
    },
    {
        "chapterNo": 4,
        "chapter": "Electromagnetic Induction and Alternating Current",
        "layout": "v1",
        "pdf": PDF_DIR / "Physics_Ch4_EMI_AC_300_MCQ.pdf",
    },
    {
        "chapterNo": 6,
        "chapter": "Dual Nature of Radiation and Matter",
        "layout": "v2",
        "pdf": PDF_DIR / "Ch6_Dual_Nature_300_MCQ_Colour.pdf",
    },
    {
        "chapterNo": 7,
        "chapter": "Atoms and Nuclei",
        "layout": "v2",
        "pdf": PDF_DIR / "Ch7_Atoms_Nuclei_300_MCQ_Colour.pdf",
    },
    {
        "chapterNo": 8,
        "chapter": "Semiconductor Electronics",
        "layout": "v2",
        "pdf": PDF_DIR / "Ch8_Semiconductor_300_MCQ_Colour.pdf",
    },
    {
        "chapterNo": 9,
        "chapter": "EM Waves and Communication Systems",
        "layout": "v2",
        "pdf": PDF_DIR / "Ch9_EM_Communication_300_MCQ_Colour.pdf",
    },
]

EXPECTED_PER_CHAPTER = 300
Q_MARKER_RE = re.compile(r"^Q(\d{1,3})\.?$")
ANS_CELL_RE = re.compile(r"^([A-D])\)\s*(.+)$", re.DOTALL)


SUPERSCRIPT_MAP = str.maketrans("0123456789+-=()ni", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ")
SUBSCRIPT_MAP = str.maketrans("0123456789+-=()", "₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎")


def clean_text(text: str) -> str:
    # Preserve superscripts/subscripts (do NOT use NFKC, which collapses 10⁴ -> 104).
    text = text.replace("\x00", "⊥").replace("\xa0", " ")
    text = unicodedata.normalize("NFC", text)
    return re.sub(r"\s+", " ", text).strip()


def normalize_compare(text: str) -> str:
    # NFKC is only used here so 10⁻¹⁹ and 10-19 compare identically in answer verification.
    nfkc = unicodedata.normalize("NFKC", clean_text(text)).replace("−", "-")
    return re.sub(r"[^a-z0-9]+", "", nfkc.lower())


def find_answers_start(pdf: pdfplumber.PDF) -> int:
    for idx, page in enumerate(pdf.pages):
        txt = page.extract_text() or ""
        if "Answers with Explanations" in txt:
            return idx
    raise ValueError("Could not locate 'Answers with Explanations' section.")


def cluster_lines(words: list[dict[str, Any]], y_tol: float = 4.0) -> list[list[dict[str, Any]]]:
    if not words:
        return []
    # Anchor lines using normal-sized words first so small raised superscripts/subscripts
    # never split into phantom separate lines above or below their formula.
    max_sz = max(w.get("size", 9.0) for w in words)
    base_cutoff = min(8.0, max_sz - 0.5)
    bases = [w for w in words if w.get("size", 9.0) >= base_cutoff]
    scripts = [w for w in words if w.get("size", 9.0) < base_cutoff]
    if not bases:
        bases, scripts = words, []

    ordered_bases = sorted(bases, key=lambda w: (w["bottom"], w["x0"]))
    lines: list[list[dict[str, Any]]] = [[ordered_bases[0]]]
    line_bots: list[float] = [ordered_bases[0]["bottom"]]
    for w in ordered_bases[1:]:
        if abs(w["bottom"] - line_bots[-1]) <= y_tol:
            lines[-1].append(w)
        else:
            lines.append([w])
            line_bots.append(w["bottom"])

    for sw in scripts:
        sw_mid = (sw["top"] + sw["bottom"]) / 2.0
        best_idx = None
        best_dist = 999.0
        for idx, line in enumerate(lines):
            base_mid = sum((bw["top"] + bw["bottom"]) / 2.0 for bw in line) / len(line)
            dist = abs(sw_mid - base_mid)
            if dist < best_dist:
                best_dist = dist
                best_idx = idx
        if best_idx is not None and best_dist <= 7.0:
            lines[best_idx].append(sw)
        else:
            lines.append([sw])

    # Sort lines top-to-bottom and words inside each line strictly left-to-right.
    lines.sort(key=lambda ln: min(w["bottom"] for w in ln))
    for line in lines:
        line.sort(key=lambda w: w["x0"])
    return lines


def join_words(words: list[dict[str, Any]]) -> str:
    if not words:
        return ""
    # Determine baseline bottom & size from regular tokens on this fragment
    sizes = [w.get("size", 9.0) for w in words]
    ref_size = max(sizes)
    base_words = [w for w in words if w.get("size", ref_size) >= ref_size - 0.8]
    ref_bot = (
        sum(w["bottom"] for w in base_words) / len(base_words)
        if base_words
        else words[0]["bottom"]
    )

    out: list[str] = []
    for idx, w in enumerate(words):
        txt = w["text"]
        sz = w.get("size", ref_size)
        is_small = sz <= ref_size - 1.2
        if is_small and out and w["x0"] <= words[idx - 1]["x1"] + 2.5:
            # Raised superscript vs lowered subscript relative to baseline bottom
            if w["bottom"] <= ref_bot - 1.5 and all(ch in "0123456789+-=()ni" for ch in txt):
                out[-1] = out[-1] + txt.translate(SUPERSCRIPT_MAP)
                continue
            if w["bottom"] >= ref_bot + 1.0 and all(ch in "0123456789+-=()" for ch in txt):
                out[-1] = out[-1] + txt.translate(SUBSCRIPT_MAP)
                continue
        out.append(txt)
    return clean_text(" ".join(out))


def extract_v2_answers(pdf: pdfplumber.PDF, ans_start: int) -> dict[int, dict[str, str]]:
    raw_rows: dict[int, list[str]] = {}
    last_num: int | None = None

    for page in pdf.pages[ans_start:]:
        for table in page.extract_tables():
            for row in table:
                if not row or len(row) < 3:
                    continue
                c0 = clean_text(row[0] or "")
                c1 = clean_text(row[1] or "") if row[1] is not None else ""
                c2 = clean_text(row[2] or "") if row[2] is not None else ""

                if row[0] and row[1] is None and row[2] is None:
                    last_num = None
                    continue

                if c0.isdigit():
                    num = int(c0)
                    if 1 <= num <= EXPECTED_PER_CHAPTER:
                        last_num = num
                        raw_rows[num] = [c1, c2]
                    else:
                        last_num = None
                    continue

                if last_num is not None and not c0 and (c1 or c2):
                    if c1:
                        raw_rows[last_num][0] = clean_text(f"{raw_rows[last_num][0]} {c1}")
                    if c2:
                        raw_rows[last_num][1] = clean_text(f"{raw_rows[last_num][1]} {c2}")

    if set(raw_rows) != set(range(1, EXPECTED_PER_CHAPTER + 1)):
        missing = sorted(set(range(1, EXPECTED_PER_CHAPTER + 1)) - set(raw_rows))
        raise ValueError(f"v2 answers have {len(raw_rows)} entries; missing: {missing[:20]}")

    solutions: dict[int, dict[str, str]] = {}
    for num, (ans_raw, exp_raw) in raw_rows.items():
        match = ANS_CELL_RE.match(ans_raw)
        if not match:
            raise ValueError(f"Q{num} unparseable answer cell: {ans_raw!r}")
        exp = exp_raw or f"Correct answer: {match.group(1)}) {clean_text(match.group(2))}"
        solutions[num] = {
            "answer": match.group(1),
            "answerText": clean_text(match.group(2)),
            "explanation": clean_text(exp),
        }
    return solutions


def extract_v1_answers(pdf: pdfplumber.PDF, ans_start: int) -> dict[int, dict[str, str]]:
    entries: dict[int, list[dict[str, Any]]] = {}
    current_num: int | None = None

    for page in pdf.pages[ans_start:]:
        words = page.extract_words(extra_attrs=["fontname", "size"])
        # Filter out page footers and headings ("Answers with Explanations" >=15, topic headers >=10.5)
        body_words = [w for w in words if w["top"] < page.height - 38 and w["size"] < 10.5]
        for line in cluster_lines(body_words, y_tol=3.0):
            first = line[0]
            is_bold = "Bold" in first["fontname"]
            if first["x0"] < 60 and is_bold and first["text"].isdigit():
                num = int(first["text"])
                if 1 <= num <= EXPECTED_PER_CHAPTER:
                    current_num = num
                    entries[current_num] = list(line[1:])
                    continue
            if current_num is not None:
                entries[current_num].extend(line)

    if set(entries) != set(range(1, EXPECTED_PER_CHAPTER + 1)):
        missing = sorted(set(range(1, EXPECTED_PER_CHAPTER + 1)) - set(entries))
        raise ValueError(f"v1 answers have {len(entries)} entries; missing: {missing[:20]}")

    solutions: dict[int, dict[str, str]] = {}
    for num, line_words in entries.items():
        if not line_words:
            raise ValueError(f"v1 empty answer words for Q{num}")
        first_txt = line_words[0]["text"]
        m_lbl = re.match(r"^([A-D])\)$", first_txt)
        if not m_lbl:
            raise ValueError(f"v1 Q{num} expected label A)-D), got {first_txt!r}")
        ans_letter = m_lbl.group(1)

        bold_ans_words: list[dict[str, Any]] = []
        exp_words: list[dict[str, Any]] = []
        in_exp = False
        for w in line_words[1:]:
            if not in_exp and "Bold" in w["fontname"]:
                bold_ans_words.append(w)
            else:
                in_exp = True
                exp_words.append(w)

        ans_text = join_words(bold_ans_words).rstrip(".")
        exp_text = join_words(exp_words) or f"Correct answer: {ans_letter}) {ans_text}"
        solutions[num] = {
            "answer": ans_letter,
            "answerText": ans_text,
            "explanation": exp_text,
        }
    return solutions


def extract_questions_from_pages(
    pdf: pdfplumber.PDF,
    ans_start: int,
    layout: str,
) -> list[dict[str, Any]]:
    questions: list[dict[str, Any]] = []
    header_size_cutoff = 10.8 if layout == "v1" else 9.7

    state = "STEM"  # STEM -> AB -> CD
    stem_lines: list[str] = []
    opt_a: list[str] = []
    opt_b: list[str] = []
    opt_c: list[str] = []
    opt_d: list[str] = []
    q_page: int | None = None
    q_markers_seen: list[int] = []

    def split_left_right_option_line(line: list[dict[str, Any]], left_lbl: str, right_lbl: str) -> tuple[str, str] | None:
        left_idx = None
        right_idx = None
        for idx, w in enumerate(line):
            if left_idx is None and w["text"] == left_lbl and 40 <= w["x0"] <= 70:
                left_idx = idx
            elif left_idx is not None and right_idx is None and w["text"] == right_lbl and 295 <= w["x0"] <= 320:
                right_idx = idx
        if left_idx is None or right_idx is None:
            return None
        return (
            join_words(line[left_idx + 1 : right_idx]),
            join_words(line[right_idx + 1 :]),
        )

    def flush_question() -> None:
        nonlocal state, stem_lines, opt_a, opt_b, opt_c, opt_d, q_page
        num = len(questions) + 1
        prompt = clean_text(" ".join(stem_lines))
        if not prompt:
            raise ValueError(f"Empty prompt at question #{num} (page {q_page})")
        opts = [
            {"label": "A", "text": clean_text(" ".join(opt_a))},
            {"label": "B", "text": clean_text(" ".join(opt_b))},
            {"label": "C", "text": clean_text(" ".join(opt_c))},
            {"label": "D", "text": clean_text(" ".join(opt_d))},
        ]
        for opt in opts:
            if not opt["text"]:
                raise ValueError(f"Empty option {opt['label']} at Q{num} (page {q_page})")
        questions.append(
            {
                "num": num,
                "sourcePage": q_page or 1,
                "prompt": prompt,
                "options": opts,
            }
        )
        state = "STEM"
        stem_lines = []
        opt_a, opt_b, opt_c, opt_d = [], [], [], []
        q_page = None

    for page_idx, page in enumerate(pdf.pages[:ans_start]):
        page_no = page_idx + 1
        words = page.extract_words(extra_attrs=["fontname", "size"])

        # Skip page footer & cover title/subtitle lines on page 1 before first topic/Q1
        filtered: list[dict[str, Any]] = []
        for w in words:
            if w["top"] > page.height - 38:
                continue
            if w["size"] >= header_size_cutoff:
                continue
            if page_no == 1 and layout == "v1" and w["top"] < 145:
                continue
            if page_no == 1 and layout == "v2" and w["top"] < 125:
                continue
            filtered.append(w)

        lines = cluster_lines(filtered, y_tol=3.0)
        for line in lines:
            # Skip sublabels like "24 questions" next to topic headers
            line_text = join_words(line)
            if not line_text:
                continue
            if layout == "v1" and re.fullmatch(r"\d+\s+questions?", line_text, re.IGNORECASE):
                continue

            # Pull out leading Q-number marker if present on this line
            body = line
            if line[0]["x0"] < 75:
                m_q = Q_MARKER_RE.match(line[0]["text"])
                if m_q:
                    q_markers_seen.append(int(m_q.group(1)))
                    body = line[1:]
                    if state == "CD":
                        # Safety: if previous question finished C/D, flush before starting new Q
                        flush_question()
                    if not body:
                        continue

            if not body:
                continue

            # Check for option rows A)/B) or C)/D)
            ab = split_left_right_option_line(body, "A)", "B)")
            if ab is not None:
                if state == "CD":
                    flush_question()
                state = "AB"
                opt_a.append(ab[0])
                opt_b.append(ab[1])
                continue

            cd = split_left_right_option_line(body, "C)", "D)")
            if cd is not None:
                if state != "AB":
                    raise ValueError(f"Page {page_no}: unexpected C)/D) in state {state}: {line_text!r}")
                state = "CD"
                opt_c.append(cd[0])
                opt_d.append(cd[1])
                continue

            # Check if this is wrapped continuation of options in AB or CD state
            # Wait: in STEM after CD, the very first non-Q-marker line could be stem of NEXT question!
            if state == "AB":
                # Could be wrapped continuation of A or B
                left = [w for w in body if w["x0"] < 290]
                right = [w for w in body if w["x0"] >= 290]
                if left:
                    opt_a.append(join_words(left))
                if right:
                    opt_b.append(join_words(right))
                continue

            if state == "CD":
                # Distinguish wrapped continuation of C)/D) from next question's STEM!
                # Option continuations start around x0 ~ 68..70 (left col) or x0 >= 306 (right col), OR inside C/D block;
                # Next question's STEM in v1 starts at x0 ~ 86.4, in v2 starts with Q\d+. (handled above)!
                is_v2_new_q = layout == "v2" and any(w["x0"] < 75 and Q_MARKER_RE.match(w["text"]) for w in line)
                if not is_v2_new_q:
                    first_x = body[0]["x0"]
                    # In v1, stem lines start at x0 >= 83; option C/D wrapped lines start at x0 ~ 69 or x0 >= 305.
                    # Wait: what if v2 has wrapped C/D line starting at x0 ~ 61.7 vs Q\d+. at 49.1? Q\d+. already triggers flush above!
                    if layout == "v2" or first_x < 82 or first_x >= 290:
                        left = [w for w in body if w["x0"] < 290]
                        right = [w for w in body if w["x0"] >= 290]
                        if left:
                            opt_c.append(join_words(left))
                        if right:
                            opt_d.append(join_words(right))
                        continue
                # Otherwise we hit the next question's stem line (centered Q-badge sits on next line in v1)
                flush_question()

            # Now state == "STEM"
            if q_page is None:
                q_page = page_no
            stem_lines.append(join_words(body))

    if state == "CD":
        flush_question()

    if len(questions) != EXPECTED_PER_CHAPTER:
        raise ValueError(f"Expected {EXPECTED_PER_CHAPTER} questions, extracted {len(questions)}")
    if q_markers_seen != list(range(1, EXPECTED_PER_CHAPTER + 1)):
        raise ValueError(f"Question markers out of sequence: count={len(q_markers_seen)}")
    return questions


def build_chapter(spec: dict[str, Any]) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    pdf_path: Path = spec["pdf"]
    if not pdf_path.exists():
        raise FileNotFoundError(f"Missing PDF: {pdf_path}")

    with pdfplumber.open(pdf_path) as pdf:
        ans_start = find_answers_start(pdf)
        raw_qs = extract_questions_from_pages(pdf, ans_start, spec["layout"])
        solutions = (
            extract_v1_answers(pdf, ans_start)
            if spec["layout"] == "v1"
            else extract_v2_answers(pdf, ans_start)
        )

    chapter_no: int = spec["chapterNo"]
    chapter_name: str = spec["chapter"]
    out_questions: list[dict[str, Any]] = []
    mismatches: list[str] = []

    for q in raw_qs:
        num = q["num"]
        sol = solutions[num]
        ans_letter = sol["answer"]
        chosen = next((o for o in q["options"] if o["label"] == ans_letter), None)
        if not chosen:
            raise ValueError(f"Ch{chapter_no} Q{num}: invalid answer {ans_letter}")

        norm_opt = normalize_compare(chosen["text"])
        norm_sol = normalize_compare(sol["answerText"])
        if norm_opt != norm_sol and norm_opt not in norm_sol and norm_sol not in norm_opt:
            mismatches.append(f"Q{num}: opt({ans_letter})={chosen['text']!r} vs key={sol['answerText']!r}")

        qid = f"physics-ch{chapter_no:02d}-q{num:03d}"
        out_questions.append(
            {
                "id": qid,
                "chapterNo": chapter_no,
                "chapter": chapter_name,
                "position": num,
                "prompt": q["prompt"],
                "answer": ans_letter,
                "explanation": sol["explanation"],
                "sourcePage": q["sourcePage"],
                "isOriginal": False,
                "options": [
                    {
                        "label": o["label"],
                        "text": o["text"],
                        "isCorrect": o["label"] == ans_letter,
                    }
                    for o in q["options"]
                ],
            }
        )

    if mismatches:
        print(f"WARN Ch{chapter_no} ({chapter_name}) {len(mismatches)} answer-text mismatches:", file=sys.stderr)
        for item in mismatches[:10]:
            print("  ", item, file=sys.stderr)
        if len(mismatches) > 10:
            raise ValueError(f"Ch{chapter_no} had too many answer-text mismatches ({len(mismatches)}).")

    chapter_meta = {
        "chapterNo": chapter_no,
        "chapter": chapter_name,
        "total": len(out_questions),
    }
    return chapter_meta, out_questions


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    chapters: list[dict[str, Any]] = []
    all_questions: list[dict[str, Any]] = []

    for spec in CHAPTER_SPECS:
        meta, qs = build_chapter(spec)
        chapters.append(meta)
        all_questions.extend(qs)
        print(f"Ch {spec['chapterNo']:02d} ({spec['chapter']}): {len(qs)} MCQs extracted OK")

    payload = {
        "source": "Odisha Communication Constable Physics Practice PDFs (Chapters 3, 4, 6, 7, 8, 9)",
        "chapters": chapters,
        "questions": all_questions,
    }
    out_file = OUT_DIR / "questions.json"
    out_file.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {len(all_questions)} questions across {len(chapters)} chapters to {out_file}")


if __name__ == "__main__":
    main()
