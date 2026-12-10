#!/usr/bin/env python3
"""Extract Computer mock test PDFs into a validated private question bank."""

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

QUESTION_FILES = [
    {
        "chapterNo": 1,
        "chapter": "Basics of Computers",
        "pdf": ROOT / "private-data" / "pdfs" / "computer" / "Computer_Ch01_Basics_of_Computers_300MCQ.pdf",
    },
    {
        "chapterNo": 2,
        "chapter": "Computer Hardware and Software",
        "pdf": ROOT / "private-data" / "pdfs" / "computer" / "Computer_Ch02_Hardware_and_Software_300MCQ.pdf",
    },
    {
        "chapterNo": 3,
        "chapter": "Operating Systems",
        "pdf": ROOT / "private-data" / "pdfs" / "computer" / "Computer_Ch03_Operating_Systems_300MCQ.pdf",
    },
    {
        "chapterNo": 4,
        "chapter": "Input and Output Devices",
        "pdf": ROOT / "private-data" / "pdfs" / "computer" / "Computer_Ch04_Input_and_Output_Devices_300MCQ.pdf",
    },
    {
        "chapterNo": 5,
        "chapter": "MS Office Basics",
        "pdf": ROOT / "private-data" / "pdfs" / "computer" / "Computer_Ch05_MS_Office_Basics_300MCQ.pdf",
    },
    {
        "chapterNo": 6,
        "chapter": "Internet and E-mail",
        "pdf": ROOT / "private-data" / "pdfs" / "computer" / "Computer_Ch06_Internet_and_Email_300MCQ.pdf",
    },
    {
        "chapterNo": 7,
        "chapter": "Digital Payment Systems",
        "pdf": ROOT / "private-data" / "pdfs" / "computer" / "Computer_Ch07_Digital_Payment_Systems_300MCQ.pdf",
    },
    {
        "chapterNo": 8,
        "chapter": "Cyber Safety",
        "pdf": ROOT / "private-data" / "pdfs" / "computer" / "Computer_Ch08_Cyber_Safety_300MCQ.pdf",
    },
    {
        "chapterNo": 9,
        "chapter": "Social Media Awareness",
        "pdf": ROOT / "private-data" / "pdfs" / "computer" / "Computer_Ch09_Social_Media_Awareness_300MCQ.pdf",
    },
    {
        "chapterNo": 10,
        "chapter": "Basic Government Digital Services",
        "pdf": ROOT / "private-data" / "pdfs" / "computer" / "Computer_Ch10_Basic_Government_Digital_Services_300MCQ.pdf",
    },
]

SPLIT_X = 290.0
Q_PREFIX = re.compile(r"^Q(\d{1,3})\.\s*", re.IGNORECASE)
OPTION_PREFIX = re.compile(r"^([A-D])\)\s*", re.IGNORECASE)
ANSWER_CELL = re.compile(r"^\s*([A-D])\)\s*(.+)$", re.DOTALL)


def clean_spaces(value: str) -> str:
    value = value.replace("\u00a0", " ").replace("\ufffd", "")
    return re.sub(r"\s+", " ", value).strip()


def normalize_answer(value: str) -> str:
    value = unicodedata.normalize("NFKC", value).casefold()
    return re.sub(r"[\s,]+", "", value)


def join_words(words: list[dict[str, Any]]) -> str:
    if not words:
        return ""
    words_sorted = sorted(words, key=lambda w: (round(w["top"], 1), w["x0"]))
    return clean_spaces(" ".join(w["text"] for w in words_sorted))


def card_intervals(page: Any) -> list[tuple[float, float]]:
    seen: set[tuple[int, int]] = set()
    intervals: list[tuple[float, float]] = []
    for rect in page.rects:
        if rect["width"] > 450 and 25 < rect["height"] < 180:
            key = (round(rect["top"]), round(rect["bottom"]))
            if key not in seen:
                seen.add(key)
                intervals.append((float(rect["top"]), float(rect["bottom"])))
    intervals.sort()
    return intervals


def extract_questions(pdf: Any) -> dict[int, dict[str, Any]]:
    result: dict[int, dict[str, Any]] = {}
    for page_index, page in enumerate(pdf.pages):
        words = page.extract_words(x_tolerance=2, y_tolerance=3) or []
        if not words:
            continue
        page_text_head = " ".join(w["text"] for w in words[:10])
        if page_text_head.startswith("Answers with Explanations") or (page_index >= 20 and words[0]["text"].isdigit()):
            break

        intervals = card_intervals(page)
        for top, bottom in intervals:
            card_words = [
                w for w in words if top - 1.0 <= ((w["top"] + w["bottom"]) / 2.0) <= bottom + 1.0
            ]
            if not card_words:
                continue
            card_words.sort(key=lambda w: (round(w["top"], 1), w["x0"]))
            first_text = clean_spaces(" ".join(w["text"] for w in card_words[:3]))
            q_match = Q_PREFIX.match(first_text)
            if not q_match:
                continue

            number = int(q_match.group(1))
            a_markers = [w for w in card_words if w["text"] == "A)" and w["x0"] < SPLIT_X]
            c_markers = [w for w in card_words if w["text"] == "C)" and w["x0"] < SPLIT_X]
            if not a_markers or not c_markers:
                raise ValueError(f"Question {number}: missing A)/C) option markers on page {page_index + 1}.")

            a_top = a_markers[0]["top"]
            c_top = c_markers[0]["top"]

            prompt_words = [w for w in card_words if w["top"] < a_top - 2.0]
            prompt_raw = join_words(prompt_words)
            prompt = Q_PREFIX.sub("", prompt_raw, count=1).strip()
            if not prompt:
                raise ValueError(f"Question {number}: empty prompt on page {page_index + 1}.")

            row1_words = [w for w in card_words if a_top - 2.0 <= w["top"] < c_top - 2.0]
            row2_words = [w for w in card_words if w["top"] >= c_top - 2.0]

            raw_options = {
                "A": join_words([w for w in row1_words if w["x0"] < SPLIT_X]),
                "B": join_words([w for w in row1_words if w["x0"] >= SPLIT_X]),
                "C": join_words([w for w in row2_words if w["x0"] < SPLIT_X]),
                "D": join_words([w for w in row2_words if w["x0"] >= SPLIT_X]),
            }

            options: dict[str, str] = {}
            for label, text in raw_options.items():
                match = OPTION_PREFIX.match(text)
                if not match or match.group(1).upper() != label:
                    raise ValueError(
                        f"Question {number}: unexpected option {label} text {text!r} on page {page_index + 1}."
                    )
                cleaned = OPTION_PREFIX.sub("", text, count=1).strip()
                if not cleaned:
                    raise ValueError(f"Question {number}: empty option {label} on page {page_index + 1}.")
                options[label] = cleaned

            result[number] = {
                "prompt": prompt,
                "options": options,
                "sourcePage": page_index + 1,
            }

    if set(result) != set(range(1, 301)):
        missing = sorted(set(range(1, 301)) - set(result))
        raise ValueError(f"Question extraction found {len(result)} items; missing numbers: {missing[:20]}.")
    return result


def extract_solutions(pdf: Any) -> dict[int, dict[str, str]]:
    result: dict[int, dict[str, str]] = {}
    in_answers = False
    for page_index, page in enumerate(pdf.pages):
        tables = page.extract_tables() or []
        if not in_answers:
            text_head = (page.extract_text() or "")[:120]
            if "Answers with Explanations" in text_head:
                in_answers = True
        if not in_answers:
            continue
        for table in tables:
            for row in table:
                if not row or len(row) < 3:
                    continue
                num_raw = (row[0] or "").strip()
                if not num_raw.isdigit():
                    continue
                number = int(num_raw)
                ans_raw = clean_spaces(row[1] or "")
                expl = clean_spaces(row[2] or "")
                match = ANSWER_CELL.match(ans_raw)
                if not match:
                    raise ValueError(
                        f"Question {number}: malformed answer cell {ans_raw!r} on page {page_index + 1}."
                    )
                if not expl:
                    raise ValueError(f"Question {number}: missing explanation on page {page_index + 1}.")
                result[number] = {
                    "label": match.group(1).upper(),
                    "answerText": clean_spaces(match.group(2)),
                    "explanation": expl,
                }
    if set(result) != set(range(1, 301)):
        missing = sorted(set(range(1, 301)) - set(result))
        raise ValueError(f"Answers/explanations extracted {len(result)} items; missing numbers: {missing[:20]}.")
    return result


def extract_chapter(chapter: dict[str, Any]) -> list[dict[str, Any]]:
    source = chapter["pdf"]
    if not source.is_file():
        raise FileNotFoundError(f"PDF not found: {source}")
    with pdfplumber.open(source) as pdf:
        questions = extract_questions(pdf)
        solutions = extract_solutions(pdf)

    staged: list[dict[str, Any]] = []
    seen: dict[tuple[str, tuple[str, ...]], int] = {}
    for position in range(1, 301):
        question = questions[position]
        solution = solutions[position]
        label = solution["label"]
        answer_text = question["options"][label]
        if normalize_answer(answer_text) != normalize_answer(solution["answerText"]):
            raise ValueError(
                f"Question {position}: option {label} {answer_text!r} differs from answer table {solution['answerText']!r}."
            )
        signature = (
            normalize_answer(question["prompt"]),
            tuple(sorted(normalize_answer(value) for value in question["options"].values())),
        )
        if signature in seen:
            raise ValueError(f"Duplicate MCQ at questions {seen[signature]} and {position} in {chapter['chapter']}.")
        seen[signature] = position
        staged.append(
            {
                "id": f"computer-ch{chapter['chapterNo']:02d}-q{position:03d}",
                "chapterNo": chapter["chapterNo"],
                "position": position,
                "prompt": question["prompt"],
                "answer": label,
                "explanation": solution["explanation"],
                "source": "book",
                "sourcePage": question["sourcePage"],
                "isOriginal": False,
                "options": [
                    {
                        "label": opt_label,
                        "text": question["options"][opt_label],
                        "isCorrect": opt_label == label,
                    }
                    for opt_label in "ABCD"
                ],
                "media": [],
            }
        )
    return staged


def main() -> None:
    all_questions: list[dict[str, Any]] = []
    chapters: list[dict[str, Any]] = []
    for chapter in QUESTION_FILES:
        questions = extract_chapter(chapter)
        all_questions.extend(questions)
        chapters.append(
            {
                "chapterNo": chapter["chapterNo"],
                "chapter": chapter["chapter"],
                "total": len(questions),
                "sourcePdf": chapter["pdf"].name,
                "sourcePageRange": [
                    min(q["sourcePage"] for q in questions),
                    max(q["sourcePage"] for q in questions),
                ],
            }
        )
        print(
            f"{chapter['chapterNo']}. {chapter['chapter']}: {len(questions)} questions; answer keys match explanations; no duplicate MCQs."
        )
    output = ROOT / "private-data" / "imports" / "computer-police"
    output.mkdir(parents=True, exist_ok=True)
    bank = {
        "source": "Odisha Police Constable 2026 Computer Practice Series",
        "status": "DRAFT_REVIEW_REQUIRED",
        "chapters": chapters,
        "questions": all_questions,
    }
    (output / "questions.json").write_text(json.dumps(bank, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Staged {len(all_questions)} questions at {output}")


if __name__ == "__main__":
    main()
