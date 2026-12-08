(function (L) {
  "use strict";
  var cfg, bar, listEl, playBtn, stepBtn, scrub, timeEl, captionEl;
  var flow = null, segments = [], total = 0, t = 0, playing = false;
  var raf = null, last = 0, token = null, pulses = [], currentView = null, activeSeg = -1;

  function init() {
    cfg = L.data.config.payload;
    bar = L.$("#flowbar");
    listEl = L.$("#flowlist");
    playBtn = L.$("#flowplay");
    stepBtn = L.$("#flowstep");
    scrub = L.$("#flowscrub");
    timeEl = L.$("#flowtime");
    captionEl = L.$("#flowcaption");
    if (!bar) return;
    playBtn.addEventListener("click", toggle);
    stepBtn.addEventListener("click", nextDwell);
    scrub.addEventListener("input", function () {
      pause();
      seek(total * parseFloat(scrub.value) / 1000);
    });
    L.on("rendered", setView);
    L.on("locale", function () { renderList(); caption(); });
  }

  function animationsFor(view) {
    return (cfg.animations || []).filter(function (a) { return a.view === view; });
  }

  function setView(route) {
    if (!bar) return;
    var anims = (L.graph.isMapMode && L.graph.isMapMode()) ? [] : animationsFor(route.view);
    bar.hidden = !anims.length;
    if (route.view !== currentView) {
      currentView = route.view;
      stop();
      if (token) { token.remove(); token = null; }
      clearPulses();
    }
    renderList(anims);
    if (!anims.length) { flow = null; return; }
    var wanted = route.params && route.params.get("flow");
    var pick = anims.find(function (a) { return a.id === wanted; }) || anims[0];
    if (!flow || flow.id !== pick.id) {
      load(pick);
      var start = route.params && parseFloat(route.params.get("t"));
      if (!isNaN(start)) { pause(); seek(start); }
      else play();
    }
  }

  function renderList(anims) {
    if (!listEl) return;
    anims = anims || animationsFor(currentView);
    listEl.innerHTML = "";
    anims.forEach(function (a) {
      var b = L.el("button", { "data-id": a.id, type: "button" }, L.t(a.title, null, a.id));
      if (flow && flow.id === a.id) b.className = "active";
      b.addEventListener("click", function () { play(a.id); });
      listEl.appendChild(b);
    });
  }

  function load(a) {
    flow = a;
    segments = [];
    var clock = 0;
    a.steps.forEach(function (s) {
      if (s.at) {
        segments.push({ kind: "at", node: s.at, t0: clock, t1: clock + (s.dwell || 0.5) });
        clock += s.dwell || 0.5;
      } else if (s.edge) {
        segments.push({ kind: "edge", from: s.edge[0], to: s.edge[1], t0: clock, t1: clock + (s.travel || 0.5) });
        clock += s.travel || 0.5;
      } else if (s.jump) {
        segments.push({ kind: "jump", node: s.jump, t0: clock, t1: clock });
      }
    });
    total = clock;
    t = 0;
    activeSeg = -1;
    if (!token) token = L.graph.addToken();
    update();
  }

  function play(id) {
    if (id && (!flow || flow.id !== id)) {
      var a = animationsFor(currentView).find(function (x) { return x.id === id; });
      if (!a) return;
      load(a);
    }
    if (!flow) return;
    playing = true;
    last = performance.now();
    if (playBtn) playBtn.textContent = "❚❚";
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
  }

  function pause() {
    playing = false;
    cancelAnimationFrame(raf);
    if (playBtn) playBtn.textContent = "▶";
    syncUrl();
  }

  function toggle() { playing ? pause() : play(); }

  function nextDwell() {
    var next = segments.find(function (s) { return s.kind === "at" && s.t0 > t + 0.001; });
    pause();
    seek(next ? next.t0 : total);
  }

  function seek(v) {
    t = L.clamp(v, 0, total);
    update();
  }

  function tick(now) {
    if (!playing) return;
    var dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    t += dt * L.speed.get();
    if (t >= total) {
      if (flow && flow.loop) t = t % total;
      else { t = total; update(); pause(); return; }
    }
    update();
    raf = requestAnimationFrame(tick);
  }

  function segAt(time) {
    for (var i = 0; i < segments.length; i++) {
      if (time >= segments[i].t0 && time <= segments[i].t1) return i;
    }
    return segments.length - 1;
  }

  function update() {
    if (!flow) return;
    var i = segAt(t);
    var seg = segments[i];
    if (!seg) return;
    if (i !== activeSeg) {
      activeSeg = i;
      clearPulses();
      if (seg.kind === "at") {
        var p = L.graph.pulse(currentView, seg.node, "stage-pulse");
        if (p) { p.classList.add("on"); pulses.push(p); }
        if ((flow.focus || []).some(function (f) { return f.node === seg.node; })) {
          var fp = L.graph.pulse(currentView, seg.node, "focus-pulse");
          if (fp) { fp.classList.add("on"); pulses.push(fp); }
        }
      }
    }
    var pos = null;
    if (seg.kind === "at" || seg.kind === "jump") {
      pos = L.graph.nodePos(currentView, seg.node);
    } else if (seg.kind === "edge") {
      var a = L.graph.nodePos(currentView, seg.from);
      var b = L.graph.nodePos(currentView, seg.to);
      if (a && b) {
        var u = (t - seg.t0) / Math.max(seg.t1 - seg.t0, 1e-6);
        pos = { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
      }
    }
    if (token && pos) token.setAttribute("transform", "translate(" + pos.x + "," + pos.y + ")");
    if (scrub) scrub.value = total ? (t / total) * 1000 : 0;
    if (timeEl) timeEl.textContent = t.toFixed(1) + "s";
    caption();
  }

  function caption() {
    if (!captionEl || !flow) return;
    var caps = flow.captions || [];
    var text = "";
    caps.forEach(function (c) { if (c.at <= t) text = c.text; });
    captionEl.textContent = text ? L.t(text, null, text) : "";
  }

  function clearPulses() {
    pulses.forEach(function (p) { p.remove(); });
    pulses = [];
  }

  function stop() {
    pause();
    t = 0;
    if (scrub) scrub.value = 0;
    if (timeEl) timeEl.textContent = "0.0s";
  }

  function syncUrl() {
    if (!flow || !currentView) return;
    var params = new URLSearchParams(L.router.current && L.router.current.params ? L.router.current.params.toString() : "");
    params.set("flow", flow.id);
    params.set("t", t.toFixed(2));
    try {
      history.replaceState(null, "", location.href.split("#")[0] + "#/v/" + currentView + "?" + params.toString());
    } catch (e) { /* file:// with a <base> can reject history writes */ }
  }

  L.player = { init: init, play: play, pause: pause, toggle: toggle, seek: seek };
})(window.Loupe);
