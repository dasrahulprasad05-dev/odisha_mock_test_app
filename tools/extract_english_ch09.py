#!/usr/bin/env python3
"""Extract English Topic 9 (Subject-Verb Agreement, 300 MCQs) and merge into english-topic-series/questions.json."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".deps"))

try:
    import pdfplumber
except ImportError as exc:
    raise SystemExit("Install PDF tooling with: python -m pip install --target .deps pdfplumber") from exc

PDF_PATH = ROOT / "private-data" / "pdfs" / "english" / "English_09_Subject_Verb_Agreement_300MCQ.pdf"
OUT_PATH = ROOT / "private-data" / "imports" / "english-topic-series" / "questions.json"

HEADER_NOISE = re.compile(
    r"^(?:"
    r"SUBJECT-VERB AGREEMENT\s*\|\s*300 MCQs.*|"
    r"Odisha Police Constable 2026\s*\|\s*English|"
    r"PART\s+\d+|"
    r"Questions\s+\d+-\d+.*|"
    r"\d{1,2}"
    r")$",
    re.IGNORECASE,
)


def clean_space(value: str) -> str:
    value = value.replace("\u00a0", " ").replace("\ufffd", "")
    return re.sub(r"[ \t]+", " ", value).strip()


def normalize(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", value.lower()).strip()


def verify_whole_word(sentence: str, target: str) -> str:
    pattern = re.compile(rf"(?<![A-Za-z0-9]){re.escape(target)}(?![A-Za-z0-9])", re.IGNORECASE)
    matches = list(pattern.finditer(sentence))
    if len(matches) == 1:
        return matches[0].group(0)
    if matches:
        return matches[0].group(0)
    idx = sentence.lower().find(target.lower())
    if idx >= 0:
        return sentence[idx:idx + len(target)]
    raise ValueError(f"Focus word {target!r} not found in sentence {sentence!r}")


def extract_underlines_by_question(pdf: Any) -> dict[int, str]:
    underline_by_q: dict[int, str] = {}
    for pno in range(3, 35):
        page = pdf.pages[pno]
        lines: list[list[dict[str, Any]]] = []
        for ch in sorted(page.chars, key=lambda c: (round(c["top"] / 3) * 3, c["x0"])):
            if lines and abs(ch["top"] - lines[-1][0]["top"]) <= 3.0:
                lines[-1].append(ch)
            else:
                lines.append([ch])

        line_objs = []
        q_y: list[tuple[int, float]] = []
        for row in lines:
            row.sort(key=lambda c: c["x0"])
            txt = clean_space("".join(c["text"] for c in row))
            x0 = min(c["x0"] for c in row)
            top = min(c["top"] for c in row)
            x1 = max(c["x1"] for c in row)
            bot = max(c["bottom"] for c in row)
            line_objs.append((x0, top, x1, bot, row))
            m = re.match(r"^Q(\d{1,3})\.", txt)
            if m:
                q_y.append((int(m.group(1)), top))
        q_y.sort(key=lambda item: item[1])

        for ln in page.lines:
            if abs(ln["bottom"] - ln["top"]) >= 2.0 or (ln["x1"] - ln["x0"]) <= 4.0:
                continue
            col = ln.get("stroking_color")
            if not (isinstance(col, (tuple, list)) and len(col) == 3 and col[2] > 0.3):
                continue
            cand = [
                lo
                for lo in line_objs
                if lo[1] <= ln["top"] <= lo[3] + 6 and lo[0] - 5 <= ln["x0"] and ln["x1"] <= lo[2] + 5
            ]
            if not cand:
                continue
            best = min(cand, key=lambda lo: abs(lo[3] - ln["top"]))
            phrase = "".join(
                c["text"] for c in best[4] if ln["x0"] - 1.5 <= (c["x0"] + c["x1"]) / 2 <= ln["x1"] + 1.5
            ).strip()
            ymid = (best[1] + best[3]) / 2
            owner = None
            for qi, yt in q_y:
                if yt <= ymid + 2:
                    owner = qi
            if owner is None:
                raise ValueError(f"Orphan underline {phrase!r} on PDF page {pno + 1}")
            underline_by_q[owner] = clean_space(phrase)
    return underline_by_q


def extract_subject_verb_agreement() -> list[dict[str, Any]]:
    if not PDF_PATH.is_file():
        raise FileNotFoundError(f"PDF not found: {PDF_PATH}")

    with pdfplumber.open(PDF_PATH) as pdf:
        underline_by_q = extract_underlines_by_question(pdf)

        raw_lines: list[tuple[int, str]] = []
        for pno in range(3, 35):
            txt = pdf.pages[pno].extract_text(x_tolerance=2, y_tolerance=3) or ""
            for raw in txt.splitlines():
                s = clean_space(raw)
                if s and not HEADER_NOISE.fullmatch(s):
                    raw_lines.append((pno + 1, s))

        questions_raw: dict[int, dict[str, Any]] = {}
        idx = 0
        while idx < len(raw_lines):
            page_no, ln = raw_lines[idx]
            m = re.match(r"^Q(\d{1,3})\.\s*(.+)$", ln)
            if not m:
                idx += 1
                continue
            q_no = int(m.group(1))
            inst = clean_space(m.group(2))
            block_lines: list[str] = []
            j = idx + 1
            while j < len(raw_lines) and not re.match(r"^Q\d{1,3}\.\s*", raw_lines[j][1]):
                block_lines.append(raw_lines[j][1])
                j += 1

            first_opt_idx = next((k for k, line in enumerate(block_lines) if re.match(r"^\(A\)\s+", line)), None)
            if first_opt_idx is None:
                raise ValueError(f"SVA Q{q_no}: missing (A) option")
            sentence = clean_space(" ".join(block_lines[:first_opt_idx]))
            opts_text = " ".join(block_lines[first_opt_idx:])
            opt_matches = list(re.finditer(r"\(([A-D])\)\s+", opts_text))
            if len(opt_matches) != 4:
                raise ValueError(f"SVA Q{q_no}: expected 4 options, found {len(opt_matches)}")
            options: dict[str, str] = {}
            for oi, om in enumerate(opt_matches):
                next_s = opt_matches[oi + 1].start() if oi + 1 < len(opt_matches) else len(opts_text)
                options[om.group(1).upper()] = clean_space(opts_text[om.end():next_s])

            prompt = f"{inst}\n{sentence}" if sentence else inst
            focus_word: str | None = None
            if "underlined verb" in inst.lower():
                raw_ul = underline_by_q.get(q_no)
                if not raw_ul:
                    raise ValueError(f"SVA Q{q_no}: missing underline stroke")
                focus_word = verify_whole_word(sentence, raw_ul)
            elif "identify the error" in inst.lower():
                err_m = re.search(r"Replace\s+[‘'](.+?)[’']\s+with", options["A"])
                if not err_m:
                    raise ValueError(f"SVA Q{q_no}: missing Replace target in option A: {options['A']!r}")
                focus_word = verify_whole_word(sentence, err_m.group(1))

            questions_raw[q_no] = {
                "prompt": prompt,
                "focusWord": focus_word,
                "options": options,
                "sourcePage": page_no,
            }
            idx = j

        key_text = "\n".join(pdf.pages[p].extract_text() or "" for p in range(35, 38))
        keys = {
            int(q): a.upper()
            for q, a in re.findall(r"\b(\d{1,3})\s+([A-D])\b", key_text)
            if 1 <= int(q) <= 300
        }
        if set(keys) != set(range(1, 301)):
            raise ValueError(f"SVA Answer Key parsed {len(keys)}/300")

        exp_lines: list[str] = []
        for p in range(38, 50):
            for raw in (pdf.pages[p].extract_text(x_tolerance=2, y_tolerance=3) or "").splitlines():
                s = clean_space(raw)
                if not s or HEADER_NOISE.fullmatch(s) or re.match(
                    r"^(?:DETAILED EXPLANATIONS|Every answer explained|PART\s+\d+:)", s, re.I
                ):
                    continue
                exp_lines.append(s)

        exp_join = "\n".join(exp_lines)
        emarkers = list(re.finditer(r"(?m)^Q(\d{1,3})\.\s+Answer:\s*\(([A-D])\)\s*", exp_join))
        expls: dict[int, dict[str, str]] = {}
        for i, m in enumerate(emarkers):
            q_no = int(m.group(1))
            ans = m.group(2).upper()
            end = emarkers[i + 1].start() if i + 1 < len(emarkers) else len(exp_join)
            body = exp_join[m.end():end].strip()
            body = re.sub(r"\n(?=(?:Rule|Clue|Explanation):)", "\n", body)
            rebuilt: list[str] = []
            for ln in [line.strip() for line in body.splitlines() if line.strip()]:
                if re.match(r"^(?:Rule|Clue|Explanation):", ln) or not rebuilt:
                    rebuilt.append(ln)
                else:
                    rebuilt[-1] = rebuilt[-1] + " " + ln
            expls[q_no] = {"label": ans, "clue": "\n".join(rebuilt).strip()}

    if set(questions_raw) != set(range(1, 301)):
        raise ValueError(f"SVA Questions parsed {len(questions_raw)}/300")
    if set(expls) != set(range(1, 301)):
        raise ValueError(f"SVA Explanations parsed {len(expls)}/300")

    staged: list[dict[str, Any]] = []
    seen: dict[tuple[str, tuple[str, ...]], int] = {}
    for pos in range(1, 301):
        q = questions_raw[pos]
        label = keys[pos]
        expl = expls[pos]
        if label != expl["label"]:
            raise ValueError(f"SVA Q{pos}: key {label} vs expl {expl['label']}")
        if not expl["clue"]:
            raise ValueError(f"SVA Q{pos}: empty explanation")
        sig = (normalize(q["prompt"]), tuple(sorted(normalize(v) for v in q["options"].values())))
        if sig in seen:
            raise ValueError(f"SVA duplicate Q{seen[sig]} and Q{pos}")
        seen[sig] = pos
        staged.append({
            "id": f"english-ch09-q{pos:03d}",
            "chapterNo": 9,
            "position": pos,
            "section": None,
            "prompt": q["prompt"],
            "focusWord": q["focusWord"],
            "answer": label,
            "explanation": expl["clue"],
            "source": "book",
            "sourcePage": q["sourcePage"],
            "isOriginal": False,
            "options": [{"label": k, "text": q["options"][k], "isCorrect": k == label} for k in "ABCD"],
            "media": [],
        })
    return staged


def main() -> None:
    ch9 = extract_subject_verb_agreement()
    bank = json.loads(OUT_PATH.read_text(encoding="utf-8")) if OUT_PATH.is_file() else {"chapters": [], "questions": []}
    chapters = [c for c in bank.get("chapters", []) if c["chapterNo"] != 9]
    questions = [q for q in bank.get("questions", []) if q["chapterNo"] != 9]

    chapters.append({
        "chapterNo": 9,
        "chapter": "Subject-Verb Agreement",
        "total": len(ch9),
        "sourcePdf": PDF_PATH.name,
        "sourcePageRange": [min(q["sourcePage"] for q in ch9), max(q["sourcePage"] for q in ch9)],
    })
    questions.extend(ch9)
    chapters.sort(key=lambda c: c["chapterNo"])
    questions.sort(key=lambda q: (q["chapterNo"], q["position"]))

    bank["source"] = bank.get("source") or "Odisha Police Constable 2026 English Topic Series"
    bank["status"] = "DRAFT_REVIEW_REQUIRED"
    bank["chapters"] = chapters
    bank["questions"] = questions
    OUT_PATH.write_text(json.dumps(bank, ensure_ascii=False, indent=2), encoding="utf-8")

    highlighted = sum(1 for q in ch9 if q["focusWord"])
    print(f"9. Subject-Verb Agreement: {len(ch9)} Qs ({highlighted} highlighted); answer keys match explanations; 0 duplicates.")
    print(f"Updated {OUT_PATH}: {len(chapters)} chapters, {len(questions)} questions.")


if __name__ == "__main__":
    main()
