// Plays a song from a movable playhead, so a hand can push it either way and a jump lands on its sample.
class Deck extends AudioWorkletProcessor {
  constructor() {
    super();
    this.songs = []; this.song = 0; this.pos = 0; this.rate = 0; this.speed = 1; this.on = false;
    this.hand = null; this.seam = null; this.old = null; this.n = 0;
    this.port.onmessage = ({ data: m }) => {
      if (m.type === "song") this.songs[m.i] = m.samples;
      else if (m.type === "play") this.on = m.on;
      else if (m.type === "hand") this.hand = m.v;
      else if (m.type === "speed") this.speed = m.v;
      else if (m.type === "seam") this.seam = m.seam;
      else if (m.type === "seek") this.cut(m.song, m.to);
    };
  }
  cut(song, to) {
    this.old = { song: this.song, pos: this.pos, left: 960 };
    this.song = song; this.pos = to; this.seam = null;
  }
  read(song, pos) {
    const s = this.songs[song]; const i = Math.floor(pos);
    if (!s || i < 0 || i + 1 >= s.length) return 0;
    return s[i] + (s[i + 1] - s[i]) * (pos - i);
  }
  process(_, [out]) {
    const o = out[0];
    for (let k = 0; k < o.length; k++) {
      const goal = this.hand ?? (this.on ? this.speed : 0);
      this.rate += (goal - this.rate) * (this.hand === null ? 0.0006 : 0.004);
      if (Math.abs(this.rate) < 1e-4 && goal === 0) { o[k] = 0; continue; }
      const before = this.pos;
      this.pos = Math.max(0, this.pos + this.rate);
      const s = this.seam;
      if (s && this.hand === null && before < s.from && this.pos >= s.from) {
        this.cut(s.song, s.to + this.pos - s.from);
        this.port.postMessage({ type: "jumped", ...s });
      }
      let v = this.read(this.song, this.pos);
      if (this.old) {
        const f = this.old.left / 960;
        v = v * (1 - f) + this.read(this.old.song, this.old.pos) * f;
        this.old.pos += this.rate;
        if (--this.old.left <= 0) this.old = null;
      }
      o[k] = v * Math.min(1, Math.abs(this.rate) * 4);
    }
    if (++this.n % 4 === 0) this.port.postMessage({ type: "at", song: this.song, pos: this.pos, rate: this.rate, t: currentTime });
    return true;
  }
}
registerProcessor("deck", Deck);
