from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / ".deps"))

import pdfplumber  # noqa: E402

OUT_DIR = ROOT / "private-data" / "imports" / "daily-mocks"

SUPERSCRIPTS = str.maketrans("0123456789+-n()=", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ⁽⁾⁼")
SUBSCRIPTS = str.maketrans("0123456789+-=", "₀₁₂₃₄₅₆₇₈₉₊₋₌")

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


def extract_paper(pdf, day_no: int, paper_no: int, cfg: dict, answer_keys: dict[int, str]) -> dict:
    total_q = 100
    questions_raw = parse_questions_from_pages(pdf, cfg["pages"], total_q)
    sol_answers, sol_clues = parse_solutions_from_pages(pdf, cfg["solutionPages"], total_q)

    items = []
    seen_prompts: set[str] = set()
    for pos in range(1, total_q + 1):
        override = cfg["overrides"].get(pos)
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

        ans = answer_keys.get(pos)
        assert ans in ("A", "B", "C", "D"), f"Day {day_no} Paper {paper_no}: missing answer key Q{pos}"
        if pos in sol_answers:
            assert sol_answers[pos] == ans, f"Day {day_no} Paper {paper_no} Q{pos}: key {ans} != solution {sol_answers[pos]}"
        assert len(options) == 4 and all(options), f"Day {day_no} Paper {paper_no} Q{pos}: empty option {options}"
        assert explanation, f"Day {day_no} Paper {paper_no} Q{pos}: empty explanation"
        assert "\x00" not in prompt + explanation + "".join(options), f"Day {day_no} Paper {paper_no} Q{pos}: NUL glyph leaked"
        assert "\ufffd" not in prompt + explanation + "".join(options), f"Day {day_no} Paper {paper_no} Q{pos}: replacement char leaked"

        norm_prompt = re.sub(r"\s+", " ", prompt.lower()).strip()
        assert norm_prompt not in seen_prompts, f"Duplicate prompt in Day {day_no} Paper {paper_no}: Q{pos} {prompt}"
        seen_prompts.add(norm_prompt)

        sec = section_for(pos, cfg["sections"])
        items.append(
            {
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
        )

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
        pdf = pdfplumber.open(day_cfg["pdf"])
        k1, k2 = day_cfg["keyPages"]
        p1_keys, p2_keys = parse_answer_keys(pdf, k1 - 1, k2 - 1)
        assert len(p1_keys) == 100, f"Day {day_cfg['day']} Paper 1 keys={len(p1_keys)}"
        assert len(p2_keys) == 100, f"Day {day_cfg['day']} Paper 2 keys={len(p2_keys)}"

        p1 = extract_paper(pdf, day_cfg["day"], 1, day_cfg["paper1"], p1_keys)
        p2 = extract_paper(pdf, day_cfg["day"], 2, day_cfg["paper2"], p2_keys)
        tests.extend([p1, p2])
        print(f"Day {day_cfg['day']} Paper 1: {len(p1['questions'])} Qs, 100% key/clue verified")
        print(f"Day {day_cfg['day']} Paper 2: {len(p2['questions'])} Qs, 100% key/clue verified")

    out_path = OUT_DIR / "tests.json"
    out_path.write_text(json.dumps({"tests": tests}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Staged {len(tests)} daily mock tests ({sum(len(t['questions']) for t in tests)} Qs) at {out_path}")


if __name__ == "__main__":
    main()
