(function (L) {
  "use strict";
  var input, box, index = [], results = [], cursor = -1;

  function init() {
    input = L.$("#search");
    box = L.$("#searchresults");
    if (!input) return;
    build();
    input.addEventListener("input", function () { query(input.value); });
    input.addEventListener("focus", function () { if (input.value) query(input.value); });
    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
      else if (e.key === "Enter") { e.preventDefault(); if (results[cursor]) go(results[cursor]); }
      else if (e.key === "Escape") { close(); input.blur(); }
    });
    document.addEventListener("click", function (e) {
      if (!e.target.closest || !e.target.closest("#searchwrap")) close();
    });
    L.on("locale", function () { build(); query(input.value); });
  }

  function build() {
    var graph = L.data.graph.payload;
    index = [];
    graph.chapters.forEach(function (ch) {
      var title = L.t(ch.titleKey, null, ch.title);
      index.push({ kind: "chapter", label: title, hint: ch.id, route: { view: ch.id } });
      graph.views[ch.id].nodes.forEach(function (n) {
        index.push({ kind: "node", label: n.label, hint: ch.id, route: n.href ? null : { view: ch.id, node: n.id }, target: n.href });
      });
      graph.views[ch.id].leaves.forEach(function (leaf) {
        index.push({ kind: leaf.kind, label: leaf.label, hint: ch.id, target: leaf.target });
      });
    });
  }

  function query(q) {
    q = q.trim().toLowerCase();
    if (!q) { close(); return; }
    results = index.filter(function (it) {
      return it.label.toLowerCase().indexOf(q) >= 0 || it.hint.toLowerCase().indexOf(q) >= 0;
    }).slice(0, 14);
    cursor = results.length ? 0 : -1;
    render();
  }

  function render() {
    if (!box) return;
    box.innerHTML = "";
    results.forEach(function (it, i) {
      var b = L.el("button", { type: "button" }, it.label);
      b.appendChild(L.el("span", { class: "kind" }, it.hint + " · " + it.kind));
      if (i === cursor) b.className = "sel";
      b.addEventListener("click", function () { go(it); });
      box.appendChild(b);
    });
    box.hidden = !results.length;
  }

  function move(d) {
    if (!results.length) return;
    cursor = (cursor + d + results.length) % results.length;
    render();
    var sel = L.$("#searchresults .sel");
    if (sel) sel.scrollIntoView({ block: "nearest" });
  }

  function go(it) {
    if (it.target) L.graph.follow(it.target);
    else if (it.route) L.router.go(it.route);
    close();
    input.blur();
  }

  function close() { if (box) { box.hidden = true; box.innerHTML = ""; } results = []; cursor = -1; }

  L.search = { init: init, close: close };
})(window.Loupe);
