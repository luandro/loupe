(function () {
  var results = [];
  function check(name, ok, detail) {
    results.push({ name: name, ok: !!ok, detail: detail == null ? "" : String(detail) });
  }
  function report() {
    var pass = results.filter(function (r) { return r.ok; }).length;
    document.getElementById("smoke").textContent = results.map(function (r) {
      return (r.ok ? "PASS " : "FAIL ") + r.name + (r.detail ? " :: " + r.detail : "");
    }).join("\n");
    document.title = (pass === results.length ? "PASS " : "FAIL ") + pass + "/" + results.length;
  }
  function steps(list, done) {
    var i = 0;
    function next() {
      if (i >= list.length) return done();
      var fn = list[i++];
      try { fn(next); } catch (e) { check("exception in step " + i, false, e.message); next(); }
    }
    next();
  }

  window.addEventListener("load", function () {
    setTimeout(function () {
      steps([
        function (next) {
          check("14 chapter cards", document.querySelectorAll(".chapter-card").length === 14,
                document.querySelectorAll(".chapter-card").length);
          check("188+ leaves", document.querySelectorAll(".leaf").length >= 188,
                document.querySelectorAll(".leaf").length);
          check("outline starts with 5 zone roots",
                document.querySelectorAll('#outline [role="treeitem"]').length === 5,
                document.querySelectorAll('#outline [role="treeitem"]').length);
          check("script extension activated",
                Loupe.ext.activeIds().indexOf("sf.session-marks") >= 0,
                JSON.stringify(Loupe.ext.activeIds()));
          var leaf = document.querySelector('.leaf[data-target="chapter:01"]');
          check("00 has a leaf pointing at 01", !!leaf);
          if (leaf) leaf.dispatchEvent(new MouseEvent("click", { bubbles: true }));
          check("leaf click sets the 01 route", location.hash.indexOf("#/v/01") === 0, location.hash);
          setTimeout(next, 150);
        },
        function (next) {
          var sel = document.querySelector(".chapter-card.selected");
          check("graph focuses 01", sel && sel.dataset.id === "01", sel && sel.dataset.id);
          check("01 inner nodes render", document.querySelectorAll(".inner-node").length === 10,
                document.querySelectorAll(".inner-node").length);
          Loupe.a11y.expand("zone-control");
          Loupe.a11y.expand("chapter-01");
          var count = document.querySelectorAll('#outline [role="treeitem"]').length;
          check("outline expands chapter 01 into nodes and leaves", count > 30, count);
          Loupe.router.go({ view: "01", mode: "read", section: "ledger" });
          setTimeout(next, 150);
        },
        function (next) {
          var r = document.getElementById("reader");
          check("reader opened 01", r.getAttribute("data-chapter") === "01", r.getAttribute("data-chapter"));
          check("reader has 13 sections", r.getAttribute("data-sections") === "13", r.getAttribute("data-sections"));
          check("reader shadow content mounted",
                r.shadowRoot && r.shadowRoot.textContent.length > 1000,
                r.shadowRoot ? r.shadowRoot.textContent.length : "no shadow");
          check("reader title localised",
                document.getElementById("readertitle").textContent === "Contracts and state",
                document.getElementById("readertitle").textContent);
          Loupe.speed.set(2);
          check("speed control sets 2x", Loupe.speed.get() === 2, Loupe.speed.get());
          Loupe.i18n.toggle();
          check("language toggles to pt-BR", Loupe.i18n.get() === "pt-BR", Loupe.i18n.get());
          check("pt-BR string served", Loupe.t("ui.reader") === "Ler", Loupe.t("ui.reader"));
          Loupe.i18n.toggle();
          Loupe.speed.set(0.5);
          Loupe.router.go({ view: "01", node: "TX" });
          setTimeout(next, 150);
        },
        function (next) {
          check("inspector shows the script extension section",
                document.getElementById("inspector").textContent.indexOf("Session marks") >= 0,
                document.getElementById("inspector").textContent.slice(0, 120));
          Loupe.router.go({ view: "00" });
          setTimeout(next, 150);
        },
        function (next) {
          Loupe.player.play("00-github-feature");
          Loupe.player.seek(5);
          var tok = document.querySelector(".flow-token");
          check("flow token rendered", !!tok && /translate/.test(tok.getAttribute("transform") || ""),
                tok && tok.getAttribute("transform"));
          check("flow caption localised", document.getElementById("flowcaption").textContent.length > 10,
                document.getElementById("flowcaption").textContent);
          var ext = Loupe.data.extensions.payload || [];
          check("two extensions loaded", ext.length === 2, ext.length);
          next();
        }
      ], report);
    }, 300);
  });
})();
