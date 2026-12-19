"""Every file the phone reads from `.saics/` root must be in the sync's allow-list."""

from saics.jukebox import INDEX_FILE
from saics.phone_sync import plan_sync


def test_the_jukebox_index_is_pushed(tmp_path):
    (tmp_path / INDEX_FILE).write_text("{}", "utf-8")
    assert plan_sync(tmp_path, {}) == ([INDEX_FILE], [])
