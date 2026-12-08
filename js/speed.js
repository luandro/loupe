(function (L) {
  "use strict";
  var cfg = L.data.config.payload.speedControl;
  var value = cfg.default;

  function fromSource() {
    var q = location.hash.indexOf("?");
    var params = new URLSearchParams(q >= 0 ? location.hash.slice(q + 1) : "");
    var url = parseFloat(params.get(cfg.urlParam));
    if (!isNaN(url)) return url;
    try {
      var ls = parseFloat(localStorage.getItem(cfg.storageKey));
      if (!isNaN(ls)) return ls;
    } catch (e) { /* private mode */ }
    return cfg.default;
  }

  L.speed = {
    cfg: cfg,
    get: function () { return value; },
    set: function (v, silent) {
      value = L.clamp(parseFloat(v) || cfg.default, cfg.min, cfg.max);
      document.documentElement.style.setProperty("--loupe-speed", value);
      if (!silent) {
        try { localStorage.setItem(cfg.storageKey, value); } catch (e) { /* ignore */ }
      }
      var input = L.$("#speed"), out = L.$("#speedval");
      if (input && Math.abs(parseFloat(input.value) - value) > 1e-9) input.value = value;
      if (out) out.textContent = value + "×";
      L.emit("speed", value);
    },
    init: function () {
      var input = L.$("#speed");
      if (input) {
        input.min = cfg.min; input.max = cfg.max; input.step = cfg.step;
        input.addEventListener("input", function () { L.speed.set(input.value); });
      }
      L.speed.set(fromSource(), true);
    }
  };
})(window.Loupe);
