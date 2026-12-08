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
          check("map renders 29 nodes",
                document.querySelectorAll('#graph [data-node]').length === 29,
                document.querySelectorAll('#graph [data-node]').length);
          check("map SVG is embedded", !!document.querySelector("#graph .layer-map svg"));
          check("cloud left the primary view",
                document.querySelector(".layer-nodes").style.display === "none",
                document.querySelector(".layer-nodes").style.display);
          check("outline starts with 5 zone roots",
                document.querySelectorAll('#outline [role="treeitem"]').length === 5,
                document.querySelectorAll('#outline [role="treeitem"]').length);
          check("script extension activated",
                Loupe.ext.activeIds().indexOf("sf.session-marks") >= 0,
                JSON.stringify(Loupe.ext.activeIds()));
          check("dashboard renders 7 loops",
                document.querySelectorAll("#dashboard .stage-card").length === 7,
                document.querySelectorAll("#dashboard .stage-card").length);
          var dataNode = document.querySelector('#graph [data-node="data"]');
          check("map has the data node", !!dataNode);
          if (dataNode) dataNode.dispatchEvent(new MouseEvent("click", { bubbles: true }));
          check("node click routes to 01", location.hash.indexOf("#/v/01") === 0, location.hash);
          setTimeout(next, 150);
        },
        function (next) {
          check("chapter view renders inner nodes",
                document.querySelectorAll(".inner-node").length === 10,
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
          Loupe.router.go({ view: "00" });
          setTimeout(next, 150);
        },
        function (next) {
          Loupe.live.ingest({
            observedAt: "2026-12-08T10:00:00Z",
            loops: { build: { status: "running", counts: { running: 3, queued: 1, blocked: 0 },
                              currentItem: "lane 2", lastEvent: "verified" } }
          });
          var badge = document.querySelector('[data-badge="build"]');
          check("live badge on the map", !!badge, badge && badge.textContent);
          var buildNode = document.querySelector('#graph [data-node="build"]');
          if (buildNode) buildNode.dispatchEvent(new MouseEvent("click", { bubbles: true }));
          var open = document.querySelector("#dashboard .stage-row.open");
          check("loop drills down",
                !!open && open.textContent.indexOf("candidate commit") >= 0,
                open && open.textContent.slice(0, 90));
          check("loop shows a diagram", !!(open && open.querySelector("img")));
          check("map flowbar lists 3 flows",
                document.querySelectorAll("#flowlist button").length === 3,
                document.querySelectorAll("#flowlist button").length);
          Loupe.player.play("00-github-feature");
          Loupe.player.seek(1.0);
          var tok = document.querySelector(".flow-token");
          var t1 = tok && tok.getAttribute("transform");
          Loupe.player.seek(3.2);
          var t2 = tok && tok.getAttribute("transform");
          check("token follows the map's real edges", !!t1 && !!t2 && t1 !== t2, t1 + " -> " + t2);
          var ep = Loupe.graph.edgePoint("00", "sources", "intake", 0.5);
          check("map edge geometry exposed", !!ep && isFinite(ep.x), ep && ep.x + "," + ep.y);
          Loupe.router.go({ view: "01" });
          setTimeout(next, 150);
        },
        function (next) {
          Loupe.player.play("01-intent-commit");
          Loupe.player.seek(2);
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
