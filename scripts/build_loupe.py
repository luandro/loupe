#!/usr/bin/env python3
"""Compile the Software Factory spec set into the Loupe runtime bundles.

Reads   specs/00.config.json, the chapter HTML, the Mermaid diagrams, the
        architecture model, the Loupe i18n files and any pt-BR sidecars.
Writes  loupe/build/*.js (committed, never hand-edited) and REPORT.md.

Usage:
    python3 scripts/build_loupe.py            # write the bundles
    python3 scripts/build_loupe.py --check    # fail if committed bundles are stale
    python3 scripts/build_loupe.py --report   # print the translation/flow report
"""
import hashlib
import json
import math
import random
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG_PATH = ROOT / "specs" / "00.config.json"
# The runtime lives under loupe/ in the Software Factory repo, and at the repo
# root in the standalone Loupe repo.
RUNTIME = ROOT / "loupe" if (ROOT / "loupe").is_dir() else ROOT
OUT_DIR = RUNTIME / "build"
SMOKE_PATH = RUNTIME / "tests" / "smoke.html"
REL = "../" if RUNTIME != ROOT else ""
CHAPTER_FILE = re.compile(r"^(\d\d)-([a-z0-9-]+)\.html$")
MAIN_RE = re.compile(r"<main id=\"main\">(.*?)</main>", re.S)
TOC_RE = re.compile(r"<nav class=\"toc\".*?</nav>", re.S)
PAGENAV_RE = re.compile(r"<nav class=\"page-nav\".*?</nav>", re.S)
SECTION_RE = re.compile(r"<section id=\"([^\"]+)\"[^>]*>\s*<h2>(.*?)</h2>", re.S)
H1_RE = re.compile(r"<h1>(.*?)</h1>", re.S)
LEDE_RE = re.compile(r"<p class=\"lede\">(.*?)</p>", re.S)
LINK_RE = re.compile(r"href=\"(\d\d-[a-z0-9-]+\.html)(?:#([^\"]+))?\"")
TAG_RE = re.compile(r"<[^>]+>")


def load_config():
    return json.loads(CONFIG_PATH.read_text())


def plain(html):
    return re.sub(r"\s+", " ", TAG_RE.sub("", html)).strip()


def dump(data):
    return json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def bundle(fn, data):
    return f"Loupe.data.{fn}({dump(data)});\n"


def sha(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:16]


# --------------------------------------------------------------------------- chapters

def extract_chapter(chapter):
    path = ROOT / chapter["path"]
    html = path.read_text()
    main = MAIN_RE.search(html)
    body = main.group(1) if main else html
    body = TOC_RE.sub("", body)
    body = PAGENAV_RE.sub("", body)
    open_div = body.find('<div class="page">')
    if open_div >= 0:
        body = body[open_div + len('<div class="page">'):]
        body = body[:body.rfind("</div>")]
    body = body.replace('src="diagrams/', f'src="{REL}specs/diagrams/')
    body = body.replace('href="assets/', f'href="{REL}specs/assets/')
    body = body.replace('href="../', f'href="{REL}')
    h1 = H1_RE.search(body)
    lede = LEDE_RE.search(body)
    sections = [(m.group(1), plain(m.group(2))) for m in SECTION_RE.finditer(body)]
    links = []
    for m in LINK_RE.finditer(body):
        target = m.group(1)[:2]
        if target != chapter["id"]:
            links.append({"target": target, "anchor": m.group(2)})
    seen, portals = set(), []
    for link in links:
        key = (link["target"], link["anchor"])
        if key not in seen:
            seen.add(key)
            portals.append(link)
    return {
        "title": plain(h1.group(1)) if h1 else chapter["id"],
        "lede": plain(lede.group(1)) if lede else "",
        "html": body.strip(),
        "sections": [{"id": sid, "title": title, "hash": sha(html_of(body, sid))}
                     for sid, title in sections],
        "portals": portals,
    }


def html_of(body, sid):
    m = re.search(rf'(<section id="{re.escape(sid)}".*?</section>)', body, re.S)
    return m.group(1) if m else ""


def merge_translation(chapter, locale, english):
    """Merge a pt-BR sidecar (<section data-source-hash>) into the English content."""
    path = ROOT / "specs" / "i18n" / locale / f"{chapter['id']}-{chapter['slug']}.html"
    if not path.exists():
        status = [dict(s, status="missing") for s in english["sections"]]
        return dict(english, sections=status), status
    text = path.read_text()
    translated = {}
    for m in re.finditer(r'<section id="([^"]+)"[^>]*data-source-hash="([^"]*)"[^>]*>(.*?)</section>', text, re.S):
        translated[m.group(1)] = (m.group(2), m.group(0))
    merged = english["html"]
    status = []
    for sec in english["sections"]:
        tr = translated.get(sec["id"])
        if not tr:
            status.append(dict(sec, status="missing"))
            continue
        src_hash, block = tr
        state = "ok" if src_hash == sec["hash"] else "stale"
        status.append(dict(sec, status=state))
        merged = re.sub(rf'<section id="{re.escape(sec["id"])}".*?</section>', lambda _m: block, merged, count=1, flags=re.S)
    return dict(english, html=merged, sections=status), status


# --------------------------------------------------------------------------- diagrams

TOKEN_RE = re.compile(r'([A-Za-z0-9_]+)(?:\["([^"]*)"\]|\{"([^"]*)"\})?')


def parse_node(tok):
    m = TOKEN_RE.match(tok.strip())
    if not m:
        return None
    nid = m.group(1)
    if m.group(2) is not None:
        return nid, m.group(2), "box"
    if m.group(3) is not None:
        return nid, m.group(3), "diamond"
    return nid, nid, "box"


def parse_mmd(text):
    direction = "TB"
    first = next((ln for ln in text.splitlines() if ln.strip()), "")
    if "LR" in first:
        direction = "LR"
    nodes, edges = {}, []
    for raw in text.splitlines():
        line = raw.strip()
        if not line or line.startswith("flowchart") or line.startswith("classDef") or line.startswith("class "):
            continue
        parts = re.split(r"\s*(-->|-\.->)\s*", line)
        prev = None
        i = 0
        while i < len(parts):
            if i % 2 == 0:
                parsed = parse_node(parts[i])
                if parsed:
                    nid, label, shape = parsed
                    nodes[nid] = {"label": label, "shape": shape}
                    prev = nid
            else:
                nxt = parts[i + 1]
                label = None
                lm = re.match(r"\|([^|]*)\|\s*(.*)", nxt)
                if lm:
                    label, nxt = lm.group(1), lm.group(2)
                    parts[i + 1] = nxt
                parsed = parse_node(nxt)
                if parsed and prev:
                    nid, lbl, shape = parsed
                    nodes[nid] = {"label": lbl, "shape": shape}
                    edges.append({"from": prev, "to": nid, "label": label,
                                  "dashed": parts[i] == "-.->"})
                    prev = nid
                i += 1
            i += 1
    return direction, nodes, edges


def layout_mmd(nodes, edges, direction):
    ids = list(nodes)
    rank = {n: 0 for n in ids}
    for _ in range(len(ids)):
        changed = False
        for e in edges:
            if rank[e["to"]] < rank[e["from"]] + 1 and rank[e["from"]] + 1 < len(ids):
                rank[e["to"]] = rank[e["from"]] + 1
                changed = True
        if not changed:
            break
    layers = {}
    for n in ids:
        layers.setdefault(rank[n], []).append(n)
    preds = {n: [] for n in ids}
    for e in edges:
        preds[e["to"]].append(e["from"])
    order = {n: i for layer in layers.values() for i, n in enumerate(layer)}
    for _ in range(4):
        for r in sorted(layers):
            if r == 0:
                continue
            layers[r].sort(key=lambda n: sum(order[p] for p in preds[n]) / len(preds[n]) if preds[n] else order[n])
            order = {n: i for layer in layers.values() for i, n in enumerate(layer)}
    pos = {}
    for r, layer in sorted(layers.items()):
        for i, n in enumerate(layer):
            off = (i - (len(layer) - 1) / 2)
            if direction == "LR":
                pos[n] = (r * 230.0, off * 90.0)
            else:
                pos[n] = (off * 190.0, r * 100.0)
    return pos


# --------------------------------------------------------------------------- views

def model_view(m, chapter, overrides):
    import sys as _sys
    _sys.path.insert(0, str(ROOT / "scripts"))
    import architecture_layout as al
    boxes, width, height = al.layout(m)
    hrefs = {o["id"]: o.get("href") for o in overrides.get("nodes", [])}
    nodes = []
    for n in m["nodes"]:
        x, y, w, h = boxes[n["id"]]
        nodes.append({"id": n["id"], "label": n["label"], "sub": n.get("sub", ""),
                      "zone": n["zone"], "x": x + w / 2, "y": y + h / 2,
                      "href": hrefs.get(n["id"]), "number": n.get("number")})
    edges = [{"from": e["from"], "to": e["to"], "label": e.get("label"),
              "dashed": e.get("dashed", False)} for e in m["edges"]]
    return {"nodes": nodes, "edges": edges, "bbox": [0, 0, width, height]}


def mmd_view(chapter, overrides):
    text = (ROOT / chapter["diagram"]).read_text()
    direction, nodes, edges = parse_mmd(text)
    pos = layout_mmd(nodes, edges, direction)
    hrefs = {o["id"]: o.get("href") for o in overrides.get("nodes", [])}
    out_nodes = []
    for nid, data in nodes.items():
        x, y = pos[nid]
        out_nodes.append({"id": nid, "label": data["label"], "sub": "",
                          "zone": chapter["zone"], "x": x, "y": y,
                          "href": hrefs.get(nid), "shape": data["shape"]})
    xs = [p[0] for p in pos.values()] or [0]
    ys = [p[1] for p in pos.values()] or [0]
    bbox = [min(xs) - 120, min(ys) - 60, max(xs) + 120, max(ys) + 60]
    return {"nodes": out_nodes, "edges": edges, "bbox": bbox}


def normalise(view):
    x0, y0, x1, y1 = view["bbox"]
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    for n in view["nodes"]:
        n["x"] = round(n["x"] - cx, 2)
        n["y"] = round(n["y"] - cy, 2)
    view["bbox"] = [round(x0 - cx, 2), round(y0 - cy, 2), round(x1 - cx, 2), round(y1 - cy, 2)]
    return view


# --------------------------------------------------------------------------- cloud

def layout_cloud(chapters, portals, cfg, radii):
    rnd = random.Random(cfg["seed"])
    zone_order = ["control", "operator", "broker", "untrusted", "external"]
    anchors = {}
    for i, z in enumerate(zone_order):
        ang = -math.pi / 2 + i * 2 * math.pi / len(zone_order)
        anchors[z] = (math.cos(ang) * 1000.0, math.sin(ang) * 1000.0)
    pos = {c["id"]: (anchors[c["zone"]][0] + rnd.uniform(-180, 180),
                    anchors[c["zone"]][1] + rnd.uniform(-180, 180)) for c in chapters}
    ids = [c["id"] for c in chapters]
    ideal = {cid: radii[cid] * 2 + 220 for cid in ids}
    k = 560.0
    for it in range(cfg["iterations"]):
        disp = {cid: [0.0, 0.0] for cid in ids}
        for i, a in enumerate(ids):
            for b in ids[i + 1:]:
                dx, dy = pos[a][0] - pos[b][0], pos[a][1] - pos[b][1]
                d = max(math.hypot(dx, dy), 1.0)
                f = k * k / d
                disp[a][0] += dx / d * f
                disp[a][1] += dy / d * f
                disp[b][0] -= dx / d * f
                disp[b][1] -= dy / d * f
        for a, b in portals:
            dx, dy = pos[b][0] - pos[a][0], pos[b][1] - pos[a][1]
            d = max(math.hypot(dx, dy), 1.0)
            f = (d - ideal[a]) * 0.05
            disp[a][0] += dx / d * f
            disp[a][1] += dy / d * f
            disp[b][0] -= dx / d * f
            disp[b][1] -= dy / d * f
        for c in chapters:
            ax, ay = anchors[c["zone"]]
            disp[c["id"]][0] += (ax - pos[c["id"]][0]) * 0.06
            disp[c["id"]][1] += (ay - pos[c["id"]][1]) * 0.06
        for i, a in enumerate(ids):
            for b in ids[i + 1:]:
                dx, dy = pos[a][0] - pos[b][0], pos[a][1] - pos[b][1]
                d = max(math.hypot(dx, dy), 1.0)
                need = radii[a] + radii[b] + cfg["zoneGap"]
                if d < need:
                    push = (need - d) * 0.55
                    disp[a][0] += dx / d * push
                    disp[a][1] += dy / d * push
                    disp[b][0] -= dx / d * push
                    disp[b][1] -= dy / d * push
        temp = 380.0 * (1 - it / cfg["iterations"]) + 12.0
        for cid in ids:
            dx, dy = disp[cid]
            d = max(math.hypot(dx, dy), 1.0)
            pos[cid] = (pos[cid][0] + dx / d * min(d, temp),
                        pos[cid][1] + dy / d * min(d, temp))
    # settle collisions
    for _ in range(240):
        for i, a in enumerate(ids):
            for b in ids[i + 1:]:
                dx, dy = pos[a][0] - pos[b][0], pos[a][1] - pos[b][1]
                d = max(math.hypot(dx, dy), 1.0)
                need = radii[a] + radii[b] + cfg["chapterGap"]
                if d < need:
                    push = (need - d) / 2
                    pos[a] = (pos[a][0] + dx / d * push, pos[a][1] + dy / d * push)
                    pos[b] = (pos[b][0] - dx / d * push, pos[b][1] - dy / d * push)
    # Compact the cloud while keeping every region pair separated.
    tightest = min(math.hypot(pos[a][0] - pos[b][0], pos[a][1] - pos[b][1]) / (radii[a] + radii[b])
                   for i, a in enumerate(ids) for b in ids[i + 1:])
    if tightest > 1.2:
        s = 1.2 / tightest
        pos = {cid: (pos[cid][0] * s, pos[cid][1] * s) for cid in ids}
    return {cid: (round(pos[cid][0], 1), round(pos[cid][1], 1)) for cid in ids}



def render_smoke():
    """The browser smoke test: index.html with paths rebased and tests/smoke.js inlined."""
    html = (RUNTIME / "index.html").read_text()
    html = html.replace("<head>", '<head>\n  <base href="../">')
    pre = ('<pre id="smoke" style="position:fixed;left:0;bottom:0;z-index:99;background:#fff;'
           'color:#000;font:11px monospace;max-height:40vh;overflow:auto;margin:0;padding:4px"></pre>')
    html = html.replace("<body>", "<body>\n" + pre)
    script = (RUNTIME / "tests" / "smoke.js").read_text()
    return html.replace("</body>", "<script>\n" + script + "\n</script>\n</body>")



def embedded_map():
    """The rendered map SVG with its own CSS/script stripped: Loupe drives it."""
    svg = (ROOT / "specs" / "diagrams" / "00-architecture-map.svg").read_text()
    svg = re.sub(r"<style>.*?</style>", "", svg, flags=re.S)
    svg = re.sub(r"<script>.*?</script>", "", svg, flags=re.S)
    svg = re.sub(r'<g id="speedctl".*?</g>', "", svg, flags=re.S)
    return svg


def lint_flows(cfg, graph):
    """A flow may only walk nodes and edges that the view actually contains."""
    errors = []
    for anim in cfg.get("animations", []):
        view = graph["views"].get(anim["view"])
        if not view:
            errors.append(f"{anim['id']}: unknown view {anim['view']}")
            continue
        edge_set = {(e["from"], e["to"]) for e in view["edges"]}
        node_set = {n["id"] for n in view["nodes"]}
        for step in anim["steps"]:
            if "edge" in step and tuple(step["edge"]) not in edge_set:
                errors.append(f"{anim['id']}: no edge {step['edge']}")
            if "at" in step and step["at"] not in node_set:
                errors.append(f"{anim['id']}: no node {step['at']}")
    return errors


# --------------------------------------------------------------------------- main build

def build():
    cfg = load_config()
    model = json.loads((ROOT / "architecture" / "model.json").read_text())
    chapters = sorted(cfg["chapters"], key=lambda c: c["order"])
    by_id = {c["id"]: c for c in chapters}
    views_cfg = {v["id"]: v for v in cfg["graph"]["views"]}

    content_en = {}
    for ch in chapters:
        content_en[ch["id"]] = extract_chapter(ch)

    locales = cfg["locales"]["available"]
    content = {"en": content_en}
    report_i18n = {}
    for loc in locales:
        if loc == "en":
            continue
        merged, notes = {}, []
        for ch in chapters:
            merged[ch["id"]], status = merge_translation(ch, loc, content_en[ch["id"]])
            if any(s["status"] != "ok" for s in status):
                notes.append(f"{ch['id']}: " + ", ".join(f"{s['id']}={s['status']}" for s in status if s["status"] != "ok"))
        content[loc] = merged
        report_i18n[loc] = notes

    # views
    views = {}
    for ch in chapters:
        override = views_cfg.get(ch["id"], {})
        if override.get("source") == "architecture/model.json":
            view = model_view(model, ch, override)
        elif ch.get("diagram"):
            view = mmd_view(ch, override)
        else:
            view = {"nodes": [], "edges": [], "bbox": [-100, -60, 100, 60]}
        view = normalise(view)
        views[ch["id"]] = view

    scale = cfg["graph"]["innerScale"]
    radii, meta = {}, {}
    for ch in chapters:
        v = views[ch["id"]]
        w = v["bbox"][2] - v["bbox"][0]
        h = v["bbox"][3] - v["bbox"][1]
        n_leaves = len(content_en[ch["id"]]["sections"]) + min(len(content_en[ch["id"]]["portals"]), 8 if ch["id"] != "00" else 99)
        rows = math.ceil(n_leaves / 3)
        inner_half = max(w, h) * scale / 2
        r = max(inner_half, 180) + 30 + rows * 22 + 20
        radii[ch["id"]] = round(r, 1)
        meta[ch["id"]] = {"title": content_en[ch["id"]]["title"],
                         "zone": ch["zone"], "radius": radii[ch["id"]], "innerHalf": round(inner_half, 1)}

    portals = []
    for ch in chapters:
        for p in content_en[ch["id"]]["portals"]:
            key = (ch["id"], p["target"])
            if key not in portals:
                portals.append(key)
    positions = layout_cloud(chapters, portals, cfg["graph"]["layout"], radii)

    graph = {"chapters": [], "zones": {}, "views": {}}
    for ch in chapters:
        x, y = positions[ch["id"]]
        graph["chapters"].append({"id": ch["id"], "slug": ch["slug"], "zone": ch["zone"],
                                  "x": x, "y": y, "r": radii[ch["id"]],
                                  "diagram": ch.get("diagram"),
                                  "title": content_en[ch["id"]]["title"],
                                  "titleKey": f"chapter.{ch['id']}.title"})
    zone_bounds = {}
    for ch in chapters:
        x, y = positions[ch["id"]]
        r = radii[ch["id"]]
        zb = zone_bounds.setdefault(ch["zone"], [x - r, y - r, x + r, y + r])
        zb[0], zb[1] = min(zb[0], x - r), min(zb[1], y - r)
        zb[2], zb[3] = max(zb[2], x + r), max(zb[3], y + r)
    for z, b in zone_bounds.items():
        graph["zones"][z] = [round(v, 1) for v in b]

    for ch in chapters:
        v = views[ch["id"]]
        x, y = positions[ch["id"]]
        nodes = []
        for n in v["nodes"]:
            nodes.append({**n, "x": round(x + n["x"] * scale, 1),
                          "y": round(y + n["y"] * scale, 1),
                          "view": ch["id"]})
        leaves = []
        sections = content_en[ch["id"]]["sections"]
        portals_here = content_en[ch["id"]]["portals"][:8 if ch["id"] != "00" else 99]
        items = ([{"kind": "section", "label": s["title"], "target": f"chapter:{ch['id']}#{s['id']}"}
                  for s in sections]
                 + [{"kind": "portal", "label": by_id[p["target"]]["id"] + " · " +
                     content_en[p["target"]]["title"], "target": f"chapter:{p['target']}"}
                    for p in portals_here])
        cols = 3
        inner_half = max((v["bbox"][2] - v["bbox"][0]) * scale,
                         (v["bbox"][3] - v["bbox"][1]) * scale) / 2
        for i, it in enumerate(items):
            col, row = i % cols, i // cols
            leaves.append({**it, "id": f"{ch['id']}-leaf-{i}",
                           "x": round(x + (col - (cols - 1) / 2) * 118, 1),
                           "y": round(y + inner_half + 30 + row * 22, 1)})
        graph["views"][ch["id"]] = {"nodes": nodes, "edges": v["edges"],
                                   "leaves": leaves,
                                   "portals": [{"from": ch["id"], "to": p["target"]}
                                                for p in content_en[ch["id"]]["portals"]]}

    # flow lint
    flow_errors = lint_flows(cfg, graph)
    if flow_errors:
        print("\n".join("FLOW: " + e for e in flow_errors))
        sys.exit(1)

    # i18n
    i18n = {}
    for loc in locales:
        path = ROOT / cfg["locales"]["files"][loc]
        i18n[loc] = json.loads(path.read_text()) if path.exists() else {}

    # extensions
    extensions = []
    for ref in cfg.get("extensions", []):
        manifest = json.loads((ROOT / ref["path"] / "extension.json").read_text())
        ext = {"ref": ref, "manifest": manifest}
        if ref.get("enabled"):
            engines = manifest.get("engines", {}).get("loupe", "*")
            if re.match(r"^\^?2\.", engines):
                ext["error"] = f"incompatible engine {engines}"
            else:
                contrib = manifest.get("contributes", {})
                for loc, rel in (contrib.get("translations") or {}).items():
                    p = ROOT / ref["path"] / rel
                    if p.exists():
                        i18n.setdefault(loc, {}).update(json.loads(p.read_text()))
                if ref.get("trust") == "script":
                    main = manifest.get("main")
                    if not main or not ref.get("sha256"):
                        ext["error"] = "script extension needs a pinned sha256"
                    else:
                        digest = hashlib.sha256((ROOT / ref["path"] / main).read_bytes()).hexdigest()
                        if digest != ref["sha256"]:
                            ext["error"] = "sha256 mismatch"
        extensions.append(ext)

    spec_css = (ROOT / "specs" / "assets" / "spec.css").read_text()
    api_cfg = {k: cfg[k] for k in ("schemaVersion", "system", "locales", "zones",
                                  "speedControl", "graph", "dashboard") if k in cfg}
    api_cfg["animations"] = cfg.get("animations", [])
    api_cfg["runtimePrefix"] = REL

    files = {
        "config.js": bundle("config", api_cfg),
        "graph.js": bundle("graph", graph),
        "map.js": bundle("map", embedded_map()),
        "content.en.js": bundle("content", {"locale": "en", "chapters": content_en}),
        "i18n.js": bundle("i18n", i18n),
        "extensions.js": bundle("extensions", extensions),
        "loader.js": "Loupe.ext.load(" + dump([{
            "id": e["ref"]["id"],
            "enabled": bool(e["ref"].get("enabled")),
            "error": e.get("error"),
            "main": ((e["ref"]["path"].removeprefix("loupe/") + "/" + e["manifest"]["main"])
                     if e["ref"].get("enabled") and not e.get("error") and e["ref"].get("trust") == "script"
                     and e["manifest"].get("main") else None)
        } for e in extensions]) + ");\n",
        "css.js": bundle("css", spec_css),
    }
    for loc in locales:
        if loc != "en":
            files[f"content.{loc}.js"] = bundle("content", {"locale": loc, "chapters": content[loc]})

    lines = ["# Loupe build report", "", f"Chapters: {len(chapters)} · Views: {len(graph['views'])} · "
             f"Portals: {len(portals)} · Animations: {len(cfg.get('animations', []))}", ""]
    for loc, notes in report_i18n.items():
        lines.append(f"## {loc}")
        lines.append("")
        lines.extend(f"- {n}" for n in notes) if notes else lines.append("- complete")
        lines.append("")
    files["REPORT.md"] = "\n".join(lines) + "\n"
    return files


def main():
    check = "--check" in sys.argv
    report = "--report" in sys.argv
    strict = "--strict-i18n" in sys.argv
    files = build()
    smoke = render_smoke()
    if strict:
        drift = [name for name, text in files.items()
                 if name.startswith("content.") and name != "content.en.js"
                 and ('"status":"missing"' in text or '"status":"stale"' in text)]
        if drift:
            print("STRICT-I18N: missing or stale translations in " + ", ".join(sorted(drift)))
            sys.exit(1)
    stale = []
    if check:
        for name, text in files.items():
            path = OUT_DIR / name
            if not path.exists() or path.read_text() != text:
                stale.append(name)
        if smoke is not None and (not SMOKE_PATH.exists() or SMOKE_PATH.read_text() != smoke):
            stale.append("loupe/tests/smoke.html")
        if stale:
            print("STALE: " + ", ".join(sorted(stale)))
            sys.exit(1)
        print("OK: Loupe bundles are current")
        return
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for name, text in files.items():
        (OUT_DIR / name).write_text(text)
    if smoke is not None:
        SMOKE_PATH.write_text(smoke)
    print(f"wrote {len(files) + (smoke is not None)} bundle(s) to {OUT_DIR.relative_to(ROOT)}")
    if report:
        print((OUT_DIR / "REPORT.md").read_text())


if __name__ == "__main__":
    main()
