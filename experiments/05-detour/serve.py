"""The detour listening page: http://localhost:8020 (python serve.py; nothing to install).

Its own page and answer file (eval/results/detour.jsonl), so nothing here reaches the jump ratings.
"""

import json
import re
import time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
ANSWERS = HERE.parents[1] / "eval/results/detour.jsonl"


class Page(SimpleHTTPRequestHandler):
    def reply(self, data: object, code: int = 200) -> None:
        body = json.dumps(data).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        path, _, query = self.path.partition("?")
        if path == "/":
            self.path = "/page.html"
        elif path == "/todo":
            rater = query.removeprefix("rater=") or "owner"
            lines = ANSWERS.read_text("utf-8").splitlines() if ANSWERS.exists() else []
            done = {r["song"] for r in map(json.loads, lines) if r["rater"] == rater}
            total = len(json.loads((HERE / "out/songs.json").read_text("utf-8")))
            return self.reply({"total": total, "todo": [i for i in range(total) if i not in done]})
        elif not re.fullmatch(r"/out/\d+-[0-3]\.wav", path):  # songs.json gives it away
            return self.reply({"error": "not here"}, 404)
        return super().do_GET()

    def do_POST(self) -> None:
        songs = json.loads((HERE / "out/songs.json").read_text("utf-8"))
        try:
            r = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            song, keep = songs[int(r["song"])], [bool(k) for k in r["keep"]]
            assert self.path == "/answer" and len(keep) == 4 and int(r["song"]) >= 0
        except (AssertionError, KeyError, IndexError, TypeError, ValueError):
            return self.reply({"error": "bad answer"}, 400)
        rec = {"song": int(r["song"]), "rater": str(r.get("rater", "owner"))[:40]}
        rec |= {"keep": dict(zip(song["order"], keep, strict=True))}
        rec["at"] = time.strftime("%Y-%m-%dT%H:%M:%S")
        with ANSWERS.open("a", encoding="utf-8") as f:
            f.write(json.dumps(rec) + "\n")
        self.reply({"order": song["order"]})

    def log_message(self, *args: object) -> None:
        pass


if __name__ == "__main__":
    handler = partial(Page, directory=str(HERE))
    ThreadingHTTPServer(("127.0.0.1", 8020), handler).serve_forever()
