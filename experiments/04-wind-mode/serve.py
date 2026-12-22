"""The Wind mode listening page: http://localhost:8010 (python serve.py; nothing to install).

Its own page, not a round on /eval/: answers there train the jump ratings. Answers here go to
eval/results/wind_mode.jsonl, one line each (with ?rater=NAME, that name is on the line).
"""

import json
import re
import time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
ANSWERS = HERE.parents[1] / "eval/results/wind_mode.jsonl"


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
            done = {r["pair"] for r in map(json.loads, lines) if r["rater"] == rater}
            pairs = json.loads((HERE / "out/pairs.json").read_text("utf-8"))
            todo = [i for i in range(len(pairs)) if i not in done]
            return self.reply({"total": len(pairs), "todo": todo})
        elif not re.fullmatch(r"/out/(\d+-[ab]|wind)\.wav", path):  # pairs.json gives it away
            return self.reply({"error": "not here"}, 404)
        return super().do_GET()

    def do_POST(self) -> None:
        r = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        pairs = json.loads((HERE / "out/pairs.json").read_text("utf-8"))
        if self.path != "/answer" or r["choice"] not in ("a", "b", "same"):
            return self.reply({"error": "bad answer"}, 400)
        p = pairs[r["pair"]]
        chose = (
            "same" if r["choice"] == "same" else ("wind" if r["choice"] == p["wind_is"] else "now")
        )
        rec = {"pair": r["pair"], "rater": str(r["rater"])[:40], "chose": chose}
        rec |= {"wind_db": float(r["wind_db"]), "extra_lu": p["extra_lu"]}
        rec["at"] = time.strftime("%Y-%m-%dT%H:%M:%S")
        with ANSWERS.open("a", encoding="utf-8") as f:
            f.write(json.dumps(rec) + "\n")
        self.reply({"wind_is": p["wind_is"], "extra_lu": p["extra_lu"]})

    def log_message(self, *args: object) -> None:
        pass


if __name__ == "__main__":
    handler = partial(Page, directory=str(HERE))
    ThreadingHTTPServer(("127.0.0.1", 8010), handler).serve_forever()
