import numpy as np

from detour import SR, background, level, plan, render, same_chords

BARS = [2.0 * i for i in range(100)]  # 120 BPM in four


def test_visit_lasts_about_five_seconds_in_whole_bars():
    p = plan(BARS, 56.0, 104.0, "onward")
    assert p["visit"] == (104.0, 108.0)  # two bars: 4 s is as near to 5 as 6 s, and shorter


def test_the_three_ways_back():
    assert plan(BARS, 56.0, 104.0, "resume")["back"] == 56.0  # picks up where it left
    assert plan(BARS, 56.0, 104.0, "between")["back"] == 58.0  # the owner's 0:55 out, 0:58 back
    assert plan(BARS, 56.0, 104.0, "onward")["back"] == 60.0  # as if it had kept going underneath


def test_never_half_a_bar_whatever_the_meter():
    bars = [1.5 * i for i in range(100)]  # three in a bar
    p = plan(bars, 30.0, 90.0, "between")
    assert all(t in bars for t in (*p["visit"], p["back"]))


def test_no_room_no_detour():
    assert plan(BARS, 56.0, 196.0, "onward") is None


def test_the_clip_is_the_three_pieces_in_time():
    t = np.arange(200 * SR) / SR
    y = np.stack([0.1 * np.sin(2 * np.pi * np.where(t < 100, 220, 440) * t)] * 2)
    p = plan(BARS, 56.0, 104.0, "onward")
    clip, seams = render(y, p, lead=6, tail=6)
    assert clip.shape == (2, 16 * SR)
    assert seams == [6.0, 10.0]

    def pitch(at):
        s = np.abs(np.fft.rfft(clip[0, int(at * SR) : int((at + 1) * SR)]))
        return int(np.argmax(s))

    assert [pitch(2), pitch(7), pitch(12)] == [220, 440, 220]


def test_a_plain_jump_stays_there():
    y = np.zeros((2, 200 * SR), np.float32)
    clip, seams = render(y, plan(BARS, 56.0, 104.0, "plain"), lead=6, tail=6)
    assert seams == [6.0] and clip.shape == (2, 16 * SR)


def test_the_visit_may_differ_by_two_db_at_most():
    assert level(-14.0, -13.0) == 0.0
    assert level(-14.0, -8.0) == -4.0  # much louder there: brought to 2 above
    assert level(-14.0, -20.0) == 4.0


def test_picks_jumps_whose_worst_fault_is_the_background():
    def said(rating, **severity):
        issues = [{"category": c, "severity": s} for c, s in severity.items()]
        return {"rating": rating, "issues": issues}

    assert background(said(2, energy_drop=3, loudness_step=3, beat_clash=2)) == 1
    assert background(said(3, timbre_jump=3)) == 3
    assert background(said(2, timbre_jump=2, vocal_cut=3)) is None  # the cut voice is worse
    assert background(said(2, beat_clash=3)) is None
    assert background(said(4, timbre_jump=2)) is None  # Gemini liked it


def test_finds_the_same_chords_with_a_different_background():
    rng = np.random.default_rng(0)
    beats = 0.5 * np.arange(400)
    chords = np.tile(
        np.eye(12)[[0, 5, 7, 9]].repeat(4, axis=0), (25, 1)
    ).T  # four chords, round and round
    tone = rng.normal(0, 0.01, (13, 400))
    tone[:, 240:256] += 1.0  # bars 60 to 63: another background over the same chords
    a, b, much = same_chords(np.vstack([chords, tone]), beats, list(range(0, 400, 4)))
    j = round(b / 2)
    assert 58 <= j <= 63 and (round(a / 2) - j) % 4 == 0  # there, at the same place in the round
    assert much > 0.5
    chords[:, 240:256] = np.roll(chords[:, 240:256], 1, axis=0)  # now the chords differ there too
    assert same_chords(np.vstack([chords, tone]), beats, list(range(0, 400, 4)))[2] < 0.5
