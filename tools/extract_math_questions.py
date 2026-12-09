#!/usr/bin/env python3
"""Extract four supplied OUSSSC maths PDFs into a validated private question bank."""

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

QUESTION_MARKER = re.compile(r"(?m)^\s*(\d{1,3})\s*$")
OPTION = re.compile(r"\(([A-D])\)\s*")
QUESTION_FILES = [
    {"chapterNo": 1, "chapter": "Number System", "pdf": Path(r"D:\OUSSSC MATH\Ch01_Number_System_300_MCQs.pdf")},
    {"chapterNo": 2, "chapter": "Simplification", "pdf": Path(r"D:\OUSSSC MATH\Ch02_Simplification_300_MCQs.pdf")},
    {"chapterNo": 3, "chapter": "HCF, LCM, Decimals & Fractions", "pdf": Path(r"D:\OUSSSC MATH\Ch03_HCF_LCM_Decimals_Fractions_300_MCQs.pdf")},
    {"chapterNo": 4, "chapter": "Percentage", "pdf": Path(r"D:\OUSSSC MATH\Ch04_Percentage_300_MCQs.pdf")},
    {"chapterNo": 5, "chapter": "Profit and Loss", "pdf": Path(r"D:\OUSSSC MATH\Ch05_Profit_and_Loss_300_MCQs.pdf")},
    {"chapterNo": 6, "chapter": "Ratio and Proportion", "pdf": Path(r"D:\OUSSSC MATH\Ch06_Ratio_and_Proportion_300_MCQs.pdf")},
    {"chapterNo": 7, "chapter": "Profit and Loss", "pdf": ROOT / "private-data" / "pdfs" / "math" / "Ch07_Profit_and_Loss_300_MCQs.pdf", "format": "q_dot"},
    {"chapterNo": 8, "chapter": "Simple Interest", "pdf": ROOT / "private-data" / "pdfs" / "math" / "Ch08_Simple_Interest_300_MCQs.pdf", "format": "q_dot"},
    {"chapterNo": 9, "chapter": "Mensuration", "pdf": ROOT / "private-data" / "pdfs" / "math" / "Ch09_Mensuration_300_MCQs.pdf", "format": "q_dot"},
]
HEADER = re.compile(r"(?m)^\s*Odisha Police Constable 2026\s*\|\s*Maths\s*\|[^\n]*\n?", re.IGNORECASE)
HEADER_QDOT = re.compile(r"(?m)^\s*Maths\s*\|\s*Chapter\s+\d+:[^\n]*\n?", re.IGNORECASE)
PAGE_NO = re.compile(r"(?m)^\s*-\s*\d+\s*-\s*$")
SECTION = re.compile(r"(?m)^\s*SECTION\s+\d+\s*:\s*[^\n]*\n(?:[^\n]*\n)?", re.IGNORECASE)
SECTION_QDOT = re.compile(
    r"(?m)^\s*SECTION\s+[A-E]\s*:[^\n]*\n(?:[^\n]*questions\s*•\s*Q\d+\s+to\s+Q\d+[^\n]*\n?)?",
    re.IGNORECASE,
)
SOLUTION = re.compile(
    r"(?ms)^\s*Q\s*(\d{1,3})\.\s*Ans:\s*\(([A-D])\)\s*([^\n]*)\n?(.*?)(?=^\s*Q\s*\d{1,3}\.\s*Ans:|\Z)",
    re.IGNORECASE,
)


def clean_text(value: str) -> str:
    value = HEADER.sub("", value)
    value = PAGE_NO.sub("", value)
    value = SECTION.sub("", value)
    value = value.replace("\u00a0", " ").replace("\ufffd", "")
    return re.sub(r"[ \t]+", " ", value).strip()


def clean_prompt(value: str) -> str:
    value = clean_text(value)
    lines = [line.strip() for line in value.splitlines() if line.strip()]
    # Page and section headings are editorial matter, not part of the problem.
    if lines and lines[0].lower().startswith("how to use this book"):
        lines = []
    return "\n".join(lines).strip()


def extract_questions(pdf: Any) -> dict[int, dict[str, Any]]:
    result: dict[int, dict[str, Any]] = {}
    for page_index, page in enumerate(pdf.pages):
        text = page.extract_text(x_tolerance=2, y_tolerance=3) or ""
        if re.search(r"(?m)^\s*Answer Key\s*$", text, re.IGNORECASE):
            break
        if page_index < 2:
            continue
        # Math question numbers sit between the stem and the options. Some stems
        # wrap past the number, so parse each (A) block and remove the matching
        # standalone sequence number from the preceding stem text.
        starts = list(re.finditer(r"(?m)^\s*\(A\)", text))
        previous_end = 0
        for start_index, a_start in enumerate(starts):
            next_a = starts[start_index + 1].start() if start_index + 1 < len(starts) else len(text)
            option_block = text[a_start.start():next_a]
            choices = list(OPTION.finditer(option_block))
            if len(choices) < 4 or [item.group(1) for item in choices[:4]] != list("ABCD"):
                continue
            # A new question begins after the prior D choice. Numeric-only
            # lines inside the stem are common (powers, products); require the
            # marker to be the next unused question number.
            gap = text[previous_end:a_start.start()]
            expected = len(result) + 1
            markers = [m for m in QUESTION_MARKER.finditer(gap) if int(m.group(1)) == expected]
            if not markers:
                continue
            marker = markers[-1]
            number = expected
            prompt_region = gap[:marker.start()] + gap[marker.end():]
            prompt = clean_prompt(prompt_region)
            if not prompt:
                raise ValueError(f"Question {number}: prompt is empty on PDF page {page_index + 1}.")
            option_map: dict[str, str] = {}
            for choice_index, choice in enumerate(choices[:4]):
                end = choices[choice_index + 1].start() if choice_index < 3 else (option_block.find("\n", choice.end()) if "\n" in option_block[choice.end():] else len(option_block))
                option_map[choice.group(1)] = clean_text(option_block[choice.end():end])
            if any(not option_map.get(label) for label in "ABCD"):
                raise ValueError(f"Question {number}: one or more answer choices are empty (PDF page {page_index + 1}).")
            result[number] = {"prompt": prompt, "options": option_map, "sourcePage": page_index + 1}
            d_end = choices[3].end()
            d_line_end = option_block.find("\n", d_end)
            previous_end = a_start.start() + (d_line_end + 1 if d_line_end >= 0 else len(option_block))
    if set(result) != set(range(1, 301)):
        missing = sorted(set(range(1, 301)) - set(result))
        raise ValueError(f"Question extraction found {len(result)} items; missing numbers: {missing[:20]}.")
    return result


def extract_answer_key(pdf: Any) -> dict[int, str]:
    pages: list[str] = []
    in_key = False
    for page in pdf.pages:
        text = page.extract_text() or ""
        if re.search(r"(?m)^\s*Answer Key\s*$", text, re.IGNORECASE):
            in_key = True
        if in_key and re.search(r"(?m)^\s*Detailed Solutions\s*$", text, re.IGNORECASE):
            break
        if in_key:
            pages.append(text)
    result = {int(number): label.upper() for number, label in re.findall(r"(?<!\d)(\d{1,3})\.\s*([A-D])\b", "\n".join(pages), re.IGNORECASE)}
    if set(result) != set(range(1, 301)):
        missing = sorted(set(range(1, 301)) - set(result))
        raise ValueError(f"Answer key has {len(result)} entries; missing numbers: {missing[:20]}.")
    return result


def extract_solutions(pdf: Any) -> dict[int, dict[str, str]]:
    pages: list[str] = []
    in_solutions = False
    for page in pdf.pages:
        text = page.extract_text(x_tolerance=2, y_tolerance=3) or ""
        if re.search(r"(?m)^\s*Detailed Solutions\s*$", text, re.IGNORECASE):
            in_solutions = True
        if in_solutions:
            pages.append(text)
    text = "\n".join(pages)
    result: dict[int, dict[str, str]] = {}
    for match in SOLUTION.finditer(text):
        number = int(match.group(1))
        answer_text = clean_text(match.group(3))
        explanation = clean_text(match.group(4))
        if 1 <= number <= 300:
            result[number] = {"label": match.group(2).upper(), "answerText": answer_text, "explanation": explanation}
    if set(result) != set(range(1, 301)):
        missing = sorted(set(range(1, 301)) - set(result))
        raise ValueError(f"Detailed solutions have {len(result)} entries; missing numbers: {missing[:20]}.")
    return result


def normalize_answer(value: str) -> str:
    value = unicodedata.normalize("NFKC", value).casefold()
    return re.sub(r"[\s,]+", "", value)


def clean_qdot_text(value: str) -> str:
    value = HEADER_QDOT.sub("", value)
    value = SECTION_QDOT.sub("", value)
    value = value.replace("\u00a0", " ").replace("\ufffd", "")
    return re.sub(r"[ \t]+", " ", value).strip()


def extract_questions_qdot(pdf: Any) -> dict[int, dict[str, Any]]:
    cleaned_pages: list[str] = []
    source_pages: dict[int, int] = {}
    for page_index, page in enumerate(pdf.pages):
        text = page.extract_text(x_tolerance=2, y_tolerance=3) or ""
        if re.search(r"(?m)^\s*ANSWER KEY\s*$", text, re.IGNORECASE):
            break
        if page_index < 2:
            continue
        cleaned = clean_qdot_text(text)
        for match in re.finditer(r"(?m)^\s*Q(\d{1,3})\.\s*", cleaned):
            num = int(match.group(1))
            if num not in source_pages:
                source_pages[num] = page_index + 1
        cleaned_pages.append(cleaned)

    full_text = "\n".join(cleaned_pages)
    result: dict[int, dict[str, Any]] = {}
    for match in re.finditer(r"(?ms)^\s*Q(\d{1,3})\.\s*(.*?)(?=^\s*Q\d{1,3}\.\s*|\Z)", full_text):
        number = int(match.group(1))
        if not (1 <= number <= 300):
            continue
        body = match.group(2).strip()
        a_match = re.search(r"(?m)^\s*\(A\)", body)
        if not a_match:
            raise ValueError(f"Question {number}: missing option (A).")
        prompt = re.sub(r"\s+", " ", body[:a_match.start()]).strip()
        option_block = body[a_match.start():]
        choices = list(OPTION.finditer(option_block))
        if len(choices) < 4 or [item.group(1) for item in choices[:4]] != list("ABCD"):
            raise ValueError(f"Question {number}: missing options A-D.")
        option_map: dict[str, str] = {}
        for choice_index, choice in enumerate(choices[:4]):
            end = choices[choice_index + 1].start() if choice_index < 3 else len(option_block)
            option_map[choice.group(1)] = re.sub(r"\s+", " ", option_block[choice.end():end]).strip()
        if not prompt or any(not option_map.get(label) for label in "ABCD"):
            raise ValueError(f"Question {number}: empty prompt or option.")
        result[number] = {
            "prompt": prompt,
            "options": option_map,
            "sourcePage": source_pages.get(number, 3),
        }
    if set(result) != set(range(1, 301)):
        missing = sorted(set(range(1, 301)) - set(result))
        raise ValueError(f"Q-dot question extraction found {len(result)} items; missing: {missing[:20]}.")
    return result


def extract_answer_key_qdot(pdf: Any) -> dict[int, str]:
    pages: list[str] = []
    in_key = False
    for page in pdf.pages:
        text = page.extract_text() or ""
        if re.search(r"(?m)^\s*ANSWER KEY\s*$", text, re.IGNORECASE):
            in_key = True
        if in_key and re.search(r"(?m)^\s*ANSWERS WITH EXPLANATIONS\s*$", text, re.IGNORECASE):
            break
        if in_key:
            pages.append(clean_qdot_text(text))
    result = {
        int(number): label.upper()
        for number, label in re.findall(r"(?<!\d)(\d{1,3})\.\s*([A-D])\b", "\n".join(pages), re.IGNORECASE)
    }
    if set(result) != set(range(1, 301)):
        missing = sorted(set(range(1, 301)) - set(result))
        raise ValueError(f"Q-dot answer key has {len(result)} entries; missing: {missing[:20]}.")
    return result


def extract_solutions_qdot(pdf: Any) -> dict[int, dict[str, str]]:
    pages: list[str] = []
    in_solutions = False
    for page in pdf.pages:
        text = page.extract_text(x_tolerance=2, y_tolerance=3) or ""
        if re.search(r"(?m)^\s*ANSWERS WITH EXPLANATIONS\s*$", text, re.IGNORECASE):
            in_solutions = True
        if in_solutions:
            cleaned = clean_qdot_text(text)
            cleaned = re.sub(r"(?m)^\s*ANSWERS WITH EXPLANATIONS\s*$", "", cleaned, flags=re.IGNORECASE)
            cleaned = re.sub(r"(?m)^\s*Understand the method, not just the answer\s*$", "", cleaned, flags=re.IGNORECASE)
            pages.append(cleaned.strip())
    text = "\n".join(pages)
    result: dict[int, dict[str, str]] = {}
    for match in SOLUTION.finditer(text):
        number = int(match.group(1))
        answer_text = re.sub(r"\s+", " ", match.group(3)).strip()
        explanation = re.sub(r"\s+", " ", match.group(4)).strip()
        if 1 <= number <= 300:
            result[number] = {"label": match.group(2).upper(), "answerText": answer_text, "explanation": explanation}
    if set(result) != set(range(1, 301)):
        missing = sorted(set(range(1, 301)) - set(result))
        raise ValueError(f"Q-dot solutions have {len(result)} entries; missing: {missing[:20]}.")
    return result


def extract_chapter(chapter: dict[str, Any]) -> list[dict[str, Any]]:
    source = chapter["pdf"]
    if not source.is_file():
        raise FileNotFoundError(f"PDF not found: {source}")
    with pdfplumber.open(source) as pdf:
        if chapter.get("format") == "q_dot":
            questions = extract_questions_qdot(pdf)
            answer_key = extract_answer_key_qdot(pdf)
            solutions = extract_solutions_qdot(pdf)
        else:
            questions = extract_questions(pdf)
            answer_key = extract_answer_key(pdf)
            solutions = extract_solutions(pdf)

    staged: list[dict[str, Any]] = []
    seen: dict[tuple[str, tuple[str, ...]], int] = {}
    for position in range(1, 301):
        question = questions[position]
        solution = solutions[position]
        if answer_key[position] != solution["label"]:
            raise ValueError(f"Question {position}: key and solution disagree ({answer_key[position]} vs {solution['label']}).")
        answer_text = question["options"][answer_key[position]]
        if normalize_answer(answer_text) != normalize_answer(solution["answerText"]):
            raise ValueError(f"Question {position}: correct choice {answer_text!r} differs from solution answer {solution['answerText']!r}.")
        signature = (normalize_answer(question["prompt"]), tuple(sorted(normalize_answer(value) for value in question["options"].values())))
        if signature in seen:
            raise ValueError(f"Duplicate MCQ at questions {seen[signature]} and {position} in {chapter['chapter']}.")
        seen[signature] = position
        staged.append({
            "id": f"math-ch{chapter['chapterNo']:02d}-q{position:03d}",
            "chapterNo": chapter["chapterNo"],
            "position": position,
            "prompt": question["prompt"],
            "answer": answer_key[position],
            "explanation": solution["explanation"],
            "source": "book",
            "sourcePage": question["sourcePage"],
            "isOriginal": False,
            "options": [{"label": label, "text": question["options"][label], "isCorrect": label == answer_key[position]} for label in "ABCD"],
            "media": [],
        })
    return staged


def main() -> None:
    all_questions: list[dict[str, Any]] = []
    chapters: list[dict[str, Any]] = []
    for chapter in QUESTION_FILES:
        questions = extract_chapter(chapter)
        all_questions.extend(questions)
        chapters.append({
            "chapterNo": chapter["chapterNo"],
            "chapter": chapter["chapter"],
            "total": len(questions),
            "sourcePdf": chapter["pdf"].name,
            "sourcePageRange": [min(q["sourcePage"] for q in questions), max(q["sourcePage"] for q in questions)],
        })
        print(f"{chapter['chapterNo']}. {chapter['chapter']}: 300 questions; answer keys match detailed solutions; no duplicate MCQs.")
    output = ROOT / "private-data" / "imports" / "math-ousssc"
    output.mkdir(parents=True, exist_ok=True)
    bank = {
        "source": "Odisha Police Constable / OUSSSC Mathematics Practice Series",
        "status": "DRAFT_REVIEW_REQUIRED",
        "chapters": chapters,
        "questions": all_questions,
    }
    (output / "questions.json").write_text(json.dumps(bank, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Staged {len(all_questions)} questions at {output}")


if __name__ == "__main__":
    main()
