(function (L) {
  "use strict";
  var data, cfg, svg, world, camera;
  var layers = {};
  var chapterById = {};
  var viewNodes = {};
  var selected = null;
  var focusId = null;
  var SPARK = "M0,-6 L1.7,-1.7 L6,0 L1.7,1.7 L0,6 L-1.7,1.7 L-6,0 L-1.7,-1.7 Z";

  function trunc(s, n) {
    s = String(s || "");
    return s.length > n ? s.slice(0, n - 1) + "…" : s;
  }

  function title(ch) { return L.t(ch.titleKey, null, ch.title); }

  function zoneStyle(zone) {
    return cfg.zones[zone] || { color: "#eee", stroke: "#999" };
  }

  function init(svgEl, cam) {
    svg = svgEl;
    camera = cam;
    data = L.data.graph.payload;
    cfg = L.data.config.payload;
    data.chapters.forEach(function (c) { chapterById[c.id] = c; });

    world = L.ns("g");
    world.id = "world";
    svg.appendChild(world);
    ["zones", "portals", "edges", "nodes", "leaves", "tokens", "labels"].forEach(function (name) {
      var g = L.ns("g");
      g.setAttribute("class", "layer-" + name);
      world.appendChild(g);
      layers[name] = g;
    });
    buildZones();
    buildPortals();
    buildChapters();
    buildLeaves();
    camera.attach(world);
    L.on("camera", onCamera);
    L.on("locale", function () { relabel(); });
  }

  function buildZones() {
    Object.keys(data.zones).forEach(function (z) {
      var b = data.zones[z];
      var st = zoneStyle(z);
      var g = L.ns("g");
      var rect = L.attr(L.ns("rect"), {
        x: b[0], y: b[1], width: b[2] - b[0], height: b[3] - b[1],
        rx: 26, fill: st.color, stroke: st.stroke, "stroke-width": 1.5,
        "stroke-dasharray": "3 6", class: "zone-region"
      });
      var text = L.attr(L.ns("text"), {
        x: b[0] + 16, y: b[1] + 24, class: "zone-label", fill: st.stroke
      });
      text.textContent = L.t(cfg.zones[z].label, null, z);
      g.appendChild(rect); g.appendChild(text);
      g.dataset.zone = z;
      layers.zones.appendChild(g);
    });
  }

  function buildPortals() {
    var seen = {};
    data.chapters.forEach(function (ch) {
      (data.views[ch.id].portals || []).forEach(function (p) {
        var key = [p.from, p.to].sort().join("|");
        if (seen[key]) return;
        seen[key] = true;
        var a = chapterById[p.from], b = chapterById[p.to];
        if (!a || !b) return;
        var dx = b.x - a.x, dy = b.y - a.y;
        var len = Math.hypot(dx, dy) || 1;
        var mx = (a.x + b.x) / 2 - dy / len * 46;
        var my = (a.y + b.y) / 2 + dx / len * 46;
        var path = L.attr(L.ns("path"), {
          d: "M" + a.x + "," + a.y + " Q" + mx + "," + my + " " + b.x + "," + b.y,
          class: "portal-edge", "marker-end": "url(#arrow)"
        });
        path.dataset.from = p.from;
        path.dataset.to = p.to;
        layers.portals.appendChild(path);
      });
    });
    var defs = L.ns("defs");
    var marker = L.attr(L.ns("marker"), {
      id: "arrow", markerWidth: 8, markerHeight: 8, refX: 6, refY: 3, orient: "auto"
    });
    marker.appendChild(L.attr(L.ns("path"), { d: "M0,0 L6,3 L0,6 Z", fill: "#8b95a5" }));
    defs.appendChild(marker);
    svg.insertBefore(defs, world);
  }

  function buildChapters() {
    data.chapters.forEach(function (ch) {
      var g = L.attr(L.ns("g"), { class: "chapter-card", "data-id": ch.id, tabindex: 0, role: "button" });
      var st = zoneStyle(ch.zone);
      var rect = L.attr(L.ns("rect"), {
        x: ch.x - 100, y: ch.y - 28, width: 200, height: 56, rx: 12
      });
      var stripe = L.attr(L.ns("rect"), {
        x: ch.x - 100, y: ch.y - 28, width: 6, height: 56, rx: 3, fill: st.stroke
      });
      var num = L.attr(L.ns("text"), { x: ch.x - 84, y: ch.y - 8, class: "num" });
      num.textContent = ch.id + " · " + L.t("ui.chapter", null, "Chapter");
      var txt = L.attr(L.ns("text"), { x: ch.x - 84, y: ch.y + 13, "font-size": 13 });
      txt.textContent = trunc(title(ch), 23);
      txt.dataset.title = ch.id;
      g.appendChild(rect); g.appendChild(stripe); g.appendChild(num); g.appendChild(txt);
      g.addEventListener("click", function (e) {
        if (L._dragged) { L._dragged = false; return; }
        L.router.go({ view: ch.id });
      });
      g.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); L.router.go({ view: ch.id }); }
      });
      ch._el = g;
      layers.nodes.appendChild(g);
    });
  }

  function buildLeaves() {
    data.chapters.forEach(function (ch) {
      var view = data.views[ch.id];
      view.leaves.forEach(function (leaf, i) {
        var g = L.attr(L.ns("g"), {
          class: "leaf " + leaf.kind, "data-target": leaf.target, "data-id": leaf.id,
          "data-chapter": ch.id, tabindex: 0, role: "button"
        });
        var rect = L.attr(L.ns("rect"), { x: leaf.x - 55, y: leaf.y - 9, width: 110, height: 18, rx: 9 });
        var glyph = L.attr(L.ns("text"), {
          x: leaf.x - 47, y: leaf.y + 3.5, class: "leaf-glyph"
        });
        glyph.textContent = leaf.kind === "portal" ? "↗" : "§";
        var label = L.attr(L.ns("text"), {
          x: leaf.x - 35, y: leaf.y + 3.5, class: "leaf-label"
        });
        label.textContent = trunc(leaf.label, 16);
        g.appendChild(rect); g.appendChild(glyph); g.appendChild(label);
        g.addEventListener("click", function (e) {
          e.stopPropagation();
          if (L._dragged) { L._dragged = false; return; }
          follow(leaf.target);
        });
        g.addEventListener("keydown", function (e) {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); follow(leaf.target); }
        });
        g.addEventListener("mouseenter", function () { L.emit("hover", leafInfo(ch, leaf)); });
        leaf._el = g;
        if (leaf.kind === "portal") ch._portalCount = (ch._portalCount || 0) + 1;
        layers.leaves.appendChild(g);
      });
    });
  }

  function follow(target) {
    if (!target) return;
    if (target.indexOf("chapter:") === 0) {
      var rest = target.slice(8);
      var hash = rest.indexOf("#");
      var id = hash >= 0 ? rest.slice(0, hash) : rest;
      var section = hash >= 0 ? rest.slice(hash + 1) : null;
      L.router.go({ view: id, mode: section ? "read" : "graph", section: section });
    } else if (target.indexOf("node:") === 0) {
      var parts = target.slice(5).split("/");
      L.router.go({ view: parts[0], node: parts[1] });
    } else if (target.indexOf("ext:") === 0) {
      window.open(target.slice(4), "_blank");
    }
  }

  function leafInfo(ch, leaf) {
    return { kind: leaf.kind, id: leaf.id, label: leaf.label, target: leaf.target,
             chapter: ch.id, x: leaf.x, y: leaf.y };
  }

  function relabel() {
    data.chapters.forEach(function (ch) {
      var txt = ch._el && ch._el.querySelector("text[data-title]");
      if (txt) txt.textContent = trunc(title(ch), 23);
    });
    L.$$(".leaf", layers.leaves).forEach(function (g) {
      var ch = chapterById[g.dataset.chapter];
      var leaf = ch && data.views[ch.id].leaves.find(function (l) { return l.id === g.dataset.id; });
      if (leaf) L.$(".leaf-label", g).textContent = trunc(leaf.label, 16);
    });
    L.$$(".zone-label", layers.zones).forEach(function (t) {
      var z = t.parentNode.dataset.zone;
      t.textContent = L.t(cfg.zones[z].label, null, z);
    });
  }

  function onCamera(cam) {
    var lodCfg = cfg.graph.lod;
    var lod = cam.k < lodCfg.nodeLabelsAt ? 0 : cam.k < lodCfg.leafLabelsAt ? 1 : cam.k < lodCfg.edgeLabelsAt ? 2 : 3;
    if (svg.dataset.lod !== String(lod)) svg.dataset.lod = String(lod);
    svg.style.setProperty("--k", cam.k);
    updateMinimap();
  }

  function render(route) {
    focusId = route.view && chapterById[route.view] ? route.view : null;
    L.$$(".inner-node,.inner-edge,.edge-label", world).forEach(function (el) { el.remove(); });
    viewNodes = {};
    data.chapters.forEach(function (ch) {
      var isFocus = focusId === ch.id;
      ch._el.classList.toggle("selected", isFocus);
      ch._el.style.opacity = focusId && !isFocus ? 0.18 : 1;
      ch._el.style.pointerEvents = focusId && !isFocus ? "none" : "auto";
      var dy = isFocus ? -(ch.r - 30) : 0;
      ch._el.setAttribute("transform", "translate(0," + dy + ")");
      data.views[ch.id].leaves.forEach(function (leaf) {
        if (!leaf._el) return;
        var mine = !focusId || focusId === ch.id;
        leaf._el.style.display = mine ? "" : "none";
      });
    });
    if (focusId) renderInner(focusId);
    updateViewport();
    L.emit("rendered", route);
  }

  function renderInner(viewId) {
    var view = data.views[viewId];
    var byId = {};
    view.nodes.forEach(function (n) { byId[n.id] = n; viewNodes[n.id] = n; });
    view.edges.forEach(function (e) {
      var a = byId[e.from], b = byId[e.to];
      if (!a || !b) return;
      var line = L.attr(L.ns("line"), {
        x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: "inner-edge"
      });
      layers.edges.appendChild(line);
      if (e.label) {
        var t = L.attr(L.ns("text"), {
          x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 4, class: "edge-label",
          "font-size": 9, fill: "#6b7280", "text-anchor": "middle"
        });
        t.textContent = trunc(e.label, 18);
        layers.labels.appendChild(t);
      }
    });
    view.nodes.forEach(function (n) {
      var g = L.attr(L.ns("g"), {
        class: "inner-node", "data-id": n.id, tabindex: 0, role: "button",
        transform: "translate(" + n.x + "," + n.y + ")"
      });
      var st = zoneStyle(n.zone);
      var rect = L.attr(L.ns("rect"), {
        x: -70, y: -19, width: 140, height: 38, rx: 8, stroke: st.stroke
      });
      var label = L.attr(L.ns("text"), { x: -60, y: -2 });
      label.textContent = trunc(n.label, 20);
      g.appendChild(rect); g.appendChild(label);
      if (n.sub) {
        var sub = L.attr(L.ns("text"), { x: -60, y: 12, class: "sub" });
        sub.textContent = trunc(n.sub, 26);
        g.appendChild(sub);
      }
      g.addEventListener("click", function (e) {
        e.stopPropagation();
        if (L._dragged) { L._dragged = false; return; }
        if (n.href) follow(n.href);
        else select("node", viewId, n);
      });
      g.addEventListener("keydown", function (e) {
        if (e.key === "Enter") { if (n.href) follow(n.href); else select("node", viewId, n); }
      });
      n._el = g;
      layers.nodes.appendChild(g);
    });
  }

  function select(kind, viewId, item) {
    L.$$(".selected", world).forEach(function (el) { el.classList.remove("selected"); });
    if (item && item._el) item._el.classList.add("selected");
    selected = { kind: kind, view: viewId, item: item };
    L.emit("select", selected);
  }

  function clearSelection() {
    L.$$(".selected", world).forEach(function (el) { el.classList.remove("selected"); });
    selected = null;
    L.emit("select", null);
  }

  function updateViewport() {
    var bbox;
    if (focusId) {
      var ch = chapterById[focusId];
      var pad = 40;
      bbox = [ch.x - ch.r - pad, ch.y - ch.r - pad, ch.x + ch.r + pad, ch.y + ch.r + pad];
    } else {
      var zs = Object.keys(data.zones).map(function (z) { return data.zones[z]; });
      bbox = [Math.min.apply(null, zs.map(function (b) { return b[0]; })),
              Math.min.apply(null, zs.map(function (b) { return b[1]; })),
              Math.max.apply(null, zs.map(function (b) { return b[2]; })),
              Math.max.apply(null, zs.map(function (b) { return b[3]; }))];
      bbox = [bbox[0] - 120, bbox[1] - 120, bbox[2] + 120, bbox[3] + 120];
    }
    camera.fit(bbox, 60, true);
  }

  function updateMinimap() {
    var cam = camera;
    var svgMm = L.$("#minimapsvg");
    if (!svgMm || !cam) return;
    svgMm.innerHTML = "";
    var zs = Object.keys(data.zones).map(function (z) { return { zone: z, b: data.zones[z] }; });
    var x0 = Math.min.apply(null, zs.map(function (z) { return z.b[0]; }));
    var y0 = Math.min.apply(null, zs.map(function (z) { return z.b[1]; }));
    var x1 = Math.max.apply(null, zs.map(function (z) { return z.b[2]; }));
    var y1 = Math.max.apply(null, zs.map(function (z) { return z.b[3]; }));
    var pad = 60, W = 160, H = 120;
    var s = Math.min((W - 8) / (x1 - x0 + pad * 2), (H - 8) / (y1 - y0 + pad * 2));
    var ox = 4 - (x0 - pad) * s, oy = 4 - (y0 - pad) * s;
    zs.forEach(function (z) {
      var st = zoneStyle(z.zone);
      svgMm.appendChild(L.attr(L.ns("rect"), {
        x: z.b[0] * s + ox, y: z.b[1] * s + oy, width: (z.b[2] - z.b[0]) * s, height: (z.b[3] - z.b[1]) * s,
        fill: st.color, class: "mm-zone", rx: 2
      }));
    });
    var p1 = cam.screenToWorld(0, 0), p2 = cam.screenToWorld(cam.w, cam.h);
    svgMm.appendChild(L.attr(L.ns("rect"), {
      x: p1.x * s + ox, y: p1.y * s + oy, width: (p2.x - p1.x) * s, height: (p2.y - p1.y) * s,
      class: "mm-view", rx: 2
    }));
  }

  function nodePos(viewId, nodeId) {
    var n = viewNodes[nodeId];
    return n ? { x: n.x, y: n.y } : null;
  }

  function edgePath(viewId, from, to) {
    var a = nodePos(viewId, from), b = nodePos(viewId, to);
    return a && b ? { a: a, b: b } : null;
  }

  function pulse(viewId, nodeId, cls) {
    var n = viewNodes[nodeId];
    if (!n) return null;
    var st = zoneStyle(n.zone);
    var rect = L.attr(L.ns("rect"), {
      x: n.x - 72, y: n.y - 21, width: 144, height: 42, rx: 8,
      class: cls + " stage-pulse", stroke: st.stroke
    });
    layers.tokens.appendChild(rect);
    return rect;
  }

  function addToken() {
    var g = L.attr(L.ns("g"), { class: "flow-token" });
    g.appendChild(L.attr(L.ns("circle"), { r: 11, class: "token-halo" }));
    g.appendChild(L.attr(L.ns("circle"), { r: 9, class: "token", "stroke-width": 2 }));
    g.appendChild(L.attr(L.ns("path"), { d: SPARK, class: "token-spark" }));
    layers.tokens.appendChild(g);
    return g;
  }

  L.graph = {
    init: init,
    render: render,
    select: select,
    clearSelection: clearSelection,
    follow: follow,
    nodePos: nodePos,
    nodeById: function (viewId, nodeId) { return viewNodes[nodeId]; },
    edgePath: edgePath,
    pulse: pulse,
    addToken: addToken,
    refit: updateViewport,
    focusChapter: function () { return focusId; },
    chapters: function () { return data.chapters; },
    views: function () { return data.views; },
    sparkPath: SPARK
  };
})(window.Loupe);
