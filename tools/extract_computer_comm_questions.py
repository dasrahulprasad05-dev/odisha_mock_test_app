#!/usr/bin/env python3
"""Extract supplied Odisha Police Communication Constable Computer Science PDFs into a validated private question bank."""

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

PDF_DIR = ROOT / "private-data" / "pdfs" / "computer-comm"
OUT_DIR = ROOT / "private-data" / "imports" / "computer-comm"

CHAPTER_SPECS = [
    {
        "chapterNo": 1,
        "chapter": "Computer Fundamentals",
        "pdf": PDF_DIR / "CS_Ch01_Computer_Fundamentals_300_MCQ.pdf",
        "layout": "series12",
    },
    {
        "chapterNo": 2,
        "chapter": "Hardware and Software",
        "pdf": PDF_DIR / "CS_Ch02_Hardware_and_Software_300_MCQ.pdf",
        "layout": "series12",
    },
    {
        "chapterNo": 3,
        "chapter": "Operating Systems",
        "pdf": PDF_DIR / "CS_Ch03_Operating_Systems_300_MCQ.pdf",
        "layout": "series12",
    },
    {
        "chapterNo": 4,
        "chapter": "Data and Number Systems",
        "pdf": PDF_DIR / "CS_Ch04_Data_and_Number_Systems_300_MCQ.pdf",
        "layout": "series12",
    },
    {
        "chapterNo": 5,
        "chapter": "Programming Fundamentals (C and Python)",
        "pdf": PDF_DIR / "CS_Ch05_Programming_Fundamentals_300_MCQ.pdf",
    },
    {
        "chapterNo": 6,
        "chapter": "Algorithms and Flowcharts",
        "pdf": PDF_DIR / "CS_Ch06_Algorithms_and_Flowcharts_300_MCQ.pdf",
    },
    {
        "chapterNo": 7,
        "chapter": "Problem Solving Techniques",
        "pdf": PDF_DIR / "CS_Ch07_Problem_Solving_Techniques_300_MCQ.pdf",
    },
    {
        "chapterNo": 8,
        "chapter": "Data Structures: Arrays, Stacks and Queues",
        "pdf": PDF_DIR / "CS_Ch08_Data_Structures_300_MCQ.pdf",
    },
    {
        "chapterNo": 9,
        "chapter": "Database Concepts: Tables, Keys, Queries",
        "pdf": PDF_DIR / "CS_Ch09_Database_Concepts_300_MCQ.pdf",
    },
    {
        "chapterNo": 10,
        "chapter": "Computer Networks and Internet",
        "pdf": PDF_DIR / "CS_Ch10_Computer_Networks_300_MCQ.pdf",
    },
    {
        "chapterNo": 11,
        "chapter": "Cyber Security and Information Security",
        "pdf": PDF_DIR / "CS_Ch11_Cyber_Security_300_MCQ.pdf",
    },
    {
        "chapterNo": 12,
        "chapter": "Digital Communication Systems",
        "pdf": PDF_DIR / "CS_Ch12_Digital_Communication_300_MCQ.pdf",
    },
]

EXPECTED_PER_CHAPTER = 300
EXP_START_RE = re.compile(r"^Q(\d{1,3})\.\s+Ans\s+\(([A-D])\)\s+(.+)$")


def clean_text(text: str) -> str:
    text = text.replace("\xa0", " ")
    text = unicodedata.normalize("NFC", text)
    return re.sub(r"\s+", " ", text).strip()


def join_words(words: list[dict[str, Any]]) -> str:
    return clean_text(" ".join(w["text"] for w in words))


def cluster_lines(words: list[dict[str, Any]], y_tol: float = 3.2) -> list[list[dict[str, Any]]]:
    if not words:
        return []
    ordered = sorted(words, key=lambda w: (w["top"], w["x0"]))
    lines: list[list[dict[str, Any]]] = []
    cur: list[dict[str, Any]] = [ordered[0]]
    cur_y = ordered[0]["top"]
    for w in ordered[1:]:
        if abs(w["top"] - cur_y) <= y_tol:
            cur.append(w)
        else:
            lines.append(sorted(cur, key=lambda item: item["x0"]))
            cur = [w]
            cur_y = w["top"]
    if cur:
        lines.append(sorted(cur, key=lambda item: item["x0"]))
    return lines


def find_section_starts(pdf: pdfplumber.PDF) -> tuple[int, int]:
    key_idx: int | None = None
    exp_idx: int | None = None
    for idx, page in enumerate(pdf.pages):
        txt = page.extract_text() or ""
        if key_idx is None and "ANSWER KEY" in txt:
            key_idx = idx
        if exp_idx is None and "Explanations:" in txt:
            exp_idx = idx
            break
    if key_idx is None or exp_idx is None or not (2 < key_idx < exp_idx):
        raise ValueError(f"Could not find ANSWER KEY ({key_idx}) and Explanations ({exp_idx}) pages")
    return key_idx, exp_idx


def filter_banner_words(words: list[dict[str, Any]], page_height: float) -> list[dict[str, Any]]:
    body = [w for w in words if 25 < w["top"] < page_height - 32]
    banner_tops = [w["top"] for w in body if w["size"] >= 13.0]
    filtered: list[dict[str, Any]] = []
    for w in body:
        if w["size"] >= 13.0:
            continue
        if w["size"] < 8.8 and "Bold" not in w["fontname"] and any(
            0 < (w["top"] - bt) <= 24.0 for bt in banner_tops
        ):
            continue
        filtered.append(w)
    return filtered


def extract_answer_key(pdf: pdfplumber.PDF, key_start: int, exp_start: int) -> dict[int, str]:
    answer_key: dict[int, str] = {}
    for idx in range(key_start, exp_start):
        page = pdf.pages[idx]
        words = filter_banner_words(page.extract_words(extra_attrs=["fontname", "size"]), page.height)
        min_top = 92 if idx == key_start else 30
        body = [w for w in words if w["top"] > min_top]
        nums = [w for w in body if w["text"].isdigit() and 1 <= int(w["text"]) <= EXPECTED_PER_CHAPTER]
        letters = [w for w in body if re.match(r"^[A-D]$", w["text"])]
        for nw in nums:
            nx = (nw["x0"] + nw["x1"]) / 2.0
            candidates = [
                lw
                for lw in letters
                if abs(((lw["x0"] + lw["x1"]) / 2.0) - nx) < 14.0
                and 5.0 <= (lw["top"] - nw["top"]) <= 24.0
            ]
            if len(candidates) != 1:
                raise ValueError(f"Answer key pair ambiguous for Q{nw['text']}: {candidates}")
            answer_key[int(nw["text"])] = candidates[0]["text"]

    if set(answer_key) != set(range(1, EXPECTED_PER_CHAPTER + 1)):
        missing = sorted(set(range(1, EXPECTED_PER_CHAPTER + 1)) - set(answer_key))
        raise ValueError(f"Answer key missing questions: {missing[:20]}")
    return answer_key


def extract_explanations(
    pdf: pdfplumber.PDF, exp_start: int, answer_key: dict[int, str]
) -> dict[int, dict[str, str]]:
    entries: dict[int, list[str]] = {}
    current_num: int | None = None

    for page in pdf.pages[exp_start:]:
        words = filter_banner_words(page.extract_words(extra_attrs=["fontname", "size"]), page.height)
        for line in cluster_lines(words, y_tol=3.2):
            first = line[0]
            m_q = re.match(r"^Q(\d{1,3})\.$", first["text"])
            if m_q and first["x0"] < 65 and "Bold" in first["fontname"]:
                num = int(m_q.group(1))
                current_num = num
                entries[num] = [join_words(line)]
            elif current_num is not None:
                entries[current_num].append(join_words(line))

    if set(entries) != set(range(1, EXPECTED_PER_CHAPTER + 1)):
        missing = sorted(set(range(1, EXPECTED_PER_CHAPTER + 1)) - set(entries))
        raise ValueError(f"Explanations missing questions: {missing[:20]}")

    solutions: dict[int, dict[str, str]] = {}
    for num in range(1, EXPECTED_PER_CHAPTER + 1):
        full = clean_text(" ".join(entries[num]))
        m = EXP_START_RE.match(full)
        if not m or int(m.group(1)) != num:
            raise ValueError(f"Could not parse explanation Q{num}: {full!r}")
        ans = m.group(2)
        if ans != answer_key[num]:
            raise ValueError(f"Q{num} explanation ({ans}) disagrees with answer key ({answer_key[num]})")
        solutions[num] = {
            "answer": ans,
            "explanation": clean_text(m.group(3)),
        }
    return solutions


def extract_questions(pdf: pdfplumber.PDF, q_start: int, q_end: int) -> list[dict[str, Any]]:
    questions: list[dict[str, Any]] = []
    cur_num: int | None = None
    cur_page = q_start + 1
    stem_lines: list[str] = []
    left_opt: str | None = None
    right_opt: str | None = None
    opts: dict[str, list[str]] = {"A": [], "B": [], "C": [], "D": []}
    in_options = False

    def flush() -> None:
        nonlocal cur_num, stem_lines, left_opt, right_opt, opts, in_options
        if cur_num is None:
            return
        expected_num = len(questions) + 1
        if cur_num != expected_num:
            raise ValueError(f"Expected Q{expected_num}, got Q{cur_num} on page {cur_page}")
        prompt = clean_text(" ".join(stem_lines))
        if not prompt:
            raise ValueError(f"Empty prompt at Q{cur_num} (page {cur_page})")
        parsed_opts: list[dict[str, str]] = []
        for lbl in ("A", "B", "C", "D"):
            txt = clean_text(" ".join(opts[lbl]))
            if not txt:
                raise ValueError(f"Empty option ({lbl}) at Q{cur_num} (page {cur_page})")
            parsed_opts.append({"label": lbl, "text": txt})
        questions.append(
            {
                "num": cur_num,
                "sourcePage": cur_page,
                "prompt": prompt,
                "options": parsed_opts,
            }
        )
        cur_num = None
        stem_lines = []
        left_opt = None
        right_opt = None
        opts = {"A": [], "B": [], "C": [], "D": []}
        in_options = False

    for page_idx in range(q_start, q_end):
        page = pdf.pages[page_idx]
        page_no = page_idx + 1
        words = filter_banner_words(page.extract_words(extra_attrs=["fontname", "size"]), page.height)

        anchors = sorted(
            [
                w
                for w in words
                if 50 <= w["x0"] <= 80
                and w["text"].isdigit()
                and "Bold" in w["fontname"]
                and w["size"] < 9.5
                and 1 <= int(w["text"]) <= EXPECTED_PER_CHAPTER
            ],
            key=lambda w: w["top"],
        )
        anchor_ids = {id(w) for w in anchors}
        content_words = [w for w in words if id(w) not in anchor_ids]
        anchor_idx = 0

        for line in cluster_lines(content_words, y_tol=3.2):
            is_stem_line = any(w["size"] >= 9.5 for w in line)
            if is_stem_line:
                if in_options or cur_num is None:
                    flush()
                    if anchor_idx >= len(anchors):
                        raise ValueError(f"Missing question number anchor on page {page_no} for {join_words(line)!r}")
                    cur_num = int(anchors[anchor_idx]["text"])
                    anchor_idx += 1
                    cur_page = page_no
                stem_lines.append(join_words(line))
                continue

            if cur_num is None:
                continue

            # Split option line horizontally between left column (< 295) and right column (>= 295)
            left_words = [w for w in line if w["x0"] < 295]
            right_words = [w for w in line if w["x0"] >= 295]

            left_marker = (
                left_words
                and left_words[0]["text"] in ("(A)", "(C)")
                and "Bold" in left_words[0]["fontname"]
            )
            right_marker = (
                right_words
                and right_words[0]["text"] in ("(B)", "(D)")
                and "Bold" in right_words[0]["fontname"]
            )

            if left_marker or right_marker:
                in_options = True
                if left_marker:
                    left_opt = left_words[0]["text"][1]
                    txt = join_words(left_words[1:])
                    if txt:
                        opts[left_opt].append(txt)
                elif left_words and left_opt:
                    opts[left_opt].append(join_words(left_words))

                if right_marker:
                    right_opt = right_words[0]["text"][1]
                    txt = join_words(right_words[1:])
                    if txt:
                        opts[right_opt].append(txt)
                elif right_words and right_opt:
                    opts[right_opt].append(join_words(right_words))
            else:
                if left_words and left_opt:
                    opts[left_opt].append(join_words(left_words))
                if right_words and right_opt:
                    opts[right_opt].append(join_words(right_words))

        if anchor_idx != len(anchors):
            raise ValueError(f"Unmatched question anchors on page {page_no}: {anchor_idx} vs {len(anchors)}")

    flush()
    if len(questions) != EXPECTED_PER_CHAPTER:
        raise ValueError(f"Expected {EXPECTED_PER_CHAPTER} questions, extracted {len(questions)}")
    return questions


def filter_s12_words(page: pdfplumber.page.Page) -> list[dict[str, Any]]:
    words = page.extract_words(extra_attrs=["fontname", "size"])
    qrange_tops = [
        w["top"]
        for w in words
        if 9.8 <= w["size"] <= 10.05 and re.match(r"^Q\.\d+$", w["text"]) and w["x0"] > 400
    ]
    return [
        w
        for w in words
        if 25 < w["top"] < page.height - 32
        and w["size"] < 20.0
        and not any(abs(w["top"] - bt) <= 4.5 for bt in qrange_tops)
    ]


def find_s12_section_starts(pdf: pdfplumber.PDF) -> tuple[int, int]:
    key_idx: int | None = None
    exp_idx: int | None = None
    for idx, page in enumerate(pdf.pages):
        if idx < 2:
            continue
        txt = page.extract_text() or ""
        if key_idx is None and re.search(r"^Answer Key\b", txt, re.M):
            key_idx = idx
        if exp_idx is None and re.search(r"^Answers with Explanations\b", txt, re.M):
            exp_idx = idx
            break
    if key_idx is None or exp_idx is None or not (2 < key_idx < exp_idx):
        raise ValueError(f"Could not find Answer Key ({key_idx}) and Explanations ({exp_idx}) pages")
    return key_idx, exp_idx


def extract_s12_answer_key(pdf: pdfplumber.PDF, key_start: int, exp_start: int) -> dict[int, str]:
    answer_key: dict[int, str] = {}
    for idx in range(key_start, exp_start):
        body = filter_s12_words(pdf.pages[idx])
        nums = [w for w in body if w["text"].isdigit() and 1 <= int(w["text"]) <= EXPECTED_PER_CHAPTER]
        letters = [w for w in body if re.match(r"^[A-D]$", w["text"])]
        for nw in nums:
            candidates = [
                lw
                for lw in letters
                if abs(lw["top"] - nw["top"]) <= 3.0 and 0.5 <= (lw["x0"] - nw["x1"]) <= 12.0
            ]
            if len(candidates) != 1:
                raise ValueError(f"Answer key pair ambiguous for Q{nw['text']} on page {idx + 1}: {candidates}")
            answer_key[int(nw["text"])] = candidates[0]["text"]

    if set(answer_key) != set(range(1, EXPECTED_PER_CHAPTER + 1)):
        missing = sorted(set(range(1, EXPECTED_PER_CHAPTER + 1)) - set(answer_key))
        raise ValueError(f"Answer key missing questions: {missing[:20]}")
    return answer_key


def extract_s12_explanations(
    pdf: pdfplumber.PDF, exp_start: int, answer_key: dict[int, str]
) -> dict[int, dict[str, str]]:
    entries: dict[int, dict[str, Any]] = {}
    cur_num: int | None = None

    for page in pdf.pages[exp_start:]:
        words = filter_s12_words(page)
        for line in cluster_lines(words, y_tol=3.2):
            left = [w for w in line if w["x0"] < 80]
            right = [w for w in line if w["x0"] >= 80]

            if left:
                first = left[0]
                m_q = re.match(r"^Q\.(\d{1,3})$", first["text"])
                if m_q and "Bold" in first["fontname"]:
                    cur_num = int(m_q.group(1))
                    entries[cur_num] = {"badge": None, "ans_lines": [], "body_lines": [], "in_ans": True}
                else:
                    m_b = re.match(r"^\(([A-D])\)$", first["text"])
                    if m_b and cur_num is not None and entries[cur_num]["badge"] is None:
                        entries[cur_num]["badge"] = m_b.group(1)

            if right and cur_num is not None:
                entry = entries[cur_num]
                line_text = join_words(right)
                is_bold_line = all("Bold" in w["fontname"] for w in right)
                if entry["in_ans"] and is_bold_line:
                    entry["ans_lines"].append(line_text)
                else:
                    entry["in_ans"] = False
                    entry["body_lines"].append(line_text)

    if set(entries) != set(range(1, EXPECTED_PER_CHAPTER + 1)):
        missing = sorted(set(range(1, EXPECTED_PER_CHAPTER + 1)) - set(entries))
        raise ValueError(f"Explanations missing questions: {missing[:20]}")

    solutions: dict[int, dict[str, str]] = {}
    for num in range(1, EXPECTED_PER_CHAPTER + 1):
        entry = entries[num]
        ans = entry["badge"]
        if ans not in ("A", "B", "C", "D"):
            raise ValueError(f"Missing answer badge in explanation Q.{num}: {entry}")
        if ans != answer_key[num]:
            raise ValueError(f"Q.{num} explanation ({ans}) disagrees with answer key ({answer_key[num]})")
        body_text = clean_text(" ".join(entry["body_lines"]))
        if not body_text:
            ans_echo = clean_text(" ".join(entry["ans_lines"]))
            body_text = re.sub(r"^Answer:\s*", "", ans_echo).strip()
        if not body_text:
            raise ValueError(f"Empty explanation body for Q.{num}")
        solutions[num] = {"answer": ans, "explanation": body_text}
    return solutions


def extract_s12_questions(pdf: pdfplumber.PDF, q_start: int, q_end: int) -> list[dict[str, Any]]:
    questions: list[dict[str, Any]] = []
    cur_num: int | None = None
    cur_page = q_start + 1
    stem_lines: list[str] = []
    left_opt: str | None = None
    right_opt: str | None = None
    opts: dict[str, list[str]] = {"A": [], "B": [], "C": [], "D": []}
    in_options = False

    def flush() -> None:
        nonlocal cur_num, stem_lines, left_opt, right_opt, opts, in_options
        if cur_num is None:
            return
        expected_num = len(questions) + 1
        if cur_num != expected_num:
            raise ValueError(f"Expected Q{expected_num}, got Q{cur_num} on page {cur_page}")
        prompt = clean_text(" ".join(stem_lines))
        if not prompt:
            raise ValueError(f"Empty prompt at Q{cur_num} (page {cur_page})")
        parsed_opts: list[dict[str, str]] = []
        for lbl in ("A", "B", "C", "D"):
            txt = clean_text(" ".join(opts[lbl]))
            if not txt:
                raise ValueError(f"Empty option ({lbl}) at Q{cur_num} (page {cur_page})")
            parsed_opts.append({"label": lbl, "text": txt})
        questions.append(
            {
                "num": cur_num,
                "sourcePage": cur_page,
                "prompt": prompt,
                "options": parsed_opts,
            }
        )
        cur_num = None
        stem_lines = []
        left_opt = None
        right_opt = None
        opts = {"A": [], "B": [], "C": [], "D": []}
        in_options = False

    for page_idx in range(q_start, q_end):
        page = pdf.pages[page_idx]
        page_no = page_idx + 1
        words = filter_s12_words(page)

        anchors = sorted(
            [
                w
                for w in words
                if 40 <= w["x0"] <= 68
                and w["text"].isdigit()
                and "Bold" in w["fontname"]
                and w["size"] >= 12.5
                and 1 <= int(w["text"]) <= EXPECTED_PER_CHAPTER
            ],
            key=lambda w: w["top"],
        )
        anchor_ids = {id(w) for w in anchors}
        content_words = [w for w in words if id(w) not in anchor_ids]
        anchor_idx = 0

        for line in cluster_lines(content_words, y_tol=3.2):
            is_stem_line = any(w["size"] >= 9.9 for w in line)
            if is_stem_line:
                if in_options or cur_num is None:
                    flush()
                    if anchor_idx >= len(anchors):
                        raise ValueError(
                            f"Missing question number anchor on page {page_no} for {join_words(line)!r}"
                        )
                    cur_num = int(anchors[anchor_idx]["text"])
                    anchor_idx += 1
                    cur_page = page_no
                stem_lines.append(join_words(line))
                continue

            if cur_num is None:
                continue

            left_words = [w for w in line if w["x0"] < 315]
            right_words = [w for w in line if w["x0"] >= 315]

            left_marker = (
                left_words
                and left_words[0]["text"] in ("(A)", "(C)")
                and "Bold" in left_words[0]["fontname"]
            )
            right_marker = (
                right_words
                and right_words[0]["text"] in ("(B)", "(D)")
                and "Bold" in right_words[0]["fontname"]
            )

            if left_marker or right_marker:
                in_options = True
                if left_marker:
                    left_opt = left_words[0]["text"][1]
                    txt = join_words(left_words[1:])
                    if txt:
                        opts[left_opt].append(txt)
                elif left_words and left_opt:
                    opts[left_opt].append(join_words(left_words))

                if right_marker:
                    right_opt = right_words[0]["text"][1]
                    txt = join_words(right_words[1:])
                    if txt:
                        opts[right_opt].append(txt)
                elif right_words and right_opt:
                    opts[right_opt].append(join_words(right_words))
            else:
                if left_words and left_opt:
                    opts[left_opt].append(join_words(left_words))
                if right_words and right_opt:
                    opts[right_opt].append(join_words(right_words))

        if anchor_idx != len(anchors):
            raise ValueError(f"Unmatched question anchors on page {page_no}: {anchor_idx} vs {len(anchors)}")

    flush()
    if len(questions) != EXPECTED_PER_CHAPTER:
        raise ValueError(f"Expected {EXPECTED_PER_CHAPTER} questions, extracted {len(questions)}")
    return questions


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    chapters_out: list[dict[str, Any]] = []
    questions_out: list[dict[str, Any]] = []

    for spec in CHAPTER_SPECS:
        ch_no = int(spec["chapterNo"])
        ch_name = str(spec["chapter"])
        pdf_path = Path(spec["pdf"])
        layout = str(spec.get("layout", "series7_12"))
        if not pdf_path.exists():
            raise SystemExit(f"Missing PDF: {pdf_path}")

        with pdfplumber.open(pdf_path) as pdf:
            if layout == "series12":
                key_start, exp_start = find_s12_section_starts(pdf)
                answer_key = extract_s12_answer_key(pdf, key_start, exp_start)
                solutions = extract_s12_explanations(pdf, exp_start, answer_key)
                questions = extract_s12_questions(pdf, 2, key_start)
            else:
                key_start, exp_start = find_section_starts(pdf)
                answer_key = extract_answer_key(pdf, key_start, exp_start)
                solutions = extract_explanations(pdf, exp_start, answer_key)
                questions = extract_questions(pdf, 2, key_start)

        chapters_out.append({"chapterNo": ch_no, "chapter": ch_name})
        for q in questions:
            num = int(q["num"])
            sol = solutions[num]
            ans = sol["answer"]
            questions_out.append(
                {
                    "id": f"computer-comm-ch{ch_no:02d}-q{num:03d}",
                    "chapterNo": ch_no,
                    "chapter": ch_name,
                    "position": num,
                    "prompt": q["prompt"],
                    "answer": ans,
                    "explanation": f"Correct Answer: ({ans}) · {sol['explanation']}",
                    "sourcePage": q["sourcePage"],
                    "isOriginal": False,
                    "options": [
                        {"label": opt["label"], "text": opt["text"], "isCorrect": opt["label"] == ans}
                        for opt in q["options"]
                    ],
                }
            )
        print(f"Ch {ch_no:02d} {ch_name}: {len(questions)} MCQs extracted OK")

    out_path = OUT_DIR / "questions.json"
    out_path.write_text(
        json.dumps(
            {
                "source": "Odisha Police Communication Constable Computer Science PDFs (Chapters 1-12)",
                "chapters": chapters_out,
                "questions": questions_out,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )
    print(f"Saved {len(chapters_out)} chapters ({len(questions_out)} MCQs) -> {out_path}")


if __name__ == "__main__":
    main()
