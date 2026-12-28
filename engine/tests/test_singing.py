import numpy as np

from saics import singing as S


def test_each_answer_belongs_to_its_own_frames_whatever_the_length():
    # a network that answers with the mean of its ten frames, first band
    def run(x):
        return x[:, 0].reshape(-1, S.HOP).mean(1)

    rng = np.random.default_rng(0)
    for n in (7, 10, 995, 1000, 1010, 2357, 4000):
        x = rng.normal(size=(n, 128)).astype(np.float32)
        m = n // 10 * 10
        want = (
            ((x[:m, 0] - x[:m, 0].mean()) / S.SPREAD).reshape(-1, 10).mean(1) if m else np.zeros(0)
        )
        np.testing.assert_allclose(S.singing(x, run), 1 / (1 + np.exp(-want)), atol=1e-6)


def test_a_beat_gets_the_mean_of_its_stretch():
    p = np.array([0.0, 1.0, 1.0, 0.0, 0.5])
    # the last beat lies past the song's end: its nearest answer
    np.testing.assert_allclose(S.per_beat(p, np.array([0.0, 0.2, 0.6, 5.0])), [0.0, 1.0, 0.25, 0.5])
    assert S.per_beat(np.zeros(0), np.array([1.0, 2.0])).tolist() == [0, 0]
