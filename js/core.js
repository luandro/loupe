window.Loupe = window.Loupe || {};
(function (L) {
  "use strict";
  L.version = "1.0.0";
  L.data = {};

  // Registrars used by the generated build/*.js bundles.
  L.data.config = function (payload) { L.data.config.payload = payload; };
  L.data.graph = function (payload) { L.data.graph.payload = payload; };
  L.data.map = function (payload) { L.data.map.payload = payload; };
  L.data.content = function (payload) {
    L.data.content.map = L.data.content.map || {};
    L.data.content.map[payload.locale] = payload.chapters;
  };
  L.data.i18n = function (payload) { L.data.i18n.payload = payload; };
  L.data.extensions = function (payload) { L.data.extensions.payload = payload; };
  L.data.css = function (payload) { L.data.css.payload = payload; };

  L.events = {};
  L.on = function (name, fn) { (L.events[name] = L.events[name] || []).push(fn); };
  L.emit = function (name, detail) {
    (L.events[name] || []).forEach(function (fn) {
      try { fn(detail); } catch (e) { console.error("Loupe event " + name, (e && e.stack) || e); }
    });
  };

  L.$ = function (sel, root) { return (root || document).querySelector(sel); };
  L.$$ = function (sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  };
  L.esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  };
  L.ns = function (tag) { return document.createElementNS("http://www.w3.org/2000/svg", tag); };
  L.attr = function (el, attrs) {
    Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    return el;
  };
  L.el = function (tag, attrs, text) {
    var el = document.createElement(tag);
    if (attrs) L.attr(el, attrs);
    if (text != null) el.textContent = text;
    return el;
  };
  L.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  L.debounce = function (fn, ms) {
    var t;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms);
    };
  };
  window.addEventListener("error", function (e) {
    var el = L.$("#statusleft");
    if (el) { el.textContent = "Error: " + (e.message || e); el.style.color = "#b42318"; }
  });
  L.ready = function (fn) {
    if (document.readyState !== "loading") fn();
    else document.addEventListener("DOMContentLoaded", fn);
  };
  L.toast = function (msg) {
    var el = L.$("#toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(L._toast);
    L._toast = setTimeout(function () { el.hidden = true; }, 2200);
  };
  L.copy = function (text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { L.toast("Copied"); });
    } else {
      var ta = L.el("textarea", null, text);
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      L.toast("Copied");
    }
  };
})(window.Loupe);
