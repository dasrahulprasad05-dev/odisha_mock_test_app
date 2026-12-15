"""Extract Paper 2 Mixed Chapter Mock Tests (01-15) into staged JSON."""

from __future__ import annotations

import json
import re
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".deps"))

import pdfplumber  # noqa: E402

PDF_DIR = ROOT / "private-data" / "pdfs" / "paper2-mixed"
OUT_PATH = ROOT / "private-data" / "imports" / "paper2-mixed" / "tests.json"

PAGE_SPLIT_X = 297.5
LEFT_OPT_SPLIT_X = 160.0
RIGHT_OPT_SPLIT_X = 438.0

SKIP_QUESTION_LINES = (
    "Constable (Communication)",
    "Special Written Exam:",
    "Questions: 100",
    "Score = correct answers",
    "Section A: Physics",
    "Section B: Computer Science",
    "51-100)",
    "51–100)",
)


def clean_text(text: str) -> str:
    text = unicodedata.normalize("NFC", text)
    text = text.replace("\u00a0", " ")
    text = re.sub(r"[ \t]+", " ", text)
    return text.strip()


def join_lines(lines: list[str]) -> str:
    out = ""
    for raw in lines:
        part = clean_text(raw)
        if not part:
            continue
        if not out:
            out = part
        elif out.endswith("-") and not out.endswith(" -"):
            out += part
        else:
            out += " " + part
    return clean_text(out)


def group_words_into_lines(words: list[dict], y_tol: float = 3.0) -> list[tuple[float, list[dict]]]:
    if not words:
        return []
    ordered = sorted(words, key=lambda w: (w["top"], w["x0"]))
    lines: list[tuple[float, list[dict]]] = []
    for w in ordered:
        if not lines or abs(w["top"] - lines[-1][0]) > y_tol:
            lines.append((w["top"], [w]))
        else:
            lines[-1][1].append(w)
    for _, lw in lines:
        lw.sort(key=lambda w: w["x0"])
    return lines


def words_to_text(words: list[dict]) -> str:
    return clean_text(" ".join(w["text"] for w in words))


def parse_column_questions(col_words: list[dict], opt_split_x: float) -> list[tuple[int, str, dict[str, str]]]:
    lines = group_words_into_lines(col_words)
    # Filter out headers/footers
    filtered: list[tuple[float, list[dict]]] = []
    for top, lw in lines:
        txt = words_to_text(lw)
        if not txt:
            continue
        if top > 805 and re.fullmatch(r"\d+", txt):
            continue
        if any(txt.startswith(prefix) for prefix in SKIP_QUESTION_LINES):
            continue
        filtered.append((top, lw))

    # Split into individual question word buckets starting at "^\d+\.$" at column left edge
    q_blocks: list[tuple[int, list[dict]]] = []
    for _, lw in filtered:
        first_txt = lw[0]["text"]
        m = re.fullmatch(r"(\d+)\.", first_txt)
        if m and (lw[0]["x0"] < 60 or (295 < lw[0]["x0"] < 340)):
            q_blocks.append((int(m.group(1)), list(lw)))
        elif q_blocks:
            q_blocks[-1][1].extend(lw)

    parsed: list[tuple[int, str, dict[str, str]]] = []
    for q_no, q_words in q_blocks:
        # Remove leading "N."
        body_words = q_words[1:]
        # Find where options start: first "(A)" word
        opt_start_idx = next((idx for idx, w in enumerate(body_words) if w["text"] == "(A)"), None)
        if opt_start_idx is None:
            raise ValueError(f"Q{q_no}: could not find (A)")

        opt_a_top = body_words[opt_start_idx]["top"]
        stem_words = [w for w in body_words if w["top"] < opt_a_top - 2.0]
        opt_words = [w for w in body_words if w["top"] >= opt_a_top - 2.0]

        stem_lines = [words_to_text(lw) for _, lw in group_words_into_lines(stem_words)]
        prompt = join_lines(stem_lines)

        left_words = [w for w in opt_words if w["x0"] < opt_split_x]
        right_words = [w for w in opt_words if w["x0"] >= opt_split_x]

        opts: dict[str, str] = {}
        for sub_words, expected in ((left_words, ("A", "C")), (right_words, ("B", "D"))):
            sub_lines = group_words_into_lines(sub_words)
            cur_label: str | None = None
            buckets: dict[str, list[str]] = {lbl: [] for lbl in expected}
            for _, lw in sub_lines:
                line_txt = words_to_text(lw)
                m_opt = re.match(r"^\(([ABCD])\)\s*(.*)$", line_txt)
                if m_opt and m_opt.group(1) in expected:
                    cur_label = m_opt.group(1)
                    if m_opt.group(2):
                        buckets[cur_label].append(m_opt.group(2))
                elif cur_label:
                    buckets[cur_label].append(line_txt)
            for lbl in expected:
                opts[lbl] = join_lines(buckets[lbl])

        parsed.append((q_no, prompt, opts))
    return parsed


def extract_answer_key(page6) -> dict[int, str]:
    tables = page6.extract_tables()
    if not tables:
        raise ValueError("Answer Key table not found on page 6")
    answers: dict[int, str] = {}
    for row in tables[0]:
        for cell in row:
            if not cell:
                continue
            m = re.fullmatch(r"(\d+)\s+([ABCD])", clean_text(cell))
            if m:
                answers[int(m.group(1))] = m.group(2)
    if sorted(answers.keys()) != list(range(1, 101)):
        raise ValueError(f"Expected 100 answers, got {len(answers)}")
    return answers


def extract_explanations(pages: list) -> dict[int, tuple[str, str]]:
    # On page 6 (index 5), explanations start below the "Explanations" banner (~top 290+)
    blocks: list[tuple[int, list[dict]]] = []
    for p_idx, page in enumerate(pages[5:], start=6):
        words = page.extract_words()
        min_top = 0.0
        if p_idx == 6:
            exp_header = [w for w in words if w["text"] == "Explanations"]
            if not exp_header:
                raise ValueError("Explanations heading missing on page 6")
            min_top = exp_header[0]["top"] + 18.0
        for col_cond in (lambda w: w["x0"] < PAGE_SPLIT_X, lambda w: w["x0"] >= PAGE_SPLIT_X):
            col_words = [
                w
                for w in words
                if col_cond(w) and min_top <= w["top"] <= 805
            ]
            for _, lw in group_words_into_lines(col_words):
                first_txt = lw[0]["text"]
                m = re.fullmatch(r"(\d+)\.", first_txt)
                if (
                    m
                    and len(lw) >= 2
                    and re.fullmatch(r"\([ABCD]\)", lw[1]["text"])
                    and (lw[0]["x0"] < 60 or (295 < lw[0]["x0"] < 340))
                ):
                    blocks.append((int(m.group(1)), list(lw)))
                elif blocks:
                    blocks[-1][1].extend(lw)

    explanations: dict[int, tuple[str, str]] = {}
    for q_no, b_words in blocks:
        lines = [words_to_text(lw) for _, lw in group_words_into_lines(b_words)]
        full = join_lines(lines)
        m = re.match(r"^\d+\.\s*\(([ABCD])\)\s*(.+)$", full)
        if not m:
            raise ValueError(f"Malformed explanation for Q{q_no}: {full}")
        explanations[q_no] = (m.group(1), clean_text(m.group(2)))
    if sorted(explanations.keys()) != list(range(1, 101)):
        missing = sorted(set(range(1, 101)) - set(explanations.keys()))
        raise ValueError(f"Expected 100 explanations, missing: {missing}")
    return explanations


def extract_test(test_no: int) -> dict:
    pdf_path = PDF_DIR / f"paper2_mixed_{test_no:02d}.pdf"
    if not pdf_path.exists():
        raise FileNotFoundError(f"Missing PDF: {pdf_path}")

    with pdfplumber.open(pdf_path) as pdf:
        if len(pdf.pages) != 8:
            raise ValueError(f"{pdf_path.name}: expected 8 pages, got {len(pdf.pages)}")

        q_map: dict[int, tuple[str, dict[str, str]]] = {}
        for page in pdf.pages[:5]:
            words = page.extract_words()
            left_col = [w for w in words if w["x0"] < PAGE_SPLIT_X]
            right_col = [w for w in words if w["x0"] >= PAGE_SPLIT_X]
            for col_words, opt_split in ((left_col, LEFT_OPT_SPLIT_X), (right_col, RIGHT_OPT_SPLIT_X)):
                for q_no, prompt, opts in parse_column_questions(col_words, opt_split):
                    if q_no in q_map:
                        raise ValueError(f"{pdf_path.name}: duplicate Q{q_no}")
                    q_map[q_no] = (prompt, opts)

        if sorted(q_map.keys()) != list(range(1, 101)):
            missing = sorted(set(range(1, 101)) - set(q_map.keys()))
            raise ValueError(f"{pdf_path.name}: missing questions {missing}")

        answer_key = extract_answer_key(pdf.pages[5])
        explanations = extract_explanations(pdf.pages)

    seen_prompts: set[str] = set()
    questions: list[dict] = []
    for q_no in range(1, 101):
        prompt, opts = q_map[q_no]
        if not prompt:
            raise ValueError(f"Test {test_no} Q{q_no}: empty prompt")
        norm_p = prompt.lower()
        if norm_p in seen_prompts:
            raise ValueError(f"Test {test_no} Q{q_no}: duplicate prompt: {prompt}")
        seen_prompts.add(norm_p)

        for lbl in ("A", "B", "C", "D"):
            if not opts.get(lbl):
                raise ValueError(f"Test {test_no} Q{q_no}: empty option {lbl}")

        ans = answer_key[q_no]
        exp_ans, exp_text = explanations[q_no]
        if ans != exp_ans:
            raise ValueError(f"Test {test_no} Q{q_no}: answer key {ans} != explanation {exp_ans}")

        section = "Section A — Physics" if q_no <= 50 else "Section B — Computer Science"
        questions.append(
            {
                "id": f"p2mix-{test_no:02d}-q{q_no:03d}",
                "position": q_no,
                "section": section,
                "prompt": prompt,
                "focusWord": None,
                "explanation": f"Correct Answer: ({ans}) {opts[ans]}\n{exp_text}",
                "isOriginal": False,
                "marks": 3,
                "options": [
                    {"label": lbl, "text": opts[lbl], "isCorrect": lbl == ans}
                    for lbl in ("A", "B", "C", "D")
                ],
            }
        )

    return {
        "slug": f"paper-2-mixed-{test_no:02d}",
        "title": f"Mixed Mock Test – {test_no:02d}",
        "description": (
            "100 Qs · 300 Marks · +3 / -0.25 · 120 min · "
            "Physics (+2 Science) & Computer Science Mixed Chapter Mock Test."
        ),
        "durationMins": 120,
        "totalMarks": 300,
        "negativeMarks": 0.25,
        "questions": questions,
    }


def main() -> None:
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    test_nums = sorted(
        int(m.group(1))
        for p in PDF_DIR.glob("paper2_mixed_*.pdf")
        if (m := re.search(r"paper2_mixed_(\d+)\.pdf$", p.name))
    )
    tests = [extract_test(n) for n in test_nums]
    OUT_PATH.write_text(json.dumps({"tests": tests}, ensure_ascii=False, indent=2), encoding="utf-8")
    total_q = sum(len(t["questions"]) for t in tests)
    print(f"Extracted {len(tests)} Paper 2 Mixed tests ({total_q} questions) -> {OUT_PATH}")


if __name__ == "__main__":
    main()
