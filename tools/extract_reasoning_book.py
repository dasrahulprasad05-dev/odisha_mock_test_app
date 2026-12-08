#!/usr/bin/env python3
"""Stage an MCQ bank from the supplied book and fill short chapters with new items.

Source questions stay unpublished until a human has checked text, answer keys, and
image crops. Run from the project root with:
  python tools/extract_reasoning_book.py "path/to/book.pdf"
"""

from __future__ import annotations

import json
import random
import re
import sys
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".deps"))

try:
    import pdfplumber
    import pypdfium2 as pdfium
    from PIL import Image, ImageDraw
except ImportError as exc:
    raise SystemExit("Install PDF tooling with: python -m pip install --target .deps pypdf pdfplumber") from exc


@dataclass(frozen=True)
class Chapter:
    no: int
    title: str
    printed_first: int
    printed_last: int


CHAPTERS = [
    Chapter(1, "Analogy", 1, 16), Chapter(2, "Coding Decoding", 17, 31),
    Chapter(3, "Figure Series", 32, 44), Chapter(4, "Dice", 45, 55),
    Chapter(5, "Mirror Image", 56, 75), Chapter(6, "Paper Cutting", 76, 93),
    Chapter(7, "Embedded Figure", 94, 109), Chapter(8, "Syllogism", 110, 145),
    Chapter(9, "Number Series", 146, 159), Chapter(10, "Letter Series", 160, 173),
    Chapter(11, "Symbol and Notations", 174, 187), Chapter(12, "Venn Diagram", 188, 199),
    Chapter(13, "Dictionary", 200, 206), Chapter(14, "Sitting Arrangement", 207, 221),
    Chapter(15, "Blood Relations", 222, 226), Chapter(16, "Calendar", 227, 231),
    Chapter(17, "Missing Number", 232, 249), Chapter(18, "Odd Number Pair", 250, 259),
    Chapter(19, "Figure Counting", 260, 262), Chapter(20, "Completion of Figures", 263, 268),
    Chapter(21, "Direction", 269, 274), Chapter(22, "Complete Series", 275, 277),
    Chapter(23, "Similarity", 278, 279), Chapter(24, "Arithmetic Problem", 280, 283),
    Chapter(25, "Cube", 284, 285), Chapter(26, "Coded Inequality", 286, 286),
    Chapter(27, "Word Arrangement", 287, 289), Chapter(28, "Ranking", 290, 290),
]

VISUAL_CHAPTERS = {3, 4, 5, 6, 7, 12, 17, 19, 20, 25}
SOURCE_KEY_RE = re.compile(r"(\d{1,3})\s*\.\s*\(([a-d])(?:[a-d])?\)", re.I)
QUESTION_RE = re.compile(r"^(\d{1,3})\.\s*(.*)$")
OPTION_RE = re.compile(r"\(([a-d])\)\s*", re.I)
HINDI_FONT_MARKERS = {
    "fodYi", "p;u", "djas", "dj", "dhft", "fuEufyf[kr", "vkSj", "gSA",
    "gS", "fn,", "mlh", "la[;k", "idz", "izdkj", "dks", "igyh", "nwljh",
    "rhlj", "pkSFkh", "ikpa", "lgh", "vFkiZ", "rkfoZQd", "lca fa", "laca fa",
    "djrk", "dksu", "fnu", "Fkk", "lIrkg", "fu", "ml", "vk", "dkuS",
}
HINDI_WORDS = {w.lower() for w in HINDI_FONT_MARKERS}
TRANSLIT_RE = re.compile(
    r"\b(?:fu\w*|fodYi\w*|djr\w*|djas\w*|vkSj|gSA?|dkuS|dksu|fnu|Fkk|lIrkg|mlh?|la\[;k|fn,|x,|izdkj|vFkZ\w*|lgh|O;fDr|fou;|ek/o|uhy|lkxj)\b",
    re.I,
)


def answer_key_marker(line: str) -> bool:
    compact = re.sub(r"[^A-Z]", "", line.upper())
    return len(compact) >= 6 and "ANS" in compact and ("KEY" in compact or compact.endswith("EY"))


def extract_answer_keys(page_texts: list[str]) -> dict[int, str]:
    keys: dict[int, str] = {}
    for text in page_texts:
        lines = text.splitlines()
        start = next((i for i, line in enumerate(lines) if answer_key_marker(line)), None)
        if start is None:
            continue
        tail = "\n".join(lines[start + 1 :])
        tail = re.sub(r"(?<=\d)[A-Za-z](?=\.)", "", tail)
        tail = re.sub(r"(\d{1,3})\.\s*[A-Za-z]\s*(\([a-d](?:[a-d])?\))", r"\1. \2", tail, flags=re.I)
        for match in SOURCE_KEY_RE.finditer(tail):
            keys[int(match.group(1))] = match.group(2)[0].upper()
    return keys


def remove_encoded_hindi(line: str) -> bool:
    words = re.findall(r"[A-Za-z�]+", line)
    lower = {word.lower() for word in words}
    if lower & HINDI_WORDS:
        return True
    if any(token in line.lower() for token in ("la[;", "fuEuf", "fo|k", "x, fod", "ml fod")):
        return True
    if re.search(r"(?:O;fDr|fou;|ek/o|uhy|lkxj|d s|e as)", line, re.I):
        return True
    if len(line) > 24 and sum(line.count(mark) for mark in (";", "[", "]", "�")) >= 2:
        return True
    if TRANSLIT_RE.search(line):
        return True
    # Legacy Hindi font text tends to contain several short transliteration tokens.
    unusual = sum(bool(re.fullmatch(r"(?:vk|ml|gS|gSA|ls|dk|ds|dks|x,|fn,|ij|vkSj|esa)", w.lower())) for w in words)
    return unusual >= 3 and not re.search(r"\b(select|which|what|following|option|same|way|number|figure|term|word)\b", line, re.I)


def clean_block_lines(lines: list[str], keep_letter_sequences: bool = False) -> tuple[str, list[str]]:
    prompt_lines: list[str] = []
    options: dict[str, str] = {}
    for raw in lines:
        line = re.sub(r"\s+", " ", raw).strip()
        if not line or re.fullmatch(r"[A-Za-z]", line):
            continue
        if "JOIN TELEGRAM" in line.upper() or "RANKERS' GURUKUL" in line.upper():
            continue
        if re.search(r"\(SSC\s+(?:CGL|CHSL|MTS|CPO)", line, re.I) or "SHIFT" in line.upper() or re.search(r"\bIFT-\d\)", line):
            continue
        line = re.sub(r"(?<=[?.!])/.*$", "", line).strip()
        translit = TRANSLIT_RE.search(line)
        if translit:
            prefix = line[: translit.start()].strip(" .:/-")
            if len(prefix.split()) >= 3 and re.search(r"\b(the|is|are|was|were|what|which|how|select|option|following)\b", prefix, re.I):
                line = prefix
            else:
                continue
        if remove_encoded_hindi(line):
            continue
        if not keep_letter_sequences and re.fullmatch(r"(?:[A-Za-z?]\s+){1,5}[A-Za-z?]?", line):
            continue
        matches = list(OPTION_RE.finditer(line))
        if matches:
            for index, match in enumerate(matches):
                label = match.group(1).upper()
                end = matches[index + 1].start() if index + 1 < len(matches) else len(line)
                value = line[match.end() : end].strip(" \t.,;:")
                value = value.split("/")[0].strip()
                if value and label not in options:
                    options[label] = value[:240]
            continue
        line = re.sub(r"^[a-z](?=[A-Z])", "", line)
        line = re.sub(r"(?<=\.)\s*[a-z](?=[A-Z])", " ", line)
        line = re.sub(r"\s+[a-z]\s*$", "", line)
        line = line.replace("�", "")
        if line:
            prompt_lines.append(line)
    prompt = " ".join(prompt_lines)
    prompt = re.sub(r"\s+", " ", prompt).strip()
    return prompt, [options.get(letter, f"Option {letter}") for letter in "ABCD"]


def figure_crop_bands(page: Any, box: tuple[float, float, float, float]) -> list[list[float]]:
    """Find compact vector-art rows inside a question, excluding long watermark/text rules."""
    x0, top, x1, bottom = box
    shapes: list[tuple[float, float, float, float]] = []
    for kind in ("rects", "curves", "lines"):
        for item in getattr(page, kind):
            left, upper = float(item["x0"]), float(item["top"])
            right, lower = float(item["x1"]), float(item["bottom"])
            width, height = right - left, lower - upper
            if left < x0 or right > x1 or upper < top or lower > bottom:
                continue
            if kind == "rects":
                usable = 5 <= width <= 160 and 5 <= height <= 120
            elif kind == "curves":
                usable = 4 <= width <= 85 and 4 <= height <= 85
            else:
                usable = max(width, height) >= 4 and max(width, height) <= 85
            # Small, wide filled bars are often publisher/source labels.
            if width > 90 and height < 18:
                usable = False
            if usable:
                shapes.append((left, upper, right, lower))
    if not shapes:
        return []

    # Join drawing pieces on the same horizontal row, keeping distant rows
    # separate so publisher labels between a puzzle and its choices are omitted.
    shapes.sort(key=lambda value: value[1])
    bands: list[list[float]] = []
    for left, upper, right, lower in shapes:
        touching = next((band for band in reversed(bands) if upper <= band[3] + 12), None)
        if touching is None:
            bands.append([left, upper, right, lower])
        else:
            touching[0] = min(touching[0], left)
            touching[1] = min(touching[1], upper)
            touching[2] = max(touching[2], right)
            touching[3] = max(touching[3], lower)
    # Use one tight, question-specific width for its figure rows. Padding keeps
    # printed option labels while removing the page-column whitespace.
    figure_left = max(x0 + 3, min(band[0] for band in bands) - 24)
    figure_right = min(x1 - 3, max(band[2] for band in bands) + 24)
    expanded = []
    for _left, upper, _right, lower in bands:
        left = figure_left
        right = figure_right
        upper = max(top, upper - 3)
        lower = min(bottom, lower + 3)
        if right - left >= 12 and lower - upper >= 10:
            expanded.append([round(left, 2), round(upper, 2), round(right, 2), round(lower, 2)])
    return expanded


def extract_chapter_questions(chapter: Chapter, pdf: Any) -> tuple[list[dict[str, Any]], dict[int, str]]:
    page_texts: list[str] = []
    segments: list[dict[str, Any]] = []
    for printed_page in range(chapter.printed_first, chapter.printed_last + 1):
        page_index = printed_page + 3
        page = pdf.pages[page_index]
        all_lines = page.extract_text_lines()
        page_texts.append("\n".join(line["text"] for line in all_lines))
        key_y = min((line["top"] for line in all_lines if answer_key_marker(line["text"])), default=page.height - 25)
        words = page.extract_words(x_tolerance=2, y_tolerance=3)
        for side, (x0, x1) in enumerate(((20, 280), (280, 592))):
            column = page.crop((x0, 0, x1, page.height))
            if side == 0:
                markers = [w for w in words if 22 <= w["x0"] < 45]
            else:
                markers = [w for w in words if 280 <= w["x0"] < 307]
            starts = [(float(word["top"]), int(word["text"][:-1])) for word in markers
                      if re.fullmatch(r"\d{1,3}\.", word["text"])
                      and 45 < word["top"] < key_y - 2 and word["top"] < page.height - 30]
            starts.sort(key=lambda item: item[0])
            # Rare layout artifacts can duplicate a marker at the same y.
            starts = list(dict.fromkeys(starts))
            for item_index, (start_y, qno) in enumerate(starts):
                if item_index + 1 < len(starts):
                    end_y = starts[item_index + 1][0] - 2
                else:
                    end_y = min(key_y, page.height - 30)
                top = max(0, start_y - 2)
                if end_y - top < 30:
                    continue
                box = (x0, top, x1, end_y)
                block = page.crop(box)
                raw_lines = [line["text"] for line in block.extract_text_lines()]
                if raw_lines:
                    raw_lines[0] = re.sub(r"^\d{1,3}\.\s*", "", raw_lines[0].strip(), count=1)
                prompt, option_text = clean_block_lines(raw_lines, keep_letter_sequences=chapter.no in {10, 22})
                if not prompt:
                    prompt = "Select the correct option shown in the question image."
                storage_key = None
                if chapter.no in VISUAL_CHAPTERS:
                    storage_key = f"question-images/reasoning/chapter-{chapter.no:02d}/book-{qno:03d}-page-{page_index + 1:03d}-col-{side + 1}.png"
                segments.append({
                    "chapterNo": chapter.no,
                    "questionNo": qno,
                    "prompt": prompt,
                    "optionTexts": option_text,
                    "sourcePage": page_index + 1,
                    "bbox": [round(x0, 2), round(top, 2), round(x1, 2), round(end_y, 2)],
                    "figureCropBoxes": figure_crop_bands(page, box) if chapter.no in VISUAL_CHAPTERS else [],
                    "sourceText": "\n".join(raw_lines),
                    "storageKey": storage_key,
                    "side": side,
                })
    keys = extract_answer_keys(page_texts)
    return sorted(segments, key=lambda item: item["questionNo"]), keys


def mcq(chapter_no: int, position: int, prompt: str, correct: str, distractors: list[str], explanation: str, rng: random.Random) -> dict[str, Any]:
    choices = []
    for value in [correct, *distractors]:
        if value not in choices:
            choices.append(value)
    while len(choices) < 4:
        candidate = f"None of these ({len(choices) + 1})"
        if candidate not in choices:
            choices.append(candidate)
    choices = choices[:4]
    rng.shuffle(choices)
    options = [
        {"label": chr(65 + i), "text": text, "isCorrect": text == correct}
        for i, text in enumerate(choices)
    ]
    return {
        "chapterNo": chapter_no,
        "position": position,
        "prompt": prompt,
        "options": options,
        "answer": next(option["label"] for option in options if option["isCorrect"]),
        "explanation": explanation,
        "source": "original",
        "sourcePage": None,
        "isOriginal": True,
        "media": [],
    }


def original_question(chapter: Chapter, position: int, seed: int) -> dict[str, Any]:
    rng = random.Random(seed * 7919 + chapter.no * 104729)
    n = position
    if chapter.no == 1:  # Analogy
        pairs = [("Bird", "Nest", "Bee", "Hive"), ("Puppy", "Dog", "Kitten", "Cat"), ("Hand", "Glove", "Foot", "Shoe"), ("Author", "Book", "Composer", "Song")]
        a, b, c, correct = pairs[(n - 1) % len(pairs)]
        distractors = [pair[3] for pair in pairs if pair[3] != correct]
        return mcq(1, position, f"Complete the analogy: {a} : {b} :: {c} : ?", correct, distractors, "The second pair follows the same relationship as the first pair.", rng)
    if chapter.no == 2:  # Coding and decoding
        word = ["CAT", "DOG", "SUN", "MAP", "BOX", "PEN", "RED", "CUP"][(n - 1) % 8]
        shift = 1 + n % 3
        encode = lambda value: "".join(chr((ord(char) - 65 + shift) % 26 + 65) for char in value)
        correct = encode(word)
        wrong = [encode(word[::-1]), encode(word[1:] + word[:1]), encode(word)[:-1] + "Z"]
        return mcq(2, position, f"In a code, each letter is moved {shift} place{'s' if shift > 1 else ''} forward in the alphabet. How is {word} written?", correct, wrong, f"Move each letter of {word} forward by {shift} alphabet place{'s' if shift > 1 else ''}.", rng)
    if chapter.no == 3:  # Figure series
        shapes = ["▲", "○", "□", "◇", "★", "⬟"]
        first = shapes[(n + 1) % len(shapes)]
        second = shapes[(n + 3) % len(shapes)]
        third = shapes[(n + 5) % len(shapes)]
        if n % 2:
            sequence, correct = [first, second, first, second], first
            explanation = "The two figures alternate, so the next figure matches the first."
        else:
            sequence, correct = [first, second, third, first], second
            explanation = "The three-figure pattern repeats after its fourth position."
        distractors = [shape for shape in shapes if shape != correct][:3]
        return mcq(3, position, f"Complete the figure series: {', '.join(sequence)}, ?", correct, distractors, explanation, rng)
    if chapter.no == 4:  # Dice
        faces = list(range(1, 7))
        rng.shuffle(faces)
        top, front, right, opposite_front, opposite_right, bottom = faces
        wanted = front
        correct = str(opposite_front)
        distractors = [str(v) for v in (right, bottom, top)]
        prompt = (f"Two views of the same die are shown: view 1 has top {top}, front {front}, right {right}; "
                  f"view 2 has top {top}, front {opposite_front}, right {opposite_right}. Which face is opposite {wanted}?")
        return mcq(4, position, prompt, correct, distractors, "With the same top face, the front and rear faces in these two views are opposite.", rng)
    if chapter.no == 5:  # Mirror image
        words = ["ODISHA", "MINT", "ROAD", "CAMP", "BIRD", "STONE", "PLANT", "FORK"]
        word = words[(n - 1) % len(words)]
        correct = word[::-1]
        distractors = [word, word[1:] + word[:1], word[-1] + word[:-1]]
        return mcq(5, position, f"A word is viewed in a vertical mirror. Which letter order appears from left to right for {word}?", correct, distractors, "A vertical mirror reverses the left-to-right order of the letters.", rng)
    if chapter.no == 6:  # Paper cutting
        folds = 1 + (n % 3)
        holes = 2 ** folds
        return mcq(6, position, f"A square sheet is folded {folds} time{'s' if folds > 1 else ''}. One hole is punched away from every fold. How many holes appear when it is fully unfolded?", str(holes), [str(max(1, holes // 2)), str(holes + 2), str(holes * 2)], "Each fold doubles the number of layers, so the hole count is 2 to the power of the number of folds.", rng)
    if chapter.no == 7:  # Embedded figure
        target = ["△", "□", "○", "◇"][(n - 1) % 4]
        correct = f"A larger outline with {target} drawn completely inside it"
        distractors = [f"{target} touching the outline from outside", f"{target} next to the outline", "Two outlines with no inner shape"]
        return mcq(7, position, f"Which description contains the target figure {target} as a complete shape inside a larger outline?", correct, distractors, "The embedded figure must appear fully inside the larger outline.", rng)
    if chapter.no == 8:  # Syllogism
        a, b, c = [f"Group {letter}" for letter in ("A", "B", "C")]
        prompt = f"Statements: All {a} are {b}. All {b} are {c}. Conclusions: I. All {a} are {c}. II. All {c} are {a}. Which conclusion(s) follow?"
        return mcq(8, position, prompt, "Only conclusion I follows", ["Only conclusion II follows", "Both conclusions follow", "Neither conclusion follows"], "The first two statements place A inside B and B inside C, so A is inside C, but C need not be inside A.", rng)
    if chapter.no == 9:  # Number series
        start = 3 + n % 19
        step = 2 + n % 12
        seq = [start + i * step for i in range(4)]
        answer = start + 4 * step
        return mcq(9, position, f"Find the next number: {', '.join(map(str, seq))}, ?", str(answer), [str(answer + 1), str(answer + 2), str(answer + step)], f"The numbers increase by {step} each time.", rng)
    if chapter.no == 10:  # Letter series
        start = (n * 3) % 18
        step = 1 + n % 4
        letters = [chr(65 + ((start + i * step) % 26)) for i in range(4)]
        answer = chr(65 + ((start + 4 * step) % 26))
        wrong = [chr(65 + ((ord(answer) - 65 + delta) % 26)) for delta in (1, 2, 3)]
        return mcq(10, position, f"Choose the next letter: {', '.join(letters)}, ?", answer, wrong, f"Move forward {step} letters each time, wrapping from Z back to A if needed.", rng)
    if chapter.no == 11:  # Symbol and notations
        a, b, c = 2 + n % 7, 3 + n % 5, 2 + n % 6
        answer = str((a + b) * c)
        return mcq(11, position, f"If @ means + and # means ×, evaluate ({a} @ {b}) # {c}.", answer, [str(a + b * c), str(a * b + c), str((a + b) * (c + 1))], f"Replace @ with addition and # with multiplication: ({a} + {b}) × {c} = {answer}.", rng)
    if chapter.no == 12:  # Venn diagram
        triples = [("sparrows", "birds", "reptiles"), ("whales", "mammals", "insects"), ("cars", "vehicles", "plants"), ("roses", "flowers", "machines"), ("squares", "rectangles", "circles"), ("oak trees", "trees", "fish"), ("triangles", "polygons", "mammals")]
        a, b, c = triples[(n - 1) % len(triples)]
        return mcq(12, position, f"A Venn diagram represents these facts: every {a} is a {b}, and no {b} is a {c}. Which relation must be true?", f"No {a} is a {c}", [f"Every {c} is a {a}", f"Every {b} is a {a}", f"Some {a} are {c}"], f"The {a} set is inside {b}, and {b} does not overlap {c}; therefore {a} cannot overlap {c}.", rng)
    if chapter.no == 13:  # Dictionary order
        bank = ["ABLE", "ACORN", "ACTOR", "ADAPT", "ALERT", "ALMOND", "ANGLE", "APPLE", "APRIL", "BEACH", "BEARD", "BEGAN", "BERRY", "BIRCH", "BLADE", "BLEND", "BRAVE", "BREAD", "BRICK", "BRING", "CABLE", "CAMEL", "CANDY", "CARGO", "CARRY", "CATCH", "CEDAR", "CHAIN", "CHAIR", "CHALK", "CHARM", "CHEAP", "CHEER", "CHESS", "CHIEF", "CHILD", "CHOIR", "CIVIL", "CLAIM", "CLASS", "CLEAN", "CLEAR", "CLERK", "CLICK", "CLIMB", "CLOCK", "CLOUD", "COACH", "COAST", "COLOR", "COMET", "CORAL", "COURT", "COVER", "CRANE", "CREAM", "CROSS", "CROWN", "DAILY", "DAIRY", "DANCE", "DARING", "DEALT", "DEATH", "DEBUT", "DECOR", "DELAY", "DELTA", "DENSE", "DEPTH", "DOING", "DOUBT", "DOZEN", "DRAFT", "DRAMA", "DRAWN", "DREAM", "DRINK", "DRIVE", "EAGER", "EAGLE", "EARLY", "EARTH", "EIGHT", "ELDER", "ELECT", "ELITE", "EMPTY", "ENJOY", "ENTER", "ENTRY", "EQUAL", "ERROR", "EVENT", "EVERY", "EXACT", "EXIST", "EXTRA"]
        words = sorted(rng.sample(bank, 4))
        rank = n % 4
        correct = words[rank]
        return mcq(13, position, f"Which of these words would appear {['first','second','third','fourth'][rank]} in dictionary order?", correct, [word for word in words if word != correct], "Compare the letters from left to right; the earlier differing letter determines dictionary order.", rng)
    if chapter.no == 14:  # Sitting arrangement
        names = rng.sample(["Asha", "Bina", "Chitra", "Deepa", "Esha", "Farah", "Gita", "Hema"], 4)
        left, second, third, right = names
        prompt = f"Four friends sit in a row facing north. {left} is at the left end. {second} sits immediately to the right of {left}; {third} sits immediately to the right of {second}. Who sits at the right end?"
        return mcq(14, position, prompt, right, [left, second, third], "The first three seats are occupied from left to right by the named friends, leaving the last friend at the right end.", rng)
    if chapter.no == 15:  # Blood relations
        templates = [
            ("{a} is the mother of {b}. How is {a} related to {b}?", "Mother", "The relationship is stated directly."),
            ("{a} is the father of {b}. How is {a} related to {b}?", "Father", "The relationship is stated directly."),
            ("{a} is the sister of {b}. How is {a} related to {b}?", "Sister", "The relationship is stated directly."),
            ("{a} is the brother of {b}. How is {a} related to {b}?", "Brother", "The relationship is stated directly."),
            ("{a} is the mother of {b}, and {b} is the mother of {c}. How is {a} related to {c}?", "Grandmother", "A mother of a parent is a grandmother."),
            ("{a} is the father of {b}, and {b} is the father of {c}. How is {a} related to {c}?", "Grandfather", "A father of a parent is a grandfather."),
            ("{a} is the sister of {b}, and {b} is the mother of {c}. How is {a} related to {c}?", "Aunt", "A parent's sister is an aunt."),
            ("{a} is the brother of {b}, and {b} is the father of {c}. How is {a} related to {c}?", "Uncle", "A parent's brother is an uncle."),
            ("{a} and {b} have the same mother. {a} is male and {b} is female. How is {a} related to {b}?", "Brother", "A male sibling is a brother."),
            ("{a} and {b} have the same parents. {a} is female and {b} is male. How is {a} related to {b}?", "Sister", "A female sibling is a sister."),
            ("{a} is the daughter of {b}. {b} is the father of {c}. How is {a} related to {c}?", "Sister", "Both are children of the same father; the female sibling is a sister."),
            ("{a} is the son of {b}. {b} is the mother of {c}. How is {a} related to {c}?", "Brother", "Both are children of the same mother; the male sibling is a brother."),
        ]
        template, correct, why = templates[(n - 1) % len(templates)]
        names = rng.sample(["Mira", "Ravi", "Nita", "Kiran", "Sonal", "Amit", "Tara", "Dev", "Isha", "Neel", "Rohan", "Pia"], 3)
        prompt = template.format(a=names[0], b=names[1], c=names[2])
        distractor_bank = ["Mother", "Father", "Brother", "Sister", "Aunt", "Uncle", "Grandmother", "Grandfather", "Cousin"]
        distractors = [item for item in distractor_bank if item != correct]
        rng.shuffle(distractors)
        return mcq(15, position, prompt, correct, distractors[:3], why, rng)
    if chapter.no == 16:  # Calendar
        start = date(2020 + (n % 9), 1, 1) + timedelta(days=rng.randrange(0, 300))
        target = start + timedelta(days=1 + (n % 60))
        correct = target.strftime("%A")
        days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
        distractors = [day for day in days if day != correct][:3]
        return mcq(16, position, f"If {start.strftime('%d %B %Y')} is {start.strftime('%A')}, what day of the week is {target.strftime('%d %B %Y')}?", correct, distractors, f"Count forward {(target - start).days} days; the weekday advances by one for each day.", rng)
    if chapter.no == 17:  # Missing number
        start = 2 + (n % 24)
        step = 2 + (n % 9)
        seq = [start + i * step for i in range(4)]
        correct = str(start + 4 * step)
        return mcq(17, position, f"Find the missing next number: {', '.join(map(str, seq))}, ?", correct, [str(int(correct) + 1), str(int(correct) + 2), str(int(correct) + 3)], f"The sequence increases by {step} each time.", rng)
    if chapter.no == 18:  # Odd number pair
        multiplier = 2 + (n % 4)
        pairs = [(x, x * multiplier) for x in (3, 5, 7)]
        outlier = (11, 11 * multiplier + 1)
        all_pairs = pairs + [outlier]
        rng.shuffle(all_pairs)
        correct = f"({outlier[0]}, {outlier[1]})"
        opts = [f"({a}, {b})" for a, b in all_pairs if (a, b) != outlier]
        return mcq(18, position, f"Three number pairs follow the same rule. Which pair is the odd one out? {', '.join(f'({a}, {b})' for a, b in all_pairs)}", correct, opts, f"In the three matching pairs, the second number is {multiplier} times the first; the odd pair breaks that rule.", rng)
    if chapter.no == 19:  # Figure counting
        side = 2 + ((n - 1) % 9)
        total = side * (side + 1) * (2 * side + 1) // 6
        return mcq(19, position, f"A square is divided into a {side} by {side} grid of equal small squares. How many squares of all sizes are in the figure?", str(total), [str(side * side), str(total + side), str(total - 1)], f"Count 1×1, 2×2, and larger squares: 1² + 2² + … + {side}² = {total}.", rng)
    if chapter.no == 20:  # Completion of figures
        arrows = ["↑", "→", "↓", "←"]
        offset = n % 4
        turn = (1, -1, 2)[n % 3]
        seq = [arrows[(offset + i * turn) % 4] for i in range(3)]
        correct = arrows[(offset + 3 * turn) % 4]
        return mcq(20, position, f"Complete the turning figure pattern: {'  '.join(seq)}, ?", correct, [a for a in arrows if a != correct][:3], "The arrow turns 90 degrees clockwise at every step.", rng)
    if chapter.no == 21:  # Direction
        directions = [("north", 0, 1), ("east", 1, 0), ("south", 0, -1), ("west", -1, 0)]
        first = directions[n % 4]
        second = directions[(n + 1) % 4]
        x = first[1] * (2 + n % 8) + second[1] * (1 + n % 7)
        y = first[2] * (2 + n % 8) + second[2] * (1 + n % 7)
        correct = ("North" if y > 0 else "South") + "-" + ("East" if x > 0 else "West")
        distractors = [name for name in ("North-east", "North-west", "South-east", "South-west") if name != correct]
        return mcq(21, position, f"A student walks {2 + n % 8} m {first[0]} and then {1 + n % 7} m {second[0]}. In which direction is the student from the starting point?", correct, distractors, f"The net movement is {abs(x)} m {'east' if x > 0 else 'west'} and {abs(y)} m {'north' if y > 0 else 'south'}.", rng)
    if chapter.no == 22:  # Complete series
        start = 3 + n % 20
        step = 2 + n % 11
        values = [start + i * step for i in range(4)]
        answer = start + 4 * step
        return mcq(22, position, f"Choose the next term: {', '.join(map(str, values))}, ?", str(answer), [str(answer + step), str(answer - 2), str(answer + 1)], f"Each term is {step} greater than the preceding term.", rng)
    if chapter.no == 23:  # Similarity
        analogies = [("Bird", "Nest", "Bee", "Hive"), ("Dog", "Puppy", "Cat", "Kitten"), ("Pen", "Write", "Knife", "Cut"), ("Doctor", "Hospital", "Teacher", "School"), ("Paw", "Cat", "Hoof", "Horse"), ("Day", "Night", "Summer", "Winter"), ("Book", "Read", "Song", "Sing"), ("Leaf", "Tree", "Petal", "Flower"), ("Fish", "Water", "Bird", "Air"), ("Key", "Lock", "Password", "Account"), ("Eye", "See", "Ear", "Hear"), ("Wheel", "Car", "Wing", "Airplane"), ("Calf", "Cow", "Foal", "Horse"), ("India", "Rupee", "Japan", "Yen"), ("Author", "Novel", "Poet", "Poem"), ("Cub", "Lion", "Chick", "Hen"), ("Thermometer", "Temperature", "Barometer", "Pressure"), ("Seed", "Plant", "Egg", "Animal"), ("Finger", "Hand", "Toe", "Foot"), ("Carpenter", "Wood", "Tailor", "Cloth"), ("Monday", "Tuesday", "January", "February"), ("Whisper", "Quiet", "Shout", "Loud"), ("Square", "Four", "Pentagon", "Five"), ("Oxygen", "Gas", "Iron", "Metal"), ("Island", "Water", "Oasis", "Desert"), ("Smile", "Happy", "Frown", "Sad"), ("Chapter", "Book", "Scene", "Play"), ("Taste", "Tongue", "Smell", "Nose"), ("Sculptor", "Statue", "Painter", "Painting"), ("Sapling", "Tree", "Puppy", "Dog")]
        a, b, c, correct = analogies[(n - 1) % len(analogies)]
        distractors = [v for _, _, _, v in analogies if v != correct]
        rng.shuffle(distractors)
        return mcq(23, position, f"Complete the relationship: {a} : {b} :: {c} : ?", correct, distractors[:3], "The second pair follows the same relationship as the first pair.", rng)
    if chapter.no == 24:  # Arithmetic problem
        a, b, c = 2 + n % 8, 3 + n % 6, 2 + n % 5
        correct = str((a + b) * c)
        return mcq(24, position, f"If @ means addition and # means multiplication, evaluate ({a} @ {b}) # {c}.", correct, [str(a + b * c), str(a * b + c), str((a + b) * (c + 1))], f"First add {a} and {b}, then multiply the result by {c}.", rng)
    if chapter.no == 25:  # Cube
        side = 3 + n % 6
        kind = (n - 1) % 4
        labels = ["exactly 3", "exactly 2", "exactly 1", "no"]
        corrects = [8, 12 * (side - 2), 6 * (side - 2) ** 2, (side - 2) ** 3]
        kind_label = labels[kind]
        answer = corrects[kind]
        return mcq(25, position, f"A large cube is painted on every outside face and cut into {side}×{side}×{side} equal small cubes. How many small cubes have {kind_label} painted face{'s' if kind != 3 else ''}?", str(answer), [str(side ** 2), str(max(1, answer + side)), str(side ** 3)], "Count the matching positions: corners (8), edge interiors, face interiors, or interior cubes, depending on the number of painted faces.", rng)
    if chapter.no == 26:  # Coded inequality
        correct = "A > C"
        return mcq(26, position, "In a code, @ means >. If A @ B and B @ C, what relation must be true?", correct, ["A < C", "A = C", "No relation can be determined"], "A is greater than B, and B is greater than C, so A is greater than C.", rng)
    if chapter.no == 27:  # Word arrangement
        sequences = [
            ["Seed", "Sprout", "Seedling", "Plant"],
            ["Application", "Written test", "Interview", "Appointment"],
            ["Dawn", "Morning", "Afternoon", "Evening"],
            ["Raw material", "Manufacturing", "Packaging", "Delivery"],
            ["Egg", "Larva", "Pupa", "Adult"],
            ["Idea", "Plan", "Design", "Prototype"],
            ["Wake up", "Get ready", "Travel", "Arrive"],
            ["Ore", "Mining", "Smelting", "Metal"],
            ["Cloud", "Rain", "River", "Sea"],
            ["Ingredients", "Mixing", "Baking", "Serving"],
            ["Draft", "Editing", "Proofreading", "Publication"],
            ["Bud", "Blossom", "Pollination", "Fruit"],
            ["Purchase", "Packing", "Dispatch", "Delivery"],
            ["Question", "Research", "Evidence", "Conclusion"],
            ["Seed", "Germination", "Growth", "Harvest"],
            ["Wood", "Cutting", "Assembly", "Furniture"],
            ["Enrollment", "Classes", "Examination", "Graduation"],
            ["Signal", "Processing", "Transmission", "Reception"],
            ["Design", "Construction", "Inspection", "Handover"],
            ["Order", "Preparation", "Cooking", "Meal"],
        ]
        seq = sequences[(n - 1) % len(sequences)]
        correct = " → ".join(seq)
        distractors = [" → ".join(seq[i:] + seq[:i]) for i in (1, 2, 3)]
        return mcq(27, position, f"Choose the logical order for these stages: {', '.join(seq)}.", correct, distractors, "The correct sequence follows the natural or stated progression from beginning to end.", rng)
    if chapter.no == 28:  # Ranking
        top = 2 + (n % 35)
        bottom = 2 + ((n * 3) % 35)
        total = top + bottom - 1
        def ordinal(value: int) -> str:
            if 10 <= value % 100 <= 20:
                suffix = "th"
            else:
                suffix = {1: "st", 2: "nd", 3: "rd"}.get(value % 10, "th")
            return f"{value}{suffix}"
        return mcq(28, position, f"A student ranks {ordinal(top)} from the top and {ordinal(bottom)} from the bottom. How many students are in the class?", str(total), [str(top + bottom), str(total - 1), str(total + 1)], f"Total students = rank from top + rank from bottom − 1 = {top} + {bottom} − 1 = {total}.", rng)
    raise ValueError(f"No original question generator for chapter {chapter.no}")


def render_crops(source: str, questions: list[dict[str, Any]]) -> None:
    destination = ROOT / "private-data"
    pdf = pdfium.PdfDocument(source)
    needed = [q for q in questions if q.get("storageKey")]
    by_page: dict[int, list[dict[str, Any]]] = {}
    for question in needed:
        by_page.setdefault(question["sourcePage"] - 1, []).append(question)
    for page_number, page_questions in by_page.items():
        page = pdf[page_number]
        scale = 2.0
        image = page.render(scale=scale).to_pil()
        for q in page_questions:
            boxes = q.get("figureCropBoxes") or [q["bbox"]]
            panels = [image.crop((int(x0 * scale), int(top * scale), int(x1 * scale), int(bottom * scale)))
                      for x0, top, x1, bottom in boxes]
            width = max(panel.width for panel in panels)
            height = sum(panel.height for panel in panels) + 12 * (len(panels) - 1)
            crop = Image.new("RGB", (width, height), "white")
            cursor = 0
            for panel in panels:
                crop.paste(panel, ((width - panel.width) // 2, cursor))
                cursor += panel.height + 12
                panel.close()
            # The source book uses a very pale gray watermark behind some
            # figures. Remove only low-contrast light gray pixels; keep black
            # line art and colored marks used by the question itself.
            pixels = crop.convert("RGB")
            def clean_watermark(pixel: tuple[int, int, int]) -> tuple[int, int, int]:
                red, green, blue = pixel
                if min(red, green, blue) >= 155 and max(red, green, blue) - min(red, green, blue) <= 20:
                    return (255, 255, 255)
                return pixel
            pixels.putdata([clean_watermark(pixel) for pixel in pixels.getdata()])
            # Publisher separators are blue horizontal strokes between figure
            # panels. Remove long strokes while retaining short blue option labels.
            pixel_data = pixels.load()
            for y in range(pixels.height):
                run_start = None
                for x in range(pixels.width + 1):
                    is_blue = False
                    if x < pixels.width:
                        red, green, blue = pixel_data[x, y]
                        is_blue = blue - red >= 50 and blue > 100
                    if is_blue and run_start is None:
                        run_start = x
                    elif not is_blue and run_start is not None:
                        if x - run_start >= max(60, int(pixels.width * 0.15)):
                            for clear_x in range(run_start, x):
                                pixel_data[clear_x, y] = (255, 255, 255)
                        run_start = None
            crop.close()
            crop = pixels
            path = destination / q["storageKey"]
            path.parent.mkdir(parents=True, exist_ok=True)
            crop.save(path, format="PNG", optimize=True)
        image.close()
    pdf.close()


def main() -> None:
    if len(sys.argv) < 2:
        raise SystemExit("Usage: python tools/extract_reasoning_book.py <book.pdf>")
    source = str(Path(sys.argv[1]).expanduser().resolve())
    if not Path(source).is_file():
        raise SystemExit(f"PDF not found: {source}")
    staged: list[dict[str, Any]] = []
    report: list[dict[str, Any]] = []
    with pdfplumber.open(source) as pdf:
        for chapter in CHAPTERS:
            questions, keys = extract_chapter_questions(chapter, pdf)
            usable_by_number: dict[int, dict[str, Any]] = {}
            for question in questions:
                if question["questionNo"] not in keys:
                    continue
                if question["questionNo"] in usable_by_number:
                    continue
                if question.get("storageKey"):
                    question["optionTexts"] = [f"Option {letter}" for letter in "ABCD"]
                question["position"] = len(usable_by_number) + 1
                question["answer"] = keys[question["questionNo"]]
                question["options"] = [
                    {"label": letter, "text": question["optionTexts"][i], "isCorrect": letter == question["answer"]}
                    for i, letter in enumerate("ABCD")
                ]
                question["explanation"] = None
                question["source"] = "book"
                question["isOriginal"] = False
                question["media"] = ([{
                    "storageKey": question["storageKey"],
                    "mimeType": "image/png",
                    "altText": f"Source figure and options for {chapter.title}, question {question['questionNo']}.",
                }] if question.get("storageKey") else [])
                del question["optionTexts"]
                del question["side"]
                usable_by_number[question["questionNo"]] = question
            # Keep the book's first available 100 items, then fill any gap with
            # distinct, newly authored MCQs. New items remain clearly labeled.
            usable = list(usable_by_number.values())[:100]
            for position in range(len(usable) + 1, 101):
                usable.append(original_question(chapter, position, seed=chapter.no * 1000 + position))
            staged.extend(usable)
            for item in usable:
                item["id"] = f"reasoning-ch{chapter.no:02d}-q{item['position']:03d}"
            report.append({
                "chapterNo": chapter.no,
                "chapter": chapter.title,
                "bookQuestionsImported": sum(not q["isOriginal"] for q in usable),
                "originalQuestionsAdded": sum(q["isOriginal"] for q in usable),
                "total": len(usable),
                "answerKeyEntriesFound": len(keys),
                "sourcePageRange": [chapter.printed_first + 4, chapter.printed_last + 4],
            })
    render_crops(source, staged)
    for question in staged:
        question.pop("bbox", None)
        question.pop("figureCropBoxes", None)
    out = ROOT / "private-data" / "imports" / "ssc-cgl-warrior-reasoning"
    out.mkdir(parents=True, exist_ok=True)
    with (out / "questions.json").open("w", encoding="utf-8") as stream:
        json.dump({"source": "SSC CGL Warrior Reasoning", "status": "DRAFT_REVIEW_REQUIRED", "chapters": report, "questions": staged}, stream, ensure_ascii=False, indent=2)
    with (out / "report.json").open("w", encoding="utf-8") as stream:
        json.dump(report, stream, ensure_ascii=False, indent=2)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    print(f"Staged {len(staged)} questions in {out}")


if __name__ == "__main__":
    main()
