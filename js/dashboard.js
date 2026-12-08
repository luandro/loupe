(function (L) {
  "use strict";
  var cfg, root, expanded = {}, tour = null, tourIndex = 0;

  function init() {
    cfg = L.data.config.payload.dashboard || null;
    L.on("locale", function () { if (root) render(); });
    L.on("live", function () { if (root) render(); });
  }

  function stageState(id) {
    var live = L.live ? L.live.state() : null;
    return (live && live.loops && live.loops[id]) || { status: "unknown", counts: null };
  }

  function running(state) {
    return state.counts && state.counts.running ? state.counts.running : 0;
  }

  function attach(container) {
    if (!cfg) return;
    root = document.createElement("section");
    root.id = "dashboard";
    container.appendChild(root);
    render();
  }

  function details(st) {
    var diagrams = st.chapters.map(function (id) {
      var ch = L.data.graph.payload.chapters.find(function (c) { return c.id === id; });
      if (!ch || !ch.diagram) return "";
      var src = (L.data.config.payload.runtimePrefix || "") + ch.diagram.replace(/\.mmd$/, ".svg");
      return "<a href='#/v/" + id + "'><img loading='lazy' src='" + L.esc(src) +
        "' alt='" + L.esc(L.t("chapter." + id + ".title", null, id)) + " diagram'></a>";
    }).join("");
    var state = stageState(st.id);
    var liveBits = "";
    if (state.currentItem) liveBits += "<h4>" + L.esc(L.t("dashboard.current", null, "Current")) + "</h4><p>" + L.esc(state.currentItem) + "</p>";
    if (state.lastEvent) liveBits += "<h4>" + L.esc(L.t("dashboard.lastEvent", null, "Last event")) + "</h4><p>" + L.esc(state.lastEvent) + "</p>";
    if (state.counts) liveBits += "<h4>" + L.esc(L.t("dashboard.counts", null, "Counts")) + "</h4><p class='meta'>queued " +
      (state.counts.queued || 0) + " · running " + (state.counts.running || 0) + " · blocked " + (state.counts.blocked || 0) + "</p>";
    return "<div class='stage-detail'>" + liveBits +
      "<h4>" + L.esc(L.t("dashboard.steps", null, "Steps")) + "</h4><div class='chips'>" +
      st.steps.map(function (s) { return "<span class='chip'>" + L.esc(s) + "</span>"; }).join("") + "</div>" +
      "<h4>" + L.esc(L.t("dashboard.chapters", null, "Chapters")) + "</h4><div class='chips'>" +
      st.chapters.map(function (id) {
        return "<button class='link' data-chapter='" + id + "'>" + id + " · " +
          L.esc(L.t("chapter." + id + ".title", null, id)) + "</button>";
      }).join("") + "</div>" + diagrams +
      "<h4>" + L.esc(L.t("dashboard.artifacts", null, "Artifacts")) + "</h4><ul>" +
      st.artifacts.map(function (a) { return "<li>" + L.esc(a) + "</li>"; }).join("") + "</ul>" +
      "<h4>" + L.esc(L.t("dashboard.actions", null, "Long-term actions")) + "</h4><ul>" +
      st.actions.map(function (a) { return "<li>" + L.esc(a) + "</li>"; }).join("") + "</ul></div>";
  }

  function render() {
    if (!root || !cfg) return;
    var live = L.live ? L.live.state() : null;
    var html = ["<h3>" + L.esc(L.t("dashboard.title", null, "Live loop")) + "</h3>"];
    if (live && live.mode === "demo") html.push("<p class='meta'>demo state</p>");
    if (live && live.mode === "file") html.push("<p class='meta'>" + L.esc(L.t("dashboard.snapshot", null, "Snapshot")) + " · " + L.esc(live.observedAt || "?") + "</p>");
    if (live && live.mode === "stale") html.push("<p class='meta'>" + L.esc(L.t("dashboard.stale", null, "Stale snapshot")) + "</p>");
    if (!live || live.mode === "none") html.push("<p class='meta'>" + L.esc(L.t("dashboard.noSignal", null, "Live feed unavailable")) + "</p>");
    html.push("<div class='stage-flow'>");
    cfg.stages.forEach(function (st, i) {
      var state = stageState(st.id);
      var open = !!expanded[st.id];
      html.push("<div class='stage-row" + (open ? " open" : "") + "'>" +
        "<button class='stage-card' data-toggle='" + st.id + "' aria-expanded='" + open + "'>" +
        "<span class='dot " + L.esc(state.status) + "'></span>" +
        "<strong>" + L.esc(L.t(st.label, null, st.id)) + "</strong>" +
        "<span class='stage-status'>" + L.esc(L.t("dashboard.status." + state.status, null, state.status)) + "</span>" +
        "<span class='count'>" + running(state) + "</span></button>");
      if (open) html.push(details(st));
      html.push("</div>");
      if (i < cfg.stages.length - 1) html.push("<div class='stage-link' aria-hidden='true'>↓</div>");
    });
    html.push("</div>");
    if (live && live.events && live.events.length) {
      html.push("<h3>" + L.esc(L.t("dashboard.events", null, "Recent events")) + "</h3><ul class='live-events'>" +
        live.events.map(function (e) {
          return "<li><span class='meta'>" + L.esc(e.at) + "</span> " + L.esc(e.text) + "</li>";
        }).join("") + "</ul>");
    }
    html.push("<button class='ctl' id='tourBtn'>" +
      L.esc(tour ? L.t("dashboard.stop", null, "Stop tour") : L.t("dashboard.tour", null, "Slow tour")) + "</button>");
    root.innerHTML = html.join("");
    bind();
  }

  function bind() {
    L.$$("[data-toggle]", root).forEach(function (b) {
      b.addEventListener("click", function () {
        expanded[b.dataset.toggle] = !expanded[b.dataset.toggle];
        render();
      });
    });
    L.$$("[data-chapter]", root).forEach(function (b) {
      b.addEventListener("click", function () { L.router.go({ view: b.dataset.chapter }); });
    });
    var tourBtn = L.$("#tourBtn", root);
    if (tourBtn) tourBtn.addEventListener("click", function () { tour ? stopTour() : startTour(); });
  }

  function highlight(ids, on) {
    if (L.graph.highlightNodes) L.graph.highlightNodes(ids || [], on);
  }

  function startTour() {
    tourIndex = 0;
    tour = true;
    step();
  }

  function step() {
    if (!tour) return;
    var st = cfg.stages[tourIndex % cfg.stages.length];
    expanded = {};
    expanded[st.id] = true;
    render();
    highlight(st.nodes, true);
    tourIndex += 1;
    tour = setTimeout(step, 4500 / Math.max(L.speed.get(), 0.25));
  }

  function stopTour() {
    clearTimeout(tour);
    tour = null;
    expanded = {};
    highlight([], false);
    render();
  }

  function open(id) {
    if (!root || !root.isConnected) { if (L.inspector) L.inspector.chapter("00"); }
    expanded = {};
    expanded[id] = true;
    render();
    var el = L.$("#dashboard");
    if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest" });
    var st = cfg.stages.find(function (s) { return s.id === id; });
    if (st) highlight(st.nodes, true);
  }

  L.dashboard = { init: init, attach: attach, render: render, open: open, stopTour: stopTour };
})(window.Loupe);
