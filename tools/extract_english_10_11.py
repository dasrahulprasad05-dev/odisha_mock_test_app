#!/usr/bin/env python3
"""Extract Topic 10 (Active & Passive Voice) and Topic 11 (Direct & Indirect Speech)
300-MCQ PDFs, validate answer keys + explanations + focus words, and merge into
private-data/imports/english-topic-series/questions.json.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".deps"))
import pdfplumber

PDF_DIR = ROOT / "private-data" / "pdfs" / "english"
OUT_PATH = ROOT / "private-data" / "imports" / "english-topic-series" / "questions.json"

TOPIC_CONFIGS = [
    (10, "Active & Passive Voice", "English_10_Active_Passive_Voice_300MCQ.pdf"),
    (11, "Direct & Indirect Speech", "English_11_Direct_Indirect_Speech_300MCQ.pdf"),
]

HEADER_NOISE = re.compile(
    r"^(?:"
    r"ACTIVE\s*&\s*PASSIVE\s*VOICE\s*\|\s*300\s*MCQs.*|"
    r"DIRECT\s*&\s*INDIRECT\s*SPEECH\s*\|\s*300\s*MCQs.*|"
    r"Odisha Police Constable 2026\s*\|\s*English|"
    r"PART\s+\d+|"
    r"Questions\s+\d+-\d+\s*\|\s*Target time:.*|"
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


def verify_whole_word(sentence: str, target: str) -> str:
    pattern = re.compile(rf"(?<![A-Za-z0-9]){re.escape(target)}(?![A-Za-z0-9])", re.IGNORECASE)
    match = pattern.search(sentence)
    if match:
        return match.group(0)
    idx = sentence.lower().find(target.lower())
    if idx >= 0:
        return sentence[idx : idx + len(target)]
    raise ValueError(f"Focus word {target!r} not found in sentence {sentence!r}")


def parse_answer_key(pages: list[Any]) -> dict[int, str]:
    keys: dict[int, str] = {}
    for p in pages:
        txt = p.extract_text() or ""
        for m in re.finditer(r"\b(\d{1,3})\s+([A-D])\b", txt):
            qn = int(m.group(1))
            if 1 <= qn <= 300:
                keys[qn] = m.group(2)
    if set(keys) != set(range(1, 301)):
        missing = sorted(set(range(1, 301)) - set(keys))
        raise ValueError(f"Answer key parsed {len(keys)}/300; missing {missing[:15]}")
    return keys


def parse_explanations(pages: list[Any]) -> dict[int, dict[str, str]]:
    lines: list[str] = []
    for p in pages:
        for line in clean_pdf_lines(p.extract_text() or ""):
            if re.match(
                r"^(?:DETAILED\s+)?EXPLANATIONS\b|^PART\s+\d+\s*:|^Every answer explained",
                line,
                re.I,
            ):
                continue
            lines.append(line)

    joined = "\n".join(lines)
    markers = list(re.finditer(r"(?m)^Q(\d{1,3})\.\s+Answer:\s*\(([A-D])\)\s*", joined))
    expls: dict[int, dict[str, str]] = {}
    for i, m in enumerate(markers):
        qn = int(m.group(1))
        ans = m.group(2).upper()
        end = markers[i + 1].start() if i + 1 < len(markers) else len(joined)
        body = joined[m.end() : end].strip()
        body_lines = [ln.strip() for ln in body.splitlines() if ln.strip()]
        rebuilt: list[str] = []
        for ln in body_lines:
            if re.match(r"^(?:Rule|Clue|Explanation):", ln) or not rebuilt:
                rebuilt.append(ln)
            else:
                rebuilt[-1] = rebuilt[-1] + " " + ln
        clue = "\n".join(rebuilt).strip()
        if not clue:
            raise ValueError(f"Empty explanation for Q{qn}")
        expls[qn] = {"label": ans, "clue": clue}

    if set(expls) != set(range(1, 301)):
        missing = sorted(set(range(1, 301)) - set(expls))
        raise ValueError(f"Explanations parsed {len(expls)}/300; missing {missing[:15]}")
    return expls


def extract_topic(ch_no: int, ch_title: str, pdf_name: str) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    pdf_path = PDF_DIR / pdf_name
    with pdfplumber.open(str(pdf_path)) as pdf:
        keys = parse_answer_key(pdf.pages[39:42])
        expls = parse_explanations(pdf.pages[42:54])

        lines: list[tuple[int, str]] = []
        for p_idx in range(3, 39):
            for ln in clean_pdf_lines(pdf.pages[p_idx].extract_text() or ""):
                lines.append((p_idx + 1, ln))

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
        block_lines: list[str] = []
        j = idx + 1
        while j < len(lines) and not re.match(r"^Q\d{1,3}\.\s*", lines[j][1]):
            block_lines.append(lines[j][1])
            j += 1

        first_opt_idx = next((k for k, line in enumerate(block_lines) if re.match(r"^\(A\)\s+", line)), None)
        if first_opt_idx is None:
            raise ValueError(f"Ch{ch_no} Q{q_no}: missing (A) option in {block_lines!r}")

        stem_lines = block_lines[:first_opt_idx]
        opts_text = " ".join(block_lines[first_opt_idx:])
        opt_matches = list(re.finditer(r"\(([A-D])\)\s+", opts_text))
        if len(opt_matches) != 4:
            raise ValueError(f"Ch{ch_no} Q{q_no}: expected 4 options, found {len(opt_matches)} in {opts_text!r}")

        options: dict[str, str] = {}
        for oi, om in enumerate(opt_matches):
            next_s = opt_matches[oi + 1].start() if oi + 1 < len(opt_matches) else len(opts_text)
            options[om.group(1).upper()] = clean_space(opts_text[om.end() : next_s])

        if len({normalize(v) for v in options.values()}) != 4:
            raise ValueError(f"Ch{ch_no} Q{q_no}: duplicate options {options!r}")

        sentence = clean_space(" ".join(stem_lines))
        prompt = f"{inst}\n{sentence}" if sentence else inst

        focus_word: str | None = None
        if "Identify the error" in inst:
            err_m = re.search(r"Replace\s+[‘'](.+?)[’']\s+with", options["A"])
            if not err_m:
                raise ValueError(f"Ch{ch_no} Q{q_no}: missing Replace '...' target in option A: {options['A']!r}")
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
        raise ValueError(f"Ch{ch_no} parsed {len(questions_raw)}/300; missing {missing[:15]}")

    staged: list[dict[str, Any]] = []
    seen: dict[tuple[str, tuple[str, ...]], int] = {}
    dups: list[tuple[int, int, str]] = []
    for pos in range(1, 301):
        q = questions_raw[pos]
        label = keys[pos]
        expl = expls[pos]
        if label != expl["label"]:
            raise ValueError(f"Ch{ch_no} Q{pos}: key {label} vs expl {expl['label']}")
        if "\x00" in q["prompt"] or "\ufffd" in q["prompt"] or "\x00" in expl["clue"]:
            raise ValueError(f"Ch{ch_no} Q{pos}: control/replacement character found")
        sig = (normalize(q["prompt"]), tuple(sorted(normalize(v) for v in q["options"].values())))
        if sig in seen:
            dups.append((seen[sig], pos, q["prompt"]))
        else:
            seen[sig] = pos
        staged.append({
            "id": f"english-ch{ch_no:02d}-q{pos:03d}",
            "chapterNo": ch_no,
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

    if dups:
        print(f"Ch{ch_no} DUPLICATES ({len(dups)}): {dups[:5]}")
    else:
        print(f"Ch{ch_no} ({ch_title}): 300 Qs, 0 dups, 0 mismatches, {sum(1 for q in staged if q['focusWord'])} highlighted")

    meta = {
        "chapterNo": ch_no,
        "chapter": ch_title,
        "total": len(staged),
        "sourcePdf": pdf_name,
        "sourcePageRange": [min(q["sourcePage"] for q in staged), max(q["sourcePage"] for q in staged)],
    }
    return staged, meta


def main() -> None:
    existing = json.loads(OUT_PATH.read_text(encoding="utf-8"))
    keep_chapters = [c for c in existing.get("chapters", []) if c["chapterNo"] not in (10, 11)]
    keep_questions = [q for q in existing.get("questions", []) if q["chapterNo"] not in (10, 11)]

    for ch_no, ch_title, pdf_name in TOPIC_CONFIGS:
        qs, meta = extract_topic(ch_no, ch_title, pdf_name)
        keep_chapters.append(meta)
        keep_questions.extend(qs)

    keep_chapters.sort(key=lambda c: c["chapterNo"])
    keep_questions.sort(key=lambda q: (q["chapterNo"], q["position"]))

    existing["chapters"] = keep_chapters
    existing["questions"] = keep_questions
    OUT_PATH.write_text(json.dumps(existing, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"WRITTEN {OUT_PATH}: {len(keep_chapters)} chapters, {len(keep_questions)} questions")


if __name__ == "__main__":
    main()
