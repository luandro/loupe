(function (L) {
  "use strict";
  var data, cfg, svg, world, camera;
  var layers = {};
  var chapterById = {};
  var viewNodes = {};
  var selected = null;
  var focusId = null;
  var mapMode = true, mapReady = false, mapSize = [1760, 1822];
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
    ["map", "zones", "portals", "edges", "nodes", "leaves", "tokens", "labels"].forEach(function (name) {
      var g = L.ns("g");
      g.setAttribute("class", "layer-" + name);
      world.appendChild(g);
      layers[name] = g;
    });
    buildChapters();
    buildLeaves();
    setMode("map");
    camera.attach(world);
    L.on("camera", onCamera);
    L.on("locale", function () { relabel(); });
    L.on("live", function () { renderBadges(); });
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

  function loopForNode(id) {
    var dash = cfg.dashboard;
    if (!dash) return null;
    for (var i = 0; i < dash.stages.length; i++) {
      if ((dash.stages[i].nodes || []).indexOf(id) >= 0) return dash.stages[i].id;
    }
    return null;
  }

  function setMode(mode) {
    mapMode = mode === "map";
    var mm = L.$("#minimap");
    if (mm) mm.style.display = mapMode ? "" : "none";
    layers.map.style.display = mapMode ? "" : "none";
    layers.zones.style.display = "none";
    layers.portals.style.display = "none";
    layers.edges.style.display = mapMode ? "none" : "";
    layers.nodes.style.display = mapMode ? "none" : "";
    layers.leaves.style.display = mapMode ? "none" : "";
    layers.tokens.style.display = "";
    layers.labels.style.display = mapMode ? "none" : "";
  }

  function ensureMap() {
    if (mapReady || !L.data.map || !L.data.map.payload) return;
    layers.map.innerHTML = L.data.map.payload;
    var inner = layers.map.querySelector("svg");
    if (inner) {
      mapSize = [parseFloat(inner.getAttribute("width")) || mapSize[0],
                 parseFloat(inner.getAttribute("height")) || mapSize[1]];
    }
    L.$$("[data-node]", layers.map).forEach(function (g) {
      var loop = loopForNode(g.dataset.node);
      if (loop) g.setAttribute("data-loop", loop);
    });
    layers.map.addEventListener("click", function (e) {
      var g = e.target.closest("[data-node]");
      if (!g) return;
      if (L._dragged) { L._dragged = false; return; }
      var loop = g.dataset.loop;
      if (loop && L.dashboard) { selectMapNode(g); L.dashboard.open(loop); return; }
      var n = data.views["00"].nodes.find(function (x) { return x.id === g.dataset.node; });
      if (n && n.href) follow(n.href);
      else if (n) { selectMapNode(g); L.emit("select", { kind: "node", view: "00", item: n }); }
    });
    mapReady = true;
  }

  function selectMapNode(g) {
    L.$$(".arch-node.selected", layers.map).forEach(function (x) { x.classList.remove("selected"); });
    if (g) g.classList.add("selected");
  }

  function statusColor(status) {
    return { running: "#d97706", waiting: "#be3455", done: "#13795b",
             blocked: "#b42318", idle: "#9ca3af", unknown: "#9ca3af" }[status] || "#9ca3af";
  }

  function renderBadges() {
    if (!mapReady) return;
    L.$$(".live-badge", layers.map).forEach(function (b) { b.remove(); });
    var live = L.live ? L.live.state() : null;
    if (!live || !live.loops || !cfg.dashboard) return;
    cfg.dashboard.stages.forEach(function (st) {
      var state = live.loops[st.id];
      if (!state) return;
      var counts = state.counts || {};
      var n = counts.running || counts.queued || 0;
      if (!n && (state.status === "idle" || state.status === "unknown")) return;
      var nodeId = (st.nodes || []).find(function (id) {
        return layers.map.querySelector('[data-node="' + id + '"]');
      });
      if (!nodeId) return;
      var node = layers.map.querySelector('[data-node="' + nodeId + '"]');
      var bb = node.getBBox();
      var g = L.attr(L.ns("g"), { class: "live-badge", "data-badge": st.id });
      g.appendChild(L.attr(L.ns("circle"), { cx: 0, cy: 0, r: 8,
        fill: statusColor(state.status), stroke: "#ffffff", "stroke-width": 1.5 }));
      var text = L.attr(L.ns("text"), { x: 0, y: 3, "text-anchor": "middle",
        "font-size": 8, "font-weight": 700, fill: "#ffffff" });
      text.textContent = n || "•";
      g.appendChild(text);
      g.dataset.ax = bb.x + bb.width - 6;
      g.dataset.ay = bb.y + 6;
      g.addEventListener("click", function (e) {
        e.stopPropagation();
        if (L.dashboard) L.dashboard.open(st.id);
      });
      layers.map.appendChild(g);
    });
    updateBadgeScale();
  }

  function updateBadgeScale() {
    var k = camera && camera.k ? camera.k : 1;
    L.$$(".live-badge", layers.map).forEach(function (b) {
      b.setAttribute("transform", "translate(" + b.dataset.ax + "," + b.dataset.ay + ") scale(" + (1 / k) + ")");
    });
  }

  function onCamera(cam) {
    var lodCfg = cfg.graph.lod;
    var lod = cam.k < lodCfg.nodeLabelsAt ? 0 : cam.k < lodCfg.leafLabelsAt ? 1 : cam.k < lodCfg.edgeLabelsAt ? 2 : 3;
    if (svg.dataset.lod !== String(lod)) svg.dataset.lod = String(lod);
    svg.style.setProperty("--k", cam.k);
    updateBadgeScale();
    updateMinimap();
  }

  function render(route) {
    var viewId = route.view || "00";
    focusId = chapterById[viewId] ? viewId : null;
    setMode(viewId === "00" ? "map" : "chapter");
    if (mapMode) {
      ensureMap();
      renderBadges();
      updateViewport();
      L.emit("rendered", route);
      return;
    }
    L.$$(".inner-node,.inner-edge,.edge-label", world).forEach(function (el) { el.remove(); });
    viewNodes = {};
    data.chapters.forEach(function (ch) {
      var isFocus = focusId === ch.id;
      ch._el.classList.toggle("selected", isFocus);
      ch._el.style.display = isFocus ? "" : "none";
      ch._el.style.opacity = 1;
      ch._el.style.pointerEvents = "auto";
      var dy = isFocus ? -(ch.r - 30) : 0;
      ch._el.setAttribute("transform", "translate(0," + dy + ")");
      data.views[ch.id].leaves.forEach(function (leaf) {
        if (!leaf._el) return;
        leaf._el.style.display = (focusId === ch.id) ? "" : "none";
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
    if (mapMode) {
      bbox = [-40, -40, mapSize[0] + 40, mapSize[1] + 40];
    } else if (focusId) {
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
    var x0 = 0, y0 = 0, x1 = mapSize[0], y1 = mapSize[1];
    var pad = 6, W = 160, H = 120;
    var s = Math.min((W - pad * 2) / (x1 - x0), (H - pad * 2) / (y1 - y0));
    var ox = pad - x0 * s, oy = pad - y0 * s;
    svgMm.appendChild(L.attr(L.ns("rect"), {
      x: ox, y: oy, width: (x1 - x0) * s, height: (y1 - y0) * s, fill: "#eef1f5", rx: 2
    }));
    var p1 = cam.screenToWorld(0, 0), p2 = cam.screenToWorld(cam.w, cam.h);
    svgMm.appendChild(L.attr(L.ns("rect"), {
      x: p1.x * s + ox, y: p1.y * s + oy, width: (p2.x - p1.x) * s, height: (p2.y - p1.y) * s,
      class: "mm-view", rx: 2
    }));
  }

  function nodePos(viewId, nodeId) {
    if (mapMode && mapReady) {
      var g = layers.map.querySelector('[data-node="' + nodeId + '"]');
      if (g) {
        var b = g.getBBox();
        return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      }
    }
    var n = viewNodes[nodeId];
    return n ? { x: n.x, y: n.y } : null;
  }

  function edgePoint(viewId, from, to, u) {
    if (mapMode) {
      var el = layers.map.querySelector('[data-edge="' + from + "->" + to + '"]');
      if (!el || !el.getTotalLength) return null;
      var len = el.getTotalLength();
      var pt = el.getPointAtLength(L.clamp(u, 0, 1) * len);
      return { x: pt.x, y: pt.y };
    }
    var a = nodePos(viewId, from), b = nodePos(viewId, to);
    if (!a || !b) return null;
    return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
  }

  function edgePath(viewId, from, to) {
    var a = nodePos(viewId, from), b = nodePos(viewId, to);
    return a && b ? { a: a, b: b } : null;
  }

  function pulse(viewId, nodeId, cls) {
    if (mapMode) {
      var g = layers.map.querySelector('[data-node="' + nodeId + '"]');
      if (!g) return null;
      var b = g.getBBox();
      var meta = data.views["00"].nodes.find(function (n) { return n.id === nodeId; });
      var stroke = meta ? zoneStyle(meta.zone).stroke : "#6d28d9";
      var pr = L.attr(L.ns("rect"), {
        x: b.x - 5, y: b.y - 5, width: b.width + 10, height: b.height + 10, rx: 12,
        class: cls + " stage-pulse", stroke: stroke
      });
      layers.tokens.appendChild(pr);
      return pr;
    }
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

  function highlightNodes(ids, on) {
    ids = ids || [];
    L.$$(".inner-node", layers.nodes).forEach(function (el) {
      if (ids.indexOf(el.dataset.id) >= 0) el.classList.toggle("flow-highlight", !!on);
      else if (!on) el.classList.remove("flow-highlight");
    });
  }

  L.graph = {
    init: init,
    render: render,
    select: select,
    clearSelection: clearSelection,
    follow: follow,
    nodePos: nodePos,
    edgePoint: edgePoint,
    nodeById: function (viewId, nodeId) { return viewNodes[nodeId]; },
    edgePath: edgePath,
    pulse: pulse,
    addToken: addToken,
    highlightNodes: highlightNodes,
    refit: updateViewport,
    focusChapter: function () { return focusId; },
    isMapMode: function () { return mapMode; },
    chapters: function () { return data.chapters; },
    views: function () { return data.views; },
    sparkPath: SPARK
  };
})(window.Loupe);
