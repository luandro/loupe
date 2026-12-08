(function (L) {
  "use strict";
  var root;

  function init() { root = L.$("#inspector"); }

  function appendExtensions(ctx) {
    if (!root) return;
    function section(titleKey, fallback, fill) {
      var h = document.createElement("h3");
      h.textContent = L.t(titleKey, null, fallback);
      var body = document.createElement("div");
      root.appendChild(h);
      root.appendChild(body);
      try { fill(body); } catch (e) { body.textContent = "Extension error: " + e.message; }
    }
    (L.data.extensions.payload || []).forEach(function (ext) {
      if (!ext.ref.enabled || ext.error) return;
      ((ext.manifest.contributes || {}).inspectorSections || []).forEach(function (sec) {
        if (sec.when && sec.when !== "any" && sec.when !== ctx.kind) return;
        section(sec.title, sec.id, function (body) {
          body.className = "meta";
          body.textContent = L.t("ext." + ext.ref.id + ".hint", null, "");
        });
      });
    });
    if (L.ext) {
      L.ext.activeIds().forEach(function (id) {
        L.ext.sections(id).forEach(function (sec) {
          if (sec.when && sec.when !== "any" && sec.when !== ctx.kind) return;
          section(sec.title, sec.id, function (body) { sec.render(body, ctx); });
        });
      });
    }
  }

  function chapter(id) {
    var ch = L.data.graph.payload.chapters.find(function (c) { return c.id === id; });
    if (!ch) return;
    var view = L.data.graph.payload.views[id];
    var chapterCfg = L.data.config.payload;
    var animations = (chapterCfg.animations || []).filter(function (a) { return a.view === id; });
    var sections = L.data.content.map[L.i18n.get()] ? null : null;
    var content = (L.data.content.map[L.i18n.get()] || {})[id] || L.data.content.map.en[id];
    var portals = [];
    var seen = {};
    view.portals.forEach(function (p) {
      if (!seen[p.to]) { seen[p.to] = 1; portals.push(p.to); }
    });
    root.innerHTML =
      "<h2>" + L.esc(L.t(ch.titleKey, null, ch.title)) + "</h2>" +
      "<p class='sub'>" + L.esc(ch.id) + " · " + L.esc(L.t("zone." + ch.zone, null, ch.zone)) + "</p>" +
      "<div class='chips'><span class='chip'>" + L.esc(L.t("ui.chapter", null, "Chapter")) + "</span>" +
      "<span class='chip'>" + view.nodes.length + " nodes</span><span class='chip'>" +
      view.leaves.length + " leaves</span>" +
      (animations.length ? "<span class='chip'>▶ " + animations.length + "</span>" : "") + "</div>" +
      "<button class='ctl' id='inspOpen'>" + L.esc(L.t("ui.openChapter", null, "Open chapter")) + "</button>" +
      "<h3>" + L.esc(L.t("ui.sections", null, "Sections")) + "</h3><ul>" +
      content.sections.map(function (s) {
        var badge = s.status && s.status !== "ok" ? " <span class='meta'>(" + s.status + ")</span>" : "";
        return "<li><button class='link' data-read='" + L.esc(s.id) + "'>" + L.esc(s.title) + "</button>" + badge + "</li>";
      }).join("") + "</ul>" +
      (portals.length ? "<h3>" + L.esc(L.t("ui.portals", null, "Portals")) + "</h3><ul>" +
        portals.map(function (p) {
          return "<li><button class='link' data-view='" + L.esc(p) + "'>↗ " + L.esc(p) + " · " +
            L.esc(L.t("chapter." + p + ".title", null, p)) + "</button></li>";
        }).join("") + "</ul>" : "") +
      (animations.length ? "<h3>Flows</h3><ul>" + animations.map(function (a) {
        return "<li><button class='link' data-flow='" + L.esc(a.id) + "'>▶ " + L.esc(L.t(a.title, null, a.id)) + "</button></li>";
      }).join("") + "</ul>" : "") +
      "<h3>Link</h3><button class='ctl' id='inspCopy'>" + L.esc(L.t("ui.copyLink", null, "Copy link")) + "</button>";
    L.$("#inspOpen", root).addEventListener("click", function () {
      L.router.go({ view: id, mode: "read" });
    });
    L.$("#inspCopy", root).addEventListener("click", function () {
      L.copy(location.href);
    });
    L.$$("[data-read]", root).forEach(function (b) {
      b.addEventListener("click", function () { L.router.go({ view: id, mode: "read", section: b.dataset.read }); });
    });
    L.$$("[data-view]", root).forEach(function (b) {
      b.addEventListener("click", function () { L.router.go({ view: b.dataset.view }); });
    });
    L.$$("[data-flow]", root).forEach(function (b) {
      b.addEventListener("click", function () { L.router.go({ view: id }); setTimeout(function () { L.player.play(b.dataset.flow); }, 400); });
    });
    if (id === "00" && L.dashboard) L.dashboard.attach(root);
    appendExtensions({ kind: "chapter", id: id });
  }

  function node(sel) {
    var n = sel.item;
    var ch = L.data.graph.payload.chapters.find(function (c) { return c.id === sel.view; });
    var view = L.data.graph.payload.views[sel.view];
    var incoming = view.edges.filter(function (e) { return e.to === n.id; });
    var outgoing = view.edges.filter(function (e) { return e.from === n.id; });
    var flows = (L.data.config.payload.animations || []).filter(function (a) {
      return a.view === sel.view && a.steps.some(function (s) { return s.at === n.id || (s.edge && s.edge.indexOf(n.id) >= 0); });
    });
    root.innerHTML =
      "<h2>" + L.esc(n.label) + "</h2>" +
      (n.sub ? "<p class='sub'>" + L.esc(n.sub) + "</p>" : "") +
      "<div class='chips'><span class='chip'>" + L.esc(L.t("ui.node", null, "Node")) + "</span>" +
      "<span class='chip'>" + L.esc(L.t("zone." + n.zone, null, n.zone)) + "</span>" +
      (ch ? "<span class='chip'>" + L.esc(ch.id) + "</span>" : "") + "</div>" +
      (n.href ? "<button class='ctl' id='inspGo'>" + L.esc(L.t("ui.openChapter", null, "Open")) + "</button>" : "") +
      (incoming.length ? "<h3>In</h3><ul>" + incoming.map(function (e) {
        return "<li>" + L.esc(e.from) + (e.label ? " <span class='meta'>· " + L.esc(e.label) + "</span>" : "") + "</li>";
      }).join("") + "</ul>" : "") +
      (outgoing.length ? "<h3>Out</h3><ul>" + outgoing.map(function (e) {
        return "<li>" + L.esc(e.to) + (e.label ? " <span class='meta'>· " + L.esc(e.label) + "</span>" : "") + "</li>";
      }).join("") + "</ul>" : "") +
      (flows.length ? "<h3>Flows</h3><ul>" + flows.map(function (a) {
        return "<li><button class='link' data-flow='" + L.esc(a.id) + "'>▶ " + L.esc(L.t(a.title, null, a.id)) + "</button></li>";
      }).join("") + "</ul>" : "") +
      "<h3>Link</h3><button class='ctl' id='inspCopy'>" + L.esc(L.t("ui.copyLink", null, "Copy link")) + "</button>";
    var go = L.$("#inspGo", root);
    if (go) go.addEventListener("click", function () { L.graph.follow(n.href); });
    L.$("#inspCopy", root).addEventListener("click", function () { L.copy(location.href); });
    L.$$("[data-flow]", root).forEach(function (b) {
      b.addEventListener("click", function () { L.player.play(b.dataset.flow); });
    });
    appendExtensions({ kind: "node", node: n, view: sel.view });
  }

  function hover(info) {
    if (!info) return;
    root.innerHTML =
      "<h2>" + L.esc(info.label) + "</h2>" +
      "<div class='chips'><span class='chip'>" + L.esc(info.kind) + "</span>" +
      "<span class='chip'>" + L.esc(info.chapter) + "</span></div>" +
      "<p class='meta'>" + L.esc(info.target || "") + "</p>";
  }

  function clear() {
    if (root) root.innerHTML = "<p class='empty'>" + L.esc(L.t("ui.inspector", null, "Select a node")) + "</p>";
  }

  L.inspector = { init: init, chapter: chapter, node: node, hover: hover, clear: clear };
})(window.Loupe);
