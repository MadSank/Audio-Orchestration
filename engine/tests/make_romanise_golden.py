"""Writes tests/golden/romanise_web.json: the rule-based romanisation (lyrics_extras) for the
browser's port (desktop/src/web/romanise.ts) to match. Common words only, no lyrics."""

import json
from pathlib import Path

from saics.lyrics_extras import _indic_to_latin, script_of

HI = [
    "दिल से कहो",
    "दिल से",
    "मेरी जान",
    "मैंने कहा",
    "घर में",
    "रखना है",
    "काजल",
    "नहीं",
    "तू",
    "जाऊँ",
    "ज़िंदगी",
    "दुःख।",
    "पानी hello",
]
TE = ["గాలి", "నీవు", "ప్రేమ", "వాలుగా", "చందమామ", "అమ్మ", "వాలుగా, అమ్మా!"]
out = {
    "hi": [[t, _indic_to_latin(t, "hi")] for t in HI],
    "te": [[t, _indic_to_latin(t, "te")] for t in TE],
    "script": [
        [t, script_of(t)]
        for t in ["दिल से कहो", "గాలి", "月を追いかける", "hello there", "123", "love तुम"]
    ],
}
p = Path(__file__).parent / "golden" / "romanise_web.json"
p.write_text(json.dumps(out, ensure_ascii=False, indent=1), "utf-8")
print(p, len(HI) + len(TE))
