(function (L) {
  "use strict";
  var route = null;

  function initialLocale() {
    var q = location.hash.indexOf("?");
    var params = new URLSearchParams(q >= 0 ? location.hash.slice(q + 1) : "");
    var url = params.get("lang");
    if (url) return url;
    try { var ls = localStorage.getItem("loupe.lang"); if (ls) return ls; } catch (e) { /* ignore */ }
    return L.data.config.payload.locales.default;
  }

  function boot() {
    L.applyI18n();
    L.i18n.set(initialLocale());
    L.speed.init();

    var svg = L.$("#graph");
    L.camera = new L.Camera(svg);
    L.graph.init(svg, L.camera);
    L.inspector.init();
    L.reader.init();
    L.player.init();
    L.search.init();
    L.live.init();
    L.dashboard.init();
    L.a11y.init();
    L.router.init();

    L.on("route", onRoute);
    L.on("rendered", function (r) {
      if (r.node && r.view) {
        var n = L.graph.nodeById(r.view, r.node);
        if (n) L.graph.select("node", r.view, n);
      }
    });
    L.on("camera", updateStatus);
    L.on("speed", function (v) {
      updateStatus();
      if (L.ext) L.ext.emit("speedChange", v);
    });
    L.on("locale", function (loc) {
      try { localStorage.setItem("loupe.lang", loc); } catch (e) { /* ignore */ }
      if (L.ext) L.ext.emit("localeChange", loc);
      if (!route) return;
      if (route.mode === "read" && route.view) L.reader.open(route.view, route.section);
      if (route.view) L.inspector.chapter(route.view); else L.inspector.clear();
      crumb(route);
      updateStatus();
    });
    L.on("select", function (sel) {
      if (L.ext) L.ext.emit("nodeSelect", sel);
      if (sel) L.inspector.node(sel);
      else if (route && route.view) L.inspector.chapter(route.view);
      else L.inspector.clear();
    });
    L.ext.activateAll();

    L.$("#lang").addEventListener("click", function () { L.i18n.toggle(); });
    L.$("#fit").addEventListener("click", function () { L.graph.refit(); });
    L.$("#readerclose").addEventListener("click", function () {
      L.router.go({ view: route && route.view });
    });
    document.addEventListener("keydown", onKey);

    L.emit("route", L.router.current);
  }

  function onRoute(r) {
    if (!r.view) r = Object.assign({}, r, { view: L.data.config.payload.system.homeView || "00" });
    route = r;
    L.graph.render(r);
    if (L.ext) L.ext.emit("viewEnter", r.view);
    var panel = L.$("#readerpane");
    if (r.mode === "read" && r.view) {
      panel.hidden = false;
      L.reader.open(r.view, r.section);
    } else {
      panel.hidden = true;
    }
    if (r.view && !r.node) L.inspector.chapter(r.view);
    else if (!r.view) L.inspector.clear();
    crumb(r);
    updateStatus();
  }

  function crumb(r) {
    var out = ['<a href="#/">' + L.esc(L.t("nav.overview", null, "Overview")) + "</a>"];
    if (r.view) {
      out.push('<span class="sep">›</span><a href="#/v/' + r.view + '">' +
        L.esc(L.t("chapter." + r.view + ".title", null, r.view)) + "</a>");
    }
    if (r.mode === "read") out.push('<span class="sep">›</span><span class="here">' + L.esc(L.t("ui.reader", null, "Read")) + "</span>");
    if (r.section) out.push('<span class="sep">›</span><span class="here">' + L.esc(r.section) + "</span>");
    if (r.node) out.push('<span class="sep">›</span><span class="here">' + L.esc(r.node) + "</span>");
    L.$("#breadcrumb").innerHTML = out.join(" ");
  }

  function updateStatus() {
    var left = L.$("#statusleft"), right = L.$("#statusright");
    if (!left || !right) return;
    var title = route && route.view
      ? L.t("chapter." + route.view + ".title", null, route.view)
      : L.t("nav.overview", null, "Overview");
    var mode = route && route.mode === "read" ? " · " + L.t("ui.reader", null, "Read") : "";
    left.textContent = title + mode + " · " + L.t("ui.status.ready", null, "Ready");
    var zoom = L.camera ? Math.round(L.camera.k * 100) : 100;
    var count = route && route.view && L.data.graph.payload.views[route.view]
      ? L.data.graph.payload.views[route.view].nodes.length
      : L.data.graph.payload.chapters.length;
    var exts = L.data.extensions.payload || [];
    var extOk = exts.filter(function (e) { return e.ref.enabled && !e.error; }).length;
    right.innerHTML = "<span>" + L.t("ui.zoom", null, "Zoom") + " " + zoom + "%</span>" +
      "<span>" + count + " " + L.t("ui.node", null, "nodes") + "</span>" +
      "<span>" + L.speed.get() + "×</span>" +
      "<span>" + L.i18n.get() + "</span>" +
      "<span>ext " + extOk + "</span>";
  }

  function keysOverlay() {
    var box = L.$("#keys");
    if (!box.hidden) { box.hidden = true; return; }
    box.innerHTML = "<h2>" + L.esc(L.t("ui.keys.title", null, "Keyboard shortcuts")) + "</h2>" +
      "<p>" + L.esc(L.t("ui.keys.nav", null, "")) + "</p>" +
      "<p>" + L.esc(L.t("ui.keys.zoom", null, "")) + "</p>" +
      "<p>" + L.esc(L.t("ui.keys.modes", null, "")) + "</p>";
    box.hidden = false;
  }

  function onKey(e) {
    if (e.target.matches && e.target.matches("input,textarea,select")) return;
    var k = e.key;
    if (k === "Escape") {
      L.$("#keys").hidden = true;
      L.search.close();
      L.graph.clearSelection();
    } else if (k === "/") {
      e.preventDefault();
      L.$("#search").focus();
    } else if (k === "l" || k === "L") {
      L.i18n.toggle();
    } else if (k === "f" || k === "F") {
      L.graph.refit();
    } else if (k === "[") {
      L.speed.set(L.speed.get() - L.speed.cfg.step);
    } else if (k === "]") {
      L.speed.set(L.speed.get() + L.speed.cfg.step);
    } else if (k === "0") {
      L.speed.set(L.speed.cfg.default);
    } else if (k === "?") {
      keysOverlay();
    } else if (k === " ") {
      if (!L.$("#flowbar").hidden) { e.preventDefault(); L.player.toggle(); }
    } else if (k === "g" || k === "G") {
      if (route && route.view) L.router.go({ view: route.view });
    } else if (k === "r" || k === "R") {
      if (route && route.view) L.router.go({ view: route.view, mode: "read", section: route.section });
    } else if (k === "+" || k === "=") {
      L.camera.zoomAt(1.2, L.camera.w / 2, L.camera.h / 2);
    } else if (k === "-") {
      L.camera.zoomAt(1 / 1.2, L.camera.w / 2, L.camera.h / 2);
    }
  }

  L.ready(boot);
})(window.Loupe);
