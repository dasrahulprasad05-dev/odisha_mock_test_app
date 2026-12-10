#!/usr/bin/env python3
"""Extract Topic 12 (Sentence Correction), Topic 14 (Rearrangement of Sentences),
and Topic 15 (Comprehension) English 300-MCQ PDFs into staged JSON for Neon seeding.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

import pymupdf

ROOT = Path(__file__).resolve().parents[1]
PDF_DIR = ROOT / "private-data" / "pdfs" / "english"
OUT_DIR = ROOT / "private-data" / "imports" / "english-topic-series"

HEADER_NOISE = re.compile(
    r"^(?:"
    r"SENTENCE CORRECTION\s*\|\s*300 MCQs|"
    r"REARRANGEMENT OF SENTENCES\s*\|\s*300 MCQs|"
    r"COMPREHENSION\s*\|\s*300 MCQs|"
    r"Odisha Police Constable 2026\s*\|\s*English|"
    r"PART\s+\d+|"
    r"(?:Questions|Passages)\s+\d+-\d+.*|"
    r"\d{1,2}"
    r")$"
)


def clean_space(value: str) -> str:
    value = value.replace("\u00a0", " ").replace("\ufffd", "")
    return re.sub(r"[ \t]+", " ", value).strip()


def normalize(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", value.lower()).strip()


def clean_pdf_lines(text: str) -> list[str]:
    out: list[str] = []
    for raw in text.splitlines():
        s = clean_space(raw)
        if not s or HEADER_NOISE.fullmatch(s):
            continue
        out.append(s)
    return out


def parse_answer_key(doc: pymupdf.Document, key_start_0: int, expl_start_0: int) -> dict[int, str]:
    raw_text = "\n".join(doc[p].get_text() for p in range(key_start_0, expl_start_0))
    tokens = [clean_space(line) for line in raw_text.splitlines() if clean_space(line)]
    keys: dict[int, str] = {}
    idx = 0
    while idx + 1 < len(tokens):
        if re.fullmatch(r"\d{1,3}", tokens[idx]) and re.fullmatch(r"[A-D]", tokens[idx + 1]):
            q_no = int(tokens[idx])
            if 1 <= q_no <= 300:
                keys[q_no] = tokens[idx + 1]
            idx += 2
        else:
            idx += 1
    if set(keys) != set(range(1, 301)):
        missing = sorted(set(range(1, 301)) - set(keys))
        raise ValueError(f"Answer key parsed {len(keys)}/300; missing {missing[:15]}")
    return keys


def parse_explanations(doc: pymupdf.Document, expl_start_0: int) -> tuple[dict[int, dict[str, str]], dict[int, str]]:
    lines: list[str] = []
    for p in range(expl_start_0, doc.page_count):
        for line in clean_pdf_lines(doc[p].get_text()):
            if re.match(r"^(?:DETAILED\s+)?EXPLANATIONS\b|^PART\s+\d+\s*:|^Every answer explained|^The correct order,", line, re.I):
                continue
            lines.append(line)

    passage_titles: dict[int, str] = {}
    cleaned_lines: list[str] = []
    for line in lines:
        pm = re.match(r"^PASSAGE\s+(\d+)\s*:\s*(.+)$", line, re.I)
        if pm:
            passage_titles[int(pm.group(1))] = clean_space(pm.group(2))
            continue
        cleaned_lines.append(line)

    joined = "\n".join(cleaned_lines)
    markers = list(re.finditer(r"(?m)^Q(\d{1,3})\.\s+Answer:\s*\(([A-D])\)\s*", joined))
    expls: dict[int, dict[str, str]] = {}
    for i, m in enumerate(markers):
        q_no = int(m.group(1))
        ans = m.group(2).upper()
        end = markers[i + 1].start() if i + 1 < len(markers) else len(joined)
        body = joined[m.end():end].strip()
        # Keep Rule: / Clue: / Explanation: cleanly on its own line
        body = re.sub(r"\n(?=(?:Rule|Clue|Explanation):)", "\n", body)
        body_lines = [l.strip() for l in body.splitlines() if l.strip()]
        rebuilt: list[str] = []
        for ln in body_lines:
            if re.match(r"^(?:Rule|Clue|Explanation):", ln) or not rebuilt:
                rebuilt.append(ln)
            else:
                rebuilt[-1] = rebuilt[-1] + " " + ln
        clue = "\n".join(rebuilt).strip()
        if 1 <= q_no <= 300:
            expls[q_no] = {"label": ans, "clue": clue}

    if set(expls) != set(range(1, 301)):
        missing = sorted(set(range(1, 301)) - set(expls))
        raise ValueError(f"Explanations parsed {len(expls)}/300; missing {missing[:15]}")
    return expls, passage_titles


def extract_page_underlines(page: pymupdf.Page) -> list[tuple[float, float, str]]:
    """Return [(line_y_center, line_y_bottom, underlined_phrase)] for every blue horizontal stroke on a page."""
    raw = page.get_text("rawdict")
    draws = [
        d["rect"]
        for d in page.get_drawings()
        if d.get("rect") and abs(d["rect"].y1 - d["rect"].y0) < 2.0 and (d["rect"].x1 - d["rect"].x0) > 4.0 and d.get("color")
    ]
    lines = []
    for b in raw["blocks"]:
        for l in b.get("lines", []):
            chars = []
            for s in l.get("spans", []):
                for ch in s.get("chars", []):
                    chars.append((ch["c"], ch["bbox"]))
            if chars:
                lines.append((l["bbox"], chars))

    extracted: list[tuple[float, float, str]] = []
    for d in draws:
        cand = [ln for ln in lines if ln[0][1] <= d.y0 <= ln[0][3] + 6 and ln[0][0] - 5 <= d.x0 and d.x1 <= ln[0][2] + 5]
        if not cand:
            continue
        best = min(cand, key=lambda ln: abs(ln[0][3] - d.y0))
        phrase = "".join(c for c, bb in best[1] if d.x0 - 1.0 <= (bb[0] + bb[2]) / 2 <= d.x1 + 1.0).strip()
        extracted.append(((best[0][1] + best[0][3]) / 2, best[0][3], clean_space(phrase)))
    return extracted


def verify_whole_word(sentence: str, target: str) -> str:
    pattern = re.compile(rf"(?<![A-Za-z0-9]){re.escape(target)}(?![A-Za-z0-9])", re.IGNORECASE)
    match = pattern.search(sentence)
    if match:
        return match.group(0)
    idx = sentence.lower().find(target.lower())
    if idx >= 0:
        return sentence[idx:idx + len(target)]
    raise ValueError(f"Focus word {target!r} not found in sentence {sentence!r}")


def extract_sentence_correction() -> list[dict[str, Any]]:
    pdf_path = PDF_DIR / "English_12_Sentence_Correction_300MCQ.pdf"
    doc = pymupdf.open(str(pdf_path))
    keys = parse_answer_key(doc, 38, 41)
    expls, _ = parse_explanations(doc, 41)

    # First gather underline strokes per Q-range across pages 4..38
    underline_by_q: dict[int, str] = {}
    q_spans_all: list[tuple[int, int, str]] = []  # unused; track via y-coords per page
    for p in range(3, 38):
        page = doc[p]
        underlines = extract_page_underlines(page)
        q_y: list[tuple[int, float]] = []
        for b in page.get_text("dict")["blocks"]:
            for l in b.get("lines", []):
                txt = clean_space("".join(s["text"] for s in l.get("spans", [])))
                m = re.match(r"^Q(\d{1,3})\.", txt)
                if m:
                    q_y.append((int(m.group(1)), l["bbox"][1]))
        q_y.sort(key=lambda item: item[1])
        for uy_mid, _uy_bot, phrase in underlines:
            owner = None
            for qi, ytop in q_y:
                if ytop <= uy_mid + 2:
                    owner = qi
            if owner is None:
                raise ValueError(f"Orphan underline {phrase!r} on PDF12 p{p+1}")
            underline_by_q[owner] = phrase

    # Extract text blocks across pages 4..38
    lines: list[tuple[int, str]] = []
    for p in range(3, 38):
        for ln in clean_pdf_lines(doc[p].get_text()):
            lines.append((p + 1, ln))

    questions_raw: dict[int, dict[str, Any]] = {}
    idx = 0
    while idx < len(lines):
        page_no, ln = lines[idx]
        m = re.match(r"^Q(\d{1,3})\.\s*(.+)$", ln)
        if not m:
            idx += 1
            continue
        q_no = int(m.group(1))
        inst = clean_space(m.group(2))
        block_lines = []
        j = idx + 1
        while j < len(lines) and not re.match(r"^Q\d{1,3}\.\s*", lines[j][1]):
            block_lines.append(lines[j][1])
            j += 1

        # Separate prompt/sentence lines before the first option (A)
        first_opt_idx = next((k for k, line in enumerate(block_lines) if re.match(r"^\(A\)\s+", line)), None)
        if first_opt_idx is None:
            raise ValueError(f"SC Q{q_no}: missing (A) option")
        stem_lines = block_lines[:first_opt_idx]
        opts_text = " ".join(block_lines[first_opt_idx:])
        opt_matches = list(re.finditer(r"\(([A-D])\)\s+", opts_text))
        if len(opt_matches) != 4:
            raise ValueError(f"SC Q{q_no}: expected 4 options, found {len(opt_matches)} in {opts_text!r}")
        options: dict[str, str] = {}
        for oi, om in enumerate(opt_matches):
            next_s = opt_matches[oi + 1].start() if oi + 1 < len(opt_matches) else len(opts_text)
            options[om.group(1).upper()] = clean_space(opts_text[om.end():next_s])

        sentence = clean_space(" ".join(stem_lines))
        prompt = f"{inst}\n{sentence}" if sentence else inst

        focus_word: str | None = None
        if "Improve the underlined part" in inst:
            raw_ul = underline_by_q.get(q_no)
            if not raw_ul:
                raise ValueError(f"SC Q{q_no}: missing underline stroke")
            focus_word = verify_whole_word(sentence, raw_ul)
        elif "Identify the error" in inst:
            err_m = re.search(r"Replace\s+[‘'](.+?)[’']\s+with", options["A"])
            if not err_m:
                raise ValueError(f"SC Q{q_no}: missing Replace '...' target in option A: {options['A']!r}")
            focus_word = verify_whole_word(sentence, err_m.group(1))

        questions_raw[q_no] = {
            "prompt": prompt,
            "focusWord": focus_word,
            "options": options,
            "sourcePage": page_no,
        }
        idx = j

    if set(questions_raw) != set(range(1, 301)):
        missing = sorted(set(range(1, 301)) - set(questions_raw))
        raise ValueError(f"SC parsed {len(questions_raw)}/300; missing {missing[:15]}")

    staged: list[dict[str, Any]] = []
    seen: dict[tuple[str, tuple[str, ...]], int] = {}
    for pos in range(1, 301):
        q = questions_raw[pos]
        label = keys[pos]
        expl = expls[pos]
        if label != expl["label"]:
            raise ValueError(f"SC Q{pos}: key {label} vs expl {expl['label']}")
        sig = (normalize(q["prompt"]), tuple(sorted(normalize(v) for v in q["options"].values())))
        if sig in seen:
            raise ValueError(f"SC duplicate Q{seen[sig]} and Q{pos}")
        seen[sig] = pos
        staged.append({
            "id": f"english-ch12-q{pos:03d}",
            "chapterNo": 12,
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


def extract_rearrangement() -> list[dict[str, Any]]:
    pdf_path = PDF_DIR / "English_14_Rearrangement_of_Sentences_300MCQ.pdf"
    doc = pymupdf.open(str(pdf_path))
    keys = parse_answer_key(doc, 59, 62)
    expls, _ = parse_explanations(doc, 62)

    # Track exact visual lines with x0 coordinate across pages 4..59
    visual_lines: list[tuple[int, float, str]] = []
    for p in range(3, 59):
        for b in doc[p].get_text("dict")["blocks"]:
            for l in b.get("lines", []):
                txt = clean_space("".join(s["text"] for s in l.get("spans", [])))
                if not txt or HEADER_NOISE.fullmatch(txt):
                    continue
                visual_lines.append((p + 1, round(l["bbox"][0], 1), txt))

    questions_raw: dict[int, dict[str, Any]] = {}
    idx = 0
    while idx < len(visual_lines):
        page_no, _x0, txt = visual_lines[idx]
        m = re.match(r"^Q(\d{1,3})\.\s*(.+)$", txt)
        if not m:
            idx += 1
            continue
        q_no = int(m.group(1))
        j = idx + 1
        q_lines: list[tuple[float, str]] = [(42.5, txt)]
        while j < len(visual_lines) and not re.match(r"^Q\d{1,3}\.\s*", visual_lines[j][2]):
            q_lines.append((visual_lines[j][1], visual_lines[j][2]))
            j += 1

        # Separate header instruction lines, statement/part lines, and option lines (x0 >= 95 & starts with (A)-(D))
        opt_start = next((k for k, (x, t) in enumerate(q_lines) if x >= 95.0 and re.match(r"^\([A-D]\)\s+", t)), None)
        if opt_start is None:
            raise ValueError(f"RS Q{q_no}: missing option lines")

        prompt_raw = q_lines[:opt_start]
        # Format multi-line prompt: join wrapped lines belonging to the same Q / (A)-(E) / (P)-(S) / S1 / S6 entry
        prompt_parts: list[str] = []
        for _x, t in prompt_raw:
            if re.match(r"^Q\d{1,3}\.\s*", t):
                t = re.sub(r"^Q\d{1,3}\.\s*", "", t).strip()
                prompt_parts.append(t)
            elif re.match(r"^(?:\([A-E]\)|(?:\([P-S]\))|S[16]:)\s+", t):
                prompt_parts.append(t)
            else:
                if prompt_parts:
                    prompt_parts[-1] = prompt_parts[-1] + " " + t
                else:
                    prompt_parts.append(t)
        prompt = "\n".join(prompt_parts).strip()

        opts_text = " ".join(t for _x, t in q_lines[opt_start:])
        opt_matches = list(re.finditer(r"\(([A-D])\)\s+", opts_text))
        if len(opt_matches) != 4:
            raise ValueError(f"RS Q{q_no}: expected 4 options, found {len(opt_matches)} in {opts_text!r}")
        options: dict[str, str] = {}
        for oi, om in enumerate(opt_matches):
            next_s = opt_matches[oi + 1].start() if oi + 1 < len(opt_matches) else len(opts_text)
            options[om.group(1).upper()] = clean_space(opts_text[om.end():next_s])

        questions_raw[q_no] = {"prompt": prompt, "options": options, "sourcePage": page_no}
        idx = j

    if set(questions_raw) != set(range(1, 301)):
        missing = sorted(set(range(1, 301)) - set(questions_raw))
        raise ValueError(f"RS parsed {len(questions_raw)}/300; missing {missing[:15]}")

    staged: list[dict[str, Any]] = []
    seen: dict[tuple[str, tuple[str, ...]], int] = {}
    for pos in range(1, 301):
        q = questions_raw[pos]
        label = keys[pos]
        expl = expls[pos]
        if label != expl["label"]:
            raise ValueError(f"RS Q{pos}: key {label} vs expl {expl['label']}")
        ans_order = normalize(q["options"][label])
        if ans_order not in normalize(expl["clue"]) and ans_order != normalize(expl["clue"].split(" ", 1)[0]):
            raise ValueError(f"RS Q{pos}: answer {q['options'][label]!r} not in explanation {expl['clue'][:80]!r}")
        sig = (normalize(q["prompt"]), tuple(sorted(normalize(v) for v in q["options"].values())))
        if sig in seen:
            raise ValueError(f"RS duplicate Q{seen[sig]} and Q{pos}")
        seen[sig] = pos
        staged.append({
            "id": f"english-ch14-q{pos:03d}",
            "chapterNo": 14,
            "position": pos,
            "section": None,
            "prompt": q["prompt"],
            "focusWord": None,
            "answer": label,
            "explanation": expl["clue"],
            "source": "book",
            "sourcePage": q["sourcePage"],
            "isOriginal": False,
            "options": [{"label": k, "text": q["options"][k], "isCorrect": k == label} for k in "ABCD"],
            "media": [],
        })
    return staged


def extract_comprehension() -> list[dict[str, Any]]:
    pdf_path = PDF_DIR / "English_15_Comprehension_300MCQ.pdf"
    doc = pymupdf.open(str(pdf_path))
    keys = parse_answer_key(doc, 51, 54)
    expls, passage_titles = parse_explanations(doc, 54)
    if set(passage_titles) != set(range(1, 61)):
        missing_t = sorted(set(range(1, 61)) - set(passage_titles))
        raise ValueError(f"Comprehension passage titles parsed {len(passage_titles)}/60; missing {missing_t}")

    lines: list[tuple[int, str]] = []
    for p in range(3, 51):
        for ln in clean_pdf_lines(doc[p].get_text()):
            lines.append((p + 1, ln))

    passages: dict[int, str] = {}
    questions_raw: dict[int, dict[str, Any]] = {}
    current_passage_no = 0
    idx = 0
    while idx < len(lines):
        page_no, ln = lines[idx]
        pm = re.match(r"^PASSAGE\s+(\d+)$", ln)
        if pm:
            p_no = int(pm.group(1))
            current_passage_no = p_no
            body_lines: list[str] = []
            j = idx + 1
            while j < len(lines) and not re.match(r"^(?:Q\d{1,3}\.|PASSAGE\s+\d+$)", lines[j][1]):
                body_lines.append(lines[j][1])
                j += 1
            passages[p_no] = clean_space(" ".join(body_lines))
            idx = j
            continue

        qm = re.match(r"^Q(\d{1,3})\.\s*(.+)$", ln)
        if qm:
            q_no = int(qm.group(1))
            expected_p = (q_no - 1) // 5 + 1
            if current_passage_no != expected_p:
                raise ValueError(f"RC Q{q_no} appeared under PASSAGE {current_passage_no} instead of {expected_p}")
            q_parts = [clean_space(qm.group(2))]
            j = idx + 1
            while j < len(lines) and not re.match(r"^(?:Q\d{1,3}\.|PASSAGE\s+\d+$)", lines[j][1]):
                q_parts.append(lines[j][1])
                j += 1
            # Split at (A)
            full_q = "\n".join(q_parts)
            m_opt = re.search(r"(?m)^\(A\)\s+", full_q)
            if not m_opt:
                raise ValueError(f"RC Q{q_no}: missing (A) option in {full_q!r}")
            prompt = clean_space(full_q[:m_opt.start()].replace("\n", " "))
            opts_text = clean_space(full_q[m_opt.start():].replace("\n", " "))
            opt_matches = list(re.finditer(r"\(([A-D])\)\s+", opts_text))
            if len(opt_matches) != 4:
                raise ValueError(f"RC Q{q_no}: expected 4 options, found {len(opt_matches)} in {opts_text!r}")
            options: dict[str, str] = {}
            for oi, om in enumerate(opt_matches):
                next_s = opt_matches[oi + 1].start() if oi + 1 < len(opt_matches) else len(opts_text)
                options[om.group(1).upper()] = clean_space(opts_text[om.end():next_s])

            questions_raw[q_no] = {
                "passageNo": current_passage_no,
                "prompt": prompt,
                "options": options,
                "sourcePage": page_no,
            }
            idx = j
            continue

        idx += 1

    if set(passages) != set(range(1, 61)):
        raise ValueError(f"RC passages parsed {len(passages)}/60")
    if set(questions_raw) != set(range(1, 301)):
        missing = sorted(set(range(1, 301)) - set(questions_raw))
        raise ValueError(f"RC parsed {len(questions_raw)}/300; missing {missing[:15]}")

    staged: list[dict[str, Any]] = []
    seen: dict[tuple[int, str, tuple[str, ...]], int] = {}
    for pos in range(1, 301):
        q = questions_raw[pos]
        label = keys[pos]
        expl = expls[pos]
        if label != expl["label"]:
            raise ValueError(f"RC Q{pos}: key {label} vs expl {expl['label']}")
        p_no = q["passageNo"]
        title = passage_titles[p_no]
        section = f"PASSAGE {p_no}: {title}\n{passages[p_no]}"
        sig = (p_no, normalize(q["prompt"]), tuple(sorted(normalize(v) for v in q["options"].values())))
        if sig in seen:
            raise ValueError(f"RC duplicate Q{seen[sig]} and Q{pos} in passage {p_no}")
        seen[sig] = pos
        staged.append({
            "id": f"english-ch15-q{pos:03d}",
            "chapterNo": 15,
            "position": pos,
            "section": section,
            "prompt": q["prompt"],
            "focusWord": None,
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
    sc = extract_sentence_correction()
    rs = extract_rearrangement()
    rc = extract_comprehension()

    all_questions = sc + rs + rc
    for item in all_questions:
        if "\x00" in item["prompt"] or "\ufffd" in item["prompt"] or "\x00" in item["explanation"]:
            raise ValueError(f"Invalid control/replacement char in {item['id']}")

    chapters = [
        {
            "chapterNo": 12,
            "chapter": "Sentence Correction",
            "total": len(sc),
            "sourcePdf": "English_12_Sentence_Correction_300MCQ.pdf",
            "sourcePageRange": [min(q["sourcePage"] for q in sc), max(q["sourcePage"] for q in sc)],
        },
        {
            "chapterNo": 14,
            "chapter": "Rearrangement of Sentences",
            "total": len(rs),
            "sourcePdf": "English_14_Rearrangement_of_Sentences_300MCQ.pdf",
            "sourcePageRange": [min(q["sourcePage"] for q in rs), max(q["sourcePage"] for q in rs)],
        },
        {
            "chapterNo": 15,
            "chapter": "Comprehension",
            "total": len(rc),
            "sourcePdf": "English_15_Comprehension_300MCQ.pdf",
            "sourcePageRange": [min(q["sourcePage"] for q in rc), max(q["sourcePage"] for q in rc)],
        },
    ]

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    bank = {
        "source": "Odisha Police Constable 2026 English Topic Series",
        "status": "DRAFT_REVIEW_REQUIRED",
        "chapters": chapters,
        "questions": all_questions,
    }
    (OUT_DIR / "questions.json").write_text(json.dumps(bank, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"12. Sentence Correction: {len(sc)} Qs ({sum(1 for q in sc if q['focusWord'])} highlighted)")
    print(f"14. Rearrangement of Sentences: {len(rs)} Qs")
    print(f"15. Comprehension: {len(rc)} Qs (60 passages)")
    print(f"Staged {len(all_questions)} questions at {OUT_DIR / 'questions.json'}")


if __name__ == "__main__":
    main()
