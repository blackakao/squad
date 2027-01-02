"""Exercise transient and persistent Windows replace failures on disposable files."""
import sys
import tempfile
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import ai_play
from region_store import RegionStore


def locked():
    error = PermissionError("busy")
    error.winerror = 5
    return error


with tempfile.TemporaryDirectory() as directory:
    root = Path(directory)
    files = RegionStore(root)
    files.save("player", {"gold": 1})
    replace = Path.replace

    def retry(source, target):
        if attempt.call_count == 1:
            raise locked()
        return replace(source, target)

    with patch.object(Path, "replace", autospec=True, side_effect=retry) as attempt:
        files.save("player", {"gold": 2})
        assert attempt.call_count == 2
    with patch.object(Path, "replace", side_effect=locked()) as attempt:
        try:
            files.save("player", {"gold": 3})
        except PermissionError:
            assert attempt.call_count == 6
        else:
            raise AssertionError("persistent failure hidden")
    assert files.read("player", None) == {"gold": 2}
    assert not list(root.glob("*.tmp"))

state = dict(gold=0, hub="home", version=1, bag={}, members={}, travel=None,
             jobs=[dict(id="job", claimed=False, end=1000)])
user = dict(id="test", guild="test", state=state)
store = Mock()
store.play.side_effect = [dict(state=state), locked()]
store.load.return_value = user
with patch.object(ai_play, "clock", SimpleNamespace(ms=0), create=True):
    report = ai_play.simulate(store, user, "경제형", 48, lambda: False)
assert len(report["errors"]) == 1 and "claim job" in report["errors"][0]
assert report["elapsedMs"] == 1000 and not report["idleMs"]
assert store.play.call_count == 2
print("AI recovery checks passed")
