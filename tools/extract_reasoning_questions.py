#!/usr/bin/env python3
"""Extract supplied OUSSSC / Odisha Police Reasoning PDFs into a validated private question bank."""

from __future__ import annotations

import hashlib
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
    from PIL import Image
except ImportError as exc:
    raise SystemExit("Install PDF tooling with: python -m pip install --target .deps pdfplumber pillow") from exc

OPTION = re.compile(r"\(([A-D])\)\s*")
HEADER_QDOT = re.compile(
    r"Reasoning\s*\|\s*Chapter\s+\d+:[^\n]*?(?:\bPage\s+\d+\b|\n|$)\n?",
    re.IGNORECASE,
)
PAGE_NO_QDOT = re.compile(r"(?m)^\s*Page\s+\d+\s*$", re.IGNORECASE)
SECTION_QDOT = re.compile(
    r"(?m)^\s*SECTION\s+[A-E]\s*:[^\n]*\n(?:[^\n]*(?:questions\s*•\s*Q\d+\s+to\s+Q\d+|Zone|Challenge|Warm-up|Level up|Smart tricks|Real exam)[^\n]*\n?){0,2}",
    re.IGNORECASE,
)
SOLUTION = re.compile(
    r"(?ms)^\s*Q\s*(\d{1,3})\.\s*Ans:\s*\(([A-D])\)[ \t]*([^\n]*)\r?\n?(.*?)(?=^\s*Q\s*\d{1,3}\.\s*Ans:|\Z)",
    re.IGNORECASE,
)

QUESTION_FILES = [
    {"chapterNo": 1, "chapter": "Analogy", "pdf": ROOT / "private-data" / "pdfs" / "reasoning" / "Ch01_Analogy_300_MCQs.pdf"},
    {"chapterNo": 2, "chapter": "Classification", "pdf": ROOT / "private-data" / "pdfs" / "reasoning" / "Ch02_Classification_300_MCQs.pdf"},
    {"chapterNo": 3, "chapter": "Number and Letter Series", "pdf": ROOT / "private-data" / "pdfs" / "reasoning" / "Ch03_Number_and_Letter_Series_300_MCQs.pdf"},
    {"chapterNo": 4, "chapter": "Coding-Decoding", "pdf": ROOT / "private-data" / "pdfs" / "reasoning" / "Ch04_Coding_Decoding_300_MCQs.pdf"},
    {"chapterNo": 5, "chapter": "Blood Relations", "pdf": ROOT / "private-data" / "pdfs" / "reasoning" / "Ch05_Blood_Relations_300_MCQs.pdf"},
    {"chapterNo": 6, "chapter": "Direction Sense", "pdf": ROOT / "private-data" / "pdfs" / "reasoning" / "Ch06_Direction_Sense_300_MCQs.pdf"},
    {"chapterNo": 7, "chapter": "Order and Ranking", "pdf": ROOT / "private-data" / "pdfs" / "reasoning" / "Ch07_Order_and_Ranking_300_MCQs.pdf"},
    {"chapterNo": 8, "chapter": "Pattern Completion", "kind": "figure", "pdf": ROOT / "private-data" / "pdfs" / "reasoning" / "Ch08_Pattern_Completion_300_MCQs.pdf"},
    {"chapterNo": 9, "chapter": "Figure Analogy", "kind": "figure", "pdf": ROOT / "private-data" / "pdfs" / "reasoning" / "Ch09_Figure_Analogy_300_MCQs.pdf"},
]


def normalize_answer(value: str) -> str:
    value = unicodedata.normalize("NFKC", value).casefold()
    return re.sub(r"[\s,]+", "", value)


def clean_qdot_text(value: str) -> str:
    value = HEADER_QDOT.sub("", value)
    value = PAGE_NO_QDOT.sub("", value)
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
        raise ValueError(f"Question extraction found {len(result)} items; missing: {missing[:20]}.")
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
        raise ValueError(f"Answer key has {len(result)} entries; missing: {missing[:20]}.")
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
        raise ValueError(f"Solutions have {len(result)} entries; missing: {missing[:20]}.")
    return result


def extract_figure_questions_qdot(pdf: Any, chapter_no: int, chapter_name: str) -> dict[int, dict[str, Any]]:
    image_dir = ROOT / "private-data" / "question-images" / "reasoning" / f"chapter-{chapter_no:02d}"
    image_dir.mkdir(parents=True, exist_ok=True)
    result: dict[int, dict[str, Any]] = {}
    seen_hashes: dict[str, int] = {}

    for page_index, page in enumerate(pdf.pages):
        raw_text = page.extract_text(x_tolerance=2, y_tolerance=3) or ""
        if re.search(r"(?m)^\s*ANSWER KEY\s*$", raw_text, re.IGNORECASE):
            break
        if page_index < 2:
            continue

        cleaned = clean_qdot_text(raw_text)
        matches = list(re.finditer(r"(?ms)^\s*Q(\d{1,3})\.\s*(.*?)(?=^\s*Q\d{1,3}\.\s*|\Z)", cleaned))
        page_images = sorted(page.images, key=lambda item: float(item["top"]))
        if len(matches) != len(page_images):
            raise ValueError(
                f"{chapter_name} page {page_index + 1}: {len(matches)} questions vs {len(page_images)} images."
            )

        for match, img_meta in zip(matches, page_images):
            number = int(match.group(1))
            if not (1 <= number <= 300):
                raise ValueError(f"{chapter_name} page {page_index + 1}: unexpected question Q{number}.")
            if number in result:
                raise ValueError(f"{chapter_name}: duplicate question Q{number}.")

            prompt = re.sub(r"\s+", " ", match.group(2)).strip()
            if not prompt:
                raise ValueError(f"{chapter_name} Q{number}: empty prompt.")

            w, h = img_meta["srcsize"]
            raw_bytes = img_meta["stream"].get_data()
            if len(raw_bytes) != w * h * 3:
                raise ValueError(
                    f"{chapter_name} Q{number}: expected RGB image ({w}x{h}x3={w*h*3} bytes), got {len(raw_bytes)}."
                )

            digest = hashlib.sha256(raw_bytes).hexdigest()
            if digest in seen_hashes:
                raise ValueError(
                    f"{chapter_name}: duplicate figure image between Q{seen_hashes[digest]} and Q{number}."
                )
            seen_hashes[digest] = number

            pil_img = Image.frombytes("RGB", (w, h), raw_bytes)
            pal_img = pil_img.convert("P", palette=Image.Palette.ADAPTIVE, colors=64)
            storage_key = f"question-images/reasoning/chapter-{chapter_no:02d}/q{number:03d}.png"
            out_path = ROOT / "private-data" / storage_key
            pal_img.save(out_path, format="PNG", optimize=True)

            result[number] = {
                "prompt": prompt,
                "options": {label: f"Figure ({label})" for label in "ABCD"},
                "sourcePage": page_index + 1,
                "media": [
                    {
                        "storageKey": storage_key,
                        "mimeType": "image/png",
                        "altText": f"{chapter_name} Q{number} pattern and answer figures (A) to (D)",
                        "position": 0,
                    }
                ],
            }

    if set(result) != set(range(1, 301)):
        missing = sorted(set(range(1, 301)) - set(result))
        raise ValueError(f"{chapter_name}: figure extraction found {len(result)} items; missing: {missing[:20]}.")
    return result


def extract_chapter(chapter: dict[str, Any]) -> list[dict[str, Any]]:
    source = chapter["pdf"]
    if not source.is_file():
        raise FileNotFoundError(f"PDF not found: {source}")
    is_figure = chapter.get("kind") == "figure"
    with pdfplumber.open(source) as pdf:
        if is_figure:
            questions = extract_figure_questions_qdot(pdf, chapter["chapterNo"], chapter["chapter"])
        else:
            questions = extract_questions_qdot(pdf)
        answer_key = extract_answer_key_qdot(pdf)
        solutions = extract_solutions_qdot(pdf)

    staged: list[dict[str, Any]] = []
    seen: dict[tuple[str, tuple[str, ...]], int] = {}
    for position in range(1, 301):
        question = questions[position]
        solution = solutions[position]
        if answer_key[position] != solution["label"]:
            raise ValueError(f"Question {position}: key and solution disagree ({answer_key[position]} vs {solution['label']}).")
        if not solution["explanation"]:
            raise ValueError(f"Question {position}: missing explanation in {chapter['chapter']}.")
        if not is_figure:
            answer_text = question["options"][answer_key[position]]
            if normalize_answer(answer_text) != normalize_answer(solution["answerText"]):
                raise ValueError(f"Question {position}: choice {answer_text!r} differs from solution answer {solution['answerText']!r}.")
            signature = (
                normalize_answer(question["prompt"]),
                tuple(sorted(normalize_answer(value) for value in question["options"].values())),
            )
            if signature in seen:
                raise ValueError(f"Duplicate MCQ at questions {seen[signature]} and {position} in {chapter['chapter']}.")
            seen[signature] = position
        staged.append({
            "id": f"reasoning-ch{chapter['chapterNo']:02d}-q{position:03d}",
            "chapterNo": chapter["chapterNo"],
            "position": position,
            "prompt": question["prompt"],
            "answer": answer_key[position],
            "explanation": solution["explanation"],
            "source": "book",
            "sourcePage": question["sourcePage"],
            "isOriginal": False,
            "options": [
                {"label": label, "text": question["options"][label], "isCorrect": label == answer_key[position]}
                for label in "ABCD"
            ],
            "media": question.get("media", []),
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
    output = ROOT / "private-data" / "imports" / "reasoning-ousssc"
    output.mkdir(parents=True, exist_ok=True)
    bank = {
        "source": "Odisha Police Constable / OUSSSC Reasoning Practice Series",
        "status": "DRAFT_REVIEW_REQUIRED",
        "chapters": chapters,
        "questions": all_questions,
    }
    (output / "questions.json").write_text(json.dumps(bank, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Staged {len(all_questions)} questions across {len(chapters)} chapters at {output}")


if __name__ == "__main__":
    main()
