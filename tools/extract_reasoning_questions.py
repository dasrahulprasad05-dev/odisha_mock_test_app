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
    import pypdfium2 as pdfium
    from PIL import Image
except ImportError as exc:
    raise SystemExit("Install PDF tooling with: python -m pip install --target .deps pdfplumber pypdfium2 pillow") from exc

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
    {"chapterNo": 10, "chapter": "Mirror Image and Water Image", "kind": "visual_cards", "total": 400, "pdf": ROOT / "private-data" / "pdfs" / "reasoning" / "Ch10_Mirror_Image_and_Water_Image_400_MCQs.pdf"},
    {"chapterNo": 11, "chapter": "Figure Classification (Odd One Out)", "kind": "visual_cards", "total": 400, "pdf": ROOT / "private-data" / "pdfs" / "reasoning" / "Ch11_Figure_Classification_400_MCQs.pdf"},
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


def get_visual_card_boxes(page: Any) -> list[tuple[float, float, float, float]]:
    """Return sorted outer bounding boxes for each question card on a visual reasoning page."""
    seen: set[tuple[float, float]] = set()
    cards: list[tuple[float, float, float, float]] = []
    for rect in page.rects:
        if rect["x1"] - rect["x0"] > 500 and rect["bottom"] - rect["top"] < 700:
            key = (round(rect["top"], 2), round(rect["bottom"], 2))
            if key not in seen:
                seen.add(key)
                cards.append((float(rect["x0"]), float(rect["top"]), float(rect["x1"]), float(rect["bottom"])))
    return sorted(cards, key=lambda item: item[1])


def crop_pdf_region_to_png(page_bmp: Image.Image, page_height: float, bbox: tuple[float, float, float, float], scale: float, out_path: Path) -> bytes:
    """Crop a PDF-coordinate region from a rendered page bitmap and write an optimized PNG."""
    x0, top, x1, bottom = bbox
    left = max(0, int(x0 * scale))
    upper = max(0, int(top * scale))
    right = min(page_bmp.width, int(x1 * scale))
    lower = min(page_bmp.height, int(bottom * scale))
    crop = page_bmp.crop((left, upper, right, lower))
    pal_img = crop.convert("P", palette=Image.Palette.ADAPTIVE, colors=64)
    pal_img.save(out_path, format="PNG", optimize=True)
    return out_path.read_bytes()


def extract_visual_cards_chapter(
    pdf: Any,
    pdf_path: Path,
    chapter_no: int,
    chapter_name: str,
    total: int,
) -> dict[int, dict[str, Any]]:
    """Extract card-based visual Reasoning MCQs (figures + optional text choices)."""
    image_dir = ROOT / "private-data" / "question-images" / "reasoning" / f"chapter-{chapter_no:02d}"
    image_dir.mkdir(parents=True, exist_ok=True)
    result: dict[int, dict[str, Any]] = {}
    seen_hashes: dict[str, int] = {}

    doc = pdfium.PdfDocument(str(pdf_path))
    try:
        for page_index, page in enumerate(pdf.pages):
            raw_text = page.extract_text(x_tolerance=2, y_tolerance=3) or ""
            if "Answers with Explanations" in raw_text:
                break

            cards = get_visual_card_boxes(page)
            if not cards:
                continue

            words = page.extract_words(x_tolerance=2, y_tolerance=2)
            rendered_cache: dict[float, Image.Image] = {}

            for cx0, ctop, cx1, cbot in cards:
                card_text = page.crop((cx0 + 2, ctop + 2, cx1 - 2, cbot - 2)).extract_text(x_tolerance=2, y_tolerance=3) or ""
                match = re.match(r"(?ms)^Q(\d{1,3})\.\s*(.*)$", card_text)
                if not match:
                    raise ValueError(f"{chapter_name} page {page_index + 1}: unable to parse card prompt.")
                number = int(match.group(1))
                if not (1 <= number <= total):
                    raise ValueError(f"{chapter_name} page {page_index + 1}: unexpected question Q{number}.")
                if number in result:
                    raise ValueError(f"{chapter_name}: duplicate question Q{number}.")

                rest = match.group(2)
                card_imgs = [im for im in page.images if ctop <= im["top"] <= cbot and im["bottom"] <= cbot + 2]
                card_words = [w for w in words if ctop <= w["top"] <= cbot and cx0 <= w["x0"] <= cx1]
                if not card_imgs:
                    raise ValueError(f"{chapter_name} Q{number}: no embedded figure images found.")

                min_im_top = min(float(im["top"]) for im in card_imgs)
                stem_bottom = max(
                    (float(w["bottom"]) for w in card_words if float(w["top"]) < min_im_top - 4.0),
                    default=ctop + 3.0,
                )
                safe_top = max(ctop + 3.0, min(min_im_top, stem_bottom + 2.0))

                text_opt_match = re.search(r"(?m)^\s*A\)", rest)
                if text_opt_match:
                    prompt = re.sub(r"\s+", " ", rest[: text_opt_match.start()]).strip()
                    opt_block = rest[text_opt_match.start() :]
                    choices = list(re.finditer(r"(?m)^\s*([A-D])\)\s*", opt_block))
                    if len(choices) < 4 or [c.group(1) for c in choices[:4]] != list("ABCD"):
                        raise ValueError(f"{chapter_name} Q{number}: missing text options A-D.")
                    option_map = {
                        choices[i].group(1): re.sub(
                            r"\s+",
                            " ",
                            opt_block[choices[i].end() : (choices[i + 1].start() if i < 3 else len(opt_block))],
                        ).strip()
                        for i in range(4)
                    }
                    has_text_options = True
                    scale = 2.4
                    im0 = card_imgs[0]
                    crop_bbox = (
                        max(cx0 + 3, float(im0["x0"]) - 4),
                        max(safe_top, float(im0["top"]) - 4),
                        min(cx1 - 3, float(im0["x1"]) + 4),
                        min(cbot - 3, float(im0["bottom"]) + 4),
                    )
                    alt_text = f"{chapter_name} Q{number} reference figure"
                else:
                    cleaned_prompt = re.sub(r"(?m)^\s*(?:A\s+B(?:\s+C\s+D)?|C\s+D)\s*$", "", rest).strip()
                    prompt = re.sub(r"\s+", " ", cleaned_prompt).strip()
                    option_map = {label: f"Figure ({label})" for label in "ABCD"}
                    has_text_options = False
                    opt_words = [w for w in card_words if w["text"] in {"A", "B", "C", "D"} and float(w["top"]) >= min_im_top]
                    if sorted(w["text"] for w in opt_words) != ["A", "B", "C", "D"]:
                        raise ValueError(f"{chapter_name} Q{number}: missing figure option labels A-D.")
                    boxes = [(float(im["x0"]), float(im["top"]), float(im["x1"]), float(im["bottom"])) for im in card_imgs] + [
                        (float(w["x0"]), float(w["top"]), float(w["x1"]), float(w["bottom"])) for w in opt_words
                    ]
                    pad = 5.0
                    scale = 2.2
                    crop_bbox = (
                        max(cx0 + 3, min(b[0] for b in boxes) - pad),
                        max(safe_top, min(b[1] for b in boxes) - pad),
                        min(cx1 - 3, max(b[2] for b in boxes) + pad),
                        min(cbot - 3, max(b[3] for b in boxes) + pad),
                    )
                    alt_text = f"{chapter_name} Q{number} figure and options (A) to (D)"

                if not prompt or any(not option_map.get(lbl) for lbl in "ABCD"):
                    raise ValueError(f"{chapter_name} Q{number}: empty prompt or option.")

                if scale not in rendered_cache:
                    rendered_cache[scale] = doc[page_index].render(scale=scale).to_pil()
                storage_key = f"question-images/reasoning/chapter-{chapter_no:02d}/q{number:03d}.png"
                out_path = ROOT / "private-data" / storage_key
                png_bytes = crop_pdf_region_to_png(rendered_cache[scale], float(page.height), crop_bbox, scale, out_path)
                digest = hashlib.sha256(png_bytes).hexdigest()
                if digest in seen_hashes:
                    raise ValueError(f"{chapter_name}: duplicate figure image between Q{seen_hashes[digest]} and Q{number}.")
                seen_hashes[digest] = number

                result[number] = {
                    "prompt": prompt,
                    "options": option_map,
                    "sourcePage": page_index + 1,
                    "hasTextOptions": has_text_options,
                    "media": [
                        {
                            "storageKey": storage_key,
                            "mimeType": "image/png",
                            "altText": alt_text,
                            "position": 0,
                        }
                    ],
                }
    finally:
        doc.close()

    if set(result) != set(range(1, total + 1)):
        missing = sorted(set(range(1, total + 1)) - set(result))
        raise ValueError(f"{chapter_name}: visual card extraction found {len(result)} items; missing: {missing[:20]}.")
    return result


def extract_visual_card_answers(pdf: Any, total: int) -> dict[int, dict[str, str]]:
    """Extract answers and explanations from the unified table at the end of a visual card PDF."""
    pages: list[str] = []
    in_answers = False
    for page in pdf.pages:
        raw = page.extract_text(x_tolerance=2, y_tolerance=3) or ""
        if "Answers with Explanations" in raw:
            in_answers = True
        if not in_answers:
            continue
        cleaned = raw.replace("\u00a0", " ").replace("\u00ad", "-").replace("\ufffd", "-")
        cleaned = re.sub(r"(?m)^\s*Answers with Explanations\s*$", "", cleaned)
        cleaned = re.sub(r"(?m)^\s*Page\s+\d+\s+of\s+\d+\s*$", "", cleaned)
        cleaned = re.sub(
            r"(?m)^\s*(?:(?:Mirror|Water)\s+Image\s+of\b|Identify\s+the\s+Relation:\b|Odd\s+One\s+Out:\b).*$",
            "",
            cleaned,
        )
        pages.append(cleaned.strip())

    full_text = "\n".join(pages)
    result: dict[int, dict[str, str]] = {}
    pattern = re.compile(
        r"(?ms)^\s*(\d{1,3})\s+([A-D])(?:\)\s*([^\s\r\n]+))?[ \t]+(.*?)(?=^\s*\d{1,3}\s+[A-D](?:\)|\s)|\Z)"
    )
    for match in pattern.finditer(full_text):
        number = int(match.group(1))
        if not (1 <= number <= total):
            continue
        label = match.group(2).upper()
        answer_text = (match.group(3) or "").strip()
        explanation = re.sub(r"\s+", " ", match.group(4)).strip()
        result[number] = {"label": label, "answerText": answer_text, "explanation": explanation}

    if set(result) != set(range(1, total + 1)):
        missing = sorted(set(range(1, total + 1)) - set(result))
        raise ValueError(f"Visual card answers have {len(result)} entries; missing: {missing[:20]}.")
    return result


def extract_chapter(chapter: dict[str, Any]) -> list[dict[str, Any]]:
    source = chapter["pdf"]
    if not source.is_file():
        raise FileNotFoundError(f"PDF not found: {source}")
    kind = chapter.get("kind", "text")
    total = int(chapter.get("total", 300))
    is_figure = kind in ("figure", "visual_cards")
    with pdfplumber.open(source) as pdf:
        if kind == "visual_cards":
            questions = extract_visual_cards_chapter(pdf, source, chapter["chapterNo"], chapter["chapter"], total)
            solutions = extract_visual_card_answers(pdf, total)
            answer_key = {num: sol["label"] for num, sol in solutions.items()}
        elif kind == "figure":
            questions = extract_figure_questions_qdot(pdf, chapter["chapterNo"], chapter["chapter"])
            answer_key = extract_answer_key_qdot(pdf)
            solutions = extract_solutions_qdot(pdf)
        else:
            questions = extract_questions_qdot(pdf)
            answer_key = extract_answer_key_qdot(pdf)
            solutions = extract_solutions_qdot(pdf)

    staged: list[dict[str, Any]] = []
    seen: dict[tuple[str, tuple[str, ...]], int] = {}
    for position in range(1, total + 1):
        question = questions[position]
        solution = solutions[position]
        if answer_key[position] != solution["label"]:
            raise ValueError(f"Question {position}: key and solution disagree ({answer_key[position]} vs {solution['label']}).")
        if not solution["explanation"]:
            raise ValueError(f"Question {position}: missing explanation in {chapter['chapter']}.")
        if question.get("hasTextOptions") and solution["answerText"]:
            answer_text = question["options"][answer_key[position]]
            if normalize_answer(answer_text) != normalize_answer(solution["answerText"]):
                raise ValueError(f"Question {position}: choice {answer_text!r} differs from solution answer {solution['answerText']!r}.")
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
        print(f"{chapter['chapterNo']}. {chapter['chapter']}: {len(questions)} questions; answer keys match detailed solutions; no duplicate MCQs.")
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
