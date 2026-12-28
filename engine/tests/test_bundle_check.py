"""app/tools/bundle-check.py: a store bundle must be signed, and not with the debug key."""

import importlib.util
import zipfile
from pathlib import Path

import pytest

TOOL = Path(__file__).parents[2] / "app/tools/bundle-check.py"


@pytest.fixture(scope="module")
def tool():
    spec = importlib.util.spec_from_file_location("bundle_check", TOOL)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def built(path: Path, cert: bytes | None) -> Path:
    with zipfile.ZipFile(path, "w") as z:
        z.writestr("base/dex/classes.dex", b"dex")
        if cert is not None:
            z.writestr("META-INF/KEY0.SF", b"digests")
            z.writestr("META-INF/KEY0.RSA", cert)
    return path


def test_a_bundle_signed_with_the_debug_key_fails(tool, tmp_path):
    bad = tool.check(built(tmp_path / "a.aab", b"\x30\x82C=US, O=Android, CN=Android Debug"), [])
    assert len(bad) == 1 and "debug key" in bad[0]


def test_an_unsigned_bundle_fails(tool, tmp_path):
    bad = tool.check(built(tmp_path / "a.aab", None), [])
    assert len(bad) == 1 and "not signed" in bad[0]


def test_a_bundle_signed_with_another_key_passes(tool, tmp_path):
    assert tool.check(built(tmp_path / "a.aab", b"\x30\x82CN=Somebody"), []) == []


def test_an_apk_is_not_asked(tool, tmp_path):
    """The phone's own copy may use the debug key; its signature isn't kept in META-INF either."""
    assert tool.check(built(tmp_path / "a.apk", None), []) == []
