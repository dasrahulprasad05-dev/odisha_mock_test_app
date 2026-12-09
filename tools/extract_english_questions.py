#!/usr/bin/env python3
"""Extract the current English chapter PDFs into a checked, draft JSON bank."""

from __future__ import annotations

import json
import re
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".deps"))

try:
    import pdfplumber
except ImportError as exc:
    raise SystemExit("Install PDF tooling with: python -m pip install --target .deps pdfplumber") from exc

QUESTION_START = re.compile(
    r"(?m)^\s*(\d{1,3})\s+(?=(?:What is|What does|Choose|Fill|Select|Which|Identify|Pick|Complete|Match|The word|For each|In the|Among))",
    re.IGNORECASE,
)
OPTION = re.compile(r"\(([A-D])\)\s*", re.IGNORECASE)
ANSWER = re.compile(r"(?m)^\s*(\d{1,3})\s+Answer:\s*\(([A-D])\)\s*([^\n]*)", re.IGNORECASE)
FOCUS_WORD = re.compile(r"(?:^|\n)\s*([A-Za-z][A-Za-z\-']*)\s*(?:=|means?\b|is\b)", re.IGNORECASE)
FOOTER = re.compile(r"Practice smart\. Revise the explanations\.\s*Page\s*\d+", re.IGNORECASE)
PART_HEADING = re.compile(r"(?m)^Part\s+[A-Z]\s*[-–]\s*[^\n]+")
QUESTION_FILES = [
    {"chapterNo": 1, "chapter": "Vocabulary", "pdf": Path(r"D:\ENGLISH OUSSSC\English_01_Vocabulary_300MCQ.pdf")},
    {"chapterNo": 2, "chapter": "Synonyms & Antonyms", "pdf": Path(r"D:\ENGLISH OUSSSC\English_02_Synonyms_and_Antonyms_300MCQ.pdf")},
    {"chapterNo": 3, "chapter": "One-Word Substitution", "pdf": Path(r"D:\ENGLISH OUSSSC\English_03_One-Word_Substitution_300MCQ.pdf")},
    {"chapterNo": 4, "chapter": "Idioms, Phrases & Proverbs", "pdf": Path(r"D:\ENGLISH OUSSSC\English_04_Idioms_Phrases_and_Proverbs_300MCQ.pdf")},
    {"chapterNo": 6, "chapter": "Articles & Determiners", "pdf": Path(r"D:\ENGLISH OUSSSC\English_06_Articles_and_Determiners_300MCQ.pdf")},
    {"chapterNo": 7, "chapter": "Prepositions", "pdf": Path(r"D:\ENGLISH OUSSSC\English_07_Prepositions_300MCQ.pdf")},
    {"chapterNo": 8, "chapter": "Tenses", "pdf": Path(r"D:\ENGLISH OUSSSC\English_08_Tenses_300MCQ.pdf")},
]


def clean_section_text(text: str) -> str:
    text = FOOTER.sub("", text)
    text = PART_HEADING.sub("", text)
    text = text.replace("\u00a0", " ").replace("\ufffd", "")
    return re.sub(r"[ \t]+", " ", text).strip()


def extract_questions(pdf: Any) -> dict[int, dict[str, Any]]:
    result: dict[int, dict[str, Any]] = {}
    for page_index in range(2, len(pdf.pages)):
        page = pdf.pages[page_index]
        text = page.extract_text(x_tolerance=2, y_tolerance=3) or ""
        if re.search(r"(?m)^Answer Key\s*$", text, re.IGNORECASE):
            break
        markers = list(QUESTION_START.finditer(text))
        for index, marker in enumerate(markers):
            number = int(marker.group(1))
            if not 1 <= number <= 300 or number in result:
                continue
            block_end = markers[index + 1].start() if index + 1 < len(markers) else len(text)
            block = clean_section_text(text[marker.end():block_end])
            matches = list(OPTION.finditer(block))
            if len(matches) != 4:
                raise ValueError(f"Question {number}: expected 4 options, found {len(matches)} (PDF page {page_index + 1}).")
            prompt = clean_section_text(block[:matches[0].start()])
            option_map: dict[str, str] = {}
            for choice_index, option_match in enumerate(matches):
                next_start = matches[choice_index + 1].start() if choice_index + 1 < len(matches) else len(block)
                option_map[option_match.group(1).upper()] = clean_section_text(block[option_match.end():next_start])
            if set(option_map) != set("ABCD") or not prompt or any(not option_map[key] for key in "ABCD"):
                raise ValueError(f"Question {number}: incomplete prompt or answer options.")
            result[number] = {"prompt": prompt, "options": option_map, "sourcePage": page_index + 1}
    if set(result) != set(range(1, 301)):
        missing = sorted(set(range(1, 301)) - set(result))
        raise ValueError(f"Question extraction found {len(result)} items; missing numbers: {missing[:20]}.")
    return result


def extract_answer_key(pdf: Any) -> dict[int, str]:
    pages: list[str] = []
    in_key = False
    for page in pdf.pages:
        text = page.extract_text() or ""
        if re.search(r"(?m)^Answer Key\s*$", text, re.IGNORECASE):
            in_key = True
        if in_key and re.search(r"(?m)^Detailed Explanations\s*$", text, re.IGNORECASE):
            break
        if in_key:
            pages.append(text)
    result: dict[int, str] = {}
    for number, label in re.findall(r"(?<!\w)(\d{1,3})\s+\(([A-D])\)", "\n".join(pages), re.IGNORECASE):
        result[int(number)] = label.upper()
    if set(result) != set(range(1, 301)):
        raise ValueError(f"Answer key has {len(result)} entries; expected 300.")
    return result


def extract_explanations(pdf: Any) -> dict[int, dict[str, str]]:
    result: dict[int, dict[str, str]] = {}
    in_explanations = False
    for page in pdf.pages:
        text = page.extract_text(x_tolerance=2, y_tolerance=3) or ""
        if re.search(r"(?m)^Detailed Explanations\s*$", text, re.IGNORECASE):
            in_explanations = True
        if not in_explanations:
            continue
        markers = list(ANSWER.finditer(text))
        for index, marker in enumerate(markers):
            number = int(marker.group(1))
            block_end = markers[index + 1].start() if index + 1 < len(markers) else len(text)
            clue = clean_section_text(marker.group(3) + " " + text[marker.end():block_end])
            if 1 <= number <= 300:
                result[number] = {"label": marker.group(2).upper(), "clue": clue}
    if set(result) != set(range(1, 301)):
        missing = sorted(set(range(1, 301)) - set(result))
        raise ValueError(f"Detailed explanations have {len(result)} entries; missing: {missing[:20]}.")
    return result


def normalize(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", value.lower()).strip()


def locate_focus(prompt: str, focus_word: str, chapter_no: int) -> str | None:
    match = re.search(rf"(?<!\w){re.escape(focus_word)}(?!\w)", prompt, re.IGNORECASE)
    if match:
        return match.group(0)
    if chapter_no != 4:
        return None
    irregular = {
        "take": {"takes", "took", "taken"}, "win": {"wins", "won"}, "go": {"goes", "went", "gone"},
        "break": {"breaks", "broke", "broken"}, "bury": {"buries", "buried"}, "keep": {"keeps", "kept"},
        "come": {"comes", "came"}, "run": {"runs", "ran"}, "give": {"gives", "gave", "given"},
        "make": {"makes", "made"}, "hold": {"holds", "held"}, "stand": {"stands", "stood"},
        "say": {"says", "said"}, "catch": {"catches", "caught"}, "pay": {"pays", "paid"},
        "bring": {"brings", "brought"}, "leave": {"leaves", "left"}, "fall": {"falls", "fell", "fallen"},
        "put": {"puts"}, "set": {"sets"}, "hit": {"hits"}, "let": {"lets"}, "beat": {"beats"},
        "burn": {"burns", "burnt", "burned"}, "sit": {"sits", "sat"}, "add": {"adds", "added"},
        "get": {"gets", "got", "gotten"}, "have": {"has", "had"}, "do": {"does", "did", "done"},
        "see": {"sees", "saw", "seen"}, "know": {"knows", "knew", "known"}, "drive": {"drives", "drove", "driven"},
    }

    def equivalent(expected: str, actual: str) -> bool:
        expected, actual = expected.lower().replace("’", "'"), actual.lower().replace("’", "'")
        if expected == actual or {expected, actual} <= {"one's", "someone's", "somebody's", "his", "her", "their", "my", "your"}:
            return True
        if actual in irregular.get(expected, set()) or expected in irregular.get(actual, set()):
            return True
        if len(expected) > 3:
            stems = {expected, expected + "s", expected + "ed", expected + "d", expected + "ing"}
            if expected.endswith("e"):
                stems.add(expected[:-1] + "ing")
            if expected.endswith("y"):
                stems.update({expected[:-1] + "ies", expected[:-1] + "ied"})
            if actual in stems:
                return True
        return False

    target = re.findall(r"[A-Za-z]+(?:['’][A-Za-z]+)?", focus_word)
    words = list(re.finditer(r"[A-Za-z]+(?:['’][A-Za-z]+)?", prompt))
    for start in range(len(words) - len(target) + 1):
        window = words[start:start + len(target)]
        if all(equivalent(expected, found.group(0)) for expected, found in zip(target, window)):
            return prompt[window[0].start():window[-1].end()]
    return None


def extract_chapter(chapter: dict[str, Any]) -> list[dict[str, Any]]:
    source = chapter["pdf"]
    if not source.is_file():
        raise FileNotFoundError(f"PDF not found: {source}")
    with pdfplumber.open(source) as pdf:
        questions = extract_questions(pdf)
        answer_key = extract_answer_key(pdf)
        explanations = extract_explanations(pdf)

    staged: list[dict[str, Any]] = []
    seen: dict[tuple[str, tuple[str, ...]], int] = {}
    for position in range(1, 301):
        question = questions[position]
        label = answer_key[position]
        explanation = explanations[position]
        if label != explanation["label"]:
            raise ValueError(f"Question {position}: answer key and explanation disagree ({label} vs {explanation['label']}).")
        answer_text = question["options"][label]
        clue_answer = explanation["clue"].split(". ", 1)[0]
        if normalize(answer_text) != normalize(clue_answer) and normalize(answer_text) not in normalize(explanation["clue"]):
            raise ValueError(f"Question {position}: answer option does not match explanation: {answer_text!r} vs {explanation['clue']!r}.")
        signature = (normalize(question["prompt"]), tuple(sorted(normalize(value) for value in question["options"].values())))
        if signature in seen:
            raise ValueError(f"Duplicate multiple-choice item: questions {seen[signature]} and {position} in {chapter['chapter']}.")
        seen[signature] = position
        options = [
            {"label": key, "text": question["options"][key], "isCorrect": key == label}
            for key in "ABCD"
        ]
        focus_word = None
        prompt = question["prompt"]
        chapter_no = chapter["chapterNo"]
        if chapter_no == 2 and "highlighted word" in prompt.lower():
            match = FOCUS_WORD.search(explanation["clue"])
            if not match:
                raise ValueError(f"Question {position}: highlighted word is missing from its explanation.")
            focus_word = match.group(1)
        elif chapter_no in (1, 3):
            match = re.search(r"\bword\s+([A-Za-z][A-Za-z'-]*)\s*\?", prompt, re.IGNORECASE)
            if match:
                focus_word = match.group(1)
            elif chapter_no == 3 and ("underlined words" in prompt.lower() or "one-word substitute for:" in prompt.lower()):
                focus_word = prompt.split("\n", 1)[1].strip() if "\n" in prompt else None
        elif chapter_no == 4:
            if "highlighted expression" in prompt.lower():
                match = re.search(r"\bHere\s+(.+?)\s+means\b", explanation["clue"], re.IGNORECASE)
                if not match:
                    match = re.search(r"(?:^|\n)\s*([^\n=]{2,100}?)\s*=", explanation["clue"])
                if not match:
                    raise ValueError(f"Question {position}: highlighted expression is missing from its explanation.")
                focus_word = re.sub(r"^(?:a|an|the)\s+", "", match.group(1).strip(), flags=re.IGNORECASE)
            else:
                match = re.search(r"(?:idiom|expression):\s*([^\n]+)", prompt, re.IGNORECASE)
                if match:
                    focus_word = match.group(1).strip()
                elif "proverb:" in prompt.lower() or "has this meaning?" in prompt.lower():
                    focus_word = prompt.split("\n", 1)[1].strip() if "\n" in prompt else None
                elif "complete the proverb:" in prompt.lower():
                    focus_word = prompt.split("\n", 1)[1].strip() if "\n" in prompt else None
        elif chapter_no == 8 and "underlined verb phrase" in prompt.lower():
            match = re.search(r"(?:^|\n)\s*([^\n=]{2,80}?)\s*=", explanation["clue"])
            if not match:
                raise ValueError(f"Question {position}: underlined verb phrase is missing from its explanation.")
            focus_word = match.group(1).strip()
        if focus_word:
            located = locate_focus(prompt, focus_word, chapter_no)
            if not located:
                raise ValueError(f"Question {position}: target word {focus_word!r} is not in its sentence.")
            focus_word = located
        staged.append({
            "id": f"english-ch{chapter['chapterNo']:02d}-q{position:03d}",
            "chapterNo": chapter["chapterNo"],
            "position": position,
            "prompt": question["prompt"],
            "focusWord": focus_word,
            "answer": label,
            "explanation": explanation["clue"],
            "source": "book",
            "sourcePage": question["sourcePage"],
            "isOriginal": False,
            "options": options,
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
            "sourcePageRange": [
                min(question["sourcePage"] for question in questions),
                max(question["sourcePage"] for question in questions),
            ],
        })
        print(f"{chapter['chapterNo']}. {chapter['chapter']}: {len(questions)} questions; answer keys and clues agree; no duplicate MCQs.")

    output = ROOT / "private-data" / "imports" / "english-ousssc"
    output.mkdir(parents=True, exist_ok=True)
    bank = {
        "source": "Odisha Police Constable / OUSSSC English Practice Series",
        "status": "DRAFT_REVIEW_REQUIRED",
        "chapters": chapters,
        "questions": all_questions,
    }
    (output / "questions.json").write_text(json.dumps(bank, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Staged {len(all_questions)} questions at {output}")


if __name__ == "__main__":
    main()
