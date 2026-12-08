"""Compiler tests for Loupe. Run: python3 -m unittest discover -s loupe/tests"""
import json
import math
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve()
# tests live under loupe/tests in the Software Factory repo and tests/ in the standalone repo
ROOT = HERE.parents[2] if (HERE.parents[2] / "loupe").is_dir() else HERE.parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import build_loupe as bl  # noqa: E402


def payload(text):
    return json.loads(text[text.index("(") + 1:text.rindex(")")])


class BuildTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.files = bl.build()
        cls.graph = payload(cls.files["graph.js"])
        cls.content_pt = payload(cls.files["content.pt-BR.js"])

    def test_deterministic(self):
        self.assertEqual(bl.build(), self.files)

    def test_committed_bundles_are_current(self):
        for name, text in self.files.items():
            self.assertEqual((bl.OUT_DIR / name).read_text(), text, name)

    def test_cloud_regions_do_not_overlap(self):
        chs = self.graph["chapters"]
        for i, a in enumerate(chs):
            for b in chs[i + 1:]:
                d = math.hypot(a["x"] - b["x"], a["y"] - b["y"])
                self.assertGreaterEqual(d, a["r"] + b["r"] - 0.01, (a["id"], b["id"]))

    def test_every_flow_edge_and_node_exists(self):
        cfg = json.loads((ROOT / "specs" / "00.config.json").read_text())
        self.assertEqual(bl.lint_flows(cfg, self.graph), [])
        for anim in cfg["animations"]:
            view = self.graph["views"][anim["view"]]
            nodes = {n["id"] for n in view["nodes"]}
            edges = {(e["from"], e["to"]) for e in view["edges"]}
            for step in anim["steps"]:
                if "at" in step:
                    self.assertIn(step["at"], nodes)
                if "edge" in step:
                    self.assertIn(tuple(step["edge"]), edges)

    def test_flow_lint_rejects_an_invented_edge(self):
        cfg = {"animations": [{"id": "bad", "view": "01",
                               "steps": [{"edge": ["TX", "NOPE"], "travel": 0.5}]}]}
        errors = bl.lint_flows(cfg, self.graph)
        self.assertTrue(any("no edge" in e for e in errors), errors)

    def test_portal_targets_exist(self):
        views = self.graph["views"]
        for ch, view in views.items():
            for portal in view["portals"]:
                self.assertIn(portal["to"], views, (ch, portal))
                self.assertIn(portal["from"], views, (ch, portal))

    def test_leaves_navigate_somewhere(self):
        views = self.graph["views"]
        for ch, view in views.items():
            for leaf in view["leaves"]:
                if leaf["kind"] == "section":
                    self.assertTrue(leaf["target"].startswith(f"chapter:{ch}#"), leaf)
                else:
                    self.assertRegex(leaf["target"], r"^(chapter:\d\d|node:|ext:)")

    def test_translation_status_is_tracked(self):
        sections = {s["id"]: s for s in self.content_pt["chapters"]["00"]["sections"]}
        self.assertIn(sections["simplicity"]["status"], ("ok", "stale"))
        self.assertTrue(all(s["status"] in ("ok", "missing", "stale") for s in sections.values()))

    def test_stale_translation_hash(self):
        with tempfile.TemporaryDirectory() as td:
            old_root = bl.ROOT
            bl.ROOT = Path(td)
            try:
                side = bl.ROOT / "specs" / "i18n" / "pt-BR"
                side.mkdir(parents=True)
                (side / "00-architecture.html").write_text(
                    '<section id="a" data-source-hash="outdated">Olá</section>')
                english = {"html": '<section id="a">Hello</section>',
                           "sections": [{"id": "a", "title": "A", "hash": "current"}]}
                _, status = bl.merge_translation({"id": "00", "slug": "architecture"}, "pt-BR", english)
                self.assertEqual(status[0]["status"], "stale")
            finally:
                bl.ROOT = old_root


if __name__ == "__main__":
    unittest.main()
