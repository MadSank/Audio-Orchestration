"""On the owner's PC the tests on the real library run by themselves: the music folder's place is
already in desktop/.env.local (not in git). Elsewhere they skip, as before."""

import os
import re
from pathlib import Path

LOCAL = Path(__file__).parents[2] / "desktop/.env.local"

if "SAICS_MUSIC" not in os.environ and LOCAL.exists():
    line = re.search(r"^SAICS_MUSIC=(.+)$", LOCAL.read_text("utf-8"), re.M)
    if line:
        os.environ["SAICS_MUSIC"] = line[1].strip().strip("\"'")
