(function (L) {
  "use strict";
  var host, shadow, sheet;
  var EXTRA = "\n:host { display: block; }\n.page { max-width: none; margin: 0; padding: 12px 30px 70px; }\n" +
    ".badge { display: inline-block; font-size: 10px; border-radius: 999px; padding: 1px 7px; margin-left: 6px; }\n" +
    ".badge.missing { background: #fde2e1; color: #8a1c15; }\n" +
    ".badge.stale { background: #fdf0d5; color: #7a4a00; }\n" +
    ".loupe-note { color: #5d6875; font-size: 12px; margin: 0 0 10px; }\n";

  function init() {
    host = L.$("#reader");
    if (!host) return;
    shadow = host.attachShadow({ mode: "open" });
    sheet = new CSSStyleSheet();
    sheet.replaceSync((L.data.css.payload || "") + EXTRA);
    shadow.adoptedStyleSheets = [sheet];
    shadow.addEventListener("click", onClick);
  }

  function onClick(e) {
    var a = e.target.closest && e.target.closest("a");
    if (!a) return;
    var href = a.getAttribute("href") || "";
    var m = href.match(/^(\d\d)-[a-z0-9-]+\.html(?:#(.*))?$/);
    if (m) {
      e.preventDefault();
      L.router.go({ view: m[1], mode: m[2] ? "read" : "graph", section: m[2] || null });
      return;
    }
    if (href.charAt(0) === "#") {
      e.preventDefault();
      scrollTo(href.slice(1));
      return;
    }
    if (/^https?:/.test(href)) return;
    if (href) { e.preventDefault(); window.open(a.href, "_blank"); }
  }

  function scrollTo(sectionId) {
    var target = shadow.getElementById(sectionId);
    if (target) target.scrollIntoView({ block: "start" });
  }

  function open(chapterId, sectionId) {
    if (!shadow) return;
    var locale = L.i18n.get();
    var map = L.data.content.map[locale] || L.data.content.map.en;
    var content = map[chapterId] || L.data.content.map.en[chapterId];
    if (!content) return;
    var wrapper = document.createElement("div");
    wrapper.className = "page";
    wrapper.innerHTML = content.html;
    var stale = content.sections.filter(function (s) { return s.status && s.status !== "ok"; });
    if (stale.length && locale !== "en") {
      var note = document.createElement("p");
      note.className = "loupe-note";
      note.textContent = L.t("ui.translation.missing", null, "Some sections are not translated") +
        ": " + stale.map(function (s) { return s.id + " (" + s.status + ")"; }).join(", ");
      wrapper.insertBefore(note, wrapper.firstChild);
    }
    shadow.innerHTML = "";
    shadow.appendChild(wrapper);
    host.setAttribute("data-chapter", chapterId);
    host.setAttribute("data-locale", locale);
    host.setAttribute("data-sections", content.sections.length);
    host.setAttribute("data-translated", content.sections.filter(function (s) { return !s.status || s.status === "ok"; }).length);
    var title = L.$("#readertitle");
    if (title) title.textContent = L.t("chapter." + chapterId + ".title", null, content.title);
    if (sectionId) setTimeout(function () { scrollTo(sectionId); }, 0);
  }

  L.reader = { init: init, open: open, scrollTo: scrollTo };
})(window.Loupe);
