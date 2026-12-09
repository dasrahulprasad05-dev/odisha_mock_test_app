"""Extract the three supplied editable Odia chapter docs into a private JSON bank.

Usage: python tools/extract_odia_questions.py --source-dir "D:/..."
The source documents and generated question bank are kept out of Git.
"""

from __future__ import annotations

import argparse
import json
import re
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

NS = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
FILES = {
    1: ("Odia_Chapter_1_Shabda_Bhed_Editable.docx", "ଶବ୍ଦ ଭେଦ"),
    2: ("Odia_Chapter_2_Linga_Bachana_Purusha_Editable.docx", "ଲିଙ୍ଗ, ବଚନ ଓ ପୁରୁଷ"),
    3: ("Odia_Chapter_3_Bisheshya_Editable.docx", "ବିଶେଷ୍ୟ"),
    4: ("Odia_Ch04_Bisheshana_300MCQ.docx", "ବିଶେଷଣ"),
    5: ("Odia_Ch05_Sarbanama_300MCQ.docx", "ସର୍ବନାମ"),
    6: ("Odia_Ch06_Pratishabda_300MCQ.docx", "ପ୍ରତିଶବ୍ଦ"),
}
ANSWER_RE = re.compile(r"^Q\s*(\d{1,3})\s*\.\s*ଉତ୍ତର\s*:\s*\(([ABCD])\)\s*(.*)$")
ANSWER_KEY_HEADER_RE = re.compile(r"^(?:\(?Answer Key\)?|ଉତ୍ତର\s*ସୂଚୀ(?:\s*\(Answer Key\))?)$")
PDF_PAGE_RE = re.compile(r"^PDF\s*ପୃଷ୍ଠା\s*\d+$")
OPTION_RE = re.compile(r"^([ABCD])\s+(.+)$")
NUMBER_RE = re.compile(r"^(\d{1,3})(.*)$")


def paragraphs(path: Path) -> list[str]:
    with zipfile.ZipFile(path) as archive:
        root = ET.fromstring(archive.read("word/document.xml"))
    result = []
    for paragraph in root.findall(".//w:body/w:p", NS):
        text = "".join(node.text or "" for node in paragraph.findall(".//w:t", NS)).strip()
        if text:
            result.append(text)
    return result


def clean_fragment(value: str) -> str:
    # Some Word paragraphs split the Odia e-sign between adjacent runs/paragraphs.
    value = re.sub(r"^େ\s*", "", value).strip()
    # Collapse doubled Odia vowel signs and duplicate consonants after repha from PDF-to-Word conversion.
    value = re.sub(r"([\u0b3e-\u0b4c])\1+", r"\1", value)
    value = re.sub(r"\u0b30\u0b4d([\u0b15-\u0b39])\1", "\u0b30\u0b4d\\1", value)
    # Correct clear duplicate-character typos found in the supplied editable source.
    return value.replace("ମୂର୍ଖଖତା", "ମୂର୍ଖତା")


def join_odia_parts(existing: str, fragment: str, raw: str) -> str:
    if not existing:
        return fragment
    no_space_split = (
        re.match(r"^େ[^\s]", raw)
        or raw.startswith(("ୈ", "ୋ", "ୌ", "।"))
        or (existing.endswith("ଯେ") and fragment.startswith("ଉଁ"))
        or (existing.endswith("ଦ୍ୟୁ") and fragment.startswith("ତ୍"))
    )
    separator = "" if no_space_split else " "
    return (existing + separator + fragment).strip()


def extract(path: Path, chapter_no: int, chapter_name: str) -> tuple[list[dict], list[str]]:
    source = paragraphs(path)
    question_rows: dict[int, dict] = {}
    explanations: dict[int, list[str]] = {}
    phase = "questions"
    current_question: int | None = None
    current_answer: int | None = None
    answer_index: dict[int, str] = {}
    issues: list[str] = []

    for raw in source:
        if PDF_PAGE_RE.match(raw):
            continue
        line = clean_fragment(raw)
        if not line:
            continue
        if ANSWER_KEY_HEADER_RE.match(line):
            phase = "answer-index"
            current_question = None
            continue
        if phase == "answer-index":
            index_match = re.match(r"^(\d{1,3})\s*[·.:-]\s*([ABCD])$", line)
            if index_match:
                answer_index[int(index_match.group(1))] = index_match.group(2)
                continue
        answer_match = ANSWER_RE.match(line)
        if answer_match:
            phase = "answers"
            current_question = None
            current_answer = int(answer_match.group(1))
            key = current_answer
            if key in question_rows:
                question_rows[key]["answer"] = answer_match.group(2)
                question_rows[key]["answerText"] = clean_fragment(answer_match.group(3))
                explanations[key] = []
                if key in answer_index and answer_index[key] != answer_match.group(2):
                    issues.append(f"Q{key} answer key mismatch: index {answer_index[key]}, explanation {answer_match.group(2)}")
            else:
                issues.append(f"Answer key Q{key} has no question")
            continue

        if phase == "questions":
            match = NUMBER_RE.match(line)
            if match:
                number = int(match.group(1))
                tail = clean_fragment(match.group(2))
                # Ignore cover/title numbers (like 300 MCQ) before Question 1 begins.
                if not question_rows and number != 1:
                    continue
                if 1 <= number <= 300:
                    if number in question_rows:
                        current = question_rows[number]
                        if tail:
                            current["prompt"] += tail
                        current_question = number
                    else:
                        question_rows[number] = {"prompt": tail, "options": []}
                        current_question = number
                    current_answer = None
                    continue
            if not current_question:
                continue
            option_match = OPTION_RE.match(line)
            if current_question and option_match:
                question_rows[current_question]["options"].append({"label": option_match.group(1), "text": clean_fragment(option_match.group(2))})
            elif current_question and not question_rows[current_question]["options"]:
                question_rows[current_question]["prompt"] = join_odia_parts(question_rows[current_question]["prompt"], line, raw)
            elif current_question and question_rows[current_question]["options"]:
                # Continuation text in an option is uncommon but can be present after a Word line wrap.
                last = question_rows[current_question]["options"][-1]
                last["text"] = join_odia_parts(last["text"], line, raw)
            continue

        if current_answer and current_answer in question_rows:
            row = question_rows[current_answer]
            if not explanations.get(current_answer) and (
                (row.get("answerText", "").endswith("ଯେ") and line.startswith("ଉଁ"))
                or (row.get("answerText", "").endswith("ଦ୍ୟୁ") and line.startswith("ତ୍"))
            ):
                row["answerText"] = join_odia_parts(row.get("answerText", ""), line, raw)
            else:
                explanations.setdefault(current_answer, []).append(line)

    questions = []
    for position in range(1, 301):
        row = question_rows.get(position)
        if not row:
            issues.append(f"Missing question {position}")
            continue
        if len(row["options"]) != 4:
            issues.append(f"Q{position} has {len(row['options'])} options")
        labels = [option["label"] for option in row["options"]]
        if labels != ["A", "B", "C", "D"]:
            issues.append(f"Q{position} option labels are {labels}")
        if not row.get("answer"):
            issues.append(f"Q{position} has no answer key")
        elif row["answer"] not in labels:
            issues.append(f"Q{position} answer {row['answer']} does not match its options")
        elif len({option["text"] for option in row["options"]}) != 4:
            issues.append(f"Q{position} repeats an option")
        if not row["prompt"]:
            issues.append(f"Q{position} has no prompt")
        explanation = " ".join(explanations.get(position, [])).strip()
        questions.append({
            "id": f"odia-ch{chapter_no:02d}-q{position:03d}",
            "chapterNo": chapter_no,
            "position": position,
            "prompt": row["prompt"],
            "answer": row.get("answer", ""),
            "explanation": explanation,
            "options": row["options"],
        })
    fingerprints: set[tuple[str, tuple[str, ...]]] = set()
    for question in questions:
        fingerprint = (question["prompt"].strip(), tuple(option["text"].strip() for option in question["options"]))
        if fingerprint in fingerprints:
            issues.append(f"Q{question['position']} duplicates another multiple-choice question")
        fingerprints.add(fingerprint)
    return questions, issues


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source-dir", type=Path, required=True)
    parser.add_argument("--output", type=Path, default=Path("private-data/imports/odia-ousssc/questions.json"))
    args = parser.parse_args()
    existing_bank = json.loads(args.output.read_text(encoding="utf-8")) if args.output.is_file() else {}
    existing_chapters = {ch["chapterNo"]: ch for ch in existing_bank.get("chapters", [])}
    existing_by_chapter: dict[int, list[dict]] = {}
    for q in existing_bank.get("questions", []):
        existing_by_chapter.setdefault(q["chapterNo"], []).append(q)

    chapters, questions, errors = [], [], []
    for number, (filename, title) in FILES.items():
        path = args.source_dir / filename
        if not path.is_file():
            if number in existing_chapters and len(existing_by_chapter.get(number, [])) == 300:
                chapters.append(existing_chapters[number])
                questions.extend(existing_by_chapter[number])
                print(f"Chapter {number}: preserved {len(existing_by_chapter[number])} existing questions")
                continue
            errors.append(f"Missing source document: {path}")
            continue
        imported, chapter_errors = extract(path, number, title)
        chapters.append({"chapterNo": number, "chapter": title, "total": len(imported), "sourceFile": filename})
        questions.extend(imported)
        errors.extend(f"Chapter {number}: {message}" for message in chapter_errors)
        print(f"Chapter {number}: {len(imported)} questions; {len(chapter_errors)} extraction issues")
    if errors:
        print("Extraction stopped; review these issues:")
        print("\n".join(errors[:100]))
        raise SystemExit(1)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps({"source": "User supplied editable Odia chapter documents", "status": "draft-review-required", "chapters": chapters, "questions": questions}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Saved {len(questions)} questions to {args.output}")


if __name__ == "__main__":
    main()
