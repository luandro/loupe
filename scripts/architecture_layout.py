"""Deterministic column/row layout for architecture/model.json.

Shared by the SVG map renderer and the Loupe compiler so both stay identical.
"""
TOP = 160
BOX_H = 92
PITCH = 150


def wrap(text, maxchars=34, maxlines=2):
    words, lines, cur = text.split(), [], ""
    for w in words:
        if len(cur) + len(w) + 1 <= maxchars:
            cur = (cur + " " + w).strip()
        else:
            lines.append(cur)
            cur = w
            if len(lines) == maxlines:
                break
    if cur and len(lines) < maxlines:
        lines.append(cur)
    if len(lines) == maxlines and " ".join(lines) != text:
        lines[-1] = lines[-1][: maxchars - 1].rstrip() + "…"
    return lines


def label_lines(n, w):
    tx = 50 if n.get("number") else 14
    maxchars = max(8, int((w - tx - 14) / (16 * 0.55)))
    return wrap(n["label"], maxchars=maxchars, maxlines=2)


def node_height(n, w):
    extra = (len(label_lines(n, w)) - 1) * 20
    if n.get("number"):
        return BOX_H + extra
    if n.get("items"):
        return 40 + len(n["items"]) * 19 + extra
    return 64 + extra


def layout(m):
    """Return {id: (x, y, w, h)} and canvas width/height."""
    cols = m["columns"]
    boxes = {}
    groups = {}
    for n in m["nodes"]:
        groups.setdefault((n["col"], round(n["row"], 2)), []).append(n)
    for (col, row), nodes in groups.items():
        cx = cols[col]["x"]
        cw = cols[col]["w"]
        rc = TOP + row * PITCH + BOX_H / 2
        total = sum(node_height(n, cw) for n in nodes) + (len(nodes) - 1) * 10
        y = rc - total / 2
        for n in nodes:
            h = node_height(n, cw)
            boxes[n["id"]] = (cx, y, cw, h)
            y += h + 10
    max_row = max(n["row"] for n in m["nodes"])
    width = max(c["x"] + c["w"] for c in cols.values()) + 40
    height = TOP + max_row * PITCH + BOX_H + 220
    return boxes, width, height
