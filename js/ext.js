(function (L) {
  "use strict";
  var registry = {}, active = {}, failures = {}, booted = false;

  function emitTo(state, name, detail) {
    (state.listeners[name] || []).forEach(function (fn) {
      try { fn(detail); } catch (e) { console.error("extension listener", e); }
    });
  }

  function makeApi(def, state) {
    var api = {
      id: def.id,
      version: def.version || "0.0.0",
      t: function (key, params) { return L.t("ext." + def.id + "." + key, params); },
      on: function (name, fn) { (state.listeners[name] = state.listeners[name] || []).push(fn); },
      addInspectorSection: function (sec) { state.sections.push(sec); },
      addCommand: function (id, fn) { state.commands[id] = fn; },
      runCommand: function (id) { if (state.commands[id]) state.commands[id](api); },
      log: function () {
        console.log.apply(console, ["[" + def.id + "]"].concat(Array.prototype.slice.call(arguments)));
      }
    };
    return Object.freeze(api);
  }

  function activate(id) {
    var def = registry[id];
    if (!booted || !def || active[id] || failures[id]) return;
    var state = { id: id, listeners: {}, sections: [], commands: {} };
    var api = makeApi(def, state);
    try {
      def.activate(api);
      active[id] = state;
      L.emit("extensions", L.ext.activeIds());
    } catch (e) {
      failures[id] = e.message;
      console.error("Loupe extension " + id, e);
    }
  }

  L.ext = {
    register: function (id, entry) { registry[id] = entry; activate(id); },
    load: function (defs) {
      (defs || []).forEach(function (def) {
        if (!def.enabled || def.error || !def.main) return;
        var s = document.createElement("script");
        s.src = def.main;
        s.async = false;
        s.onerror = function () { failures[def.id] = "script failed to load"; };
        document.body.appendChild(s);
      });
    },
    activateAll: function () { booted = true; Object.keys(registry).forEach(activate); },
    emit: function (name, detail) {
      Object.keys(active).forEach(function (id) { emitTo(active[id], name, detail); });
    },
    activeIds: function () { return Object.keys(active); },
    sections: function (id) { return active[id] ? active[id].sections : []; },
    failures: function () { return failures; }
  };
})(window.Loupe);
