(function (L) {
  "use strict";
  // Live state contract (one snapshot):
  // { source, revision, observedAt, loops: { <loop>: {
  //     status: "running"|"waiting"|"done"|"idle"|"blocked"|"unknown",
  //     counts: { queued, running, blocked } | null,
  //     currentItem, lastEvent, artifacts: [], actions: [] } }, events: [] }
  var state = { mode: "none", loops: {}, events: [] };
  var pollUrl = null;
  var timer = null;

  function ingest(snapshot) {
    state = Object.assign({ mode: "file" }, snapshot || {});
    state.loops = (snapshot && (snapshot.loops || snapshot.stages)) || {};
    state.events = (snapshot && snapshot.events) || [];
    L.emit("live", state);
  }

  function loadScript() {
    var old = document.getElementById("live-state");
    if (old) old.parentNode.removeChild(old);
    var s = document.createElement("script");
    s.id = "live-state";
    s.src = "state/latest.js" + (location.protocol === "file:" ? "" : "?t=" + Date.now());
    s.onerror = function () {
      // No snapshot: keep the overlay hidden. Never invent state.
      state = { mode: "none", loops: {}, events: [] };
      L.emit("live", state);
    };
    document.body.appendChild(s);
  }

  function poll(url) {
    pollUrl = url;
    refresh();
    timer = setInterval(refresh, 5000);
  }

  function refresh() {
    if (!pollUrl) { loadScript(); return; }
    fetch(pollUrl, { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (data) {
      state = Object.assign({ mode: "live" }, data);
      state.loops = data.loops || {};
      L.emit("live", state);
    }).catch(function () {
      // Keep the last observation but mark it stale; never invent success.
      var stale = Object.assign({}, state, { mode: "stale" });
      L.emit("live", stale);
    });
  }

  function init() {
    var q = location.hash.indexOf("?") >= 0 ? location.hash.slice(location.hash.indexOf("?") + 1) : "";
    var url = new URLSearchParams(q).get("live");
    if (url && /^https?:/.test(url) && location.protocol !== "file:") poll(url);
    else { loadScript(); timer = setInterval(loadScript, 10000); }
  }

  L.live = {
    init: init,
    ingest: ingest,
    state: function () { return state; },
    refresh: refresh,
    stop: function () { clearInterval(timer); timer = null; }
  };
})(window.Loupe);
