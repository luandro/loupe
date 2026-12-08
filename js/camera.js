(function (L) {
  "use strict";

  function Camera(svg) {
    this.svg = svg;
    this.world = null;
    this.k = 1;
    this.x = 0;
    this.y = 0;
    this.w = 1;
    this.h = 1;
    this.flyReq = null;
    this.pointers = new Map();
    this.pinch = null;
    this.bind();
  }

  Camera.prototype.attach = function (world) {
    this.world = world;
    this.resize();
    this.apply();
  };

  Camera.prototype.resize = function () {
    var r = this.svg.getBoundingClientRect();
    this.w = Math.max(1, r.width);
    this.h = Math.max(1, r.height);
    this.svg.setAttribute("viewBox", "0 0 " + this.w + " " + this.h);
  };

  Camera.prototype.apply = function () {
    if (this.world) {
      this.world.setAttribute("transform",
        "translate(" + this.x.toFixed(2) + "," + this.y.toFixed(2) + ") scale(" + this.k.toFixed(4) + ")");
    }
    L.emit("camera", { k: this.k, x: this.x, y: this.y });
  };

  Camera.prototype.fit = function (bbox, pad, animate) {
    pad = pad == null ? 70 : pad;
    var bw = Math.max(bbox[2] - bbox[0], 1);
    var bh = Math.max(bbox[3] - bbox[1], 1);
    var k = L.clamp(Math.min((this.w - pad * 2) / bw, (this.h - pad * 2) / bh), 0.02, 8);
    var x = this.w / 2 - (bbox[0] + bw / 2) * k;
    var y = this.h / 2 - (bbox[1] + bh / 2) * k;
    if (animate) this.flyTo(k, x, y);
    else { this.k = k; this.x = x; this.y = y; this.apply(); }
  };

  Camera.prototype.flyTo = function (k, x, y, ms) {
    var self = this;
    if (this.flyReq) cancelAnimationFrame(this.flyReq);
    var speeds = L.data.config.payload.speedControl || {};
    var base = ms || 620;
    var dur = L.clamp(base / (L.speed ? L.speed.get() : 1), 150, 1400);
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || dur <= 1) { this.k = k; this.x = x; this.y = y; this.apply(); return; }
    var k0 = Math.log(this.k), k1 = Math.log(k);
    var x0 = this.x, y0 = this.y, t0 = performance.now();
    function step(now) {
      var u = L.clamp((now - t0) / dur, 0, 1);
      var e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      self.k = Math.exp(k0 + (k1 - k0) * e);
      self.x = x0 + (x - x0) * e;
      self.y = y0 + (y - y0) * e;
      self.apply();
      if (u < 1) self.flyReq = requestAnimationFrame(step);
    }
    this.flyReq = requestAnimationFrame(step);
  };

  Camera.prototype.screenToWorld = function (sx, sy) {
    return { x: (sx - this.x) / this.k, y: (sy - this.y) / this.k };
  };

  Camera.prototype.zoomAt = function (factor, sx, sy) {
    var k2 = L.clamp(this.k * factor, 0.02, 8);
    var f = k2 / this.k;
    this.x = sx - (sx - this.x) * f;
    this.y = sy - (sy - this.y) * f;
    this.k = k2;
    this.apply();
  };

  Camera.prototype.panBy = function (dx, dy) {
    this.x += dx;
    this.y += dy;
    this.apply();
  };

  Camera.prototype.bind = function () {
    var self = this;
    var svg = this.svg;

    svg.addEventListener("wheel", function (e) {
      e.preventDefault();
      var r = svg.getBoundingClientRect();
      var factor = Math.exp(-e.deltaY * 0.0016);
      self.zoomAt(factor, e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });

    svg.addEventListener("pointerdown", function (e) {
      if (e.target.closest(".leaf,.chapter-card,.inner-node")) return;
      svg.setPointerCapture(e.pointerId);
      self.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      self.moved = false;
      if (self.pointers.size === 2) {
        var pts = Array.from(self.pointers.values());
        self.pinch = { d: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), k: self.k };
      }
      svg.classList.add("dragging");
    });

    svg.addEventListener("pointermove", function (e) {
      var p = self.pointers.get(e.pointerId);
      if (!p) return;
      var dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (Math.abs(dx) + Math.abs(dy) > 3) { self.moved = true; L._dragged = true; }
      if (self.pointers.size === 1) {
        self.panBy(dx, dy);
      } else if (self.pointers.size === 2 && self.pinch) {
        var pts = Array.from(self.pointers.values());
        var d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        var r = svg.getBoundingClientRect();
        var cx = (pts[0].x + pts[1].x) / 2 - r.left;
        var cy = (pts[0].y + pts[1].y) / 2 - r.top;
        var target = self.pinch.k * (d / Math.max(self.pinch.d, 1));
        self.zoomAt(target / self.k, cx, cy);
      }
    });

    function up(e) {
      self.pointers.delete(e.pointerId);
      if (self.pointers.size < 2) self.pinch = null;
      if (!self.pointers.size) svg.classList.remove("dragging");
    }
    svg.addEventListener("pointerup", up);
    svg.addEventListener("pointercancel", up);

    if (window.ResizeObserver) {
      new ResizeObserver(function () { self.resize(); }).observe(svg);
    } else {
      window.addEventListener("resize", function () { self.resize(); });
    }
  };

  L.Camera = Camera;
})(window.Loupe);
