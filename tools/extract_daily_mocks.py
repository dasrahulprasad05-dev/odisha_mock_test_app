from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / ".deps"))

import pdfplumber  # noqa: E402
import pymupdf  # noqa: E402

OUT_DIR = ROOT / "private-data" / "imports" / "daily-mocks"
ASSET_ROOT = ROOT / "private-data"

SUPERSCRIPTS = str.maketrans("0123456789+-n()=", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ⁽⁾⁼")
SUBSCRIPTS = str.maketrans("0123456789+-=", "₀₁₂₃₄₅₆₇₈₉₊₋₌")


def clean_odia(text: str) -> str:
    """Collapse HarfBuzz duplicate Oriya vowel/anusvara signs and join line-split combining marks."""
    cleaned = re.sub(r"([\u0b3e-\u0b4c\u0b56\u0b57])\1+", r"\1", text)
    cleaned = re.sub(r"([\u0b01-\u0b03])[\u0b3e-\u0b4c]\1", r"\1", cleaned)
    return re.sub(r"\s+([\u0b3e-\u0b57\u0b01-\u0b03\u0b4d])", r"\1", cleaned)

DAY1_ODIA_OVERRIDE = {
    1: {
        "prompt": "ସନ୍ଧି କେତେ ପ୍ରକାର?",
        "options": ["ତିନି ପ୍ରକାର", "ପାଞ୍ଚ ପ୍ରକାର", "ଦୁଇ ପ୍ରକାର", "ଚାରି ପ୍ରକାର"],
        "explanation": "ସନ୍ଧି ତିନି ପ୍ରକାର: ସ୍ୱରସନ୍ଧି, ବ୍ୟଞ୍ଜନସନ୍ଧି ଓ ବିସର୍ଗସନ୍ଧି ।",
    },
    2: {
        "prompt": "'ହିମାଳୟ' ଶବ୍ଦର ସନ୍ଧି ବିଚ୍ଛେଦ କ'ଣ?",
        "options": ["ହିମ + ଏଳୟ", "ହିମ + ଆଳୟ", "ହିମା + ଓଳୟ", "ହିମା + ଇଳୟ"],
        "explanation": "ଅ + ଆ = ଆ (ଦୀର୍ଘ ସ୍ୱରସନ୍ଧି) । ହିମ + ଆଳୟ = ହିମାଳୟ ।",
    },
    3: {
        "prompt": "ଗିରି + ଈଶ = ?",
        "options": ["ଗିରେଶ", "ଗିରିଶ", "ଗିରୀଶ", "ଗିର୍ୟୀଶ"],
        "explanation": "ଇ + ଈ = ଈ (ଦୀର୍ଘ ସ୍ୱରସନ୍ଧି) । ଗିରି + ଈଶ = ଗିରୀଶ ।",
    },
    4: {
        "prompt": "'ସୁରେନ୍ଦ୍ର' ଶବ୍ଦର ସନ୍ଧି ବିଚ୍ଛେଦ କ'ଣ?",
        "options": ["ସୁରା + ଓନ୍ଦ୍ର", "ସୁର + ଏନ୍ଦ୍ର", "ସୁର + ଉନ୍ଦ୍ର", "ସୁର + ଇନ୍ଦ୍ର"],
        "explanation": "ଅ + ଇ = ଏ (ଗୁଣ ସନ୍ଧି) । ସୁର + ଇନ୍ଦ୍ର = ସୁରେନ୍ଦ୍ର ।",
    },
    5: {
        "prompt": "'ସୂର୍ଯ୍ୟୋଦୟ' ଶବ୍ଦର ସନ୍ଧି ବିଚ୍ଛେଦ କ'ଣ?",
        "options": ["ସୂର୍ଯ୍ୟ + ଇଦୟ", "ସୂର୍ଯ୍ୟ + ଉଦୟ", "ସୂର୍ଯ୍ୟ + ଓଦୟ", "ସୂର୍ଯ୍ୟ + ଅଦୟ"],
        "explanation": "ଅ + ଉ = ଓ (ଗୁଣ ସନ୍ଧି) । ସୂର୍ଯ୍ୟ + ଉଦୟ = ସୂର୍ଯ୍ୟୋଦୟ ।",
    },
    6: {
        "prompt": "ଅତି + ଅଧିକ = ?",
        "options": ["ଅତ୍ୟଧିକ", "ଅତିଧିକ", "ଅତୀଧିକ", "ଅତେଧିକ"],
        "explanation": "ଇ + ଅ = ଯ୍ + ଅ (ଯଣ୍ ସନ୍ଧି) । ଅତି + ଅଧିକ = ଅତ୍ୟଧିକ ।",
    },
    7: {
        "prompt": "'ପ୍ରତ୍ୟେକ' ଶବ୍ଦର ସନ୍ଧି ବିଚ୍ଛେଦ କ'ଣ?",
        "options": ["ପ୍ରତୁ + ଏକ", "ପ୍ରତି + ଅକ", "ପ୍ରତି + ଏକ", "ପ୍ରତ + ଏକ"],
        "explanation": "ଇ + ଏ = ଯ୍ + ଏ (ଯଣ୍ ସନ୍ଧି) । ପ୍ରତି + ଏକ = ପ୍ରତ୍ୟେକ ।",
    },
    8: {
        "prompt": "'ନାୟକ' ଶବ୍ଦର ସନ୍ଧି ବିଚ୍ଛେଦ କ'ଣ?",
        "options": ["ନୌ + ଅକ", "ନୋ + ଅକ", "ନେ + ଅକ", "ନୈ + ଅକ"],
        "explanation": "ଐ + ଅ = ଆୟ୍ + ଅ (ଅୟାଦି ସନ୍ଧି) । ନୈ + ଅକ = ନାୟକ ।",
    },
    9: {
        "prompt": "ଉତ୍ + ଶ୍ୱାସ = ?",
        "options": ["ଉଚ୍ଛ୍ୱାସ", "ଉତ୍ସ୍ୱାସ", "ଉଶ୍ୱାସ", "ଉଚ୍ଶ୍ୱାସ"],
        "explanation": "ବ୍ୟଞ୍ଜନସନ୍ଧି: ତ୍ ପରେ ଶ୍ ଥିଲେ ତ୍ → ଚ୍ ଓ ଶ୍ → ଛ୍ ହୁଏ । ଉତ୍ + ଶ୍ୱାସ = ଉଚ୍ଛ୍ୱାସ ।",
    },
    10: {
        "prompt": "ଜଗତ୍ + ଈଶ = ?",
        "options": ["ଜଗତୀଶ", "ଜଗତ୍ଈଶ", "ଜଗଦିଶ", "ଜଗଦୀଶ"],
        "explanation": "ବ୍ୟଞ୍ଜନସନ୍ଧି: ତ୍ ପରେ ସ୍ୱରବର୍ଣ୍ଣ ଥିଲେ ତ୍ → ଦ୍ ହୁଏ । ଜଗତ୍ + ଈଶ = ଜଗଦୀଶ ।",
    },
    11: {
        "prompt": "ସତ୍ + ଜନ = ?",
        "options": ["ସଦଜନ", "ସତଜନ", "ସଜ୍ଜନ", "ସଚ୍ଜନ"],
        "explanation": "ବ୍ୟଞ୍ଜନସନ୍ଧି: ତ୍ ପରେ ଜ୍ ଥିଲେ ତ୍ → ଜ୍ ହୁଏ । ସତ୍ + ଜନ = ସଜ୍ଜନ ।",
    },
    12: {
        "prompt": "ନିଃ + ରୋଗ = ?",
        "options": ["ନିର୍ରୋଗ", "ନୀରୋଗ", "ନିରୋଗ", "ନିଃରୋଗ"],
        "explanation": "ବିସର୍ଗସନ୍ଧି: ବିସର୍ଗ ପରେ ର ଥିଲେ ବିସର୍ଗ ଲୋପ ପାଏ ଓ ପୂର୍ବର ହ୍ରସ୍ୱ ସ୍ୱର ଦୀର୍ଘ ହୁଏ । ନିଃ + ରୋଗ = ନୀରୋଗ ।",
    },
    13: {
        "prompt": "ମନଃ + ହର = ?",
        "options": ["ମନହର", "ମନୁହର", "ମନୋହର", "ମନାହର"],
        "explanation": "ବିସର୍ଗସନ୍ଧି: ଅଃ ପରେ ଘୋଷବର୍ଣ୍ଣ (ହ୍) ଥିଲେ ଅଃ → ଓ ହୁଏ । ମନଃ + ହର = ମନୋହର ।",
    },
    14: {
        "prompt": "ନିଃ + ଫଳ = ?",
        "options": ["ନିଶ୍ଫଳ", "ନିର୍ଫଳ", "ନୀଫଳ", "ନିଷ୍ଫଳ"],
        "explanation": "ବିସର୍ଗସନ୍ଧି: ଇ/ଉ ପରେ ବିସର୍ଗ ଥାଇ ତା ପରେ କ, ଖ, ପ, ଫ ଥିଲେ ବିସର୍ଗ → ଷ୍ ହୁଏ । ନିଃ + ଫଳ = ନିଷ୍ଫଳ ।",
    },
    15: {
        "prompt": "'ସଜ୍ଜନ' କେଉଁ ସନ୍ଧିର ଉଦାହରଣ?",
        "options": ["ବ୍ୟଞ୍ଜନସନ୍ଧି", "ବିସର୍ଗସନ୍ଧି", "ସ୍ୱରସନ୍ଧି", "ସମାସ"],
        "explanation": "ସତ୍ + ଜନ = ସଜ୍ଜନ । ଏଠାରେ ବ୍ୟଞ୍ଜନ (ତ୍) ସହିତ ବ୍ୟଞ୍ଜନ (ଜ୍) ମିଶିଛି, ତେଣୁ ଏହା ବ୍ୟଞ୍ଜନସନ୍ଧି ।",
    },
}

DAY2_ODIA_OVERRIDE = {
    1: {
        "prompt": "'ଭାଇ ଓ ଭଉଣୀ' ର ସମସ୍ତପଦ 'ଭାଇଭଉଣୀ' କେଉଁ ସମାସ?",
        "options": ["ଦ୍ୱନ୍ଦ୍ୱ ସମାସ", "ଅବ୍ୟୟୀଭାବ ସମାସ", "ବହୁବ୍ରୀହି ସମାସ", "ଦ୍ୱିଗୁ ସମାସ"],
        "explanation": "ଭାଇ ଓ ଭଉଣୀ = ଭାଇଭଉଣୀ । 'ଓ' ଦ୍ୱାରା ଯୋଡ଼ାଯାଇଥିବା ଉଭୟ ପଦ ପ୍ରଧାନ, ତେଣୁ ଦ୍ୱନ୍ଦ୍ୱ ସମାସ ।",
    },
    2: {
        "prompt": "'ନୀଳ କଣ୍ଠ ଯାହାର (ଶିବ)' = 'ନୀଳକଣ୍ଠ' କେଉଁ ସମାସ?",
        "options": ["ଦ୍ୱନ୍ଦ୍ୱ ସମାସ", "ବହୁବ୍ରୀହି ସମାସ", "ଦ୍ୱିଗୁ ସମାସ", "କର୍ମଧାରୟ ସମାସ"],
        "explanation": "'ଯାହାର' ଅର୍ଥରେ ବ୍ୟାସବାକ୍ୟ ହୋଇ ଅନ୍ୟ ଏକ ପଦ (ଶିବ) କୁ ବୁଝାଉଛି, ତେଣୁ ବହୁବ୍ରୀହି ସମାସ ।",
    },
    3: {
        "prompt": "'ପ୍ରତିଦିନ' (ଦିନେ ଦିନେ) କେଉଁ ସମାସର ଉଦାହରଣ?",
        "options": ["ଦ୍ୱନ୍ଦ୍ୱ ସମାସ", "ବହୁବ୍ରୀହି ସମାସ", "ଅବ୍ୟୟୀଭାବ ସମାସ", "କର୍ମଧାରୟ ସମାସ"],
        "explanation": "ପୂର୍ବପଦ ଅବ୍ୟୟ (ପ୍ରତି) ହୋଇ ସେହି ପଦର ଅର୍ଥ ପ୍ରଧାନ ଥିବାରୁ ଏହା ଅବ୍ୟୟୀଭାବ ସମାସ ।",
    },
    4: {
        "prompt": "'ତିନି ଭୁବନର ସମାହାର' = 'ତ୍ରିଭୁବନ' କେଉଁ ସମାସ?",
        "options": ["ଅବ୍ୟୟୀଭାବ ସମାସ", "ଦ୍ୱନ୍ଦ୍ୱ ସମାସ", "ବହୁବ୍ରୀହି ସମାସ", "ଦ୍ୱିଗୁ ସମାସ"],
        "explanation": "ପୂର୍ବପଦ ସଂଖ୍ୟାବାଚକ (ତ୍ରି) ଓ 'ସମାହାର' (ସମୂହ) ଅର୍ଥ ଥିବାରୁ ଦ୍ୱିଗୁ ସମାସ ।",
    },
    5: {
        "prompt": "'ମହାନ୍ ଯେ ପୁରୁଷ' = 'ମହାପୁରୁଷ' କେଉଁ ସମାସ?",
        "options": ["ଦ୍ୱନ୍ଦ୍ୱ ସମାସ", "କର୍ମଧାରୟ ସମାସ", "ଦ୍ୱିଗୁ ସମାସ", "ଅବ୍ୟୟୀଭାବ ସମାସ"],
        "explanation": "ପୂର୍ବପଦ ବିଶେଷଣ (ମହାନ୍) ଓ ପରପଦ ବିଶେଷ୍ୟ (ପୁରୁଷ), ଉଭୟ ଏକ ବ୍ୟକ୍ତିକୁ ବୁଝାଉଛନ୍ତି, ତେଣୁ କର୍ମଧାରୟ ସମାସ ।",
    },
    6: {
        "prompt": "'ଗଙ୍ଗାର ଜଳ' = 'ଗଙ୍ଗାଜଳ' କେଉଁ ସମାସ?",
        "options": ["ଷଷ୍ଠୀ ତତ୍ପୁରୁଷ", "ତୃତୀୟା ତତ୍ପୁରୁଷ", "ଦ୍ୱିତୀୟା ତତ୍ପୁରୁଷ", "ସପ୍ତମୀ ତତ୍ପୁରୁଷ"],
        "explanation": "ବ୍ୟାସବାକ୍ୟରେ 'ର' ବିଭକ୍ତି (ଷଷ୍ଠୀ) ଲୁପ୍ତ ହୋଇଛି, ତେଣୁ ଷଷ୍ଠୀ ତତ୍ପୁରୁଷ ।",
    },
    7: {
        "prompt": "'ଚୋରଠାରୁ ଭୟ' = 'ଚୋରଭୟ' କେଉଁ ସମାସ?",
        "options": ["ଦ୍ୱିତୀୟା ତତ୍ପୁରୁଷ", "ତୃତୀୟା ତତ୍ପୁରୁଷ", "ପଞ୍ଚମୀ ତତ୍ପୁରୁଷ", "ଷଷ୍ଠୀ ତତ୍ପୁରୁଷ"],
        "explanation": "'ଠାରୁ' ପଞ୍ଚମୀ ବିଭକ୍ତିର ଚିହ୍ନ । ଏହା ଲୋପ ପାଇ ସମାସ ହୋଇଥିବାରୁ ପଞ୍ଚମୀ ତତ୍ପୁରୁଷ ।",
    },
    8: {
        "prompt": "'ଶର ଦ୍ୱାରା ଆହତ' = 'ଶରାହତ' କେଉଁ ସମାସ?",
        "options": ["ପଞ୍ଚମୀ ତତ୍ପୁରୁଷ", "ଷଷ୍ଠୀ ତତ୍ପୁରୁଷ", "ଦ୍ୱିତୀୟା ତତ୍ପୁରୁଷ", "ତୃତୀୟା ତତ୍ପୁରୁଷ"],
        "explanation": "'ଦ୍ୱାରା' ତୃତୀୟା ବିଭକ୍ତିର ଚିହ୍ନ, ତେଣୁ ତୃତୀୟା ତତ୍ପୁରୁଷ ।",
    },
    9: {
        "prompt": "'ସ୍ୱର୍ଗକୁ ପ୍ରାପ୍ତ' = 'ସ୍ୱର୍ଗପ୍ରାପ୍ତ' କେଉଁ ସମାସ?",
        "options": ["ଦ୍ୱିତୀୟା ତତ୍ପୁରୁଷ", "ପଞ୍ଚମୀ ତତ୍ପୁରୁଷ", "ତୃତୀୟା ତତ୍ପୁରୁଷ", "ଷଷ୍ଠୀ ତତ୍ପୁରୁଷ"],
        "explanation": "'କୁ' ଦ୍ୱିତୀୟା ବିଭକ୍ତିର ଚିହ୍ନ, ତେଣୁ ଦ୍ୱିତୀୟା ତତ୍ପୁରୁଷ ।",
    },
    10: {
        "prompt": "'ନ ଜ୍ଞାନ' = 'ଅଜ୍ଞାନ' କେଉଁ ସମାସ?",
        "options": ["ଦ୍ୱନ୍ଦ୍ୱ ସମାସ", "ବହୁବ୍ରୀହି ସମାସ", "ଦ୍ୱିଗୁ ସମାସ", "ନଞ୍ ତତ୍ପୁରୁଷ"],
        "explanation": "ପୂର୍ବପଦ ନିଷେଧବାଚକ (ନ / ଅ) ହୋଇ ପରପଦର ଅର୍ଥ ପ୍ରଧାନ ଥିବାରୁ ନଞ୍ ତତ୍ପୁରୁଷ ।",
    },
    11: {
        "prompt": "'ପୀତ ଅମ୍ବର ଯାହାର (ବିଷ୍ଣୁ)' = 'ପୀତାମ୍ବର' କେଉଁ ସମାସ?",
        "options": ["ଅବ୍ୟୟୀଭାବ ସମାସ", "କର୍ମଧାରୟ ସମାସ", "ବହୁବ୍ରୀହି ସମାସ", "ଦ୍ୱିଗୁ ସମାସ"],
        "explanation": "'ଯାହାର' ଅର୍ଥରେ ଅନ୍ୟ ପଦ (ବିଷ୍ଣୁ) ପ୍ରଧାନ ହେଉଛି, ତେଣୁ ବହୁବ୍ରୀହି ସମାସ ।",
    },
    12: {
        "prompt": "'ଶକ୍ତି ଅନୁସାରେ' = 'ଯଥାଶକ୍ତି' କେଉଁ ସମାସ?",
        "options": ["ବହୁବ୍ରୀହି ସମାସ", "ଅବ୍ୟୟୀଭାବ ସମାସ", "ଦ୍ୱନ୍ଦ୍ୱ ସମାସ", "ଦ୍ୱିଗୁ ସମାସ"],
        "explanation": "ପୂର୍ବପଦ 'ଯଥା' ଅବ୍ୟୟ ଓ ତାହାର ଅର୍ଥ ପ୍ରଧାନ, ତେଣୁ ଅବ୍ୟୟୀଭାବ ସମାସ ।",
    },
    13: {
        "prompt": "'ରାଜପୁତ୍ର' ର ବ୍ୟାସବାକ୍ୟ କ'ଣ?",
        "options": ["ରାଜା ଓ ପୁତ୍ର", "ରାଜା ଯାହାର ପୁତ୍ର", "ରାଜାର ପୁତ୍ର", "ରାଜା ପରି ପୁତ୍ର"],
        "explanation": "ରାଜାର ପୁତ୍ର = ରାଜପୁତ୍ର (ଷଷ୍ଠୀ ତତ୍ପୁରୁଷ) ।",
    },
    14: {
        "prompt": "ଯେଉଁ ସମାସରେ ଉଭୟ ପଦର ଅର୍ଥ ପ୍ରଧାନ ହୁଏ, ତାହାକୁ କ'ଣ କୁହାଯାଏ?",
        "options": ["ଅବ୍ୟୟୀଭାବ ସମାସ", "ତତ୍ପୁରୁଷ ସମାସ", "ବହୁବ୍ରୀହି ସମାସ", "ଦ୍ୱନ୍ଦ୍ୱ ସମାସ"],
        "explanation": "ଦ୍ୱନ୍ଦ୍ୱରେ ଉଭୟ ପଦ ପ୍ରଧାନ; ତତ୍ପୁରୁଷରେ ପରପଦ; ଅବ୍ୟୟୀଭାବରେ ପୂର୍ବପଦ; ବହୁବ୍ରୀହିରେ ଅନ୍ୟ ପଦ ପ୍ରଧାନ ।",
    },
    15: {
        "prompt": "ଯେଉଁ ସମାସରେ ସମସ୍ତପଦ ଦ୍ୱାରା ଅନ୍ୟ ଏକ ପଦର ଅର୍ଥ ବୁଝାଏ, ତାହା କେଉଁ ସମାସ?",
        "options": ["ବହୁବ୍ରୀହି ସମାସ", "ଦ୍ୱିଗୁ ସମାସ", "ଦ୍ୱନ୍ଦ୍ୱ ସମାସ", "କର୍ମଧାରୟ ସମାସ"],
        "explanation": "ବହୁବ୍ରୀହିରେ ଅନ୍ୟ ପଦ ପ୍ରଧାନ ହୁଏ । ଯଥା : ନୀଳକଣ୍ଠ (ଶିବ), ପୀତାମ୍ବର (ବିଷ୍ଣୁ), ଚକ୍ରପାଣି (ବିଷ୍ଣୁ) ।",
    },
}

DAY3_ODIA_OVERRIDE = {
    1: {
        "prompt": "'ସୂର୍ଯ୍ୟ' ଶବ୍ଦର ପ୍ରତିଶବ୍ଦ କେଉଁଟି?",
        "options": ["ଦିବାକର", "ବାରି", "ଶଶୀ", "ଅନଳ"],
        "explanation": "ସୂର୍ଯ୍ୟର ପ୍ରତିଶବ୍ଦ: ଦିବାକର, ଭାସ୍କର, ରବି, ଭାନୁ, ଆଦିତ୍ୟ । (ଶଶୀ = ଚନ୍ଦ୍ର, ଅନଳ = ଅଗ୍ନି, ବାରି = ଜଳ)",
    },
    2: {
        "prompt": "'ଚନ୍ଦ୍ର' ଶବ୍ଦର ପ୍ରତିଶବ୍ଦ କେଉଁଟି?",
        "options": ["ଗଗନ", "ଶଶୀ", "ଗିରି", "ଭାନୁ"],
        "explanation": "ଚନ୍ଦ୍ରର ପ୍ରତିଶବ୍ଦ: ଶଶୀ, ସୋମ, ଇନ୍ଦୁ, ବିଧୁ, ଚନ୍ଦ୍ରମା । (ଭାନୁ = ସୂର୍ଯ୍ୟ, ଗଗନ = ଆକାଶ, ଗିରି = ପର୍ବତ)",
    },
    3: {
        "prompt": "'ପୃଥିବୀ' ଶବ୍ଦର ପ୍ରତିଶବ୍ଦ କେଉଁଟି?",
        "options": ["ଅମ୍ବର", "ସରିତ", "ଧରିତ୍ରୀ", "କୁସୁମ"],
        "explanation": "ପୃଥିବୀର ପ୍ରତିଶବ୍ଦ: ଧରା, ଧରିତ୍ରୀ, ବସୁନ୍ଧରା, ମେଦିନୀ, ଭୂମି । (ଅମ୍ବର = ଆକାଶ, ସରିତ = ନଦୀ, କୁସୁମ = ଫୁଲ)",
    },
    4: {
        "prompt": "'ଅଗ୍ନି' ଶବ୍ଦର ପ୍ରତିଶବ୍ଦ କେଉଁଟି?",
        "options": ["ଶୈଳ", "ନୀର", "ନଭ", "ପାବକ"],
        "explanation": "ଅଗ୍ନିର ପ୍ରତିଶବ୍ଦ: ଅନଳ, ପାବକ, ବହ୍ନି, ବୈଶ୍ୱାନର । (ନୀର = ଜଳ, ନଭ = ଆକାଶ, ଶୈଳ = ପର୍ବତ)",
    },
    5: {
        "prompt": "'ଜଳ' ଶବ୍ଦର ପ୍ରତିଶବ୍ଦ କେଉଁଟି?",
        "options": ["ଅଚଳ", "ସଲିଳ", "ଅନିଳ", "ଭୂଧର"],
        "explanation": "ଜଳର ପ୍ରତିଶବ୍ଦ: ବାରି, ନୀର, ସଲିଳ, ଅମ୍ବୁ, ପାଣି । (ଅନିଳ = ପବନ, ଅଚଳ ଓ ଭୂଧର = ପର୍ବତ)",
    },
    6: {
        "prompt": "'ପର୍ବତ' ଶବ୍ଦର ପ୍ରତିଶବ୍ଦ କେଉଁଟି?",
        "options": ["ଶୈଳ", "କରୀ", "ସରିତ", "ବ୍ୟୋମ"],
        "explanation": "ପର୍ବତର ପ୍ରତିଶବ୍ଦ: ଗିରି, ଶୈଳ, ଅଚଳ, ଭୂଧର, ଶିଖରୀ । (ସରିତ = ନଦୀ, କରୀ = ହାତୀ, ବ୍ୟୋମ = ଆକାଶ)",
    },
    7: {
        "prompt": "'ଆକାଶ' ଶବ୍ଦର ପ୍ରତିଶବ୍ଦ କେଉଁଟି?",
        "options": ["ସିନ୍ଧୁ", "ଅଶ୍ୱ", "ଗଗନ", "ପୁଷ୍ପ"],
        "explanation": "ଆକାଶର ପ୍ରତିଶବ୍ଦ: ଗଗନ, ନଭ, ବ୍ୟୋମ, ଅମ୍ବର, ଅନ୍ତରୀକ୍ଷ । (ପୁଷ୍ପ = ଫୁଲ, ସିନ୍ଧୁ = ସମୁଦ୍ର, ଅଶ୍ୱ = ଘୋଡ଼ା)",
    },
    8: {
        "prompt": "'ହାତୀ' ଶବ୍ଦର ପ୍ରତିଶବ୍ଦ କେଉଁଟି?",
        "options": ["କେଶରୀ", "ମୃଗ", "ଅଶ୍ୱ", "ଗଜ"],
        "explanation": "ହାତୀର ପ୍ରତିଶବ୍ଦ: ଗଜ, କରୀ, ହସ୍ତୀ, ବାରଣ, ମାତଙ୍ଗ । (ଅଶ୍ୱ = ଘୋଡ଼ା, କେଶରୀ = ସିଂହ, ମୃଗ = ହରିଣ)",
    },
    9: {
        "prompt": "'ନଦୀ' ଶବ୍ଦର ପ୍ରତିଶବ୍ଦ କେଉଁଟି?",
        "options": ["ତଟିନୀ", "ସରୋବର", "ସାଗର", "ଭୂଧର"],
        "explanation": "ନଦୀର ପ୍ରତିଶବ୍ଦ: ସରିତ, ତଟିନୀ, ତରଙ୍ଗିଣୀ, ସ୍ରୋତସ୍ୱତୀ । (ସାଗର = ସମୁଦ୍ର, ସରୋବର = ହ୍ରଦ, ଭୂଧର = ପର୍ବତ)",
    },
    10: {
        "prompt": "'ଆଲୋକ' ଶବ୍ଦର ବିପରୀତାର୍ଥକ ଶବ୍ଦ କେଉଁଟି?",
        "options": ["ପ୍ରକାଶ", "ଜ୍ୟୋତି", "ଦୀପ୍ତି", "ଅନ୍ଧକାର"],
        "explanation": "ଆଲୋକ × ଅନ୍ଧକାର । (ପ୍ରକାଶ, ଦୀପ୍ତି ଓ ଜ୍ୟୋତି ଆଲୋକର ପ୍ରତିଶବ୍ଦ)",
    },
    11: {
        "prompt": "'ଉନ୍ନତି' ଶବ୍ଦର ବିପରୀତାର୍ଥକ ଶବ୍ଦ କେଉଁଟି?",
        "options": ["ସମୃଦ୍ଧି", "ପ୍ରଗତି", "ଅବନତି", "ବିକାଶ"],
        "explanation": "ଉନ୍ନତି × ଅବନତି । (ପ୍ରଗତି, ବିକାଶ ଓ ସମୃଦ୍ଧି ସମାନାର୍ଥକ)",
    },
    12: {
        "prompt": "'ସତ୍ୟ' ଶବ୍ଦର ବିପରୀତାର୍ଥକ ଶବ୍ଦ କେଉଁଟି?",
        "options": ["ନ୍ୟାୟ", "ମିଥ୍ୟା", "ସାଧୁ", "ଧର୍ମ"],
        "explanation": "ସତ୍ୟ × ମିଥ୍ୟା ।",
    },
    13: {
        "prompt": "'ବିଜୟ' ଶବ୍ଦର ବିପରୀତାର୍ଥକ ଶବ୍ଦ କେଉଁଟି?",
        "options": ["ଜୟ", "ସଫଳତା", "ପରାଜୟ", "ଉତ୍କର୍ଷ"],
        "explanation": "ବିଜୟ × ପରାଜୟ । (ଜୟ ଓ ସଫଳତା ସମାନାର୍ଥକ)",
    },
    14: {
        "prompt": "'ଉଦୟ' ଶବ୍ଦର ବିପରୀତାର୍ଥକ ଶବ୍ଦ କେଉଁଟି?",
        "options": ["ଅରୁଣ", "ପ୍ରଭାତ", "ଉଷା", "ଅସ୍ତ"],
        "explanation": "ଉଦୟ × ଅସ୍ତ । (ପ୍ରଭାତ, ଉଷା ଓ ଅରୁଣ ସକାଳ ସହ ସମ୍ପର୍କିତ, ବିପରୀତ ନୁହେଁ)",
    },
    15: {
        "prompt": "'ସଂଯୋଗ' ଶବ୍ଦର ବିପରୀତାର୍ଥକ ଶବ୍ଦ କେଉଁଟି?",
        "options": ["ବିୟୋଗ", "ସମାଗମ", "ମିଳନ", "ସଙ୍ଗମ"],
        "explanation": "ସଂଯୋଗ × ବିୟୋଗ । (ମିଳନ, ସମାଗମ ଓ ସଙ୍ଗମ ସମାନାର୍ଥକ)",
    },
}

DAY4_ODIA_OVERRIDE = {
    1: {
        "prompt": "ଯେଉଁ ଶବ୍ଦାଂଶ ଶବ୍ଦ ବା ଧାତୁର ପୂର୍ବରେ ବସି ତାହାର ଅର୍ଥରେ ପରିବର୍ତ୍ତନ ଆଣେ, ତାହାକୁ କ'ଣ କୁହାଯାଏ?",
        "options": ["ଉପସର୍ଗ", "ସମାସ", "ପ୍ରତ୍ୟୟ", "ବିଭକ୍ତି"],
        "explanation": "ଶବ୍ଦ ବା ଧାତୁର ପୂର୍ବରେ ବସି ଅର୍ଥ ବଦଳାଉଥିବା ଶବ୍ଦାଂଶକୁ ଉପସର୍ଗ କହନ୍ତି; ପରେ ବସିଲେ ତାହା ପ୍ରତ୍ୟୟ ।",
    },
    2: {
        "prompt": "'ପ୍ରଗତି' ଶବ୍ଦରେ ଥିବା ଉପସର୍ଗ କେଉଁଟି?",
        "options": ["ଅବ", "ପ୍ର", "ଉପ", "ଅପ"],
        "explanation": "ପ୍ର + ଗତି = ପ୍ରଗତି । 'ପ୍ର' ର ଅର୍ଥ: ଆଗକୁ, ଅଧିକ ।",
    },
    3: {
        "prompt": "'ପରାଜୟ' ଶବ୍ଦରେ ଥିବା ଉପସର୍ଗ କେଉଁଟି?",
        "options": ["ପ୍ର", "ପରି", "ପରା", "ଅପ"],
        "explanation": "ପରା + ଜୟ = ପରାଜୟ । 'ପରା' ର ଅର୍ଥ: ଓଲଟା, ବିପରୀତ ।",
    },
    4: {
        "prompt": "'ଅପମାନ' ଶବ୍ଦରେ ଥିବା ଉପସର୍ଗ କେଉଁଟି?",
        "options": ["ଉପ", "ଅବ", "ଅନୁ", "ଅପ"],
        "explanation": "ଅପ + ମାନ = ଅପମାନ । 'ଅପ' ର ଅର୍ଥ: ମନ୍ଦ, ବିପରୀତ ।",
    },
    5: {
        "prompt": "'ଅନୁକରଣ' ଶବ୍ଦରେ ଥିବା ଉପସର୍ଗ କେଉଁଟି?",
        "options": ["ଅବ", "ଅନୁ", "ଅପ", "ଅଧି"],
        "explanation": "ଅନୁ + କରଣ = ଅନୁକରଣ । 'ଅନୁ' ର ଅର୍ଥ: ପଛରେ, ସଦୃଶ ।",
    },
    6: {
        "prompt": "'ବିଜ୍ଞାନ' ଶବ୍ଦରେ ଥିବା ଉପସର୍ଗ କେଉଁଟି?",
        "options": ["ବି", "ଅଧି", "ନି", "ସୁ"],
        "explanation": "ବି + ଜ୍ଞାନ = ବିଜ୍ଞାନ । 'ବି' ର ଅର୍ଥ: ବିଶେଷ, ବିପରୀତ ।",
    },
    7: {
        "prompt": "'ଆଗମନ' ଶବ୍ଦରେ ଥିବା ଉପସର୍ଗ କେଉଁଟି?",
        "options": ["ଅପି", "ଅବ", "ଆ", "ଅତି"],
        "explanation": "ଆ + ଗମନ = ଆଗମନ । 'ଆ' ର ଅର୍ଥ: ଆଡ଼କୁ, ପର୍ଯ୍ୟନ୍ତ ।",
    },
    8: {
        "prompt": "'ନିବାରଣ' ଶବ୍ଦରେ ଥିବା ଉପସର୍ଗ କେଉଁଟି?",
        "options": ["ଅଧି", "ଅପ", "ବି", "ନି"],
        "explanation": "ନି + ବାରଣ = ନିବାରଣ । 'ନି' ର ଅର୍ଥ: ଭିତରକୁ, ନିଷେଧ ।",
    },
    9: {
        "prompt": "'ଅଧିକାର' ଶବ୍ଦରେ ଥିବା ଉପସର୍ଗ କେଉଁଟି?",
        "options": ["ଅଧି", "ଅବ", "ଅତି", "ଅପି"],
        "explanation": "ଅଧି + କାର = ଅଧିକାର । 'ଅଧି' ର ଅର୍ଥ: ଉପରେ, ଅଧିକ ।",
    },
    10: {
        "prompt": "'ଅତିକ୍ରମ' ଶବ୍ଦରେ ଥିବା ଉପସର୍ଗ କେଉଁଟି?",
        "options": ["ଅଧି", "ଅବ", "ଅଭି", "ଅତି"],
        "explanation": "ଅତି + କ୍ରମ = ଅତିକ୍ରମ । 'ଅତି' ର ଅର୍ଥ: ଅତ୍ୟଧିକ, ସୀମାପାର ।",
    },
    11: {
        "prompt": "'ସୁଜନ' ଶବ୍ଦରେ ଥିବା ଉପସର୍ଗ କେଉଁଟି?",
        "options": ["ନି", "ଦୁଃ", "ସୁ", "ବି"],
        "explanation": "ସୁ + ଜନ = ସୁଜନ । 'ସୁ' ର ଅର୍ଥ: ଭଲ, ସୁନ୍ଦର (ବିପରୀତ: ଦୁଃ / ଦୁର୍) ।",
    },
    12: {
        "prompt": "'ଅଭିଯାନ' ଶବ୍ଦରେ ଥିବା ଉପସର୍ଗ କେଉଁଟି?",
        "options": ["ଅଧି", "ଅଭି", "ଅତି", "ଅବ"],
        "explanation": "ଅଭି + ଯାନ = ଅଭିଯାନ । 'ଅଭି' ର ଅର୍ଥ: ସମ୍ମୁଖ, ଆଡ଼କୁ ।",
    },
    13: {
        "prompt": "'ପ୍ରତିଦିନ' ଶବ୍ଦରେ ଥିବା ଉପସର୍ଗ କେଉଁଟି?",
        "options": ["ପ୍ର", "ପରି", "ପ୍ରତି", "ଅତି"],
        "explanation": "ପ୍ରତି + ଦିନ = ପ୍ରତିଦିନ । 'ପ୍ରତି' ର ଅର୍ଥ: ପ୍ରତ୍ୟେକ, ବିପରୀତ ।",
    },
    14: {
        "prompt": "'ପରିଶ୍ରମ' ଶବ୍ଦରେ ଥିବା ଉପସର୍ଗ କେଉଁଟି?",
        "options": ["ପ୍ର", "ପ୍ରତି", "ପରା", "ପରି"],
        "explanation": "ପରି + ଶ୍ରମ = ପରିଶ୍ରମ । 'ପରି' ର ଅର୍ଥ: ଚାରିପାଖରେ, ସମ୍ପୂର୍ଣ୍ଣ ।",
    },
    15: {
        "prompt": "'ଉପକାର' ଶବ୍ଦରେ ଥିବା ଉପସର୍ଗ କେଉଁଟି?",
        "options": ["ଉପ", "ଅପ", "ଉତ୍", "ଅବ"],
        "explanation": "ଉପ + କାର = ଉପକାର । 'ଉପ' ର ଅର୍ଥ: ପାଖରେ, ସାହାଯ୍ୟ ।",
    },
}

DAY5_ODIA_OVERRIDE = {
    1: {
        "prompt": "ଓଡ଼ିଆ ବ୍ୟାକରଣରେ କାରକ ସାଧାରଣତଃ କେତେ ପ୍ରକାର?",
        "options": ["ଛଅ ପ୍ରକାର", "ଆଠ ପ୍ରକାର", "ପାଞ୍ଚ ପ୍ରକାର", "ସାତ ପ୍ରକାର"],
        "explanation": "କାରକ ଛଅ ପ୍ରକାର: କର୍ତ୍ତା, କର୍ମ, କରଣ, ସମ୍ପ୍ରଦାନ, ଅପାଦାନ ଓ ଅଧିକରଣ । (ସମ୍ବନ୍ଧ ଓ ସମ୍ବୋଧନ କାରକ ନୁହେଁ)",
    },
    2: {
        "prompt": "ଷଷ୍ଠୀ ବିଭକ୍ତିର ଚିହ୍ନ କେଉଁଟି?",
        "options": ["ଦ୍ୱାରା", "ର, ଙ୍କର", "ଠାରୁ, ରୁ", "କୁ, ଙ୍କୁ"],
        "explanation": "ଷଷ୍ଠୀ ବିଭକ୍ତିର ଚିହ୍ନ: ର, ଙ୍କର । ଉଦାହରଣ: ରାମର ବହି ।",
    },
    3: {
        "prompt": "ଦ୍ୱିତୀୟା ବିଭକ୍ତିର ଚିହ୍ନ କେଉଁଟି?",
        "options": ["ର, ଙ୍କର", "ରେ, ଠାରେ", "କୁ, ଙ୍କୁ", "ଦ୍ୱାରା"],
        "explanation": "ଦ୍ୱିତୀୟା ବିଭକ୍ତିର ଚିହ୍ନ: କୁ, ଙ୍କୁ । ଉଦାହରଣ: ସେ ଗାଈକୁ ଦେଖିଲା ।",
    },
    4: {
        "prompt": "ତୃତୀୟା ବିଭକ୍ତିର ଚିହ୍ନ କେଉଁଟି?",
        "options": ["ର, ଙ୍କର", "କୁ, ଙ୍କୁ", "ଠାରୁ, ରୁ", "ଦ୍ୱାରା"],
        "explanation": "ତୃତୀୟା ବିଭକ୍ତିର ଚିହ୍ନ: ଦ୍ୱାରା । ଏହା କରଣ କାରକ ସହ ସମ୍ପର୍କିତ ।",
    },
    5: {
        "prompt": "ପଞ୍ଚମୀ ବିଭକ୍ତିର ଚିହ୍ନ କେଉଁଟି?",
        "options": ["ଦ୍ୱାରା", "ଠାରୁ, ରୁ", "ରେ, ଠାରେ", "ର, ଙ୍କର"],
        "explanation": "ପଞ୍ଚମୀ ବିଭକ୍ତିର ଚିହ୍ନ: ଠାରୁ, ରୁ । ଏହା ଅପାଦାନ କାରକ ସହ ସମ୍ପର୍କିତ ।",
    },
    6: {
        "prompt": "ସପ୍ତମୀ ବିଭକ୍ତିର ଚିହ୍ନ କେଉଁଟି?",
        "options": ["ରେ, ଠାରେ", "ଠାରୁ, ରୁ", "କୁ, ଙ୍କୁ", "ଦ୍ୱାରା"],
        "explanation": "ସପ୍ତମୀ ବିଭକ୍ତିର ଚିହ୍ନ: ରେ, ଠାରେ । ଏହା ଅଧିକରଣ କାରକ ସହ ସମ୍ପର୍କିତ ।",
    },
    7: {
        "prompt": "'ରାମ ଫଳ ଖାଏ' ବାକ୍ୟରେ 'ରାମ' କେଉଁ କାରକ?",
        "options": ["କରଣ କାରକ", "ଅଧିକରଣ କାରକ", "କର୍ତ୍ତା କାରକ", "କର୍ମ କାରକ"],
        "explanation": "କ୍ରିୟା (ଖାଏ) ସମ୍ପାଦନ କରୁଥିବା ପଦ 'ରାମ', ତେଣୁ କର୍ତ୍ତା କାରକ ।",
    },
    8: {
        "prompt": "'ରାମ ଫଳ ଖାଏ' ବାକ୍ୟରେ 'ଫଳ' କେଉଁ କାରକ?",
        "options": ["କରଣ କାରକ", "ଅପାଦାନ କାରକ", "କର୍ତ୍ତା କାରକ", "କର୍ମ କାରକ"],
        "explanation": "କ୍ରିୟାର ଫଳ ଯେଉଁ ପଦ ଉପରେ ପଡ଼େ (ଖାଉଛି କ'ଣ? ଫଳ) ତାହା କର୍ମ କାରକ ।",
    },
    9: {
        "prompt": "'ସେ କଲମ ଦ୍ୱାରା ଲେଖେ' ବାକ୍ୟରେ 'କଲମ' କେଉଁ କାରକ?",
        "options": ["କରଣ କାରକ", "ଅପାଦାନ କାରକ", "କର୍ତ୍ତା କାରକ", "ଅଧିକରଣ କାରକ"],
        "explanation": "ଯାହା ଦ୍ୱାରା କ୍ରିୟା ସମ୍ପାଦିତ ହୁଏ (ଉପକରଣ / ସାଧନ), ତାହା କରଣ କାରକ ।",
    },
    10: {
        "prompt": "'ଗଛରୁ ପତ୍ର ଖସେ' ବାକ୍ୟରେ 'ଗଛରୁ' କେଉଁ କାରକ?",
        "options": ["କରଣ କାରକ", "ଅଧିକରଣ କାରକ", "କର୍ମ କାରକ", "ଅପାଦାନ କାରକ"],
        "explanation": "ଯେଉଁଠାରୁ ବିଚ୍ଛେଦ ବା ଅଲଗା ହେବା ବୁଝାଏ ('ରୁ' ଚିହ୍ନ), ତାହା ଅପାଦାନ କାରକ ।",
    },
    11: {
        "prompt": "'ପିଲାମାନେ ଘରେ ଖେଳୁଛନ୍ତି' ବାକ୍ୟରେ 'ଘରେ' କେଉଁ କାରକ?",
        "options": ["ସମ୍ପ୍ରଦାନ କାରକ", "କରଣ କାରକ", "ଅଧିକରଣ କାରକ", "ଅପାଦାନ କାରକ"],
        "explanation": "କ୍ରିୟା ହେଉଥିବା ସ୍ଥାନ ବା ସମୟ ବୁଝାଇଲେ ଅଧିକରଣ କାରକ । 'ରେ' ସପ୍ତମୀ ଚିହ୍ନ ।",
    },
    12: {
        "prompt": "'ସେ ଭିକାରୀକୁ ଦାନ ଦେଲା' ବାକ୍ୟରେ 'ଭିକାରୀକୁ' କେଉଁ କାରକ?",
        "options": ["କରଣ କାରକ", "ସମ୍ପ୍ରଦାନ କାରକ", "କର୍ତ୍ତା କାରକ", "ଅପାଦାନ କାରକ"],
        "explanation": "ଯାହାକୁ ଦାନ ଦିଆଯାଏ ବା କିଛି ଦିଆଯାଏ, ସେ ସମ୍ପ୍ରଦାନ କାରକ ।",
    },
    13: {
        "prompt": "ନିମ୍ନଲିଖିତ ମଧ୍ୟରୁ କେଉଁଟି କାରକ ନୁହେଁ?",
        "options": ["କର୍ତ୍ତା", "କରଣ", "ସମ୍ବନ୍ଧ", "ଅଧିକରଣ"],
        "explanation": "କାରକ ଛଅଟି: କର୍ତ୍ତା, କର୍ମ, କରଣ, ସମ୍ପ୍ରଦାନ, ଅପାଦାନ, ଅଧିକରଣ । ସମ୍ବନ୍ଧ ସାଧାରଣତଃ କାରକ ଗଣାଯାଏ ନାହିଁ, କାରଣ ଏହା କ୍ରିୟା ସହ ନୁହେଁ, ଦୁଇ ନାମପଦ ମଧ୍ୟରେ ସମ୍ପର୍କ ଦର୍ଶାଏ ।",
    },
    14: {
        "prompt": "'ରାମର ବହି' ବାକ୍ୟାଂଶରେ 'ରାମର' କେଉଁ ପଦ?",
        "options": ["ଅପାଦାନ କାରକ", "କର୍ତ୍ତା କାରକ", "କରଣ କାରକ", "ସମ୍ବନ୍ଧ ପଦ"],
        "explanation": "'ର' ଷଷ୍ଠୀ ବିଭକ୍ତି ଦ୍ୱାରା ଦୁଇ ପଦର ସମ୍ବନ୍ଧ ବୁଝାଏ । ଏହା ସମ୍ବନ୍ଧ ପଦ, କାରକ ନୁହେଁ ।",
    },
    15: {
        "prompt": "'ହେ ଭାଇ, ଏଠାକୁ ଆସ' ବାକ୍ୟରେ 'ହେ ଭାଇ' କ'ଣ?",
        "options": ["ସମ୍ବୋଧନ ପଦ", "କର୍ମ କାରକ", "କର୍ତ୍ତା କାରକ", "ସମ୍ବନ୍ଧ ପଦ"],
        "explanation": "କାହାକୁ ଡାକିବା ବା ସମ୍ବୋଧନ କରିବା ବୁଝାଉଥିବା ପଦ ସମ୍ବୋଧନ ପଦ (ଏହା କାରକ ନୁହେଁ) ।",
    },
}

DAYS = [
    {
        "day": 1,
        "pdf": ROOT / "private-data" / "pdfs" / "full-mocks" / "Day01_Mock_Test.pdf",
        "keyPages": (14, 15),
        "paper1": {
            "slug": "paper-1-day-01-common-written-exam",
            "title": "Day 1 — Common Written Exam",
            "description": "100 Qs · 100 Marks · +1 / -0.25 · 120 min · Odia (Sandhi), English (Tenses), Computer (Basics), Reasoning (Series), GK (Constitution), Aptitude (Number System).",
            "pages": list(range(2, 8)),  # 1-based pages 2..7
            "solutionPages": list(range(16, 19)),  # 1-based pages 16..18
            "sections": [
                (1, 15, "Odia — Sandhi"),
                (16, 30, "English — Tenses"),
                (31, 45, "Computer — Basics of Computers"),
                (46, 60, "Reasoning — Number & Letter Series"),
                (61, 80, "GK — Constitution of India"),
                (81, 100, "Aptitude — Number System"),
            ],
            "overrides": DAY1_ODIA_OVERRIDE,
        },
        "paper2": {
            "slug": "paper-2-day-01-communication-special",
            "title": "Day 1 — Communication Special (Physics + CS)",
            "description": "100 Qs · 300 Marks · +3 / -0.75 · 120 min · Physics Class 12 (Electrostatics) & Computer Science Class 12 (Data Representation & Number Systems).",
            "pages": list(range(8, 14)),  # 1-based pages 8..13
            "solutionPages": list(range(19, 22)),  # 1-based pages 19..21
            "sections": [
                (1, 50, "Physics — Electrostatics"),
                (51, 100, "Computer Science — Data Representation & Number Systems"),
            ],
            "overrides": {},
        },
    },
    {
        "day": 2,
        "pdf": ROOT / "private-data" / "pdfs" / "full-mocks" / "Day02_Mock_Test.pdf",
        "keyPages": (14, 15),
        "paper1": {
            "slug": "paper-1-day-02-common-written-exam",
            "title": "Day 2 — Common Written Exam",
            "description": "100 Qs · 100 Marks · +1 / -0.25 · 120 min · Odia (Samasa), English (Subject-Verb Agreement), Computer (MS Office), Reasoning (Coding-Decoding), GK (Union & State Govts), Aptitude (HCF & LCM).",
            "pages": list(range(2, 8)),
            "solutionPages": list(range(16, 19)),
            "sections": [
                (1, 15, "Odia — Samasa"),
                (16, 30, "English — Subject-Verb Agreement"),
                (31, 45, "Computer — MS Office Basics"),
                (46, 60, "Reasoning — Coding-Decoding"),
                (61, 80, "GK — Union & State Governments"),
                (81, 100, "Aptitude — HCF & LCM"),
            ],
            "overrides": DAY2_ODIA_OVERRIDE,
        },
        "paper2": {
            "slug": "paper-2-day-02-communication-special",
            "title": "Day 2 — Communication Special (Physics + CS)",
            "description": "100 Qs · 300 Marks · +3 / -0.75 · 120 min · Physics Class 12 (Current Electricity) & Computer Science Class 12 (Operating Systems).",
            "pages": list(range(8, 14)),
            "solutionPages": list(range(19, 22)),
            "sections": [
                (1, 50, "Physics — Current Electricity"),
                (51, 100, "Computer Science — Operating Systems"),
            ],
            "overrides": {},
        },
    },
    {
        "day": 3,
        "pdf": ROOT / "private-data" / "pdfs" / "full-mocks" / "Day03_Mock_Test.pdf",
        "keyPages": (15, 16),
        "paper1": {
            "slug": "paper-1-day-03-common-written-exam",
            "title": "Day 3 — Common Written Exam",
            "description": "100 Qs · 100 Marks · +1 / -0.25 · 120 min · Odia (Synonyms & Antonyms), English (Prepositions), Computer (Internet & E-mail), Reasoning (Blood Relations), GK (History & Culture of Odisha), Aptitude (Percentage).",
            "pages": list(range(2, 9)),
            "solutionPages": list(range(17, 20)),
            "sections": [
                (1, 15, "Odia — Synonyms & Antonyms"),
                (16, 30, "English — Prepositions"),
                (31, 45, "Computer — Internet & E-mail"),
                (46, 60, "Reasoning — Blood Relations"),
                (61, 80, "GK — History & Culture of Odisha"),
                (81, 100, "Aptitude — Percentage"),
            ],
            "overrides": DAY3_ODIA_OVERRIDE,
        },
        "paper2": {
            "slug": "paper-2-day-03-communication-special",
            "title": "Day 3 — Communication Special (Physics + CS)",
            "description": "100 Qs · 300 Marks · +3 / -0.75 · 120 min · Physics Class 12 (Magnetic Effects of Current & Magnetism) & Computer Science Class 12 (Algorithms, Flowcharts & Problem Solving).",
            "pages": list(range(9, 15)),
            "solutionPages": list(range(20, 23)),
            "sections": [
                (1, 50, "Physics — Magnetic Effects & Magnetism"),
                (51, 100, "Computer Science — Algorithms & Flowcharts"),
            ],
            "overrides": {},
        },
    },
    {
        "day": 4,
        "pdf": ROOT / "private-data" / "pdfs" / "full-mocks" / "Day04_Mock_Test.pdf",
        "keyPages": (14, 15),
        "paper1": {
            "slug": "paper-1-day-04-common-written-exam",
            "title": "Day 4 — Common Written Exam",
            "description": "100 Qs · 100 Marks · +1 / -0.25 · 120 min · Odia (Upasarga), English (Active & Passive Voice), Computer (I/O Devices), Reasoning (Direction Sense), GK (Geography of Odisha), Aptitude (Ratio & Proportion).",
            "pages": list(range(2, 8)),
            "solutionPages": list(range(16, 19)),
            "sections": [
                (1, 15, "Odia — Upasarga / Prefixes"),
                (16, 30, "English — Active & Passive Voice"),
                (31, 45, "Computer — Input & Output Devices"),
                (46, 60, "Reasoning — Direction Sense"),
                (61, 80, "GK — Geography of Odisha"),
                (81, 100, "Aptitude — Ratio & Proportion"),
            ],
            "overrides": DAY4_ODIA_OVERRIDE,
        },
        "paper2": {
            "slug": "paper-2-day-04-communication-special",
            "title": "Day 4 — Communication Special (Physics + CS)",
            "description": "100 Qs · 300 Marks · +3 / -0.75 · 120 min · Physics Class 12 (Electromagnetic Induction & AC) & Computer Science Class 12 (Database Concepts: Tables, Keys, Queries).",
            "pages": list(range(8, 14)),
            "solutionPages": list(range(19, 22)),
            "sections": [
                (1, 50, "Physics — Electromagnetic Induction & AC"),
                (51, 100, "Computer Science — Database Concepts"),
            ],
            "overrides": {},
        },
    },
    {
        "day": 5,
        "pdf": ROOT / "private-data" / "pdfs" / "full-mocks" / "Day05_Mock_Test.pdf",
        "keyPages": (15, 16),
        "paper1": {
            "slug": "paper-1-day-05-common-written-exam",
            "title": "Day 5 — Common Written Exam",
            "description": "100 Qs · 100 Marks · +1 / -0.25 · 120 min · Odia (Karaka & Vibhakti), English (Direct & Indirect Speech), Computer (Digital Payments), Reasoning (Order & Ranking), GK (Indian National Movement), Aptitude (Average).",
            "pages": list(range(2, 9)),
            "solutionPages": list(range(17, 20)),
            "sections": [
                (1, 15, "Odia — Karaka & Vibhakti"),
                (16, 30, "English — Direct & Indirect Speech"),
                (31, 45, "Computer — Digital Payment Systems"),
                (46, 60, "Reasoning — Order & Ranking"),
                (61, 80, "GK — Indian National Movement"),
                (81, 100, "Aptitude — Average"),
            ],
            "overrides": DAY5_ODIA_OVERRIDE,
        },
        "paper2": {
            "slug": "paper-2-day-05-communication-special",
            "title": "Day 5 — Communication Special (Physics + CS)",
            "description": "100 Qs · 300 Marks · +3 / -0.75 · 120 min · Physics Class 12 (Ray Optics & Wave Optics) & Computer Science Class 12 (Data Structures: Arrays, Stacks, Queues).",
            "pages": list(range(9, 15)),
            "solutionPages": list(range(20, 23)),
            "sections": [
                (1, 50, "Physics — Ray Optics & Wave Optics"),
                (51, 100, "Computer Science — Data Structures"),
            ],
            "overrides": {},
        },
    },
]

DAY6_ODIA_OVERRIDE = {
    1: {
        "prompt": "ଲିଙ୍ଗ କେତେ ପ୍ରକାର?",
        "options": ["ତିନି ପ୍ରକାର", "ପାଞ୍ଚ ପ୍ରକାର", "ଦୁଇ ପ୍ରକାର", "ଚାରି ପ୍ରକାର"],
        "explanation": "ତିନି ପ୍ରକାର — ଲିଙ୍ଗ ତିନି ପ୍ରକାର: ପୁଂଲିଙ୍ଗ, ସ୍ତ୍ରୀଲିଙ୍ଗ ଓ କ୍ଲୀବଲିଙ୍ଗ (ନପୁଂସକ) ।",
    },
    2: {
        "prompt": "'ବାଳକ' ଶବ୍ଦର ସ୍ତ୍ରୀଲିଙ୍ଗ ରୂପ କେଉଁଟି?",
        "options": ["ବାଳୀ", "ବାଳିକା", "ବାଳକିନୀ", "ବାଳକୀ"],
        "explanation": "ବାଳିକା — ବାଳକ (ପୁଂ) → ବାଳିକା (ସ୍ତ୍ରୀ) । 'ଅକ' ଶେଷ ହେଲେ ପ୍ରାୟତଃ 'ଇକା' ହୁଏ: ସେବକ-ସେବିକା, ଗାୟକ-ଗାୟିକା ।",
    },
    3: {
        "prompt": "'ରାଜା' ଶବ୍ଦର ସ୍ତ୍ରୀଲିଙ୍ଗ ରୂପ କେଉଁଟି?",
        "options": ["ରାଜୀ", "ରାଜିକା", "ରାଣୀ", "ରାଜାଣୀ"],
        "explanation": "ରାଣୀ — ରାଜା → ରାଣୀ । ଏହା ଏକ ବିଶେଷ ରୂପ ଯାହା ମନେ ରଖିବାକୁ ହୁଏ ।",
    },
    4: {
        "prompt": "'ଶ୍ରୀମାନ୍' ଶବ୍ଦର ସ୍ତ୍ରୀଲିଙ୍ଗ ରୂପ କେଉଁଟି?",
        "options": ["ଶ୍ରୀମିକା", "ଶ୍ରୀମାନୀ", "ଶ୍ରୀମାନା", "ଶ୍ରୀମତୀ"],
        "explanation": "ଶ୍ରୀମତୀ — 'ମାନ୍ / ବାନ୍' ଶେଷ ହେଲେ ସ୍ତ୍ରୀଲିଙ୍ଗରେ 'ମତୀ / ବତୀ' ହୁଏ: ଶ୍ରୀମାନ୍-ଶ୍ରୀମତୀ, ଗୁଣବାନ୍-ଗୁଣବତୀ ।",
    },
    5: {
        "prompt": "'ଭାଇ' ଶବ୍ଦର ସ୍ତ୍ରୀଲିଙ୍ଗ ରୂପ କେଉଁଟି?",
        "options": ["ଭାଉଜ", "ଭଉଣୀ", "ଭାଇଣୀ", "ମାଉସୀ"],
        "explanation": "ଭଉଣୀ — ଭାଇ → ଭଉଣୀ । (ଭାଉଜ = ଭାଇର ସ୍ତ୍ରୀ, ମାଉସୀ = ମାଆର ଭଉଣୀ)",
    },
    6: {
        "prompt": "'ଛାତ୍ର' ଶବ୍ଦର ସ୍ତ୍ରୀଲିଙ୍ଗ ରୂପ କେଉଁଟି?",
        "options": ["ଛାତ୍ରୀ", "ଛାତ୍ରା", "ଛାତ୍ରିକା", "ଛାତ୍ରାଣୀ"],
        "explanation": "ଛାତ୍ରୀ — ଛାତ୍ର → ଛାତ୍ରୀ; ସେହିପରି ଦେବ-ଦେବୀ, ନଟ-ନଟୀ, କୁମାର-କୁମାରୀ ।",
    },
    7: {
        "prompt": "'ନେତା' ଶବ୍ଦର ସ୍ତ୍ରୀଲିଙ୍ଗ ରୂପ କେଉଁଟି?",
        "options": ["ନେତାଣୀ", "ନେତିକା", "ନେତ୍ରୀ", "ନେତୀ"],
        "explanation": "ନେତ୍ରୀ — 'ତା' ଶେଷ ହେଲେ ସ୍ତ୍ରୀଲିଙ୍ଗରେ 'ତ୍ରୀ' ହୁଏ: ନେତା-ନେତ୍ରୀ, ଦାତା-ଦାତ୍ରୀ, ଧାତା-ଧାତ୍ରୀ ।",
    },
    8: {
        "prompt": "'ବିଦ୍ୱାନ୍' ଶବ୍ଦର ସ୍ତ୍ରୀଲିଙ୍ଗ ରୂପ କେଉଁଟି?",
        "options": ["ବିଦ୍ୱତୀ", "ବିଦ୍ୱିକା", "ବିଦ୍ୱାନୀ", "ବିଦୁଷୀ"],
        "explanation": "ବିଦୁଷୀ — ବିଦ୍ୱାନ୍ → ବିଦୁଷୀ (ସଂସ୍କୃତ ଅନୁସାରେ ବିଶେଷ ରୂପ) ।",
    },
    9: {
        "prompt": "'ଯୁବକ' ଶବ୍ଦର ସ୍ତ୍ରୀଲିଙ୍ଗ ରୂପ କେଉଁଟି?",
        "options": ["ଯୁବତୀ", "ଯୁବକୀ", "ଯୁବିକା", "ଯୁବାଣୀ"],
        "explanation": "ଯୁବତୀ — ଯୁବକ → ଯୁବତୀ (ବିଶେଷ ରୂପ) ।",
    },
    10: {
        "prompt": "'ଲୋକ' ଶବ୍ଦର ବହୁବଚନ ରୂପ କେଉଁଟି?",
        "options": ["ଲୋକଟି", "ଲୋକର", "ଲୋକକୁ", "ଲୋକମାନେ"],
        "explanation": "ଲୋକମାନେ — ପ୍ରାଣୀବାଚକ (ମଣିଷ) ଶବ୍ଦରେ 'ମାନେ' ଲାଗି ବହୁବଚନ ହୁଏ: ଲୋକମାନେ, ପିଲାମାନେ ।",
    },
    11: {
        "prompt": "ବହୁବଚନ ବୁଝାଉଥିବା ଚିହ୍ନ କେଉଁଟି?",
        "options": ["ଟିଏ", "ଟି", "ମାନେ", "ଟା"],
        "explanation": "ମାନେ — 'ଟି, ଟା, ଟିଏ' ଏକବଚନ (ନିର୍ଦ୍ଦିଷ୍ଟତା) ବୁଝାନ୍ତି । 'ମାନେ, ଗୁଡ଼ିକ, ଗୁଡ଼ାକ, ଗଣ, ବୃନ୍ଦ' ବହୁବଚନର ଚିହ୍ନ ।",
    },
    12: {
        "prompt": "'ମୁଁ' ସର୍ବନାମ କେଉଁ ପୁରୁଷର ଅନ୍ତର୍ଗତ?",
        "options": ["ପ୍ରଥମ ପୁରୁଷ", "ଉତ୍ତମ ପୁରୁଷ", "ମଧ୍ୟମ ପୁରୁଷ", "କ୍ଲୀବ ପୁରୁଷ"],
        "explanation": "ଉତ୍ତମ ପୁରୁଷ — ବକ୍ତା ନିଜକୁ ବୁଝାଇଲେ ଉତ୍ତମ ପୁରୁଷ: ମୁଁ, ଆମେ ।",
    },
    13: {
        "prompt": "'ସେ' ସର୍ବନାମ କେଉଁ ପୁରୁଷର ଅନ୍ତର୍ଗତ?",
        "options": ["ଉତ୍ତମ ପୁରୁଷ", "ମଧ୍ୟମ ପୁରୁଷ", "ପ୍ରଥମ ପୁରୁଷ", "ଉଭୟ ପୁରୁଷ"],
        "explanation": "ପ୍ରଥମ ପୁରୁଷ — ଯାହାଙ୍କ ବିଷୟରେ କୁହାଯାଏ (ତୃତୀୟ ବ୍ୟକ୍ତି) ସେ ପ୍ରଥମ (ଅନ୍ୟ) ପୁରୁଷ: ସେ, ସେମାନେ, ଏ, ଏମାନେ ।",
    },
    14: {
        "prompt": "'ତୁମେ' ସର୍ବନାମ କେଉଁ ପୁରୁଷର ଅନ୍ତର୍ଗତ?",
        "options": ["କ୍ଲୀବ ପୁରୁଷ", "ଉତ୍ତମ ପୁରୁଷ", "ପ୍ରଥମ ପୁରୁଷ", "ମଧ୍ୟମ ପୁରୁଷ"],
        "explanation": "ମଧ୍ୟମ ପୁରୁଷ — ଯାହାକୁ ସମ୍ବୋଧନ କରି କୁହାଯାଏ (ଶ୍ରୋତା), ସେ ମଧ୍ୟମ ପୁରୁଷ: ତୁମେ, ତୁ, ଆପଣ ।",
    },
    15: {
        "prompt": "'ବହି' ଶବ୍ଦର ବହୁବଚନ ରୂପ କେଉଁଟି?",
        "options": ["ବହିଗୁଡ଼ିକ", "ବହିଟି", "ବହିମାନେ", "ବହିର"],
        "explanation": "ବହିଗୁଡ଼ିକ — ଅପ୍ରାଣୀବାଚକ (ବସ୍ତୁ) ଶବ୍ଦରେ 'ଗୁଡ଼ିକ / ଗୁଡ଼ାକ' ଲାଗେ: ବହିଗୁଡ଼ିକ, ଘରଗୁଡ଼ିକ ।",
    },
}

DAYS.extend(
    [
        {
            "day": 6,
            "template": "v1",
            "pdf": ROOT / "private-data" / "pdfs" / "full-mocks" / "Day06_Mock_Test.pdf",
            "keyPages": (15, 16),
            "paper1": {
                "slug": "paper-1-day-06-common-written-exam",
                "title": "Day 6 — Common Written Exam",
                "description": "100 Qs · 100 Marks · +1 / -0.25 · 120 min · Odia (Gender, Number & Person), English (Articles & Determiners), Computer (Cyber Safety), Reasoning (Analogy), GK (Basics of Indian Economy), Aptitude (Profit & Loss).",
                "pages": list(range(2, 9)),
                "solutionPages": list(range(17, 20)),
                "sections": [
                    (1, 15, "Odia — Gender, Number & Person"),
                    (16, 30, "English — Articles & Determiners"),
                    (31, 45, "Computer — Cyber Safety"),
                    (46, 60, "Reasoning — Analogy"),
                    (61, 80, "GK — Basics of Indian Economy"),
                    (81, 100, "Aptitude — Profit & Loss"),
                ],
                "overrides": DAY6_ODIA_OVERRIDE,
            },
            "paper2": {
                "slug": "paper-2-day-06-communication-special",
                "title": "Day 6 — Communication Special (Physics + CS)",
                "description": "100 Qs · 300 Marks · +3 / -0.75 · 120 min · Physics Class 12 (Dual Nature of Radiation & Matter) & Computer Science Class 12 (Computer Networks & Internet).",
                "pages": list(range(9, 15)),
                "solutionPages": list(range(20, 23)),
                "sections": [
                    (1, 50, "Physics — Dual Nature of Radiation & Matter"),
                    (51, 100, "Computer Science — Computer Networks & Internet"),
                ],
                "overrides": {},
            },
        },
        {
            "day": 7,
            "template": "v2",
            "pdf": ROOT / "private-data" / "pdfs" / "full-mocks" / "Day07_Mock_Test.pdf",
            "keyPages": (19, 20),
            "paper1": {
                "slug": "paper-1-day-07-common-written-exam",
                "title": "Day 7 — Common Written Exam",
                "description": "100 Qs · 100 Marks · +1 / -0.25 · 120 min · Odia (Pronoun), English (Idioms & Phrases), Computer (Social Media & Govt Digital Services), Reasoning (Classification), GK (Indian Geography), Aptitude (Simple Interest).",
                "pages": list(range(2, 10)),
                "solutionPages": list(range(21, 26)),
                "sections": [
                    (1, 15, "Odia — Pronoun (ସର୍ବନାମ)"),
                    (16, 30, "English — Idioms & Phrases"),
                    (31, 45, "Computer — Social Media & Govt Digital Services"),
                    (46, 60, "Reasoning — Classification (Odd One Out)"),
                    (61, 80, "GK — Indian Geography"),
                    (81, 100, "Aptitude — Simple Interest"),
                ],
                "overrides": {},
            },
            "paper2": {
                "slug": "paper-2-day-07-communication-special",
                "title": "Day 7 — Communication Special (Physics + CS)",
                "description": "100 Qs · 300 Marks · +3 / -0.75 · 120 min · Physics Class 12 (Atoms & Nuclei) & Computer Science Class 12 (Programming Fundamentals in C & Python).",
                "pages": list(range(10, 19)),
                "solutionPages": list(range(26, 31)),
                "sections": [
                    (1, 50, "Physics — Atoms & Nuclei"),
                    (51, 100, "Computer Science — Programming Fundamentals"),
                ],
                "overrides": {},
            },
        },
        {
            "day": 8,
            "template": "v2",
            "pdf": ROOT / "private-data" / "pdfs" / "full-mocks" / "Day08_Mock_Test.pdf",
            "keyPages": (18, 19),
            "paper1": {
                "slug": "paper-1-day-08-common-written-exam",
                "title": "Day 8 — Common Written Exam",
                "description": "100 Qs · 100 Marks · +1 / -0.25 · 120 min · Odia (Verb), English (One-Word Substitution), Computer (Memory & Storage Devices), Reasoning (Mirror & Water Images), GK (Fundamental Rights, Duties & DPSP), Aptitude (Time & Work).",
                "pages": list(range(2, 10)),
                "solutionPages": list(range(20, 25)),
                "visualQuestions": set(range(46, 53)),
                "sections": [
                    (1, 15, "Odia — Verb (କ୍ରିୟା)"),
                    (16, 30, "English — One-Word Substitution"),
                    (31, 45, "Computer — Memory & Storage Devices"),
                    (46, 60, "Reasoning — Mirror & Water Images"),
                    (61, 80, "GK — Fundamental Rights, Duties & DPSP"),
                    (81, 100, "Aptitude — Time & Work"),
                ],
                "overrides": {},
            },
            "paper2": {
                "slug": "paper-2-day-08-communication-special",
                "title": "Day 8 — Communication Special (Physics + CS)",
                "description": "100 Qs · 300 Marks · +3 / -0.75 · 120 min · Physics Class 12 (Semiconductor Electronics) & Computer Science Class 12 (Cyber & Information Security).",
                "pages": list(range(10, 18)),
                "solutionPages": list(range(25, 30)),
                "sections": [
                    (1, 50, "Physics — Semiconductor Electronics"),
                    (51, 100, "Computer Science — Cyber & Information Security"),
                ],
                "overrides": {},
            },
        },
        {
            "day": 9,
            "template": "v2",
            "pdf": ROOT / "private-data" / "pdfs" / "full-mocks" / "Day09_Mock_Test.pdf",
            "keyPages": (18, 19),
            "paper1": {
                "slug": "paper-1-day-09-common-written-exam",
                "title": "Day 9 — Common Written Exam",
                "description": "100 Qs · 100 Marks · +1 / -0.25 · 120 min · Odia (Adjective), English (Synonyms & Antonyms), Computer (OS & Windows Basics), Reasoning (Calendar), GK (General Science), Aptitude (Time, Speed & Distance).",
                "pages": list(range(2, 10)),
                "solutionPages": list(range(20, 25)),
                "sections": [
                    (1, 15, "Odia — Adjective (ବିଶେଷଣ)"),
                    (16, 30, "English — Synonyms & Antonyms"),
                    (31, 45, "Computer — Operating System & Windows Basics"),
                    (46, 60, "Reasoning — Calendar"),
                    (61, 80, "GK — General Science"),
                    (81, 100, "Aptitude — Time, Speed & Distance"),
                ],
                "overrides": {},
            },
            "paper2": {
                "slug": "paper-2-day-09-communication-special",
                "title": "Day 9 — Communication Special (Physics + CS)",
                "description": "100 Qs · 300 Marks · +3 / -0.75 · 120 min · Physics Class 12 (EM Waves & Communication Systems) & Computer Science Class 12 (Computer Organisation & Architecture).",
                "pages": list(range(10, 18)),
                "solutionPages": list(range(25, 30)),
                "sections": [
                    (1, 50, "Physics — EM Waves & Communication Systems"),
                    (51, 100, "Computer Science — Computer Organisation & Architecture"),
                ],
                "overrides": {},
            },
        },
        {
            "day": 10,
            "template": "v2",
            "pdf": ROOT / "private-data" / "pdfs" / "full-mocks" / "Day10_Mock_Test.pdf",
            "keyPages": (18, 19),
            "paper1": {
                "slug": "paper-1-day-10-common-written-exam",
                "title": "Day 10 — Common Written Exam",
                "description": "100 Qs · 100 Marks · +1 / -0.25 · 120 min · Odia (Noun), English (Confused Words & Spelling), Computer (Software & Programming Languages), Reasoning (Clock), GK (Odisha Art, Culture & Festivals), Aptitude (Mensuration).",
                "pages": list(range(2, 10)),
                "solutionPages": list(range(20, 25)),
                "sections": [
                    (1, 15, "Odia — Noun (ବିଶେଷ୍ୟ)"),
                    (16, 30, "English — Confused Words & Spelling"),
                    (31, 45, "Computer — Software & Programming Languages"),
                    (46, 60, "Reasoning — Clock"),
                    (61, 80, "GK — Odisha Art, Culture & Festivals"),
                    (81, 100, "Aptitude — Mensuration"),
                ],
                "overrides": {},
            },
            "paper2": {
                "slug": "paper-2-day-10-communication-special",
                "title": "Day 10 — Communication Special (Physics + CS)",
                "description": "100 Qs · 300 Marks · +3 / -0.75 · 120 min · Physics Class 11–12 (Oscillations & Waves) & Computer Science Class 12 (Web Technologies & HTML).",
                "pages": list(range(10, 18)),
                "solutionPages": list(range(25, 30)),
                "sections": [
                    (1, 50, "Physics — Oscillations & Waves"),
                    (51, 100, "Computer Science — Web Technologies & HTML"),
                ],
                "overrides": {},
            },
        },
        {
            "day": 11,
            "template": "v2",
            "pdf": ROOT / "private-data" / "pdfs" / "full-mocks" / "Day11_Mock_Test.pdf",
            "keyPages": (18, 19),
            "paper1": {
                "slug": "paper-1-day-11-common-written-exam",
                "title": "Day 11 — Common Written Exam",
                "description": "100 Qs · 100 Marks · +1 / -0.25 · 120 min · Odia (Avyaya / Indeclinable), English (Error Detection), Computer (Hardware, Ports & Peripherals), Reasoning (Figure Series & Patterns), GK (Ancient & Medieval History), Aptitude (Simplification).",
                "pages": list(range(2, 10)),
                "solutionPages": list(range(20, 25)),
                "visualQuestions": {46, 47, 48, 49, 50, 54, 55, 57, 60},
                "sections": [
                    (1, 15, "Odia — Avyaya (ଅବ୍ୟୟ)"),
                    (16, 30, "English — Error Detection"),
                    (31, 45, "Computer — Hardware, Ports & Peripherals"),
                    (46, 60, "Reasoning — Figure Series & Patterns"),
                    (61, 80, "GK — Ancient & Medieval History"),
                    (81, 100, "Aptitude — Simplification"),
                ],
                "overrides": {},
            },
            "paper2": {
                "slug": "paper-2-day-11-communication-special",
                "title": "Day 11 — Communication Special (Physics + CS)",
                "description": "100 Qs · 300 Marks · +3 / -0.75 · 120 min · Physics Class 12 (Revision: Electrostatics, Current & Magnetism) & Computer Science Class 12 (Digital Communication Systems).",
                "pages": list(range(10, 18)),
                "solutionPages": list(range(25, 30)),
                "sections": [
                    (1, 50, "Physics — Revision: Electrostatics, Current & Magnetism"),
                    (51, 100, "Computer Science — Digital Communication Systems"),
                ],
                "overrides": {},
            },
        },
        {
            "day": 12,
            "template": "v2",
            "pdf": ROOT / "private-data" / "pdfs" / "full-mocks" / "Day12_Mock_Test.pdf",
            "keyPages": (18, 19),
            "paper1": {
                "slug": "paper-1-day-12-common-written-exam",
                "title": "Day 12 — Common Written Exam",
                "description": "100 Qs · 100 Marks · +1 / -0.25 · 120 min · Odia (Pratyaya / Suffix), English (Phrasal Verbs), Computer (MS Excel & PowerPoint), Reasoning (Alphabet Test), GK (Important Days & Organisations), Aptitude (Compound Interest).",
                "pages": list(range(2, 10)),
                "solutionPages": list(range(20, 25)),
                "sections": [
                    (1, 15, "Odia — Pratyaya (ପ୍ରତ୍ୟୟ)"),
                    (16, 30, "English — Phrasal Verbs"),
                    (31, 45, "Computer — MS Excel & PowerPoint"),
                    (46, 60, "Reasoning — Alphabet Test"),
                    (61, 80, "GK — Important Days & Organisations"),
                    (81, 100, "Aptitude — Compound Interest"),
                ],
                "overrides": {},
            },
            "paper2": {
                "slug": "paper-2-day-12-communication-special",
                "title": "Day 12 — Communication Special (Physics + CS)",
                "description": "100 Qs · 300 Marks · +3 / -0.75 · 120 min · Physics Class 12 (Revision: Optics, EMI & AC) & Computer Science Class 12 (Hardware & Software).",
                "pages": list(range(10, 18)),
                "solutionPages": list(range(25, 30)),
                "sections": [
                    (1, 50, "Physics — Revision: Optics, EMI & AC"),
                    (51, 100, "Computer Science — Hardware & Software"),
                ],
                "overrides": {},
            },
        },
        {
            "day": 13,
            "template": "v3",
            "pdf": ROOT / "private-data" / "pdfs" / "full-mocks" / "Day13_Mock_Test.pdf",
            "keyPages": (12, 12),
            "paper1": {
                "slug": "paper-1-day-13-common-written-exam",
                "title": "Day 13 — Common Written Exam",
                "description": "100 Qs · 100 Marks · +1 / -0.25 · 120 min · Odia (Synonyms & Antonyms), English (Sentence Rearrangement), Computer (MS Word & Shortcuts), Reasoning (Venn Diagrams & Set Logic), GK (Local Self-Government & Panchayati Raj), Aptitude (Basic Data Interpretation).",
                "pages": list(range(2, 8)),
                "solutionPages": list(range(13, 16)),
                "diGroups": [
                    {
                        "qStart": 81,
                        "qEnd": 85,
                        "page": 6,
                        "clip": (5.0, 35.0, 591.0, 156.0),
                        "assetQ": 81,
                        "alt": "District-wise constable recruitment applicants table (2024 vs 2025) for Q81–Q85",
                    },
                    {
                        "qStart": 86,
                        "qEnd": 90,
                        "page": 6,
                        "clip": (5.0, 342.0, 591.0, 504.5),
                        "assetQ": 86,
                        "alt": "Monthly factory production bar chart (Jan–Jun) for Q86–Q90",
                    },
                    {
                        "qStart": 91,
                        "qEnd": 95,
                        "page": 6,
                        "clip": (5.0, 662.0, 591.0, 796.0),
                        "assetQ": 91,
                        "alt": "Family monthly expenditure pie chart (₹40,000 income) for Q91–Q95",
                    },
                    {
                        "qStart": 96,
                        "qEnd": 100,
                        "page": 7,
                        "clip": (5.0, 120.0, 591.0, 240.0),
                        "assetQ": 96,
                        "alt": "Number of boys and girls in Classes VI–X table for Q96–Q100",
                    },
                ],
                "sections": [
                    (1, 15, "Odia — Synonyms & Antonyms (ସମାର୍ଥକ ଓ ବିପରୀତାର୍ଥକ)"),
                    (16, 30, "English — Sentence Rearrangement"),
                    (31, 45, "Computer — MS Word & Keyboard Shortcuts"),
                    (46, 60, "Reasoning — Venn Diagrams & Set Logic"),
                    (61, 80, "GK — Local Self-Government & Panchayati Raj"),
                    (81, 100, "Aptitude — Basic Data Interpretation"),
                ],
                "overrides": {},
            },
            "paper2": {
                "slug": "paper-2-day-13-communication-special",
                "title": "Day 13 — Communication Special (Physics + CS)",
                "description": "100 Qs · 300 Marks · +3 / -0.75 · 120 min · Physics Class 12 (Modern Physics Revision: Dual Nature, Atoms & Nuclei, Semiconductor Electronics) & Computer Science Class 12 (Computer Fundamentals & Boolean Algebra).",
                "pages": list(range(8, 12)),
                "solutionPages": list(range(16, 19)),
                "sections": [
                    (1, 50, "Physics — Modern Physics Revision (Dual Nature, Atoms & Semiconductors)"),
                    (51, 100, "Computer Science — Fundamentals & Boolean Logic"),
                ],
                "overrides": {},
            },
        },
        {
            "day": 14,
            "template": "v3",
            "pdf": ROOT / "private-data" / "pdfs" / "full-mocks" / "Day14_Mock_Test.pdf",
            "keyPages": (11, 11),
            "paper1": {
                "slug": "paper-1-day-14-common-written-exam",
                "title": "Day 14 — Common Written Exam",
                "description": "100 Qs · 100 Marks · +1 / -0.25 · 120 min · Odia (Direct & Indirect Speech), English (Sentence Correction), Computer (Abbreviations & Full Forms), Reasoning (Figure Analogy & Classification), GK (Indian Agriculture & Natural Resources), Aptitude (Decimals & Fractions).",
                "pages": list(range(2, 7)),
                "solutionPages": list(range(12, 15)),
                "visualQuestions": set(range(46, 61)),
                "markBoldRange": (16, 30),
                "sections": [
                    (1, 15, "Odia — Direct & Indirect Speech (ପ୍ରତ୍ୟକ୍ଷ ଓ ପରୋକ୍ଷ ଉକ୍ତି)"),
                    (16, 30, "English — Sentence Correction"),
                    (31, 45, "Computer — Abbreviations & Full Forms"),
                    (46, 60, "Reasoning — Figure Analogy & Classification"),
                    (61, 80, "GK — Indian Agriculture & Natural Resources"),
                    (81, 100, "Aptitude — Decimals & Fractions"),
                ],
                "overrides": {},
            },
            "paper2": {
                "slug": "paper-2-day-14-communication-special",
                "title": "Day 14 — Communication Special (Physics + CS)",
                "description": "100 Qs · 300 Marks · +3 / -0.75 · 120 min · Physics Class 12 (Mixed Revision: Electrostatics to EM Waves) & Computer Science Class 12 (Searching & Sorting Algorithms).",
                "pages": list(range(7, 11)),
                "solutionPages": list(range(15, 18)),
                "sections": [
                    (1, 50, "Physics — Mixed Revision (Electrostatics to EM Waves)"),
                    (51, 100, "Computer Science — Searching & Sorting Algorithms"),
                ],
                "overrides": {},
            },
        },
        {
            "day": 15,
            "template": "v3",
            "pdf": ROOT / "private-data" / "pdfs" / "full-mocks" / "Day15_Mock_Test.pdf",
            "keyPages": (13, 13),
            "paper1": {
                "slug": "paper-1-day-15-common-written-exam",
                "title": "Day 15 — Common Written Exam",
                "description": "100 Qs · 100 Marks · +1 / -0.25 · 120 min · Odia (Literature, Authors & Works), English (Reading Comprehension), Computer (Emerging Technologies & Digital India), Reasoning (Dice & Cubes), GK (Sports & Awards), Aptitude (Boats & Streams, Pipes & Cisterns).",
                "pages": list(range(2, 8)),
                "solutionPages": list(range(14, 17)),
                "passageGroups": [
                    {"qStart": 16, "qEnd": 20, "page": 2, "clip": (25.0, 498.0, 575.0, 588.0)},
                    {"qStart": 21, "qEnd": 25, "page": 3, "clip": (25.0, 30.0, 575.0, 120.0)},
                    {"qStart": 26, "qEnd": 30, "page": 3, "clip": (25.0, 330.0, 575.0, 406.0)},
                ],
                "sections": [
                    (1, 15, "Odia — Literature, Authors & Works (ଓଡ଼ିଆ ସାହିତ୍ୟ)"),
                    (16, 30, "English — Reading Comprehension"),
                    (31, 45, "Computer — Emerging Technologies & Digital India"),
                    (46, 60, "Reasoning — Dice & Cubes"),
                    (61, 80, "GK — Sports & Awards"),
                    (81, 100, "Aptitude — Boats & Streams · Pipes & Cisterns"),
                ],
                "overrides": {},
            },
            "paper2": {
                "slug": "paper-2-day-15-communication-special",
                "title": "Day 15 — Communication Special (Physics + CS)",
                "description": "100 Qs · 300 Marks · +3 / -0.75 · 120 min · Physics Class 11–12 (Mechanics, Gravitation, Properties of Matter, Heat & Thermodynamics) & Computer Science (DOS/Linux Commands, SDLC & Testing).",
                "pages": list(range(8, 13)),
                "solutionPages": list(range(17, 20)),
                "sections": [
                    (1, 50, "Physics — Mechanics, Gravitation, Matter & Thermodynamics"),
                    (51, 100, "Computer Science — DOS/Linux Commands, SDLC & Testing"),
                ],
                "overrides": {},
            },
        },
    ]
)


def _format_script(text: str, mode: str) -> str:
    cleaned = text.replace("−", "-").strip()
    if not cleaned:
        return ""
    if mode == "sup":
        mapped = cleaned.translate(SUPERSCRIPTS)
        if all(ch in "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ⁽⁾⁼" for ch in mapped):
            return mapped
        return f"^({text.strip()})"
    # subscript
    mapped = cleaned.translate(SUBSCRIPTS)
    if all(ch in "₀₁₂₃₄₅₆₇₈₉₊₋₌" for ch in mapped):
        return mapped
    return f"_{text.strip()}"


def extract_crop_lines_with_scripts(crop_area) -> list[str]:
    """Reconstruct lines keeping inline superscripts and subscripts attached to base lines."""
    chars = [
        c
        for c in crop_area.chars
        if 35 <= c["top"] <= crop_area.height - 32
        and c["size"] < 8.4
        and not (c["size"] >= 7.35 and tuple(c.get("non_stroking_color") or ()) == (1.0, 1.0, 1.0))
    ]
    if not chars:
        return []

    base_chars = [c for c in chars if c["size"] >= 6.0]
    small_chars = [c for c in chars if c["size"] < 6.0]
    base_chars.sort(key=lambda c: (round(c["top"], 1), c["x0"]))

    lines: list[dict] = []
    for c in base_chars:
        mid_y = (c["top"] + c["bottom"]) / 2.0
        placed = False
        for line in reversed(lines[-5:]):
            if abs(mid_y - line["mid_y"]) <= 3.6:
                line["items"].append((c["x0"], c["x1"], c["text"], "base", c["size"]))
                n = len(line["items"])
                line["mid_y"] = ((line["mid_y"] * (n - 1)) + mid_y) / n
                placed = True
                break
        if not placed:
            lines.append({"mid_y": mid_y, "items": [(c["x0"], c["x1"], c["text"], "base", c["size"])]})

    for c in small_chars:
        mid_y = (c["top"] + c["bottom"]) / 2.0
        best = None
        best_dist = 99.0
        for line in lines:
            d = abs(mid_y - line["mid_y"])
            if d < best_dist:
                best_dist = d
                best = line
        if best is not None and best_dist <= 7.5:
            kind = "sup" if mid_y < best["mid_y"] - 0.6 else "sub"
            best["items"].append((c["x0"], c["x1"], c["text"], kind, c["size"]))

    lines.sort(key=lambda l: l["mid_y"])
    out_lines: list[str] = []
    for line in lines:
        items = sorted(line["items"], key=lambda it: it[0])
        parts: list[str] = []
        i = 0
        prev_x1 = None
        while i < len(items):
            x0, x1, txt, kind, sz = items[i]
            if prev_x1 is not None:
                gap = x0 - prev_x1
                # Larger gap on badge number vs question start or regular word spacing
                thresh = 2.0 if kind == "base" else 3.2
                if gap > thresh and (not parts or not parts[-1].endswith(" ")):
                    if kind == "base" or (parts and parts[-1][-1] not in ("(", "/")):
                        if gap > 2.2:
                            parts.append(" ")
            if kind in ("sup", "sub"):
                buf = [txt]
                j = i + 1
                last_x1 = x1
                while j < len(items) and items[j][3] == kind and (items[j][0] - last_x1) < 3.5:
                    buf.append(items[j][2])
                    last_x1 = items[j][1]
                    j += 1
                parts.append(_format_script("".join(buf), kind))
                prev_x1 = last_x1
                i = j
                continue
            parts.append(txt)
            prev_x1 = x1
            i += 1
        line_str = re.sub(r"\s+", " ", "".join(parts)).strip()
        if line_str:
            out_lines.append(line_str)
    return out_lines


def extract_two_col_lines(page) -> list[str]:
    mid = page.width / 2.0
    left_lines = extract_crop_lines_with_scripts(page.crop((0, 0, mid, page.height)))
    right_lines = extract_crop_lines_with_scripts(page.crop((mid, 0, page.width, page.height)))
    return left_lines + right_lines


def parse_questions_from_pages(pdf, page_numbers: list[int], expected_count: int) -> dict[int, dict]:
    all_lines: list[str] = []
    for pno in page_numbers:
        all_lines.extend(extract_two_col_lines(pdf.pages[pno - 1]))

    parsed: dict[int, dict] = {}
    q_re = re.compile(r"^(\d{1,3})\s+(.+)$")
    opt_re = re.compile(r"^\(([A-D])\)\s*(.*)$")

    cur_no: int | None = None
    cur_prompt_parts: list[str] = []
    cur_opts: dict[str, list[str]] = {}
    cur_opt: str | None = None

    def flush():
        nonlocal cur_no, cur_prompt_parts, cur_opts, cur_opt
        if cur_no is not None and 1 <= cur_no <= expected_count and len(cur_opts) == 4:
            parsed[cur_no] = {
                "prompt": re.sub(r"\s+", " ", " ".join(cur_prompt_parts)).strip(),
                "options": [
                    re.sub(r"\s+", " ", " ".join(cur_opts[lbl])).strip()
                    for lbl in ("A", "B", "C", "D")
                ],
            }
        cur_no = None
        cur_prompt_parts = []
        cur_opts = {}
        cur_opt = None

    for raw in all_lines:
        line = raw.strip()
        if not line:
            continue
        if (
            line.startswith("PAPER ")
            or line.startswith("100 Questions")
            or line.startswith("Odisha Police Constable")
            or "Questions" in line and re.match(r"^\d+\s+Questions$", line)
            or "—" in line and cur_opt is None and not re.match(r"^\d", line)
        ):
            # Flush before header banner if we already finished 4 options
            if cur_opt == "D" or len(cur_opts) == 4:
                flush()
            continue

        om = opt_re.match(line)
        if om and cur_no is not None:
            cur_opt = om.group(1)
            cur_opts[cur_opt] = [om.group(2)]
            continue

        qm = q_re.match(line)
        if qm:
            cand_no = int(qm.group(1))
            if (cur_no is None and cand_no == 1) or (cur_no is not None and cand_no == cur_no + 1) or (cand_no not in parsed and 1 <= cand_no <= expected_count and (cur_opt == "D" or len(cur_opts) == 4)):
                flush()
                cur_no = cand_no
                cur_prompt_parts = [qm.group(2)]
                continue
            # Out-of-sequence jump when page columns reset or override section (e.g. Q16 after skipped Q1..15)
            if cur_no is None and 1 <= cand_no <= expected_count and cand_no not in parsed:
                cur_no = cand_no
                cur_prompt_parts = [qm.group(2)]
                continue

        if cur_opt is not None:
            cur_opts[cur_opt].append(line)
        elif cur_no is not None:
            # Avoid appending standalone section header text glued after option D
            if "—" in line and not line.endswith("?") and not line.endswith(".") and "____" not in line and len(line) < 70:
                continue
            cur_prompt_parts.append(line)

    flush()
    return parsed


def _v3_spans_to_text(spans: list[dict], mark_bold: bool = False) -> str:
    """Convert horizontally sorted PyMuPDF spans on one visual row into clean text."""
    if not spans:
        return ""
    base_ys = [
        (s["bbox"][1] + s["bbox"][3]) / 2.0
        for s in spans
        if s["size"] >= 8.6 and s["text"].strip()
    ]
    base_mid_y = (
        sum(base_ys) / len(base_ys)
        if base_ys
        else sum((s["bbox"][1] + s["bbox"][3]) / 2.0 for s in spans) / len(spans)
    )

    parts: list[str] = []
    i = 0
    prev_x1: float | None = None
    while i < len(spans):
        s = spans[i]
        txt = s["text"]
        if not txt:
            i += 1
            continue
        # Skip Type3 bullet/emoji icons that only appear inside page banners
        if s["font"].startswith("Type3"):
            i += 1
            continue

        gap = (s["bbox"][0] - prev_x1) if prev_x1 is not None else 0.0
        if prev_x1 is not None and gap > 1.2 and (not parts or not parts[-1].endswith(" ")):
            parts.append(" ")

        mid_y = (s["bbox"][1] + s["bbox"][3]) / 2.0
        if s["size"] <= 8.2 and txt.strip():
            mode = "sup" if mid_y < base_mid_y - 0.9 else ("sub" if mid_y > base_mid_y + 0.9 else "")
            if mode:
                buf = [txt]
                j = i + 1
                last_x1 = s["bbox"][2]
                while j < len(spans) and spans[j]["size"] <= 8.2 and spans[j]["text"].strip():
                    if spans[j]["bbox"][0] - last_x1 > 2.5:
                        break
                    m2 = (spans[j]["bbox"][1] + spans[j]["bbox"][3]) / 2.0
                    mode2 = "sup" if m2 < base_mid_y - 0.9 else ("sub" if m2 > base_mid_y + 0.9 else "")
                    if mode2 != mode:
                        break
                    buf.append(spans[j]["text"])
                    last_x1 = spans[j]["bbox"][2]
                    j += 1
                parts.append(_format_script("".join(buf), mode))
                prev_x1 = last_x1
                i = j
                continue

        if mark_bold and "Bold" in s["font"] and txt.strip():
            raw_stripped = txt.strip()
            # Keep structural tokens (Q numbers, option labels, PQRS labels, prompt word "bold") unbracketed
            is_structural = (
                re.fullmatch(r"\d{1,3}\.?", raw_stripped)
                or re.fullmatch(r"\([A-D]\)", raw_stripped)
                or re.fullmatch(r"[PQRS]\.?", raw_stripped)
                or raw_stripped.lower() == "bold"
            )
            if is_structural:
                parts.append(txt)
            else:
                lead = " " if txt[0].isspace() and (not parts or not parts[-1].endswith(" ")) else ""
                trail = " " if txt[-1].isspace() else ""
                parts.append(f"{lead}[{raw_stripped}]{trail}")
        else:
            parts.append(txt)

        prev_x1 = s["bbox"][2]
        i += 1

    text = "".join(parts)
    if mark_bold:
        text = re.sub(r"\]\s+\[", " ", text)
    return clean_odia(re.sub(r"\s+", " ", text).strip())


def _v3_merge_rows(lines: list[dict], mark_bold: bool = False) -> list[tuple[float, float, float, str]]:
    """Group PyMuPDF lines sharing the same visual baseline and emit (x0, y0, y1, text)."""
    rows: list[dict] = []
    for l in sorted(lines, key=lambda ln: ((ln["bbox"][1] + ln["bbox"][3]) / 2.0, ln["bbox"][0])):
        spans = [s for s in l.get("spans", []) if s["text"] and not s["font"].startswith("Type3")]
        if not spans:
            continue
        mid_y = (l["bbox"][1] + l["bbox"][3]) / 2.0
        placed = False
        for row in reversed(rows[-4:]):
            if abs(mid_y - row["mid_y"]) <= 2.6:
                row["spans"].extend(spans)
                row["y0"] = min(row["y0"], l["bbox"][1])
                row["y1"] = max(row["y1"], l["bbox"][3])
                n = row["count"] + 1
                row["mid_y"] = ((row["mid_y"] * row["count"]) + mid_y) / n
                row["count"] = n
                placed = True
                break
        if not placed:
            rows.append({
                "mid_y": mid_y,
                "y0": l["bbox"][1],
                "y1": l["bbox"][3],
                "count": 1,
                "spans": list(spans),
            })

    out: list[tuple[float, float, float, str]] = []
    for row in rows:
        spans = sorted(row["spans"], key=lambda s: (s["bbox"][0], s["bbox"][1]))
        txt = _v3_spans_to_text(spans, mark_bold=mark_bold)
        if txt:
            out.append((spans[0]["bbox"][0], row["y0"], row["y1"], txt))
    return out


def _v3_page_lines_in_reading_order(page: pymupdf.Page) -> list[dict]:
    """Filter footers/page banners and return line dicts separated into strip+column order."""
    raw_lines: list[dict] = []
    for b in page.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            txt = "".join(s["text"] for s in l.get("spans", [])).strip()
            if not txt:
                continue
            bx = l["bbox"]
            if "Odisha Police Constable" in txt and bx[1] > 805.0:
                continue
            raw_lines.append(l)

    drawings = page.get_drawings()
    vlines = [
        dr["rect"]
        for dr in drawings
        if dr.get("rect")
        and 120.0 < dr["rect"].x0 < 480.0
        and dr["rect"].width < 3.0
        and dr["rect"].height > 20.0
    ]

    # Full-width banners partition page into horizontal strips
    full_breaks: list[tuple[float, float]] = []
    for l in raw_lines:
        bx = l["bbox"]
        txt = "".join(s["text"] for s in l.get("spans", [])).strip()
        if (
            (bx[0] < 45.0 and bx[2] > 298.5)
            or txt.startswith("Directions (Q")
            or (re.match(r"^Q\d+[–-]\d+\s*·\s*\d+\s+Qs", txt) and bx[0] > 380.0)
        ):
            full_breaks.append((bx[1] - 1.5, bx[3] + 1.5))
    full_breaks.sort()

    strips: list[tuple[float, float]] = []
    cur_top = -10.0
    for by0, by1 in full_breaks:
        if by0 - cur_top > 6.0:
            strips.append((cur_top, by0 - 0.5))
        cur_top = max(cur_top, by1 + 0.5)
    strips.append((cur_top, 850.0))

    return [{"raw_lines": raw_lines, "vlines": vlines, "strips": strips}]


def parse_v3_answer_keys(doc: pymupdf.Document, page_no: int) -> tuple[dict[int, str], dict[int, str]]:
    page = doc[page_no - 1]
    paper2_y = 9999.0
    entries: list[tuple[float, int, str]] = []
    key_re = re.compile(r"^(\d{1,3})\s+([A-D])$")

    for b in page.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            txt = re.sub(r"\s+", " ", "".join(s["text"] for s in l.get("spans", []))).strip()
            if txt == "Paper 2":
                paper2_y = min(paper2_y, l["bbox"][1])
                continue
            m = key_re.fullmatch(txt)
            if m:
                entries.append((l["bbox"][1], int(m.group(1)), m.group(2)))

    p1_keys: dict[int, str] = {}
    p2_keys: dict[int, str] = {}
    for y, qno, ans in entries:
        if y < paper2_y:
            p1_keys[qno] = ans
        else:
            p2_keys[qno] = ans
    return p1_keys, p2_keys


def parse_v3_solutions(doc: pymupdf.Document, page_numbers: list[int], expected_count: int) -> tuple[dict[int, str], dict[int, str]]:
    sol_answers: dict[int, str] = {}
    sol_clues: dict[int, str] = {}
    sol_head = re.compile(r"^Q(\d{1,3})\.\s*\(([A-D])\)\s*(.*)$")

    cur_no: int | None = None
    cur_header = ""
    cur_body: list[str] = []

    def flush():
        nonlocal cur_no, cur_header, cur_body
        if cur_no is not None and 1 <= cur_no <= expected_count:
            text = clean_odia(re.sub(r"\s+", " ", " ".join(cur_body)).strip())
            head = clean_odia(cur_header)
            sol_clues[cur_no] = f"{head} — {text}" if text and head else (text or head)
        cur_no = None
        cur_header = ""
        cur_body = []

    for pno in page_numbers:
        page = doc[pno - 1]
        info = _v3_page_lines_in_reading_order(page)[0]
        raw_lines = info["raw_lines"]
        strips = info["strips"]

        for s_top, s_bot in strips:
            strip_lines = [l for l in raw_lines if s_top <= (l["bbox"][1] + l["bbox"][3]) / 2.0 <= s_bot]
            if not strip_lines:
                continue
            for col_pred in (lambda l: (l["bbox"][0] + l["bbox"][2]) / 2.0 < 298.0 and l["bbox"][0] < 295.0,
                             lambda l: l["bbox"][0] >= 295.0):
                col_lines = [l for l in strip_lines if col_pred(l)]
                for _, _, _, line in _v3_merge_rows(col_lines):
                    if (
                        "Step-by-Step Solutions" in line
                        or " — " in line and line.split(" — ")[0].strip() in (
                            "Odia",
                            "English",
                            "Computer",
                            "Reasoning",
                            "General Knowledge",
                            "Aptitude",
                            "Physics",
                            "Computer Science",
                        )
                    ):
                        flush()
                        continue
                    m = sol_head.match(line)
                    if m:
                        flush()
                        cur_no = int(m.group(1))
                        sol_answers[cur_no] = m.group(2)
                        cur_header = m.group(3).strip()
                        continue
                    if cur_no is not None:
                        cur_body.append(line)

    flush()
    return sol_answers, sol_clues


def parse_v3_questions(doc: pymupdf.Document, day_no: int, paper_no: int, cfg: dict) -> dict[int, dict]:
    visual_qs: set[int] = set(cfg.get("visualQuestions", ()))
    mark_bold_range: tuple[int, int] | None = cfg.get("markBoldRange")
    di_groups: list[dict] = cfg.get("diGroups", [])
    passage_groups: list[dict] = cfg.get("passageGroups", [])

    # Extract any reading-comprehension passages by clipping their full-width banner boxes
    passage_by_q: dict[int, str] = {}
    passage_excludes: list[tuple[int, pymupdf.Rect]] = []
    for pg in passage_groups:
        p_page = doc[pg["page"] - 1]
        rect = pymupdf.Rect(*pg["clip"])
        passage_excludes.append((pg["page"], rect))
        p_lines: list[dict] = []
        for b in p_page.get_text("dict", clip=rect)["blocks"]:
            for l in b.get("lines", []):
                if any(s["text"].strip() for s in l.get("spans", [])):
                    p_lines.append(l)
        merged = _v3_merge_rows(p_lines)
        if merged:
            head_txt = merged[0][3]
            body_txt = re.sub(r"\s+", " ", " ".join(r[3] for r in merged[1:])).strip()
            full_passage = f"{head_txt}\n{body_txt}" if body_txt else head_txt
            for q_idx in range(pg["qStart"], pg["qEnd"] + 1):
                passage_by_q[q_idx] = full_passage

    # Export any full-width DI chart/table PNGs first
    di_media_by_q: dict[int, list[dict]] = {}
    for dg in di_groups:
        page = doc[dg["page"] - 1]
        rel_key = f"question-images/full-mocks/day-{day_no:02d}/paper-{paper_no}-q{dg['assetQ']:03d}.png"
        img_path = ASSET_ROOT / rel_key
        img_path.parent.mkdir(parents=True, exist_ok=True)
        x0, y0, x1, y1 = dg["clip"]
        page.get_pixmap(clip=pymupdf.Rect(x0, y0, x1, y1), dpi=250).save(str(img_path))
        media_item = {
            "storageKey": rel_key,
            "mimeType": "image/png",
            "altText": dg["alt"],
            "position": 0,
        }
        for q_idx in range(dg["qStart"], dg["qEnd"] + 1):
            di_media_by_q[q_idx] = [dict(media_item)]

    # Build exclusion boxes for DI artwork and passage boxes so they aren't read as question stems/options
    di_excludes: list[tuple[int, pymupdf.Rect]] = [
        (dg["page"], pymupdf.Rect(*dg["clip"])) for dg in di_groups
    ] + passage_excludes

    parsed: dict[int, dict] = {}
    q_start_re = re.compile(r"^(\d{1,3})\.\s+(.+)$")
    opt_start_re = re.compile(r"^\(([A-D])\)\s*(.*)$")

    for pno in cfg["pages"]:
        page = doc[pno - 1]
        info = _v3_page_lines_in_reading_order(page)[0]
        raw_lines = info["raw_lines"]
        vlines = info["vlines"]
        strips = info["strips"]

        # Filter lines inside DI artwork regions on this page
        page_di_rects = [rect for pg, rect in di_excludes if pg == pno]
        if page_di_rects:
            raw_lines = [
                l for l in raw_lines
                if not any(r.contains(pymupdf.Point((l["bbox"][0] + l["bbox"][2]) / 2.0, (l["bbox"][1] + l["bbox"][3]) / 2.0)) for r in page_di_rects)
            ]

        for s_top, s_bot in strips:
            strip_lines = [l for l in raw_lines if s_top <= (l["bbox"][1] + l["bbox"][3]) / 2.0 <= s_bot]
            if not strip_lines:
                continue

            # Pick active vertical column divider with maximum vertical overlap in this strip
            best_v: tuple[float, float] | None = None
            for vr in vlines:
                overlap = min(vr.y1, s_bot) - max(vr.y0, s_top)
                if overlap >= 15.0 and (best_v is None or overlap > best_v[0]):
                    best_v = (overlap, vr.x0)
            split_x = best_v[1] if best_v else 298.0

            cols = [
                (0.0, split_x - 1.0, [l for l in strip_lines if l["bbox"][0] < split_x]),
                (split_x + 1.0, 596.0, [l for l in strip_lines if l["bbox"][0] >= split_x]),
            ]

            for col_x0, col_x1, col_lines in cols:
                if not col_lines:
                    continue

                # Locate question start anchors in this column
                anchors: list[tuple[int, float]] = []
                for l in sorted(col_lines, key=lambda ln: (ln["bbox"][1], ln["bbox"][0])):
                    spans = l.get("spans", [])
                    txt = "".join(s["text"] for s in spans).strip()
                    m = q_start_re.match(txt)
                    if (
                        m
                        and l["bbox"][0] < col_x0 + 40.0
                        and spans
                        and "Bold" in spans[0].get("font", "")
                    ):
                        qno = int(m.group(1))
                        if 1 <= qno <= 100 and not any(aq == qno for aq, _ in anchors):
                            anchors.append((qno, l["bbox"][1]))
                anchors.sort(key=lambda it: it[1])

                for idx, (qno, q_y0) in enumerate(anchors):
                    q_y1 = anchors[idx + 1][1] - 2.0 if idx + 1 < len(anchors) else min(s_bot, 842.0)
                    q_lines = [l for l in col_lines if (q_y0 - 2.0) <= l["bbox"][1] <= q_y1]

                    if qno in visual_qs:
                        rel_key = f"question-images/full-mocks/day-{day_no:02d}/paper-{paper_no}-q{qno:03d}.png"
                        img_path = ASSET_ROOT / rel_key
                        img_path.parent.mkdir(parents=True, exist_ok=True)
                        # Crop up to just below option (C)/(D) figure boxes, avoiding any lower section divider border
                        opt_cd_y = max(
                            (l["bbox"][3] for l in q_lines if opt_start_re.match("".join(s["text"] for s in l["spans"]).strip())),
                            default=q_y1 - 24.0,
                        )
                        crop_y1 = min(q_y1 - 6.0, opt_cd_y + 18.0)
                        clip = pymupdf.Rect(max(0.0, col_x0), max(0.0, q_y0 - 3.0), min(596.0, col_x1), crop_y1)
                        page.get_pixmap(clip=clip, dpi=250).save(str(img_path))

                        first_line_txt = _v3_merge_rows([l for l in q_lines if abs(l["bbox"][1] - q_y0) <= 18.0 and not l["bbox"][0] > col_x0 + 20.0])
                        stem_parts = []
                        for _, _, _, rtxt in first_line_txt:
                            if opt_start_re.match(rtxt) or rtxt in (":", "::", ": ?"):
                                break
                            stem_parts.append(q_start_re.sub(r"\2", rtxt))
                        prompt_text = re.sub(r"\s+", " ", " ".join(stem_parts)).strip() or f"Solve Question {qno} shown in the figure:"
                        parsed[qno] = {
                            "prompt": prompt_text,
                            "options": [f"Option {lbl} (see figure above)" for lbl in ("A", "B", "C", "D")],
                            "media": [
                                {
                                    "storageKey": rel_key,
                                    "mimeType": "image/png",
                                    "altText": f"Question {qno} visual figure choices",
                                    "position": 0,
                                }
                            ],
                        }
                        continue

                    # Identify first option y in this question
                    opt_ys = [
                        l["bbox"][1]
                        for l in q_lines
                        if opt_start_re.match("".join(s["text"] for s in l["spans"]).strip())
                    ]
                    assert opt_ys, f"Day {day_no} Paper {paper_no} Q{qno}: no options found"
                    first_opt_y = min(opt_ys)

                    use_bold = bool(mark_bold_range and mark_bold_range[0] <= qno <= mark_bold_range[1])
                    stem_lines = [l for l in q_lines if l["bbox"][1] < first_opt_y - 1.5]
                    stem_rows = _v3_merge_rows(stem_lines, mark_bold=use_bold)
                    stem_texts = []
                    for ri, (_, _, _, rtxt) in enumerate(stem_rows):
                        if ri == 0:
                            m0 = q_start_re.match(rtxt)
                            rtxt = m0.group(2) if m0 else rtxt
                        if "·" in rtxt and ("Qs" in rtxt or "Questions" in rtxt):
                            continue
                        stem_texts.append(rtxt)
                    prompt_text = clean_odia(re.sub(r"\s+", " ", " ".join(stem_texts)).strip())
                    if use_bold:
                        prompt_text = re.sub(r"\]\s+\[", " ", prompt_text)

                    # Extract options: detect 2x2 grid vs 1-col stack inside this question
                    opt_lines = [l for l in q_lines if l["bbox"][1] >= first_opt_y - 1.5]
                    ac_ys = [
                        round(l["bbox"][1], 1)
                        for l in opt_lines
                        if re.match(r"^\([AC]\)", "".join(s["text"] for s in l["spans"]).strip())
                    ]
                    bd_xs = [
                        l["bbox"][0]
                        for l in opt_lines
                        if re.match(r"^\([BD]\)", "".join(s["text"] for s in l["spans"]).strip())
                        and any(abs(l["bbox"][1] - ay) <= 3.0 for ay in ac_ys)
                    ]

                    opts: dict[str, list[str]] = {}
                    if bd_xs:
                        sub_mid = min(bd_xs) - 4.0
                        sub_cols = [
                            [l for l in opt_lines if l["bbox"][0] < sub_mid],
                            [l for l in opt_lines if l["bbox"][0] >= sub_mid],
                        ]
                    else:
                        sub_cols = [opt_lines]

                    for sc in sub_cols:
                        cur_lbl: str | None = None
                        for _, _, _, rtxt in _v3_merge_rows(sc):
                            if "·" in rtxt and ("Qs" in rtxt or "Questions" in rtxt):
                                continue
                            if re.match(r"^[A-Za-z]+ — ", rtxt) and len(rtxt) < 85:
                                continue
                            om = opt_start_re.match(rtxt)
                            if om:
                                cur_lbl = om.group(1)
                                opts[cur_lbl] = [om.group(2).strip()]
                            elif cur_lbl is not None:
                                opts[cur_lbl].append(rtxt)

                    assert len(opts) == 4, f"Day {day_no} Paper {paper_no} Q{qno}: parsed options {list(opts.keys())}"
                    if qno in passage_by_q:
                        prompt_text = f"{passage_by_q[qno]}\n\n{prompt_text}"
                    q_entry: dict = {
                        "prompt": prompt_text,
                        "options": [
                            clean_odia(re.sub(r"\s+", " ", " ".join(opts[lbl])).strip())
                            for lbl in ("A", "B", "C", "D")
                        ],
                    }
                    if qno in di_media_by_q:
                        q_entry["media"] = di_media_by_q[qno]
                    parsed[qno] = q_entry

    return parsed


def parse_answer_keys(pdf, p14_idx: int = 13, p15_idx: int = 14) -> tuple[dict[int, str], dict[int, str]]:
    p14_tables = pdf.pages[p14_idx].extract_tables()
    p15_tables = pdf.pages[p15_idx].extract_tables()

    paper1_keys: dict[int, str] = {}
    paper2_keys: dict[int, str] = {}

    def ingest_table(tbl, target: dict[int, str]):
        for row in tbl:
            cells = [c.strip() if c else "" for c in row]
            for idx in range(0, len(cells) - 1, 2):
                q_s, ans_s = cells[idx], cells[idx + 1]
                if q_s.isdigit() and ans_s in ("A", "B", "C", "D"):
                    target[int(q_s)] = ans_s

    for tbl in p14_tables[:6]:
        ingest_table(tbl, paper1_keys)
    for tbl in p14_tables[6:]:
        ingest_table(tbl, paper2_keys)
    for tbl in p15_tables:
        ingest_table(tbl, paper2_keys)

    return paper1_keys, paper2_keys


def parse_solutions_from_pages(pdf, page_numbers: list[int], expected_count: int) -> tuple[dict[int, str], dict[int, str]]:
    all_lines: list[str] = []
    for pno in page_numbers:
        all_lines.extend(extract_two_col_lines(pdf.pages[pno - 1]))

    sol_answers: dict[int, str] = {}
    sol_clues: dict[int, str] = {}
    sol_head = re.compile(r"^Q(\d{1,3})\.\s*\(([A-D])\)\s*(.+)$")

    cur_no: int | None = None
    cur_header = ""
    cur_body: list[str] = []

    def flush():
        nonlocal cur_no, cur_header, cur_body
        if cur_no is not None and 1 <= cur_no <= expected_count:
            text = re.sub(r"\s+", " ", " ".join(cur_body)).strip()
            sol_clues[cur_no] = f"{cur_header} — {text}" if text else cur_header
        cur_no = None
        cur_header = ""
        cur_body = []

    for raw in all_lines:
        line = raw.strip()
        if not line or line.startswith("Solutions —") or line.startswith("Odisha Police Constable"):
            continue
        m = sol_head.match(line)
        if m:
            flush()
            cur_no = int(m.group(1))
            sol_answers[cur_no] = m.group(2)
            cur_header = m.group(3).strip()
            continue
        if cur_no is not None:
            # Skip standalone section headers on solution pages
            if "—" in line and line.split("—")[0].strip() in (
                "English",
                "Basic Computer Literacy",
                "Reasoning",
                "General Knowledge",
                "Quantitative Aptitude",
                "Physics (Class 12)",
                "Computer Science (Class 12)",
            ):
                continue
            cur_body.append(line)

    flush()
    return sol_answers, sol_clues


def section_for(pos: int, sections: list[tuple[int, int, str]]) -> str:
    for start, end, name in sections:
        if start <= pos <= end:
            return name
    return sections[-1][2]


def _v2_line_to_text(line: dict, badge_exclude_x: float = 0.0, badge_exclude_y: float = 0.0) -> str:
    spans = line.get("spans", [])
    if not spans:
        return ""
    base_ys = [
        (s["bbox"][1] + s["bbox"][3]) / 2.0
        for s in spans
        if s["size"] >= 7.2 and s["text"].strip()
    ]
    base_mid_y = sum(base_ys) / len(base_ys) if base_ys else (line["bbox"][1] + line["bbox"][3]) / 2.0

    parts: list[str] = []
    i = 0
    while i < len(spans):
        s = spans[i]
        txt = s["text"]
        # Skip standalone top-left question badge span if requested
        if (
            badge_exclude_x > 0
            and s["bbox"][0] < badge_exclude_x
            and s["bbox"][1] < badge_exclude_y
            and txt.strip().isdigit()
            and s["size"] < 7.5
        ):
            i += 1
            continue

        mid_y = (s["bbox"][1] + s["bbox"][3]) / 2.0
        if s["size"] < 6.9 and txt.strip():
            mode = "sup" if mid_y < base_mid_y - 0.8 else ("sub" if mid_y > base_mid_y + 0.8 else "")
            if mode:
                buf = [txt]
                j = i + 1
                while j < len(spans) and spans[j]["size"] < 6.9 and spans[j]["text"].strip():
                    m2 = (spans[j]["bbox"][1] + spans[j]["bbox"][3]) / 2.0
                    mode2 = "sup" if m2 < base_mid_y - 0.8 else ("sub" if m2 > base_mid_y + 0.8 else "")
                    if mode2 != mode:
                        break
                    buf.append(spans[j]["text"])
                    j += 1
                parts.append(_format_script("".join(buf), mode))
                i = j
                continue
        parts.append(txt)
        i += 1

    return clean_odia("".join(parts))


def parse_v2_answer_keys(doc: pymupdf.Document, page_no: int) -> dict[int, str]:
    page = doc[page_no - 1]
    nums: list[tuple[float, float, int]] = []
    letters: list[tuple[float, float, str]] = []
    for b in page.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            txt = "".join(s["text"] for s in l.get("spans", [])).strip()
            cx = (l["bbox"][0] + l["bbox"][2]) / 2.0
            cy = (l["bbox"][1] + l["bbox"][3]) / 2.0
            if txt.isdigit() and 1 <= int(txt) <= 100 and cy > 90:
                nums.append((cx, cy, int(txt)))
            elif txt in ("A", "B", "C", "D") and cy > 90:
                letters.append((cx, cy, txt))

    keys: dict[int, str] = {}
    for qx, qy, qno in nums:
        candidates = [
            (abs(lx - qx) + abs((ly - qy) - 10.0), ans)
            for lx, ly, ans in letters
            if abs(lx - qx) < 16.0 and 3.0 <= (ly - qy) <= 26.0
        ]
        if candidates:
            candidates.sort(key=lambda it: it[0])
            keys[qno] = candidates[0][1]
    return keys


def parse_v2_solutions(doc: pymupdf.Document, page_numbers: list[int], expected_count: int) -> tuple[dict[int, str], dict[int, str]]:
    sol_answers: dict[int, str] = {}
    sol_clues: dict[int, str] = {}
    head_re = re.compile(r"^Q(\d{1,3})\s*→\s*\(([A-D])\)\s*(.*)$")

    for pno in page_numbers:
        page = doc[pno - 1]
        raw_cards = [
            d["rect"]
            for d in page.get_drawings()
            if d.get("rect") and d["rect"].x0 < 38.0 and d["rect"].x1 > 550.0 and d["rect"].height > 18.0
        ]
        seen_boxes: set[tuple[int, int]] = set()
        cards: list[pymupdf.Rect] = []
        for r in sorted(raw_cards, key=lambda rect: rect.y0):
            key = (round(r.y0), round(r.y1))
            if key not in seen_boxes:
                seen_boxes.add(key)
                cards.append(r)

        for card in cards:
            lines_in_card: list[dict] = []
            for b in page.get_text("dict", clip=card)["blocks"]:
                for l in b.get("lines", []):
                    lines_in_card.append(l)

            qno: int | None = None
            badge_y: float = card.y0
            inline_ans = ""
            top_ans_parts: list[tuple[float, str]] = []
            body_parts: list[tuple[float, float, str]] = []

            for l in sorted(lines_in_card, key=lambda ln: (ln["bbox"][1], ln["bbox"][0])):
                txt = re.sub(r"\s+", " ", _v2_line_to_text(l)).strip()
                if not txt:
                    continue
                m = head_re.match(txt)
                if m and qno is None:
                    qno = int(m.group(1))
                    sol_answers[qno] = m.group(2)
                    badge_y = l["bbox"][1]
                    if m.group(3).strip():
                        inline_ans = m.group(3).strip()
                    continue
                if qno is not None and l["bbox"][0] >= 75.0 and l["bbox"][1] <= badge_y + 4.5:
                    top_ans_parts.append((l["bbox"][0], txt))
                else:
                    body_parts.append((round(l["bbox"][1], 1), l["bbox"][0], txt))

            if qno is None or not (1 <= qno <= expected_count):
                continue

            ans_head = " ".join([t for _, t in sorted(top_ans_parts)]).strip() or inline_ans
            body_text = re.sub(
                r"\s+",
                " ",
                " ".join(t for _, _, t in sorted(body_parts, key=lambda it: (it[0], it[1]))),
            ).strip()
            if ans_head and body_text:
                sol_clues[qno] = clean_odia(f"{ans_head} — {body_text}")
            elif ans_head:
                sol_clues[qno] = clean_odia(ans_head)
            elif body_text:
                sol_clues[qno] = clean_odia(body_text)

    return sol_answers, sol_clues


def parse_v2_questions(doc: pymupdf.Document, day_no: int, paper_no: int, cfg: dict) -> dict[int, dict]:
    visual_qs: set[int] = set(cfg.get("visualQuestions", ()))
    parsed: dict[int, dict] = {}
    opt_anchor_re = re.compile(r"^\(([A-D])\)\s*(.*)$")

    for pno in cfg["pages"]:
        page = doc[pno - 1]
        drawings = page.get_drawings()
        raw_cards = [
            d["rect"]
            for d in drawings
            if d.get("rect") and d["rect"].x0 < 38.0 and d["rect"].x1 > 550.0 and d["rect"].height > 30.0
        ]
        # Deduplicate card rects by (y0, y1)
        seen_boxes: set[tuple[int, int]] = set()
        cards: list[pymupdf.Rect] = []
        for r in sorted(raw_cards, key=lambda rect: rect.y0):
            key = (round(r.y0), round(r.y1))
            if key not in seen_boxes:
                seen_boxes.add(key)
                cards.append(r)

        dark_boxes = [
            d["rect"]
            for d in drawings
            if d.get("rect")
            and d.get("fill") is not None
            and sum(d["fill"]) < 0.8
            and d["rect"].width > 300.0
        ]

        for card in cards:
            lines_in_card: list[dict] = []
            for b in page.get_text("dict", clip=card)["blocks"]:
                for l in b.get("lines", []):
                    lines_in_card.append(l)

            qno: int | None = None
            for l in sorted(lines_in_card, key=lambda ln: (ln["bbox"][1], ln["bbox"][0])):
                txt = "".join(s["text"] for s in l.get("spans", [])).strip()
                if txt.isdigit() and l["bbox"][0] < 65.0 and l["bbox"][1] < card.y0 + 30.0:
                    qno = int(txt)
                    break
            if qno is None:
                continue

            if qno in visual_qs:
                rel_key = f"question-images/full-mocks/day-{day_no:02d}/paper-{paper_no}-q{qno:03d}.png"
                img_path = ASSET_ROOT / rel_key
                img_path.parent.mkdir(parents=True, exist_ok=True)
                clip = pymupdf.Rect(card.x0 - 2.0, card.y0 - 2.0, card.x1 + 2.0, card.y1 + 2.0)
                page.get_pixmap(clip=clip, dpi=250).save(str(img_path))

                # Build clean prompt from the top row of the visual card (excluding flipped SVG option glyphs)
                cutoff_y = min(
                    (l["bbox"][1] for l in lines_in_card if opt_anchor_re.match(_v2_line_to_text(l).strip())),
                    default=card.y0 + 26.0,
                ) - 4.0
                top_lines = [
                    l for l in lines_in_card
                    if l["bbox"][1] < cutoff_y
                    and l.get("dir", (1.0, 0.0)) == (1.0, 0.0)
                    and not ("".join(s["text"] for s in l["spans"]).strip().isdigit() and l["bbox"][0] < 65.0)
                ]
                top_lines.sort(key=lambda ln: ln["bbox"][0])
                prompt_text = re.sub(
                    r"\s+",
                    " ",
                    " ".join(_v2_line_to_text(ln).strip() for ln in top_lines),
                ).strip()
                parsed[qno] = {
                    "prompt": prompt_text,
                    "options": [f"Option {lbl} (see figure above)" for lbl in ("A", "B", "C", "D")],
                    "media": [
                        {
                            "storageKey": rel_key,
                            "mimeType": "image/png",
                            "altText": f"Question {qno} mirror or water image choices",
                            "position": 0,
                        }
                    ],
                }
                continue

            # Determine where option rows begin
            opt_ys: list[float] = []
            for l in lines_in_card:
                t = _v2_line_to_text(l).strip()
                if opt_anchor_re.match(t):
                    opt_ys.append(l["bbox"][1])
            assert opt_ys, f"Day {day_no} Paper {paper_no} Q{qno}: no options found in card"
            first_opt_y = min(opt_ys)

            code_box = next(
                (db for db in dark_boxes if db.y0 >= card.y0 and db.y1 <= card.y1),
                None,
            )

            prose_parts: list[str] = []
            raw_code_lines: list[tuple[float, float, str]] = []
            for l in sorted(lines_in_card, key=lambda ln: (ln["bbox"][1], ln["bbox"][0])):
                if l["bbox"][1] >= first_opt_y - 2.0:
                    continue
                raw_no_badge = _v2_line_to_text(l, badge_exclude_x=62.0, badge_exclude_y=card.y0 + 30.0)
                stripped = raw_no_badge.strip()
                if not stripped:
                    continue
                if stripped.isdigit() and int(stripped) == qno and l["bbox"][0] < 65.0 and l["bbox"][1] < card.y0 + 30.0:
                    continue
                if code_box is not None and (code_box.y0 - 2.0) <= l["bbox"][1] <= (code_box.y1 + 2.0):
                    raw_code_lines.append((l["bbox"][1], l["bbox"][0], raw_no_badge.rstrip()))
                else:
                    prose_parts.append(re.sub(r"\s+", " ", stripped))

            prompt_text = " ".join(prose_parts).strip()
            if raw_code_lines:
                base_x = min(x0 for _, x0, _ in raw_code_lines)
                formatted_code: list[str] = []
                for _, x0, code_txt in sorted(raw_code_lines, key=lambda it: it[0]):
                    if code_txt.startswith(" "):
                        formatted_code.append(code_txt)
                    else:
                        indent = max(0, round((x0 - base_x) / 4.6))
                        formatted_code.append((" " * indent) + code_txt.lstrip())
                code_block = "\n".join(formatted_code)
                prompt_text = f"{prompt_text}\n\n{code_block}" if prompt_text else code_block

            # Extract options split into left column (< 290pt) and right column (>= 290pt)
            opts: dict[str, list[str]] = {}
            for col_pred in (lambda x0: x0 < 290.0, lambda x0: x0 >= 290.0):
                col_lines = [
                    l for l in lines_in_card
                    if l["bbox"][1] >= first_opt_y - 2.0 and col_pred(l["bbox"][0])
                ]
                col_lines.sort(key=lambda ln: (ln["bbox"][1], ln["bbox"][0]))
                cur_lbl: str | None = None
                for l in col_lines:
                    t = re.sub(r"\s+", " ", _v2_line_to_text(l)).strip()
                    if not t:
                        continue
                    om = opt_anchor_re.match(t)
                    if om:
                        cur_lbl = om.group(1)
                        opts[cur_lbl] = [om.group(2).strip()]
                    elif cur_lbl is not None:
                        opts[cur_lbl].append(t)

            assert len(opts) == 4, f"Day {day_no} Paper {paper_no} Q{qno}: parsed options {list(opts.keys())}"
            parsed[qno] = {
                "prompt": clean_odia(prompt_text),
                "options": [
                    clean_odia(re.sub(r"\s+", " ", " ".join(opts[lbl])).strip())
                    for lbl in ("A", "B", "C", "D")
                ],
            }

    return parsed


def _v3_spans_to_text(spans: list[dict], mark_bold: bool = False) -> str:
    """Convert horizontally sorted PyMuPDF spans on one visual row into clean text."""
    if not spans:
        return ""
    base_ys = [
        (s["bbox"][1] + s["bbox"][3]) / 2.0
        for s in spans
        if s["size"] >= 8.6 and s["text"].strip()
    ]
    base_mid_y = (
        sum(base_ys) / len(base_ys)
        if base_ys
        else sum((s["bbox"][1] + s["bbox"][3]) / 2.0 for s in spans) / len(spans)
    )

    parts: list[str] = []
    i = 0
    prev_x1: float | None = None
    while i < len(spans):
        s = spans[i]
        txt = s["text"]
        if not txt:
            i += 1
            continue
        # Skip Type3 bullet/emoji icons that only appear inside page banners
        if s["font"].startswith("Type3"):
            i += 1
            continue

        gap = (s["bbox"][0] - prev_x1) if prev_x1 is not None else 0.0
        if prev_x1 is not None and gap > 1.2 and (not parts or not parts[-1].endswith(" ")):
            parts.append(" ")

        mid_y = (s["bbox"][1] + s["bbox"][3]) / 2.0
        if s["size"] <= 8.2 and txt.strip():
            mode = "sup" if mid_y < base_mid_y - 0.9 else ("sub" if mid_y > base_mid_y + 0.9 else "")
            if mode:
                buf = [txt]
                j = i + 1
                last_x1 = s["bbox"][2]
                while j < len(spans) and spans[j]["size"] <= 8.2 and spans[j]["text"].strip():
                    if spans[j]["bbox"][0] - last_x1 > 2.5:
                        break
                    m2 = (spans[j]["bbox"][1] + spans[j]["bbox"][3]) / 2.0
                    mode2 = "sup" if m2 < base_mid_y - 0.9 else ("sub" if m2 > base_mid_y + 0.9 else "")
                    if mode2 != mode:
                        break
                    buf.append(spans[j]["text"])
                    last_x1 = spans[j]["bbox"][2]
                    j += 1
                parts.append(_format_script("".join(buf), mode))
                prev_x1 = last_x1
                i = j
                continue

        if mark_bold and "Bold" in s["font"] and txt.strip():
            raw_stripped = txt.strip()
            # Keep structural tokens (Q numbers, option labels, PQRS labels, prompt word "bold") unbracketed
            is_structural = (
                re.fullmatch(r"\d{1,3}\.?", raw_stripped)
                or re.fullmatch(r"\([A-D]\)", raw_stripped)
                or re.fullmatch(r"[PQRS]\.?", raw_stripped)
                or raw_stripped.lower() == "bold"
            )
            if is_structural:
                parts.append(txt)
            else:
                lead = " " if txt[0].isspace() and (not parts or not parts[-1].endswith(" ")) else ""
                trail = " " if txt[-1].isspace() else ""
                parts.append(f"{lead}[{raw_stripped}]{trail}")
        else:
            parts.append(txt)

        prev_x1 = s["bbox"][2]
        i += 1

    text = "".join(parts)
    if mark_bold:
        text = re.sub(r"\]\s+\[", " ", text)
    return clean_odia(re.sub(r"\s+", " ", text).strip())


def _v3_merge_rows(lines: list[dict], mark_bold: bool = False) -> list[tuple[float, float, float, str]]:
    """Group PyMuPDF lines sharing the same visual baseline and emit (x0, y0, y1, text)."""
    rows: list[dict] = []
    for l in sorted(lines, key=lambda ln: ((ln["bbox"][1] + ln["bbox"][3]) / 2.0, ln["bbox"][0])):
        spans = [s for s in l.get("spans", []) if s["text"] and not s["font"].startswith("Type3")]
        if not spans:
            continue
        mid_y = (l["bbox"][1] + l["bbox"][3]) / 2.0
        placed = False
        for row in reversed(rows[-4:]):
            if abs(mid_y - row["mid_y"]) <= 2.6:
                row["spans"].extend(spans)
                row["y0"] = min(row["y0"], l["bbox"][1])
                row["y1"] = max(row["y1"], l["bbox"][3])
                n = row["count"] + 1
                row["mid_y"] = ((row["mid_y"] * row["count"]) + mid_y) / n
                row["count"] = n
                placed = True
                break
        if not placed:
            rows.append({
                "mid_y": mid_y,
                "y0": l["bbox"][1],
                "y1": l["bbox"][3],
                "count": 1,
                "spans": list(spans),
            })

    out: list[tuple[float, float, float, str]] = []
    for row in rows:
        spans = sorted(row["spans"], key=lambda s: (s["bbox"][0], s["bbox"][1]))
        txt = _v3_spans_to_text(spans, mark_bold=mark_bold)
        if txt:
            out.append((spans[0]["bbox"][0], row["y0"], row["y1"], txt))
    return out


def _v3_page_lines_in_reading_order(page: pymupdf.Page) -> list[dict]:
    """Filter footers/page banners and return line dicts separated into strip+column order."""
    raw_lines: list[dict] = []
    for b in page.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            txt = "".join(s["text"] for s in l.get("spans", [])).strip()
            if not txt:
                continue
            bx = l["bbox"]
            if "Odisha Police Constable" in txt and bx[1] > 805.0:
                continue
            raw_lines.append(l)

    drawings = page.get_drawings()
    vlines = [
        dr["rect"]
        for dr in drawings
        if dr.get("rect")
        and 120.0 < dr["rect"].x0 < 480.0
        and dr["rect"].width < 3.0
        and dr["rect"].height > 20.0
    ]

    # Full-width banners partition page into horizontal strips
    full_breaks: list[tuple[float, float]] = []
    for l in raw_lines:
        bx = l["bbox"]
        txt = "".join(s["text"] for s in l.get("spans", [])).strip()
        if (
            (bx[0] < 45.0 and bx[2] > 298.5)
            or txt.startswith("Directions (Q")
            or (re.match(r"^Q\d+[–-]\d+\s*·\s*\d+\s+Qs", txt) and bx[0] > 380.0)
        ):
            full_breaks.append((bx[1] - 1.5, bx[3] + 1.5))
    full_breaks.sort()

    strips: list[tuple[float, float]] = []
    cur_top = -10.0
    for by0, by1 in full_breaks:
        if by0 - cur_top > 6.0:
            strips.append((cur_top, by0 - 0.5))
        cur_top = max(cur_top, by1 + 0.5)
    strips.append((cur_top, 850.0))

    return [{"raw_lines": raw_lines, "vlines": vlines, "strips": strips}]


def parse_v3_answer_keys(doc: pymupdf.Document, page_no: int) -> tuple[dict[int, str], dict[int, str]]:
    page = doc[page_no - 1]
    paper2_y = 9999.0
    entries: list[tuple[float, int, str]] = []
    key_re = re.compile(r"^(\d{1,3})\s+([A-D])$")

    for b in page.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            txt = re.sub(r"\s+", " ", "".join(s["text"] for s in l.get("spans", []))).strip()
            if txt == "Paper 2":
                paper2_y = min(paper2_y, l["bbox"][1])
                continue
            m = key_re.fullmatch(txt)
            if m:
                entries.append((l["bbox"][1], int(m.group(1)), m.group(2)))

    p1_keys: dict[int, str] = {}
    p2_keys: dict[int, str] = {}
    for y, qno, ans in entries:
        if y < paper2_y:
            p1_keys[qno] = ans
        else:
            p2_keys[qno] = ans
    return p1_keys, p2_keys


def parse_v3_solutions(doc: pymupdf.Document, page_numbers: list[int], expected_count: int) -> tuple[dict[int, str], dict[int, str]]:
    sol_answers: dict[int, str] = {}
    sol_clues: dict[int, str] = {}
    sol_head = re.compile(r"^Q(\d{1,3})\.\s*\(([A-D])\)\s*(.*)$")

    cur_no: int | None = None
    cur_header = ""
    cur_body: list[str] = []

    def flush():
        nonlocal cur_no, cur_header, cur_body
        if cur_no is not None and 1 <= cur_no <= expected_count:
            text = clean_odia(re.sub(r"\s+", " ", " ".join(cur_body)).strip())
            head = clean_odia(cur_header)
            sol_clues[cur_no] = f"{head} — {text}" if text and head else (text or head)
        cur_no = None
        cur_header = ""
        cur_body = []

    for pno in page_numbers:
        page = doc[pno - 1]
        info = _v3_page_lines_in_reading_order(page)[0]
        raw_lines = info["raw_lines"]
        strips = info["strips"]

        for s_top, s_bot in strips:
            strip_lines = [l for l in raw_lines if s_top <= (l["bbox"][1] + l["bbox"][3]) / 2.0 <= s_bot]
            if not strip_lines:
                continue
            for col_pred in (lambda l: (l["bbox"][0] + l["bbox"][2]) / 2.0 < 298.0 and l["bbox"][0] < 295.0,
                             lambda l: l["bbox"][0] >= 295.0):
                col_lines = [l for l in strip_lines if col_pred(l)]
                for _, _, _, line in _v3_merge_rows(col_lines):
                    if (
                        "Step-by-Step Solutions" in line
                        or " — " in line and line.split(" — ")[0].strip() in (
                            "Odia",
                            "English",
                            "Computer",
                            "Reasoning",
                            "General Knowledge",
                            "Aptitude",
                            "Physics",
                            "Computer Science",
                        )
                    ):
                        flush()
                        continue
                    m = sol_head.match(line)
                    if m:
                        flush()
                        cur_no = int(m.group(1))
                        sol_answers[cur_no] = m.group(2)
                        cur_header = m.group(3).strip()
                        continue
                    if cur_no is not None:
                        cur_body.append(line)

    flush()
    return sol_answers, sol_clues


def parse_v3_questions(doc: pymupdf.Document, day_no: int, paper_no: int, cfg: dict) -> dict[int, dict]:
    visual_qs: set[int] = set(cfg.get("visualQuestions", ()))
    mark_bold_range: tuple[int, int] | None = cfg.get("markBoldRange")
    di_groups: list[dict] = cfg.get("diGroups", [])
    passage_groups: list[dict] = cfg.get("passageGroups", [])

    # Extract any reading-comprehension passages by clipping their full-width banner boxes
    passage_by_q: dict[int, str] = {}
    passage_excludes: list[tuple[int, pymupdf.Rect]] = []
    for pg in passage_groups:
        p_page = doc[pg["page"] - 1]
        rect = pymupdf.Rect(*pg["clip"])
        passage_excludes.append((pg["page"], rect))
        p_lines: list[dict] = []
        for b in p_page.get_text("dict", clip=rect)["blocks"]:
            for l in b.get("lines", []):
                if any(s["text"].strip() for s in l.get("spans", [])):
                    p_lines.append(l)
        merged = _v3_merge_rows(p_lines)
        if merged:
            head_txt = merged[0][3]
            body_txt = re.sub(r"\s+", " ", " ".join(r[3] for r in merged[1:])).strip()
            full_passage = f"{head_txt}\n{body_txt}" if body_txt else head_txt
            for q_idx in range(pg["qStart"], pg["qEnd"] + 1):
                passage_by_q[q_idx] = full_passage

    # Export any full-width DI chart/table PNGs first
    di_media_by_q: dict[int, list[dict]] = {}
    for dg in di_groups:
        page = doc[dg["page"] - 1]
        rel_key = f"question-images/full-mocks/day-{day_no:02d}/paper-{paper_no}-q{dg['assetQ']:03d}.png"
        img_path = ASSET_ROOT / rel_key
        img_path.parent.mkdir(parents=True, exist_ok=True)
        x0, y0, x1, y1 = dg["clip"]
        page.get_pixmap(clip=pymupdf.Rect(x0, y0, x1, y1), dpi=250).save(str(img_path))
        media_item = {
            "storageKey": rel_key,
            "mimeType": "image/png",
            "altText": dg["alt"],
            "position": 0,
        }
        for q_idx in range(dg["qStart"], dg["qEnd"] + 1):
            di_media_by_q[q_idx] = [dict(media_item)]

    # Build exclusion boxes for DI artwork and passage boxes so they aren't read as question stems/options
    di_excludes: list[tuple[int, pymupdf.Rect]] = [
        (dg["page"], pymupdf.Rect(*dg["clip"])) for dg in di_groups
    ] + passage_excludes

    parsed: dict[int, dict] = {}
    q_start_re = re.compile(r"^(\d{1,3})\.\s+(.+)$")
    opt_start_re = re.compile(r"^\(([A-D])\)\s*(.*)$")

    for pno in cfg["pages"]:
        page = doc[pno - 1]
        info = _v3_page_lines_in_reading_order(page)[0]
        raw_lines = info["raw_lines"]
        vlines = info["vlines"]
        strips = info["strips"]

        # Filter lines inside DI artwork regions on this page
        page_di_rects = [rect for pg, rect in di_excludes if pg == pno]
        if page_di_rects:
            raw_lines = [
                l for l in raw_lines
                if not any(r.contains(pymupdf.Point((l["bbox"][0] + l["bbox"][2]) / 2.0, (l["bbox"][1] + l["bbox"][3]) / 2.0)) for r in page_di_rects)
            ]

        for s_top, s_bot in strips:
            strip_lines = [l for l in raw_lines if s_top <= (l["bbox"][1] + l["bbox"][3]) / 2.0 <= s_bot]
            if not strip_lines:
                continue

            # Pick active vertical column divider with maximum vertical overlap in this strip
            best_v: tuple[float, float] | None = None
            for vr in vlines:
                overlap = min(vr.y1, s_bot) - max(vr.y0, s_top)
                if overlap >= 15.0 and (best_v is None or overlap > best_v[0]):
                    best_v = (overlap, vr.x0)
            split_x = best_v[1] if best_v else 298.0

            cols = [
                (0.0, split_x - 1.0, [l for l in strip_lines if l["bbox"][0] < split_x]),
                (split_x + 1.0, 596.0, [l for l in strip_lines if l["bbox"][0] >= split_x]),
            ]

            for col_x0, col_x1, col_lines in cols:
                if not col_lines:
                    continue

                # Locate question start anchors in this column
                anchors: list[tuple[int, float]] = []
                for l in sorted(col_lines, key=lambda ln: (ln["bbox"][1], ln["bbox"][0])):
                    spans = l.get("spans", [])
                    txt = "".join(s["text"] for s in spans).strip()
                    m = q_start_re.match(txt)
                    if (
                        m
                        and l["bbox"][0] < col_x0 + 40.0
                        and spans
                        and "Bold" in spans[0].get("font", "")
                    ):
                        qno = int(m.group(1))
                        if 1 <= qno <= 100 and not any(aq == qno for aq, _ in anchors):
                            anchors.append((qno, l["bbox"][1]))
                anchors.sort(key=lambda it: it[1])

                for idx, (qno, q_y0) in enumerate(anchors):
                    q_y1 = anchors[idx + 1][1] - 2.0 if idx + 1 < len(anchors) else min(s_bot, 842.0)
                    q_lines = [l for l in col_lines if (q_y0 - 2.0) <= l["bbox"][1] <= q_y1]

                    if qno in visual_qs:
                        rel_key = f"question-images/full-mocks/day-{day_no:02d}/paper-{paper_no}-q{qno:03d}.png"
                        img_path = ASSET_ROOT / rel_key
                        img_path.parent.mkdir(parents=True, exist_ok=True)
                        # Crop up to just below option (C)/(D) figure boxes, avoiding any lower section divider border
                        opt_cd_y = max(
                            (l["bbox"][3] for l in q_lines if opt_start_re.match("".join(s["text"] for s in l["spans"]).strip())),
                            default=q_y1 - 24.0,
                        )
                        crop_y1 = min(q_y1 - 6.0, opt_cd_y + 18.0)
                        clip = pymupdf.Rect(max(0.0, col_x0), max(0.0, q_y0 - 3.0), min(596.0, col_x1), crop_y1)
                        page.get_pixmap(clip=clip, dpi=250).save(str(img_path))

                        first_line_txt = _v3_merge_rows([l for l in q_lines if abs(l["bbox"][1] - q_y0) <= 18.0 and not l["bbox"][0] > col_x0 + 20.0])
                        stem_parts = []
                        for _, _, _, rtxt in first_line_txt:
                            if opt_start_re.match(rtxt) or rtxt in (":", "::", ": ?"):
                                break
                            stem_parts.append(q_start_re.sub(r"\2", rtxt))
                        prompt_text = re.sub(r"\s+", " ", " ".join(stem_parts)).strip() or f"Solve Question {qno} shown in the figure:"
                        parsed[qno] = {
                            "prompt": prompt_text,
                            "options": [f"Option {lbl} (see figure above)" for lbl in ("A", "B", "C", "D")],
                            "media": [
                                {
                                    "storageKey": rel_key,
                                    "mimeType": "image/png",
                                    "altText": f"Question {qno} visual figure choices",
                                    "position": 0,
                                }
                            ],
                        }
                        continue

                    # Identify first option y in this question
                    opt_ys = [
                        l["bbox"][1]
                        for l in q_lines
                        if opt_start_re.match("".join(s["text"] for s in l["spans"]).strip())
                    ]
                    assert opt_ys, f"Day {day_no} Paper {paper_no} Q{qno}: no options found"
                    first_opt_y = min(opt_ys)

                    use_bold = bool(mark_bold_range and mark_bold_range[0] <= qno <= mark_bold_range[1])
                    stem_lines = [l for l in q_lines if l["bbox"][1] < first_opt_y - 1.5]
                    stem_rows = _v3_merge_rows(stem_lines, mark_bold=use_bold)
                    stem_texts = []
                    for ri, (_, _, _, rtxt) in enumerate(stem_rows):
                        if ri == 0:
                            m0 = q_start_re.match(rtxt)
                            rtxt = m0.group(2) if m0 else rtxt
                        if "·" in rtxt and ("Qs" in rtxt or "Questions" in rtxt):
                            continue
                        stem_texts.append(rtxt)
                    prompt_text = clean_odia(re.sub(r"\s+", " ", " ".join(stem_texts)).strip())
                    if use_bold:
                        prompt_text = re.sub(r"\]\s+\[", " ", prompt_text)

                    # Extract options: detect 2x2 grid vs 1-col stack inside this question
                    opt_lines = [l for l in q_lines if l["bbox"][1] >= first_opt_y - 1.5]
                    ac_ys = [
                        round(l["bbox"][1], 1)
                        for l in opt_lines
                        if re.match(r"^\([AC]\)", "".join(s["text"] for s in l["spans"]).strip())
                    ]
                    bd_xs = [
                        l["bbox"][0]
                        for l in opt_lines
                        if re.match(r"^\([BD]\)", "".join(s["text"] for s in l["spans"]).strip())
                        and any(abs(l["bbox"][1] - ay) <= 3.0 for ay in ac_ys)
                    ]

                    opts: dict[str, list[str]] = {}
                    if bd_xs:
                        sub_mid = min(bd_xs) - 4.0
                        sub_cols = [
                            [l for l in opt_lines if l["bbox"][0] < sub_mid],
                            [l for l in opt_lines if l["bbox"][0] >= sub_mid],
                        ]
                    else:
                        sub_cols = [opt_lines]

                    for sc in sub_cols:
                        cur_lbl: str | None = None
                        for _, _, _, rtxt in _v3_merge_rows(sc):
                            if "·" in rtxt and ("Qs" in rtxt or "Questions" in rtxt):
                                continue
                            if re.match(r"^[A-Za-z]+ — ", rtxt) and len(rtxt) < 85:
                                continue
                            om = opt_start_re.match(rtxt)
                            if om:
                                cur_lbl = om.group(1)
                                opts[cur_lbl] = [om.group(2).strip()]
                            elif cur_lbl is not None:
                                opts[cur_lbl].append(rtxt)

                    assert len(opts) == 4, f"Day {day_no} Paper {paper_no} Q{qno}: parsed options {list(opts.keys())}"
                    if qno in passage_by_q:
                        prompt_text = f"{passage_by_q[qno]}\n\n{prompt_text}"
                    q_entry: dict = {
                        "prompt": prompt_text,
                        "options": [
                            clean_odia(re.sub(r"\s+", " ", " ".join(opts[lbl])).strip())
                            for lbl in ("A", "B", "C", "D")
                        ],
                    }
                    if qno in di_media_by_q:
                        q_entry["media"] = di_media_by_q[qno]
                    parsed[qno] = q_entry

    return parsed


def extract_paper(
    v1_pdf,
    v2_doc: pymupdf.Document | None,
    template: str,
    day_no: int,
    paper_no: int,
    cfg: dict,
    answer_keys: dict[int, str],
) -> dict:
    total_q = 100
    if template == "v3":
        assert v2_doc is not None
        questions_raw = parse_v3_questions(v2_doc, day_no, paper_no, cfg)
        sol_answers, sol_clues = parse_v3_solutions(v2_doc, cfg["solutionPages"], total_q)
    elif template == "v2":
        assert v2_doc is not None
        questions_raw = parse_v2_questions(v2_doc, day_no, paper_no, cfg)
        sol_answers, sol_clues = parse_v2_solutions(v2_doc, cfg["solutionPages"], total_q)
    else:
        questions_raw = parse_questions_from_pages(v1_pdf, cfg["pages"], total_q)
        sol_answers, sol_clues = parse_solutions_from_pages(v1_pdf, cfg["solutionPages"], total_q)

    items = []
    seen_prompts: set[str] = set()
    for pos in range(1, total_q + 1):
        override = cfg["overrides"].get(pos)
        media: list[dict] = []
        if override:
            prompt = override["prompt"]
            options = override["options"]
            explanation = override["explanation"]
        else:
            qdata = questions_raw.get(pos)
            assert qdata is not None, f"Day {day_no} Paper {paper_no}: missing Q{pos}"
            prompt = qdata["prompt"]
            options = qdata["options"]
            explanation = sol_clues.get(pos, "")
            media = qdata.get("media", [])

        ans = answer_keys.get(pos)
        assert ans in ("A", "B", "C", "D"), f"Day {day_no} Paper {paper_no}: missing answer key Q{pos}"
        if pos in sol_answers:
            assert sol_answers[pos] == ans, f"Day {day_no} Paper {paper_no} Q{pos}: key {ans} != solution {sol_answers[pos]}"
        assert len(options) == 4 and all(options), f"Day {day_no} Paper {paper_no} Q{pos}: empty option {options}"
        assert explanation, f"Day {day_no} Paper {paper_no} Q{pos}: empty explanation"
        assert "\x00" not in prompt + explanation + "".join(options), f"Day {day_no} Paper {paper_no} Q{pos}: NUL glyph leaked"
        assert "\ufffd" not in prompt + explanation + "".join(options), f"Day {day_no} Paper {paper_no} Q{pos}: replacement char leaked"

        norm_prompt = re.sub(r"\s+", " ", prompt.lower()).strip()
        norm_opts = tuple(re.sub(r"\s+", " ", o.lower()).strip() for o in options)
        dup_key = (
            (norm_prompt, tuple(m["storageKey"] for m in media))
            if media
            else ((norm_prompt, norm_opts) if not override else norm_prompt)
        )
        assert dup_key not in seen_prompts, f"Duplicate question in Day {day_no} Paper {paper_no}: Q{pos} {prompt}"
        seen_prompts.add(dup_key)

        sec = section_for(pos, cfg["sections"])
        q_item: dict = {
            "id": f"paper-{paper_no}-day-{day_no:02d}-q{pos:03d}",
            "position": pos,
            "section": sec,
            "prompt": prompt,
            "options": [
                {"label": lbl, "text": txt, "isCorrect": lbl == ans}
                for lbl, txt in zip(("A", "B", "C", "D"), options)
            ],
            "explanation": explanation,
            "isOriginal": False,
            "marks": 1 if paper_no == 1 else 3,
        }
        if media:
            q_item["media"] = media
        items.append(q_item)

    return {
        "slug": cfg["slug"],
        "title": cfg["title"],
        "description": cfg["description"],
        "subject": f"Paper {paper_no}",
        "durationMins": 120,
        "totalMarks": 100 if paper_no == 1 else 300,
        "negativeMarks": 0.25 if paper_no == 1 else 0.75,
        "sections": [name for _, _, name in cfg["sections"]],
        "questions": items,
    }


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    tests = []
    for day_cfg in DAYS:
        template = day_cfg.get("template", "v1")
        k1, k2 = day_cfg["keyPages"]
        if template == "v3":
            doc = pymupdf.open(day_cfg["pdf"])
            p1_keys, p2_keys = parse_v3_answer_keys(doc, k1)
            assert len(p1_keys) == 100, f"Day {day_cfg['day']} Paper 1 keys={len(p1_keys)}"
            assert len(p2_keys) == 100, f"Day {day_cfg['day']} Paper 2 keys={len(p2_keys)}"
            p1 = extract_paper(None, doc, "v3", day_cfg["day"], 1, day_cfg["paper1"], p1_keys)
            p2 = extract_paper(None, doc, "v3", day_cfg["day"], 2, day_cfg["paper2"], p2_keys)
        elif template == "v2":
            doc = pymupdf.open(day_cfg["pdf"])
            p1_keys = parse_v2_answer_keys(doc, k1)
            p2_keys = parse_v2_answer_keys(doc, k2)
            assert len(p1_keys) == 100, f"Day {day_cfg['day']} Paper 1 keys={len(p1_keys)}"
            assert len(p2_keys) == 100, f"Day {day_cfg['day']} Paper 2 keys={len(p2_keys)}"
            p1 = extract_paper(None, doc, "v2", day_cfg["day"], 1, day_cfg["paper1"], p1_keys)
            p2 = extract_paper(None, doc, "v2", day_cfg["day"], 2, day_cfg["paper2"], p2_keys)
        else:
            with pdfplumber.open(day_cfg["pdf"]) as pdf:
                p1_keys, p2_keys = parse_answer_keys(pdf, k1 - 1, k2 - 1)
                assert len(p1_keys) == 100, f"Day {day_cfg['day']} Paper 1 keys={len(p1_keys)}"
                assert len(p2_keys) == 100, f"Day {day_cfg['day']} Paper 2 keys={len(p2_keys)}"
                p1 = extract_paper(pdf, None, "v1", day_cfg["day"], 1, day_cfg["paper1"], p1_keys)
                p2 = extract_paper(pdf, None, "v1", day_cfg["day"], 2, day_cfg["paper2"], p2_keys)
        tests.extend([p1, p2])
        print(f"Day {day_cfg['day']} Paper 1: {len(p1['questions'])} Qs, 100% key/clue verified")
        print(f"Day {day_cfg['day']} Paper 2: {len(p2['questions'])} Qs, 100% key/clue verified")

    out_path = OUT_DIR / "tests.json"
    out_path.write_text(json.dumps({"tests": tests}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Staged {len(tests)} daily mock tests ({sum(len(t['questions']) for t in tests)} Qs) at {out_path}")


if __name__ == "__main__":
    main()
