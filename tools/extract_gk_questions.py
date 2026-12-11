#!/usr/bin/env python3
"""Extract supplied Odisha Police / OUSSSC GK PDFs into a validated private question bank."""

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

PDF_DIR = ROOT / "private-data" / "pdfs" / "gk"

CHAPTER_FILES = [
    {"chapterNo": 1, "chapter": "Economy", "pdf": PDF_DIR / "Ch01_Economy_500_MCQs.pdf"},
    {"chapterNo": 2, "chapter": "General Science", "pdf": PDF_DIR / "Ch02_General_Science_500_MCQs.pdf"},
    {"chapterNo": 3, "chapter": "Geography", "pdf": PDF_DIR / "Ch03_Geography_500_MCQs.pdf"},
    {"chapterNo": 4, "chapter": "History", "pdf": PDF_DIR / "Ch04_History_500_MCQs.pdf"},
    {"chapterNo": 5, "chapter": "Polity", "pdf": PDF_DIR / "Ch05_Polity_500_MCQs.pdf"},
]

EXPECTED_PER_CHAPTER = 500
Q_MARKER_RE = re.compile(r"^Q(\d{1,3})\.$")
ANS_CELL_RE = re.compile(r"^([A-D])\)\s*(.+)$", re.DOTALL)
LEFT_OPT_RE = re.compile(r"^A\)\s*(.+?)\s+C\)\s*(.+)$")
RIGHT_OPT_RE = re.compile(r"^B\)\s*(.+?)\s+D\)\s*(.+)$")
PAGE_FOOTER_RE = re.compile(r"^Page\s+\d+\s+of\s+\d+$", re.IGNORECASE)


def clean_spaces(text: str) -> str:
    text = unicodedata.normalize("NFKC", text)
    return re.sub(r"\s+", " ", text).strip()


def normalize_compare(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", clean_spaces(text).lower())


def find_answers_start(pdf: pdfplumber.PDF) -> int:
    for idx, page in enumerate(pdf.pages):
        txt = page.extract_text() or ""
        if "Answers with Explanations" in txt:
            return idx
    raise ValueError("Could not locate 'Answers with Explanations' section.")


def extract_answers_and_banners(pdf: pdfplumber.PDF, ans_start: int) -> tuple[dict[int, dict[str, str]], set[str]]:
    raw_rows: dict[int, list[str]] = {}
    banners: set[str] = set()
    last_num: int | None = None

    for page in pdf.pages[ans_start:]:
        for table in page.extract_tables():
            for row in table:
                if not row or len(row) < 3:
                    continue
                c0 = clean_spaces(row[0] or "")
                c1 = clean_spaces(row[1] or "") if row[1] is not None else ""
                c2 = clean_spaces(row[2] or "") if row[2] is not None else ""

                if row[0] and row[1] is None and row[2] is None:
                    for line in (row[0] or "").splitlines():
                        s = clean_spaces(line)
                        if s and s != "Answers with Explanations":
                            banners.add(s)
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
                        raw_rows[last_num][0] = clean_spaces(f"{raw_rows[last_num][0]} {c1}")
                    if c2:
                        raw_rows[last_num][1] = clean_spaces(f"{raw_rows[last_num][1]} {c2}")

    if set(raw_rows) != set(range(1, EXPECTED_PER_CHAPTER + 1)):
        missing = sorted(set(range(1, EXPECTED_PER_CHAPTER + 1)) - set(raw_rows))
        raise ValueError(f"Solutions have {len(raw_rows)} entries; missing: {missing[:20]}")

    solutions: dict[int, dict[str, str]] = {}
    for num, (ans_raw, exp_raw) in raw_rows.items():
        match = ANS_CELL_RE.match(ans_raw)
        if not match:
            raise ValueError(f"Solution {num}: cannot parse answer cell {ans_raw!r}")
        if not exp_raw:
            raise ValueError(f"Solution {num}: empty explanation")
        solutions[num] = {
            "label": match.group(1).upper(),
            "answerText": clean_spaces(match.group(2)),
            "explanation": clean_spaces(exp_raw),
        }
    return solutions, banners


def group_rows(words: list[dict[str, Any]]) -> list[list[dict[str, Any]]]:
    rows: list[list[dict[str, Any]]] = []
    for w in sorted(words, key=lambda item: (round(item["top"], 1), item["x0"])):
        if rows and abs(w["top"] - rows[-1][0]["top"]) <= 2.2:
            rows[-1].append(w)
        else:
            rows.append([w])
    return rows


def extract_questions(
    pdf: pdfplumber.PDF,
    ans_start: int,
    banners: set[str],
) -> dict[int, dict[str, Any]]:
    stream: list[tuple[int, float, float, float, str]] = []
    norm_banners = {clean_spaces(b) for b in banners}

    for p_idx in range(ans_start):
        page = pdf.pages[p_idx]
        mid_x = float(page.width) / 2.0
        words = page.extract_words(x_tolerance=2, y_tolerance=2, keep_blank_chars=False)
        for row in group_rows(words):
            row.sort(key=lambda w: w["x0"])
            line_text = clean_spaces(" ".join(w["text"] for w in row))
            row_top = min(w["top"] for w in row)
            if PAGE_FOOTER_RE.match(line_text) and row_top > float(page.height) - 65:
                continue
            if line_text in norm_banners:
                continue
            if p_idx == 0 and (
                line_text.startswith("General Knowledge:")
                or line_text.startswith("All sub-topics")
                or line_text.startswith("500 MCQs")
            ):
                continue
            for w in row:
                stream.append((p_idx, float(w["top"]), float(w["x0"]), mid_x, clean_spaces(w["text"])))

    anchors: list[tuple[int, int]] = []
    for idx, (p_idx, top, x0, _mid, text) in enumerate(stream):
        m = Q_MARKER_RE.match(text)
        if m and x0 < 55:
            anchors.append((idx, int(m.group(1))))

    expected = list(range(1, EXPECTED_PER_CHAPTER + 1))
    found_nums = [num for _, num in anchors]
    if found_nums != expected:
        missing = sorted(set(expected) - set(found_nums))
        raise ValueError(f"Question sequence mismatch: count={len(found_nums)}, missing={missing[:15]}")

    questions: dict[int, dict[str, Any]] = {}
    for a_i, (start_idx, q_num) in enumerate(anchors):
        end_idx = anchors[a_i + 1][0] if a_i + 1 < len(anchors) else len(stream)
        block = stream[start_idx:end_idx]

        opt_idx = None
        for b_i, (_p, _top, x0, _mid, text) in enumerate(block):
            if text == "A)" and x0 < 80:
                opt_idx = b_i
                break
        if opt_idx is None:
            raise ValueError(f"Question {q_num}: could not find option A)")

        opt_page, opt_top, _, _, _ = block[opt_idx]
        prompt_words: list[tuple[int, float, float, str]] = []
        left_words: list[tuple[int, float, float, str]] = []
        right_words: list[tuple[int, float, float, str]] = []

        for b_i, (p_idx, top, x0, mid_x, text) in enumerate(block):
            if b_i == 0:
                continue  # skip "Q<n>."
            if p_idx < opt_page or (p_idx == opt_page and top < opt_top - 2.0):
                prompt_words.append((p_idx, top, x0, text))
            elif x0 < mid_x:
                left_words.append((p_idx, top, x0, text))
            else:
                right_words.append((p_idx, top, x0, text))

        prompt_words.sort(key=lambda t: (t[0], round(t[1] / 2.2) * 2.2, t[2]))
        left_words.sort(key=lambda t: (t[0], round(t[1] / 2.2) * 2.2, t[2]))
        right_words.sort(key=lambda t: (t[0], round(t[1] / 2.2) * 2.2, t[2]))

        prompt = clean_spaces(" ".join(t[3] for t in prompt_words))
        left_str = clean_spaces(" ".join(t[3] for t in left_words))
        right_str = clean_spaces(" ".join(t[3] for t in right_words))

        lm = LEFT_OPT_RE.match(left_str)
        rm = RIGHT_OPT_RE.match(right_str)
        if not lm or not rm:
            raise ValueError(
                f"Question {q_num}: option parse failed.\n  LEFT={left_str!r}\n  RIGHT={right_str!r}"
            )

        questions[q_num] = {
            "prompt": prompt,
            "options": {
                "A": clean_spaces(lm.group(1)),
                "B": clean_spaces(rm.group(1)),
                "C": clean_spaces(lm.group(2)),
                "D": clean_spaces(rm.group(2)),
            },
            "sourcePage": block[0][0] + 1,
        }

    return questions


def extract_chapter(chapter: dict[str, Any]) -> list[dict[str, Any]]:
    source = chapter["pdf"]
    if not source.is_file():
        raise FileNotFoundError(f"PDF not found: {source}")
    with pdfplumber.open(source) as pdf:
        ans_start = find_answers_start(pdf)
        solutions, banners = extract_answers_and_banners(pdf, ans_start)
        questions = extract_questions(pdf, ans_start, banners)

    staged: list[dict[str, Any]] = []
    seen: dict[tuple[str, tuple[str, ...]], int] = {}
    for pos in range(1, EXPECTED_PER_CHAPTER + 1):
        q = questions[pos]
        sol = solutions[pos]
        if not q["prompt"]:
            raise ValueError(f"{chapter['chapter']} Q{pos}: empty prompt")
        for label in "ABCD":
            if not q["options"][label]:
                raise ValueError(f"{chapter['chapter']} Q{pos}: empty option {label}")

        chosen_opt = q["options"][sol["label"]]
        if normalize_compare(chosen_opt) != normalize_compare(sol["answerText"]):
            raise ValueError(
                f"{chapter['chapter']} Q{pos}: option {sol['label']} {chosen_opt!r} "
                f"!= answer key {sol['answerText']!r}"
            )

        sig = (
            normalize_compare(q["prompt"]),
            tuple(sorted(normalize_compare(v) for v in q["options"].values())),
        )
        if sig in seen:
            print(
                f"  WARN {chapter['chapter']}: duplicate signature Q{seen[sig]} & Q{pos}: {q['prompt']!r}"
            )
        else:
            seen[sig] = pos

        staged.append({
            "id": f"gk-ch{chapter['chapterNo']:02d}-q{pos:03d}",
            "chapterNo": chapter["chapterNo"],
            "position": pos,
            "prompt": q["prompt"],
            "answer": sol["label"],
            "explanation": sol["explanation"],
            "source": "book",
            "sourcePage": q["sourcePage"],
            "isOriginal": False,
            "options": [
                {
                    "label": label,
                    "text": q["options"][label],
                    "isCorrect": label == sol["label"],
                }
                for label in "ABCD"
            ],
            "media": [],
        })
    return staged


def main() -> None:
    all_questions: list[dict[str, Any]] = []
    chapters: list[dict[str, Any]] = []
    for chapter in CHAPTER_FILES:
        questions = extract_chapter(chapter)
        all_questions.extend(questions)
        chapters.append({
            "chapterNo": chapter["chapterNo"],
            "chapter": chapter["chapter"],
            "total": len(questions),
            "sourcePdf": chapter["pdf"].name,
            "sourcePageRange": [
                min(q["sourcePage"] for q in questions),
                max(q["sourcePage"] for q in questions),
            ],
        })
        print(
            f"{chapter['chapterNo']}. {chapter['chapter']}: {len(questions)} questions; "
            "all answer keys match PDF solutions."
        )

    output = ROOT / "private-data" / "imports" / "gk-ousssc"
    output.mkdir(parents=True, exist_ok=True)
    bank = {
        "source": "Odisha Police Constable / OUSSSC GK Practice Series",
        "status": "DRAFT_REVIEW_REQUIRED",
        "chapters": chapters,
        "questions": all_questions,
    }
    (output / "questions.json").write_text(
        json.dumps(bank, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(f"Staged {len(all_questions)} GK questions across {len(chapters)} chapters at {output}")


if __name__ == "__main__":
    main()
