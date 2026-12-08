(function (L) {
  "use strict";

  function parse(hash) {
    var raw = String(hash == null ? location.hash : hash).replace(/^#/, "");
    var q = "";
    var qi = raw.indexOf("?");
    if (qi >= 0) { q = raw.slice(qi + 1); raw = raw.slice(0, qi); }
    var params = new URLSearchParams(q);
    var seg = raw.split("/").filter(Boolean);
    var r = { view: null, mode: "graph", section: null, node: null, params: params, raw: raw };
    if (seg[0] === "v" && seg[1]) {
      r.view = seg[1];
      if (seg[2] === "read") { r.mode = "read"; if (seg[3]) r.section = seg[3]; }
      if (seg[2] === "n" && seg[3]) { r.node = seg[3]; }
    }
    return r;
  }

  L.router = {
    current: null,
    parse: parse,
    href: function (route) {
      var s = "#/";
      if (route.view) s += "v/" + route.view;
      if (route.mode === "read") s += "/read" + (route.section ? "/" + route.section : "");
      if (route.node) s += "/n/" + route.node;
      return s;
    },
    go: function (route, replace) {
      var href = typeof route === "string" ? route : L.router.href(route);
      if (replace) history.replaceState(null, "", href);
      else if (location.hash !== href) { location.hash = href; return; }
      L.router.current = parse(href);
      L.emit("route", L.router.current);
    },
    init: function () {
      window.addEventListener("hashchange", function () {
        L.router.current = parse();
        L.emit("route", L.router.current);
      });
      try {
        if (!location.hash) history.replaceState(null, "", location.href.split("#")[0] + "#/");
      } catch (e) {
        location.hash = "#/";
      }
      L.router.current = parse();
    }
  };
})(window.Loupe);
