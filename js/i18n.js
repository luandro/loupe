(function (L) {
  "use strict";
  var dict = L.data.i18n.payload || {};
  var cfg = L.data.config.payload.locales;
  var locale = cfg.default;

  function lookup(key) {
    var lang = dict[locale] || {};
    var fallback = dict[cfg.fallback] || {};
    return lang[key] != null ? lang[key] : fallback[key];
  }

  L.i18n = {
    locales: cfg.available,
    get: function () { return locale; },
    set: function (loc) {
      if (cfg.available.indexOf(loc) < 0) loc = cfg.default;
      locale = loc;
      document.documentElement.lang = loc;
      var btn = L.$("#lang");
      if (btn) btn.textContent = loc === "pt-BR" ? "PT" : "EN";
      L.applyI18n();
      L.emit("locale", loc);
    },
    toggle: function () {
      L.i18n.set(locale === "en" ? "pt-BR" : "en");
    },
    t: function (key, params, fallback) {
      var s = lookup(key);
      if (s == null) s = fallback != null ? fallback : key;
      if (params) {
        s = String(s).replace(/\{(\w+)\}/g, function (_, k) {
          return params[k] != null ? params[k] : "{" + k + "}";
        });
      }
      return s;
    }
  };
  L.t = L.i18n.t;

  L.applyI18n = function (root) {
    L.$$("[data-i18n]", root || document).forEach(function (el) {
      el.textContent = L.t(el.getAttribute("data-i18n"));
    });
    L.$$("[data-i18n-placeholder]", root || document).forEach(function (el) {
      el.setAttribute("placeholder", L.t(el.getAttribute("data-i18n-placeholder")));
    });
    var search = L.$("#search");
    if (search) search.setAttribute("placeholder", L.t("ui.search"));
  };
})(window.Loupe);
