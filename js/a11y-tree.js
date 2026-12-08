(function (L) {
  "use strict";
  var root, btn, items = [], byId = {}, flat = [], expanded = {}, selected = null;

  function init() {
    root = L.$("#outline");
    btn = L.$("#outlineBtn");
    if (!root) return;
    build();
    render();
    root.addEventListener("keydown", onKey);
    root.addEventListener("click", onClick);
    if (btn) btn.addEventListener("click", togglePanel);
    L.on("route", function (r) {
      selected = r.view ? "chapter-" + r.view : null;
      render();
    });
    L.on("locale", function () { build(); render(); });
  }

  function build() {
    var g = L.data.graph.payload;
    items = Object.keys(g.zones).map(function (zone) {
      return {
        id: "zone-" + zone, kind: "zone", label: L.t("zone." + zone, null, zone),
        children: g.chapters.filter(function (c) { return c.zone === zone; }).map(function (ch) {
          var kids = g.views[ch.id].nodes.map(function (n) {
            return { id: "node-" + ch.id + "-" + n.id, kind: "node", label: n.label,
                     target: n.href, route: n.href ? null : { view: ch.id, node: n.id } };
          }).concat(g.views[ch.id].leaves.map(function (leaf) {
            return { id: leaf.id, kind: leaf.kind, label: leaf.label, target: leaf.target };
          }));
          return { id: "chapter-" + ch.id, kind: "chapter",
                   label: ch.id + " · " + L.t(ch.titleKey, null, ch.title),
                   route: { view: ch.id }, children: kids };
        })
      };
    });
    byId = {};
    (function walk(list) {
      list.forEach(function (it) { byId[it.id] = it; if (it.children) walk(it.children); });
    })(items);
  }

  function flatten(list, depth, out) {
    list.forEach(function (it) {
      out.push({ it: it, depth: depth });
      if (expanded[it.id] && it.children) flatten(it.children, depth + 1, out);
    });
  }

  function render() {
    flat = [];
    flatten(items, 1, flat);
    root.innerHTML = flat.map(function (row) {
      var it = row.it;
      var hasKids = it.children && it.children.length;
      var sel = it.id === selected;
      return '<div role="treeitem" tabindex="' + (sel ? 0 : -1) + '" aria-level="' + row.depth + '"' +
        (hasKids ? ' aria-expanded="' + !!expanded[it.id] + '"' : "") +
        (sel ? ' aria-selected="true"' : "") +
        ' data-id="' + L.esc(it.id) + '" class="' + it.kind + (sel ? " sel" : "") + '">' +
        (hasKids ? '<span class="tw">' + (expanded[it.id] ? "▾" : "▸") + "</span> " : "") +
        L.esc(it.label) + "</div>";
    }).join("");
  }

  function focusItem(id) {
    var el = root.querySelector('[data-id="' + id + '"]');
    if (!el) return;
    Array.prototype.forEach.call(root.querySelectorAll('[role="treeitem"]'), function (n) { n.tabIndex = -1; });
    el.tabIndex = 0;
    el.focus();
  }

  function onKey(e) {
    var cur = e.target.closest('[role="treeitem"]');
    if (!cur) return;
    var id = cur.dataset.id;
    var idx = flat.findIndex(function (row) { return row.it.id === id; });
    var it = byId[id];
    if (e.key === "ArrowDown") { e.preventDefault(); if (flat[idx + 1]) focusItem(flat[idx + 1].it.id); }
    else if (e.key === "ArrowUp") { e.preventDefault(); if (flat[idx - 1]) focusItem(flat[idx - 1].it.id); }
    else if (e.key === "Home") { e.preventDefault(); focusItem(flat[0].it.id); }
    else if (e.key === "End") { e.preventDefault(); focusItem(flat[flat.length - 1].it.id); }
    else if (e.key === "ArrowRight") {
      e.preventDefault();
      if (it.children && it.children.length) {
        if (!expanded[id]) { expanded[id] = true; render(); focusItem(id); }
        else focusItem(it.children[0].id);
      }
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      if (expanded[id]) { expanded[id] = false; render(); focusItem(id); }
      else {
        var parent = flat.filter(function (row) { return row.depth === flat[idx].depth - 1 && flat.indexOf(row) < idx; }).pop();
        if (parent) focusItem(parent.it.id);
      }
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      activate(it);
    }
  }

  function onClick(e) {
    var cur = e.target.closest('[role="treeitem"]');
    if (!cur) return;
    var it = byId[cur.dataset.id];
    if (!it) return;
    if (it.children && it.children.length && !expanded[it.id]) {
      expanded[it.id] = true;
      render();
      focusItem(it.id);
    } else {
      activate(it);
    }
  }

  function activate(it) {
    if (!it) return;
    if (it.route) L.router.go(it.route);
    else if (it.target) L.graph.follow(it.target);
  }

  function togglePanel() {
    var open = document.body.classList.toggle("outline-open");
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) {
      var first = root.querySelector('[role="treeitem"]');
      if (first) first.focus();
    }
  }

  L.a11y = { init: init, render: render, expand: function (id) { expanded[id] = true; render(); } };
})(window.Loupe);
