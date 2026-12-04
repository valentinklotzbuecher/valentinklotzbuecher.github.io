/* The figures of the helpline tour. Plain JavaScript, no library.

   The page holds boxes, <div class="hl-fig" data-fig="...">, with a line
   of text for a reader without scripts. This script reads the tour's data
   (helplines.json, made by _build/make-data.py), draws a figure into each
   box and lets the figures of the tours follow the story. A step of a tour
   names what its figure shows in attributes of its focus span, which
   closeread copies to the step's box:

     line, age   which helpline, which age group (a figure's scene)
     mark        the lines or rows the step is about
     upto        the date up to which the lines are drawn
     at          a date to mark on the plot
     note        values to name: a date, or line@date
     show        the bars: shares "before", or their "change"

   A figure draws in as its step comes up the screen: a line runs from where
   the step before left it to the date the step names. With reduced motion
   it is there at once. */
(function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep',
    'Oct', 'Nov', 'Dec'];
  var calm = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var serial = 0;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function ease(t) { return t * t * (3 - 2 * t); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function list(s) {
    return (s || '').split(',').map(function (x) { return x.trim(); })
      .filter(Boolean);
  }

  function S(name, attrs, parent) {
    var el = document.createElementNS(NS, name);
    for (var k in attrs) el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el);
    return el;
  }

  function H(name, cls, parent, text) {
    var el = document.createElement(name);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    if (parent) parent.appendChild(el);
    return el;
  }

  function empty(el) { while (el.firstChild) el.removeChild(el.firstChild); }

  // '2020-04-15' or '2020-04' as a moment
  function day(s) {
    return Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +(s.slice(8, 10) || 1));
  }
  function fmtDay(ms) {
    var d = new Date(ms);
    return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
  }
  function fmtMonth(ms) {
    var d = new Date(ms);
    return MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
  }
  function num(v) {
    return String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  // A signed number with a true minus sign
  function signed(v, digits) {
    var s = Math.abs(v).toFixed(digits == null ? 1 : digits);
    return (v < 0 ? '−' : '+') + s;
  }
  // A deviation in log points, said as a share of the average
  function ratio(v) {
    var k = Math.exp(v / 100);
    if (k >= 2) return (k >= 10 ? Math.round(k) : k.toFixed(1)) + ' times its average';
    return signed((k - 1) * 100, 0) + '% against its average';
  }

  // Jan and Jul of each year between two moments, for the time axis
  function halfYears(min, max) {
    var out = [], y = new Date(min).getUTCFullYear(), m, t, first = true;
    for (; y <= new Date(max).getUTCFullYear(); y++) {
      for (m = 0; m < 12; m += 6) {
        t = Date.UTC(y, m, 1);
        if (t < min - 15 * 864e5 || t > max) continue;
        out.push({ v: Math.max(t, min), label: m === 0 || first ? MONTHS[m] + ' ' + y : MONTHS[m] });
        first = false;
      }
    }
    return out;
  }

  // The plate: what the figure shows, its key, the plot, a line of readout
  function plate(host, story, label) {
    empty(host);
    host.classList.add(story ? 'hl-story' : 'hl-free');
    var head = H('div', 'hl-head', host);
    var f = { host: host, story: story };
    f.title = H('div', 'hl-title', head);
    f.when = H('div', 'hl-when', head);
    f.sub = H('div', 'hl-sub', host);
    if (!story) f.controls = H('div', 'hl-controls', host);
    f.key = H('div', 'hl-key', host);
    f.svg = S('svg', { 'class': 'hl-plot', role: 'img', 'aria-label': label || '' }, host);
    f.read = H('div', 'hl-read', host);
    f.read.setAttribute('aria-live', 'polite');
    return f;
  }

  function keyItem(parent, cls, text) {
    var s = H('span', cls, parent);
    H('i', '', s);
    s.appendChild(document.createTextNode(text));
    return s;
  }

  // Redraw when the plot's box changes
  function watch(svg, draw) {
    var w = 0, h = 0;
    function check() {
      var b = svg.getBoundingClientRect();
      if (Math.abs(b.width - w) > 0.5 || Math.abs(b.height - h) > 0.5) {
        w = b.width; h = b.height;
        if (w > 0 && h > 0) draw();
      }
    }
    if (window.ResizeObserver) new ResizeObserver(check).observe(svg);
    window.addEventListener('resize', check);
    check();
  }

  /* ---- Lines over time -------------------------------------------------
     spec.scenes[key] = { title, sub, x: {min, max, ticks, fmt}, y: {min,
     max, ticks}, series: [{id, label, pts, tone, band}], rules, refs,
     note(v) }. A series with a tone keeps that colour (the three age
     groups); the others are grey, and a marked one is drawn over them in the
     colour of its place among the marks.
     spec.reveal: 'all' draws every line up to the date the story has
     reached, 'marks' only the marked ones. */
  function lines(host, spec) {
    var f = plate(host, spec.story, spec.label);
    var id = 'hl' + (++serial);
    var st = { scene: spec.first, marks: [], upto: null, notes: [], at: null, pick: null, pickX: null };
    var g = {}, sc, W, Hh, box, byId;

    function X(v) { return box.l + (v - sc.x.min) / (sc.x.max - sc.x.min) * (box.r - box.l); }
    function Y(v) { return box.b - (v - sc.y.min) / (sc.y.max - sc.y.min) * (box.b - box.t); }

    function path(pts) {
      var d = '', pen = false, i, p;
      for (i = 0; i < pts.length; i++) {
        p = pts[i];
        if (p[1] == null) { pen = false; continue; }
        d += (pen ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1);
        pen = true;
      }
      return d;
    }

    function area(band) {
      var up = '', down = '', i, b;
      for (i = 0; i < band.length; i++) {
        b = band[i];
        if (b[1] == null) continue;
        up += (up ? 'L' : 'M') + X(b[0]).toFixed(1) + ' ' + Y(b[2]).toFixed(1);
        down = 'L' + X(b[0]).toFixed(1) + ' ' + Y(b[1]).toFixed(1) + down;
      }
      return up + down + 'Z';
    }

    // The value of a series at a moment, between its two neighbours
    function at(s, x) {
      var p = s.pts, i;
      for (i = 1; i < p.length; i++) {
        if (p[i][0] >= x) {
          if (p[i][1] == null || p[i - 1][1] == null) return p[i][0] === x ? p[i][1] : null;
          return lerp(p[i - 1][1], p[i][1], (x - p[i - 1][0]) / (p[i][0] - p[i - 1][0] || 1));
        }
      }
      return p.length ? p[p.length - 1][1] : null;
    }

    function tone(s) {
      if (s.tone) return s.tone;
      var k = st.marks.indexOf(s.id);
      return k < 0 ? 0 : k + 1;
    }

    function build() {
      sc = spec.scenes[st.scene];
      byId = {};
      sc.series.forEach(function (s) { byId[s.id] = s; });
      var b = f.svg.getBoundingClientRect();
      W = b.width; Hh = b.height;
      if (!(W > 0 && Hh > 0)) return;
      f.svg.setAttribute('viewBox', '0 0 ' + W.toFixed(1) + ' ' + Hh.toFixed(1));
      var wide = 0;
      sc.y.ticks.forEach(function (t) { wide = Math.max(wide, t.label.length); });
      box = { l: 8 + wide * 6.1, r: W - 10, t: (sc.rules && sc.rules.length) || sc.dated ? 20 : 10, b: Hh - 20 };
      empty(f.svg);
      f.title.textContent = sc.title;
      f.sub.textContent = sc.sub;

      var defs = S('defs', {}, f.svg);
      g.clip = S('rect', { x: box.l - 2, y: 0, width: 0, height: Hh }, S('clipPath', { id: id }, defs));

      var grid = S('g', { 'class': 'hl-grid' }, f.svg);
      var axis = S('g', { 'class': 'hl-axis' }, f.svg);
      sc.y.ticks.forEach(function (t) {
        S('line', { x1: box.l, x2: box.r, y1: Y(t.v), y2: Y(t.v), 'class': t.zero ? 'hl-zero' : '' }, grid);
        S('text', { x: box.l - 6, y: Y(t.v) + 3.5, 'text-anchor': 'end' }, axis).textContent = t.label;
      });
      var last = -1e9;
      sc.x.ticks.forEach(function (t, i) {
        var px = X(t.v), wd = t.label.length * 6.1;
        var anchor = i === 0 ? 'start' : px + wd / 2 > W ? 'end' : 'middle';
        var left = anchor === 'start' ? px : anchor === 'end' ? px - wd : px - wd / 2;
        if (left < last + 8) return;                         // no room for this one
        last = left + wd;
        S('text', { x: px, y: Hh - 5, 'text-anchor': anchor }, axis).textContent = t.label;
      });

      var refs = S('g', { 'class': 'hl-refs' }, f.svg);
      (sc.refs || []).forEach(function (rf) {
        S('line', { x1: box.l, x2: box.r, y1: Y(rf.y), y2: Y(rf.y) }, refs);
        S('text', { x: box.r, y: Y(rf.y) - 5, 'text-anchor': 'end' }, refs).textContent = rf.label;
      });
      var rules = S('g', { 'class': 'hl-rules' }, f.svg);
      (sc.rules || []).forEach(function (ru) {
        var px = X(ru.x), right = px > (box.l + box.r) / 2;
        S('line', { x1: px, x2: px, y1: box.t - 4, y2: box.b }, rules);
        S('text', { x: px + (right ? -4 : 4), y: box.t - 8, 'text-anchor': right ? 'end' : 'start' }, rules)
          .textContent = ru.label;
      });

      var all = spec.reveal === 'all';
      g.back = S('g', all ? { 'clip-path': 'url(#' + id + ')' } : {}, f.svg);
      g.front = S('g', { 'clip-path': 'url(#' + id + ')' }, f.svg);
      g.now = S('line', { 'class': 'hl-now', y1: box.t, y2: box.b }, f.svg);
      g.at = S('g', { 'class': 'hl-rules' }, f.svg);
      g.notes = S('g', {}, f.svg);
      g.picked = S('g', {}, f.svg);

      sc.series.forEach(function (s) {
        if (!s.tone) S('path', { 'class': 'hl-line', d: path(s.pts) }, g.back);
      });
      marks();
      dated();
      reveal();
      pick();
    }

    // The marked lines, their bands, their names in the key and the values
    // the step names
    function marks() {
      if (!box) return;
      empty(g.front); empty(g.notes); empty(f.key);
      var any = false;
      sc.series.forEach(function (s) {
        var t = tone(s);
        if (!t) return;
        var off = s.tone && st.marks.length && st.marks.indexOf(s.id) < 0;
        if (s.band) S('path', { 'class': 'hl-band hl-t' + t + (off ? ' is-off' : ''), d: area(s.band) }, g.front);
      });
      sc.series.forEach(function (s) {
        var t = tone(s);
        if (!t) return;
        var off = s.tone && st.marks.length && st.marks.indexOf(s.id) < 0;
        S('path', { 'class': 'hl-mark hl-t' + t + (off ? ' is-off' : ''), d: path(s.pts) }, g.front);
        if (!s.tone) any = true;
      });
      // the key in the order of the marks, or of the series that keep a colour
      sc.series.filter(function (s) { return s.tone; }).concat(
        st.marks.map(function (m) { return byId[m]; }).filter(function (s) { return s && !s.tone; })
      ).forEach(function (s) { keyItem(f.key, 'hl-k' + tone(s), s.label); });
      host.classList.toggle('has-marks', any);

      st.notes.forEach(function (n) {
        var s = byId[n.id];
        if (!s) return;
        var v = at(s, n.x);
        if (v == null) return;
        var px = X(n.x), py = Y(v), right = px > box.r - 74, below = v < 0;
        // near the top or the bottom of the plot the number stands beside its dot
        var beside = below ? py + 17 > box.b : py - 8 < box.t + 6;
        var el = S('g', { 'class': 'hl-note' }, g.notes);
        el._x = n.x;
        S('circle', { cx: px, cy: py, r: 4, 'class': 'hl-t' + (tone(s) || 1) }, el);
        S('text', {
          x: px + (right ? -8 : 8), y: py + (beside ? 4 : below ? 15 : -8),
          'text-anchor': right ? 'end' : 'start'
        }, el).textContent = sc.note ? sc.note(v) : signed(v);
      });
    }

    // The date a step names, on the plot
    function dated() {
      if (!box) return;
      empty(g.at);
      if (st.at == null) return;
      var px = X(st.at), right = px > (box.l + box.r) / 2;
      S('line', { x1: px, x2: px, y1: box.t - 4, y2: box.b }, g.at);
      S('text', { x: px + (right ? -4 : 4), y: box.t - 8, 'text-anchor': right ? 'end' : 'start' }, g.at)
        .textContent = sc.x.fmt(st.at);
    }

    function reveal() {
      if (!box) return;
      var full = st.upto == null || st.upto >= sc.x.max;
      var u = full ? sc.x.max : clamp(st.upto, sc.x.min, sc.x.max);
      var px = X(u);
      g.clip.setAttribute('width', Math.max(0, (full ? W : px) - (box.l - 2)));
      g.now.setAttribute('x1', px); g.now.setAttribute('x2', px);
      g.now.style.display = full || u <= sc.x.min ? 'none' : '';
      f.when.textContent = spec.story && !full && u > sc.x.min ? sc.x.fmt(u) : '';
      var kids = g.notes.childNodes, i;
      var near = (sc.x.max - sc.x.min) * 0.004;
      for (i = 0; i < kids.length; i++) kids[i].style.display = kids[i]._x <= u + near ? '' : 'none';
    }

    // The reader's copy: the line under the pointer, and what it says
    function pick() {
      if (!box || spec.story) return;
      empty(g.picked);
      var s = st.pick && byId[st.pick];
      if (!s) {
        f.read.textContent = spec.hint || '';
        if (f.select) f.select.value = '';
        return;
      }
      S('path', { 'class': 'hl-pick', d: path(s.pts) }, g.picked);
      var x = st.pickX, v, i;
      if (x == null) {
        for (i = s.pts.length - 1; i > 0 && s.pts[i][1] == null; i--);
        x = s.pts[i][0];
      }
      v = at(s, x);
      if (v != null) S('circle', { 'class': 'hl-pickdot', cx: X(x), cy: Y(v), r: 4.5 }, g.picked);
      empty(f.read);
      H('strong', '', f.read, s.label);
      f.read.appendChild(document.createTextNode(v == null ? '' : ' · ' + sc.read(s, x, v)));
      if (f.select) f.select.value = s.id;
    }

    function nearestX(x) {
      var p = sc.series[0].pts, best = p[0][0], i;
      for (i = 1; i < p.length; i++) if (Math.abs(p[i][0] - x) < Math.abs(best - x)) best = p[i][0];
      return best;
    }

    function point(ev) {
      var b = f.svg.getBoundingClientRect();
      var px = ev.clientX - b.left, py = ev.clientY - b.top;
      if (px < box.l - 12 || px > box.r + 12) return;
      var x = nearestX(sc.x.min + (px - box.l) / (box.r - box.l) * (sc.x.max - sc.x.min));
      var best = null, far = 26;
      sc.series.forEach(function (s) {
        var v = at(s, x);
        if (v == null) return;
        var d = Math.abs(Y(v) - py);
        if (d < far) { far = d; best = s; }
      });
      if (best) { st.pick = best.id; st.pickX = x; pick(); }
    }

    function keys(ev) {
      var k = ev.key, step = 0, i;
      ev.stopPropagation();        // closeread walks its steps on the arrow keys
      if (k === 'Escape') { st.pick = null; pick(); return; }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].indexOf(k) < 0) return;
      ev.preventDefault();
      var x = st.pickX == null ? nearestX(sc.x.max) : st.pickX;
      if (k === 'ArrowLeft' || k === 'ArrowRight') {
        var p = sc.series[0].pts;
        for (i = 0; i < p.length; i++) if (p[i][0] === x) break;
        i = clamp(i + (k === 'ArrowRight' ? 1 : -1), 0, p.length - 1);
        st.pickX = p[i][0];
        if (!st.pick) st.pick = sc.series[0].id;
      } else {
        // the next line above or below, at this date
        var order = sc.series.filter(function (s) { return at(s, x) != null; })
          .sort(function (a, b) { return at(a, x) - at(b, x); });
        i = order.findIndex(function (s) { return s.id === st.pick; });
        step = k === 'ArrowUp' ? 1 : -1;
        i = i < 0 ? (step > 0 ? 0 : order.length - 1) : clamp(i + step, 0, order.length - 1);
        st.pick = order[i].id; st.pickX = x;
      }
      pick();
    }

    f.set = function (n) {
      var scene = n.scene != null && n.scene !== st.scene;
      var same = !scene && n.marks.join() === st.marks.join() &&
        JSON.stringify(n.notes || []) === JSON.stringify(st.notes);
      var at = n.at == null ? null : n.at, moved = at !== st.at;
      if (scene) { st.scene = n.scene; st.pick = null; }
      st.marks = n.marks || []; st.notes = n.notes || []; st.upto = n.upto; st.at = at;
      if (scene) { build(); return; }
      if (!same) marks();
      if (moved) dated();
      reveal();
    };
    f.sceneOf = function (key) { return spec.scenes[key || st.scene]; };
    f.reveal = spec.reveal;

    if (!spec.story) {
      f.svg.setAttribute('tabindex', '0');
      f.svg.addEventListener('pointermove', point);
      f.svg.addEventListener('pointerdown', point);
      f.svg.addEventListener('keydown', keys);
      var keysOf = Object.keys(spec.scenes);
      if (keysOf.length > 1) {
        var chips = H('span', 'hl-chips', f.controls);
        chips.setAttribute('role', 'group');
        keysOf.forEach(function (k) {
          var bt = H('button', '', chips, spec.scenes[k].chip);
          bt.type = 'button';
          bt.setAttribute('aria-pressed', String(k === st.scene));
          bt.addEventListener('click', function () {
            st.scene = k; st.pick = null; st.marks = spec.scenes[k].marks || [];
            Array.prototype.forEach.call(chips.children, function (c) { c.setAttribute('aria-pressed', String(c === bt)); });
            options(); build();
          });
        });
      }
      f.select = H('select', '', f.controls);
      f.select.setAttribute('aria-label', spec.pickLabel);
      f.select.addEventListener('change', function () {
        st.pick = f.select.value || null; st.pickX = null; pick();
      });
      f.select.addEventListener('keydown', function (ev) { ev.stopPropagation(); });
      var options = function () {
        empty(f.select);
        H('option', '', f.select, spec.pickLabel).value = '';
        spec.scenes[st.scene].series.slice().sort(function (a, b) { return a.label < b.label ? -1 : 1; })
          .forEach(function (s) { H('option', '', f.select, s.label).value = s.id; });
      };
      options();
      st.marks = spec.scenes[st.scene].marks || [];
    }
    watch(f.svg, build);
    return f;
  }

  /* ---- Rows: the topics of the first wave ------------------------------
     Eight topics, one bar each: the share of calls before the pandemic, or
     its change in the first wave with the interval of the estimate. */
  function bars(host, rows, story) {
    var f = plate(host, story, 'Eight topics of helpline calls: their share of calls before the pandemic and its change in the first wave.');
    var st = { mode: 'before', marks: [] }, k = 0, target = 0, raf = 0, W, Hh, parts = [];
    rows = rows.slice().sort(function (a, b) { return b.before - a.before; });
    f.title.textContent = 'What the calls are about';

    function draw() {
      var b = f.svg.getBoundingClientRect();
      W = b.width; Hh = b.height;
      if (!(W > 0 && Hh > 0)) return;
      f.svg.setAttribute('viewBox', '0 0 ' + W.toFixed(1) + ' ' + Hh.toFixed(1));
      empty(f.svg);
      parts = [];
      var lw = W < 420 ? 116 : 138, l = lw + 6, r = W - 46, t = 6, bt = Hh - 20;
      var rh = (bt - t) / rows.length, bh = clamp(rh * 0.46, 7, 18);
      var grid = S('g', { 'class': 'hl-grid' }, f.svg);
      var axis = S('g', { 'class': 'hl-axis' }, f.svg);
      var zero = S('line', { 'class': 'hl-zero', y1: t, y2: bt }, grid);
      var ticks = [];
      for (var i = 0; i < 3; i++) ticks.push(S('text', { y: Hh - 5, 'text-anchor': 'middle' }, axis));
      rows.forEach(function (row, n) {
        var cy = t + rh * (n + 0.5);
        var el = S('g', { 'class': 'hl-row' }, f.svg);
        S('text', { 'class': 'hl-rowlabel', x: lw, y: cy + 4.5, 'text-anchor': 'end' }, el).textContent = row.label;
        parts.push({
          row: row, el: el, cy: cy,
          bar: S('rect', { 'class': 'hl-bar', y: cy - bh / 2, height: bh }, el),
          wh: S('line', { 'class': 'hl-whisker', y1: cy, y2: cy }, el),
          val: S('text', { 'class': 'hl-value', y: cy + 4 }, el)
        });
      });
      f.place = function () {
        // k = 0: shares before, from zero at the left. k = 1: changes, zero in the middle
        var mid = (l + r + 46) / 2, x0 = lerp(l, mid, k);
        var unitA = (r - l) / 40, unitB = (mid - l - 34) / 3.3;
        zero.setAttribute('x1', x0); zero.setAttribute('x2', x0);
        var tv = k < 0.5 ? [0, 20, 40] : [-3, 0, 3];
        ticks.forEach(function (tx, i) {
          tx.setAttribute('x', k < 0.5 ? l + tv[i] * unitA : mid + tv[i] * unitB);
          tx.textContent = k < 0.5 ? tv[i] + '%' : (tv[i] ? signed(tv[i], 0) : '0');
        });
        parts.forEach(function (p) {
          var a = p.row.before * unitA, c = p.row.change * unitB, len = lerp(a, c, k);
          p.bar.setAttribute('x', Math.min(x0, x0 + len));
          p.bar.setAttribute('width', Math.abs(len));
          var lo = x0 + p.row.lo * unitB, hi = x0 + p.row.hi * unitB;
          p.wh.setAttribute('x1', lo); p.wh.setAttribute('x2', hi);
          p.wh.style.opacity = k > 0.98 ? '' : 0;
          var end = k > 0.5 ? (c >= 0 ? Math.max(x0 + len, hi) : Math.min(x0 + len, lo)) : x0 + len;
          var left = k > 0.5 && c < 0;
          p.val.setAttribute('x', end + (left ? -5 : 5));
          p.val.setAttribute('text-anchor', left ? 'end' : 'start');
          p.val.textContent = k < 0.5 ? Math.round(p.row.before) + '%' : signed(p.row.change);
        });
        f.sub.textContent = k < 0.5 ? 'share of calls before the pandemic'
          : 'change in the first wave, in points';
      };
      f.place();
      mark();
    }

    function mark() {
      parts.forEach(function (p) {
        var on = st.marks.indexOf(p.row.label) >= 0;
        p.bar.classList.toggle('is-marked', on);
        p.el.classList.toggle('is-off', st.marks.length > 0 && !on);
      });
    }

    function run() {
      raf = 0;
      var d = target - k;
      if (calm || Math.abs(d) < 0.01) k = target; else { k += d * 0.16; raf = requestAnimationFrame(run); }
      if (f.place) f.place();
    }

    f.set = function (n) {
      st.marks = n.marks || [];
      mark();
      target = n.mode === 'change' ? 1 : 0;
      if (target !== k && !raf) raf = requestAnimationFrame(run);
    };
    watch(f.svg, draw);
    return f;
  }

  /* ---- Rows: the first month of two crises ------------------------------ */
  function pairs(host, rows, story) {
    var f = plate(host, story, 'Change in the share of seven topics in the first month of the pandemic and in the first month of the war in Ukraine, with intervals.');
    var AGE = { children: 'under 15', teens: '15 to 19', adults: 'adults' };
    var st = { marks: '' }, parts = [];
    f.title.textContent = 'The first month of two crises';
    f.sub.textContent = 'change in a topic’s share, in points';
    keyItem(f.key, 'hl-dot hl-k1', 'pandemic, March 2020');
    keyItem(f.key, 'hl-dot hl-k3', 'war, February 2022');

    function draw() {
      var b = f.svg.getBoundingClientRect(), W = b.width, Hh = b.height;
      if (!(W > 0 && Hh > 0)) return;
      f.svg.setAttribute('viewBox', '0 0 ' + W.toFixed(1) + ' ' + Hh.toFixed(1));
      empty(f.svg);
      parts = [];
      var lw = W < 420 ? 104 : 132, l = lw + 10, r = W - 10, t = 6, bt = Hh - 20;
      var rh = (bt - t) / rows.length, off = clamp(rh * 0.2, 4, 8);
      function X(v) { return l + (v + 13) / 23 * (r - l); }
      var grid = S('g', { 'class': 'hl-grid' }, f.svg), axis = S('g', { 'class': 'hl-axis' }, f.svg);
      [-10, -5, 0, 5, 10].forEach(function (v) {
        S('line', { x1: X(v), x2: X(v), y1: t, y2: bt, 'class': v ? '' : 'hl-zero' }, grid);
        S('text', { x: X(v), y: Hh - 5, 'text-anchor': 'middle' }, axis).textContent = v ? signed(v, 0) : '0';
      });
      rows.forEach(function (row, n) {
        var cy = t + rh * (n + 0.5);
        var el = S('g', { 'class': 'hl-row' }, f.svg);
        S('text', { 'class': 'hl-rowlabel', x: lw, y: cy - 1, 'text-anchor': 'end' }, el).textContent = row.label;
        S('text', { 'class': 'hl-rowsub', x: lw, y: cy + 11, 'text-anchor': 'end' }, el).textContent = AGE[row.age];
        [['pandemic', 1, -off], ['war', 3, off]].forEach(function (d) {
          var v = row[d[0]], y = cy + d[2];
          S('line', { 'class': 'hl-span hl-t' + d[1], x1: X(v[1]), x2: X(v[2]), y1: y, y2: y }, el);
          S('circle', { 'class': 'hl-point hl-t' + d[1], cx: X(v[0]), cy: y, r: 4 }, el);
        });
        parts.push({ row: row, el: el });
      });
      mark();
    }

    function mark() {
      parts.forEach(function (p) {
        var fear = p.row.topic === 'Fears/anxiety';
        p.el.classList.toggle('is-off', st.marks === 'fear' ? !fear : st.marks === 'rest' ? fear : false);
      });
    }

    f.set = function (n) { st.marks = n.marks || ''; mark(); };
    watch(f.svg, draw);
    return f;
  }

  /* ---- The figures, from the data ---------------------------------------- */
  function make(data) {
    var de = data.de, us = data.us;
    var weeks = de.weeks.map(day), months = de.months.map(day);
    var usWeeks = us.weeks.map(day), stWeeks = us.stateWeeks.map(day);
    var AGES = {
      children: { title: 'Callers under 15', chip: 'under 15', label: 'under 15' },
      teens: { title: 'Callers aged 15 to 19', chip: '15 to 19', label: '15 to 19' },
      adults: { title: 'Adult callers', chip: 'adults', label: 'adults' }
    };
    var LINES = {
      lifeline: { title: 'Suicide Prevention Lifeline', chip: 'Lifeline' },
      ddh: { title: 'Disaster Distress Helpline', chip: 'Disaster Distress' }
    };

    function pts(xs, ys) { return xs.map(function (x, i) { return [x, ys[i]]; }); }
    function yt(vals, fmt, zero) {
      return vals.map(function (v) { return { v: v, label: fmt(v), zero: v === zero }; });
    }

    // 1. Calls around the outbreak, in weeks
    function waveSpec(story) {
      var w = data.wave;
      return {
        story: story, reveal: 'all', first: 'wave',
        label: 'Daily calls to 21 helplines in the weeks around the outbreak of the pandemic, against the week of the outbreak.',
        scenes: {
          wave: {
            title: 'Calls to 21 helplines', sub: 'calls a day, against the week of the outbreak',
            x: {
              min: -4, max: 12, fmt: function (v) { return 'week ' + Math.round(v); },
              ticks: [-4, 0, 4, 8, 12].map(function (v) { return { v: v, label: v === 12 ? 'week 12' : String(v).replace('-', '−') }; })
            },
            y: { min: -20, max: 60, ticks: yt([-20, 0, 20, 40, 60], function (v) { return v ? signed(v, 0) + '%' : '0'; }, 0) },
            series: [{ id: 'calls', label: 'calls a day', tone: 1, pts: pts(w.weeks, w.coef), band: w.weeks.map(function (x, i) { return [x, w.lo[i], w.hi[i]]; }) }],
            rules: [{ x: 0, label: 'outbreak' }],
            note: function (v) { return signed(v, 0) + '%'; }
          }
        }
      };
    }

    // 3. The two US helplines: calls a week
    function usSpec(story) {
      function scene(key, min, max, ticks) {
        var tot = us[key].total, mean19 = 0, n = 0;
        usWeeks.forEach(function (t, i) { if (new Date(t).getUTCFullYear() === 2019) { mean19 += tot[i]; n++; } });
        return {
          title: LINES[key].title, sub: 'calls a week',
          x: { min: usWeeks[0], max: usWeeks[usWeeks.length - 1], fmt: fmtDay, ticks: halfYears(usWeeks[0], usWeeks[usWeeks.length - 1]) },
          y: { min: min, max: max, ticks: yt(ticks, num, 0) },
          series: [{ id: 'calls', label: 'calls a week', tone: 1, pts: pts(usWeeks, tot) }],
          refs: [{ y: mean19 / n, label: 'average of 2019' }],
          note: function (v) { return num(Math.round(v / 100) * 100); }
        };
      }
      return {
        story: story, reveal: 'all', first: 'lifeline',
        label: 'Calls a week to two national helplines in the United States, January 2019 to March 2021.',
        scenes: {
          lifeline: scene('lifeline', 24000, 40000, [25000, 30000, 35000, 40000]),
          ddh: scene('ddh', 0, 3600, [0, 1000, 2000, 3000])
        }
      };
    }

    // 4. The same helplines, state by state, against each state's own average
    function statesSpec(story) {
      function scene(key, min, max, ticks) {
        var b = us[key];
        var series = b.names.map(function (nm, i) { return { id: nm, label: nm, pts: pts(stWeeks, b.resid[i]) }; });
        series.push({ id: 'avg', label: 'all states', pts: pts(stWeeks, b.avg) });
        return {
          title: LINES[key].title, chip: LINES[key].chip,
          sub: 'by state, against the state’s own average', dated: true,
          x: { min: stWeeks[0], max: stWeeks[stWeeks.length - 1], fmt: fmtDay, ticks: halfYears(stWeeks[0], stWeeks[stWeeks.length - 1]) },
          y: { min: min, max: max, ticks: ticks },
          series: series, marks: ['avg'],
          note: function (v) { var k = Math.exp(v / 100); return k >= 2 ? (k >= 10 ? Math.round(k) : k.toFixed(1)) + '×' : signed((k - 1) * 100, 0) + '%'; },
          read: function (s, x, v) { return 'week to ' + fmtDay(x) + ' · ' + ratio(v); }
        };
      }
      function pct(p) { return { v: Math.log(1 + p / 100) * 100, label: p ? signed(p, 0) + '%' : 'average', zero: p === 0 }; }
      function times(k) { return { v: Math.log(k) * 100, label: k === 1 ? 'average' : (k < 1 ? '½' : k) + '×', zero: k === 1 }; }
      return {
        story: story, reveal: 'all', first: 'lifeline',
        label: 'Calls a week by US state to two national helplines, against each state’s own average, January 2020 to March 2021.',
        pickLabel: 'Pick a state', hint: 'Point at a line, or tap it. The arrow keys move along and between the lines.',
        scenes: {
          lifeline: scene('lifeline', -60, 70, [-40, -20, 0, 25, 50, 100].map(pct)),
          ddh: scene('ddh', -180, 310, [0.5, 1, 2, 5, 10, 20].map(times))
        }
      };
    }

    // 5. Germany: calls a day by age, against February 2020
    function agesSpec(story) {
      var TONE = { adults: 1, children: 2, teens: 3 };
      return {
        story: story, reveal: 'all', first: 'ages',
        label: 'Calls a day to two German helplines by age of the caller, by month, against February 2020.',
        scenes: {
          ages: {
            title: 'Calls a day, by age', sub: 'against February 2020',
            x: { min: months[0], max: months[months.length - 1], fmt: fmtMonth, ticks: halfYears(months[0], months[months.length - 1]) },
            y: { min: -55, max: 45, ticks: yt([-40, -20, 0, 20, 40], function (v) { return v ? signed(v, 0) + '%' : '0'; }, 0) },
            series: ['adults', 'teens', 'children'].map(function (a) {
              var v = de.volumes[a];
              return { id: a, label: AGES[a].label, tone: TONE[a], pts: pts(months, v.coef), band: months.map(function (x, i) { return [x, v.lo[i], v.hi[i]]; }) };
            }),
            rules: [{ x: day(de.events.lockdown), label: 'lockdown' }, { x: day(de.events.invasion), label: 'invasion' }],
            note: function (v) { return signed(v, 0) + '%'; }
          }
        }
      };
    }

    // 6. Germany: twenty topics, week by week
    function topicsSpec(story) {
      var scenes = {};
      Object.keys(AGES).forEach(function (a) {
        scenes[a] = {
          title: AGES[a].title, chip: AGES[a].chip,
          sub: '20 topics, in points against 2019',
          x: { min: weeks[0], max: weeks[weeks.length - 1], fmt: fmtDay, ticks: halfYears(weeks[0], weeks[weeks.length - 1]) },
          y: { min: -15, max: 15, ticks: yt([-10, -5, 0, 5, 10], function (v) { return v ? signed(v, 0) : '0'; }, 0) },
          series: de.topics.map(function (t, i) { return { id: t.id, label: t.label, base: t.base[a], pts: pts(weeks, de.coef[a][i]) }; }),
          rules: [{ x: day(de.events.lockdown), label: 'lockdown' }, { x: day(de.events.invasion), label: 'invasion' }],
          read: function (s, x, v) {
            return 'week of ' + fmtDay(x) + ' · ' + signed(v) + ' points' +
              (s.base == null ? '' : ' · ' + s.base + '% of conversations in 2019');
          }
        };
      });
      return {
        story: story, reveal: 'marks', first: 'children',
        label: 'Twenty topics of conversations with two German helplines, week by week from January 2020 to May 2022: how far each topic’s share lies from the same week of 2019, by age of the caller.',
        pickLabel: 'Pick a topic', hint: 'Point at a line, or tap it. The arrow keys move along and between the lines.',
        scenes: scenes
      };
    }

    var built = {};
    var specs = { wave: waveSpec, us: usSpec, states: statesSpec, ages: agesSpec, topics: topicsSpec };
    Array.prototype.forEach.call(document.querySelectorAll('.hl-fig[data-fig]'), function (host) {
      var kind = host.getAttribute('data-fig'), story = !!host.closest('.cr-section'), f;
      if (kind === 'shares') f = bars(host, data.shares, story);
      else if (kind === 'crises') f = pairs(host, de.crises, story);
      else if (specs[kind]) f = lines(host, specs[kind](story));
      if (!f) return;
      f.kind = kind;
      if (!story && f.reveal) f.set({ marks: f.sceneOf().marks || [], upto: null });
      var sticky = host.closest('.sticky');
      if (story && sticky) built[sticky.id] = f;
    });
    return built;
  }

  /* ---- The tours: each figure follows its steps -------------------------- */

  // How far through a step the reader is: 0 when the step's box reaches the
  // middle of the screen (closeread then shows its panel), 1 when the next
  // one does
  function through(step, next, section) {
    var vh = window.innerHeight, top = step.getBoundingClientRect().top, span;
    if (next) span = next.getBoundingClientRect().top - top;
    else span = section.getBoundingClientRect().bottom - top - vh / 2;
    return clamp((vh / 2 - top) / Math.max(span, 1), 0, 1);
  }

  // What a step asks of its figure
  function ask(f, d) {
    var s = { marks: list(d.mark), notes: [] }, sc;
    if (f.kind === 'shares') return { mode: d.show || 'before', marks: s.marks };
    if (f.kind === 'crises') return { marks: d.mark || '' };
    s.scene = d.line || d.age || null;
    if (f.kind === 'states') s.marks = ['avg'].concat(s.marks);
    s.to = d.upto == null ? null : (/^-?\d+$/.test(d.upto) ? +d.upto : day(d.upto));
    s.at = d.at == null ? null : day(d.at);
    list(d.note).forEach(function (n) {
      var p = n.split('@'), x = p[p.length - 1];
      s.notes.push({ id: p.length > 1 ? p[0] : 'calls', x: /^-?\d+$/.test(x) ? +x : day(x) });
    });
    return s;
  }

  function tours(figures) {
    var sections = Array.prototype.map.call(document.querySelectorAll('.cr-section'), function (sec) {
      return { el: sec, steps: Array.prototype.slice.call(sec.querySelectorAll('.narrative-col .trigger')) };
    });
    var queued = false;

    function place() {
      queued = false;
      var vh = window.innerHeight;
      sections.forEach(function (sec) {
        var b = sec.el.getBoundingClientRect();
        if (b.bottom < -vh || b.top > 2 * vh || !sec.steps.length) return;
        var cur = 0, i;
        for (i = 0; i < sec.steps.length; i++) if (sec.steps[i].getBoundingClientRect().top <= vh / 2) cur = i;
        var step = sec.steps[cur], f = figures[step.dataset.focusOn];
        if (!f) return;
        var a = ask(f, step.dataset);
        if (!f.reveal) { f.set(a); return; }
        // The line runs from where the step before left it. It starts anew
        // when the figure, its scene or (where only marked lines are drawn)
        // its marks have changed.
        var prev = cur > 0 && sec.steps[cur - 1].dataset.focusOn === step.dataset.focusOn
          ? ask(f, sec.steps[cur - 1].dataset) : null;
        var cont = prev && prev.scene === a.scene &&
          (f.reveal === 'all' || prev.marks.join() === a.marks.join());
        var sc = f.sceneOf(a.scene), to = a.to == null ? sc.x.max : a.to;
        var from = cont ? (prev.to == null ? sc.x.max : prev.to) : sc.x.min;
        var p = through(step, sec.steps[cur + 1], sec.el);
        var u = calm ? 1 : ease(clamp((p - 0.03) / 0.42, 0, 1));
        var idle = f.reveal === 'marks' && !a.marks.length;      // nothing to draw in
        f.set({ scene: a.scene, marks: a.marks, notes: a.notes, at: a.at, upto: idle ? null : lerp(from, to, u) });
      });
    }

    function later() { if (!queued) { queued = true; requestAnimationFrame(place); } }
    window.addEventListener('scroll', later, { passive: true });
    window.addEventListener('resize', later);
    place();
  }

  function start(data) {
    tours(make(data));
  }

  function begin() {
    var inline = document.getElementById('helplines-data');
    if (inline) { start(JSON.parse(inline.textContent)); return; }
    fetch(src).then(function (r) { return r.json(); }).then(start).catch(function (e) {
      Array.prototype.forEach.call(document.querySelectorAll('.hl-fig[data-fig]'), function (h) {
        h.textContent = 'This figure could not load its data.';
      });
      if (window.console) console.error(e);
    });
  }

  // The data lie beside this script
  var me = document.currentScript;
  var src = me && me.src ? me.src.replace(/\.js(\?.*)?$/, '.json') : 'tour/helplines.json';
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
  else begin();
})();
