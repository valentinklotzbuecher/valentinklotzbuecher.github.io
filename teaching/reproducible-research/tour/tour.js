/* The tour's script. Plain JavaScript, no library, nothing from another server.

   1. A code panel is a window on its file: it scrolls to the lines a step of
      the story points at.
   2. A tall picture is a window on its page: it scrolls with the reader.
   3. groupsFigure() draws the figure of the terror groups, 1860 to 1969: one
      dot where a group formed and one line for the years it lasted. The
      Observable chunks at the end of the page call it. They hand it the data
      (tour/old-terror.json, made by _build/make-tour-data.R) and, in the
      story, tell it when the reader has scrolled.

   The sizes and colours are in the theme files ("Scrollytelling"): this
   script measures the boxes it is given and draws into them. It is loaded at
   the end of the page and without `defer`, so that groupsFigure exists when
   the chunks run. */
(function () {
  'use strict';

  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function ease(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function each(list, f) { Array.prototype.forEach.call(list, f); }

  // How far the reader is through a step of a tour: 0 when the top of the
  // step's box passes the middle of the screen, which is when closeread shows
  // the step's panel, and 1 when the next step's does. The last step of a
  // tour ends when its section leaves the screen.
  function through(step, next) {
    var vh = window.innerHeight;
    var box = step.getBoundingClientRect();
    var top = box.top - vh / 2;
    if (top > 0) return 0;
    var span = next ? next.getBoundingClientRect().top - vh / 2 - top : box.height - vh / 2;
    return span > 0 ? clamp(-top / span, 0, 1) : 1;
  }
  // The same move for everything that follows the scroll: still while the
  // step's text is read, then on its way, there before the next step
  function pace(p, hold, end) { return ease(clamp((p - hold) / (end - hold), 0, 1)); }

  // ------------------------------------------------------------------------
  // 1. Code panels follow the story
  // ------------------------------------------------------------------------
  // A panel is shorter than its file. closeread marks the lines a step names
  // with the class cr-hl: the panel is scrolled to them. A step that marks no
  // line shows the file whole: the panel then scrolls through it with the
  // reader, from its first line to its last.
  function followLines() {
    var panels = [];
    each(document.querySelectorAll('.cr-section .sticky pre.sourceCode'), function (pre) {
      if (pre.closest('.hidden')) return;       // the source of an Observable chunk
      var section = pre.closest('.cr-section');
      panels.push({ pre: pre, id: pre.closest('.sticky').id, section: section, at: 0, to: 0,
                    steps: Array.prototype.slice.call(section.querySelectorAll('.trigger')) });
    });
    if (!panels.length) return;
    var due = false, running = false;

    // The step the reader is at, and the one after it, if that step shows
    // this panel and marks no line
    function whole(pn) {
      var mid = window.innerHeight / 2, cur = -1;
      for (var i = 0; i < pn.steps.length; i++) {
        if (pn.steps[i].getBoundingClientRect().top <= mid) cur = i; else break;
      }
      if (cur < 0) return null;
      var t = pn.steps[cur];
      if (t.getAttribute('data-focus-on') !== pn.id || t.hasAttribute('data-highlight')) return null;
      return [t, pn.steps[cur + 1] || null];
    }

    // where each panel should be
    function aim() {
      due = false;
      var vh = window.innerHeight;
      panels.forEach(function (pn) {
        var pre = pn.pre, room = pre.scrollHeight - pre.clientHeight;
        var far = pn.section.getBoundingClientRect();
        if (room <= 0 || far.bottom < -vh || far.top > 2 * vh) return;
        var to = 0, step = whole(pn), marked = pre.querySelectorAll('.cr-hl');
        if (step) {
          to = room * pace(through(step[0], step[1]), 0.3, 0.9);
        } else if (marked.length) {
          var box = pre.getBoundingClientRect();
          var first = marked[0].getBoundingClientRect();
          var last = marked[marked.length - 1].getBoundingClientRect();
          var top = first.top - box.top + pre.scrollTop;
          var bottom = last.bottom - box.top + pre.scrollTop;
          // The marked lines in the middle; when they are taller than the
          // panel, their first line near its top
          to = Math.min((top + bottom) / 2 - pre.clientHeight / 2, top - 28);
        }
        pn.to = clamp(to, 0, room);
      });
      if (!running) { running = true; requestAnimationFrame(chase); }
    }
    // and the way there, a fifth of what is left with every frame
    function chase() {
      var again = false;
      panels.forEach(function (pn) {
        var d = pn.to - pn.at;
        if (!d) return;
        if (calm || Math.abs(d) < 0.5) pn.at = pn.to;
        else { pn.at += d * 0.2; again = true; }
        pn.pre.scrollTop = pn.at;
      });
      running = again;
      if (again) requestAnimationFrame(chase);
    }
    function ask() { if (!due) { due = true; requestAnimationFrame(aim); } }

    var watch = new MutationObserver(ask);
    panels.forEach(function (pn) {
      watch.observe(pn.pre, { attributes: true, attributeFilter: ['class'], subtree: true });
    });
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask);
    ask();
  }

  // ------------------------------------------------------------------------
  // 2. Tall pictures scroll like the pages they show
  // ------------------------------------------------------------------------
  // A picture with the class tour-scroll is set at the panel's width, where
  // its text can be read, behind a window of the panel's height. As the
  // reader scrolls through the picture's step, the page moves up in its
  // window, from its top to its end.
  function pages() {
    var list = [];
    each(document.querySelectorAll('.cr-section .sticky img.tour-scroll'), function (img) {
      var sticky = img.closest('.sticky'), section = img.closest('.cr-section');
      var what = img.closest('a') || img;       // a picture may be a link
      // spans, because the picture stands in a paragraph
      var frame = document.createElement('span'), clip = document.createElement('span');
      frame.className = 'tour-page';
      clip.className = 'tour-page-clip';
      what.parentNode.insertBefore(frame, what);
      frame.appendChild(clip);
      clip.appendChild(what);
      var steps = Array.prototype.slice.call(section.querySelectorAll('.trigger'));
      var mine = steps.filter(function (t) { return t.getAttribute('data-focus-on') === sticky.id; })[0];
      if (!mine) return;
      list.push({ what: what, clip: clip, frame: frame, section: section,
                  step: mine, next: steps[steps.indexOf(mine) + 1] || null, at: -1 });
    });
    if (!list.length) return;
    var due = false;

    function move() {
      due = false;
      var vh = window.innerHeight;
      list.forEach(function (pg) {
        var box = pg.section.getBoundingClientRect();
        if (box.bottom < -vh || box.top > 2 * vh) return;
        var room = pg.what.offsetHeight - pg.clip.clientHeight;
        var u = room > 4 ? pace(through(pg.step, pg.next), 0.3, 0.9) : 0;
        var y = Math.round(u * Math.max(0, room));
        if (y === pg.at) return;
        pg.at = y;
        pg.what.style.transform = 'translateY(' + -y + 'px)';
        pg.frame.classList.toggle('is-end', room <= 4 || u > 0.97);
      });
    }
    function ask() { if (!due) { due = true; requestAnimationFrame(move); } }
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask);
    window.addEventListener('load', ask);
    ask();
  }

  // ------------------------------------------------------------------------
  // 3. The figure
  // ------------------------------------------------------------------------
  var SVG = 'http://www.w3.org/2000/svg';
  var FROM = 1860, TO = 1970;               // the years on the axis
  var KIND = { a: 'anarchist', l: 'leftist', n: 'nationalist', r: 'rightist',
               g: 'religious', o: 'other' };

  function svg(name, attrs, parent) {
    var e = document.createElementNS(SVG, name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function tag(name, cls, parent, text) {
    var e = document.createElement(name);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  // The three colours of the figure: the two ideologies the paper is about,
  // and all the others in one grey
  function hue(g) { return g.i === 'a' ? 'a' : g.i === 'l' ? 'l' : 'x'; }

  // groupsFigure(data) is the reader's copy, with its controls.
  // groupsFigure(data, { story: true }) is the copy in the tour: it has no
  // controls and takes its year from the reader's place in the tour, each
  // time its follow() is called.
  function groupsFigure(data, options) {
    var story = !!(options && options.story);
    var groups = data.groups, N = groups.length;
    var LAST = data.facts.last_end;         // the year the last group ended
    var year = story ? FROM : TO;
    var cam = null;                // the map's view box: x, y, width, height
    var camName = 'world';
    var picked = -1, marked = null;
    var W = 0, linesH = 0, rowH = 0, axisH = 22;
    var mapW = 0, mapH = 0, unit = 0, dotR = 3, ring = 1.5;

    var root = tag('div', 'ot-fig ' + (story ? 'ot-story' : 'ot-free'));

    // --- the parts. Head, key, controls and map share a box: on a wide
    // screen the reader's copy puts the lines beside it
    var side = tag('div', 'ot-side', root);
    var head = tag('div', 'ot-head', side);
    var yearEl = tag('span', 'ot-year', head);
    var countEl = tag('span', 'ot-count', head);
    var key = tag('div', 'ot-key', side);
    [['a', 'anarchist'], ['l', 'leftist'], ['x', 'all other']].forEach(function (k) {
      var item = tag('span', 'ot-key-item ot-key-' + k[0], key);
      tag('i', '', item);
      item.appendChild(document.createTextNode(k[1]));
    });
    // The reader's controls sit above what they change
    var controls = story ? null : tag('div', 'ot-controls', side);

    var map = svg('svg', { 'class': 'ot-map', role: 'img',
                           'aria-label': 'Map of the world with one dot where each group formed' }, side);
    svg('path', { 'class': 'ot-land', d: data.land }, map);
    var dotLayer = svg('g', {}, map);

    var chart = svg('svg', { 'class': 'ot-lines', role: 'img', tabindex: '0',
                             'aria-label': 'One line for each group, from the year it formed to the year it ended. ' +
                                           'The arrow keys step through the groups.' }, root);
    var axis = svg('g', { 'class': 'ot-axis' }, chart);
    var lineLayer = svg('g', {}, chart);
    var now = svg('line', { 'class': 'ot-now' }, chart);

    var read = tag('div', 'ot-read', root);
    read.setAttribute('aria-live', 'polite');
    var HINT = story ? '' : 'Point at a line or a dot, or tap it.';
    read.textContent = HINT;

    var lines = [], dots = [], shown = [], ended = [], x2 = [], grow = [], fan = [];
    var seen = {};
    groups.forEach(function (g) {
      var cls = ' ot-' + hue(g);
      lines.push(svg('line', { 'class': 'ot-line' + cls }, lineLayer));
      dots.push(g.x == null ? null
        : svg('circle', { 'class': 'ot-dot' + cls, cx: g.x, cy: g.y, r: 1 }, dotLayer));
      shown.push(true); ended.push(false); x2.push(-1); grow.push(-1);
      // Groups that formed in one city would lie on one spot. Each takes the
      // next seat of a sunflower around it, in the order the groups formed.
      var seat = g.x == null ? 0 : (seen[g.x + ' ' + g.y] = (seen[g.x + ' ' + g.y] || 0) + 1) - 1;
      fan.push([Math.sqrt(seat) * Math.cos(seat * 2.39996), Math.sqrt(seat) * Math.sin(seat * 2.39996)]);
    });

    // --- geometry
    function X(y) { return 8 + (y - FROM) / (TO - FROM) * (W - 20); }
    function Y(i) { return linesH - axisH - 4 - (i + 0.5) * rowH; }   // the first group at the bottom

    // The boxes are sized by the stylesheet; measure them and draw to fit
    function layout() {
      W = chart.clientWidth; linesH = chart.clientHeight;
      mapW = map.clientWidth; mapH = map.clientHeight;
      if (!W || !linesH || !mapW || !mapH) return false;
      chart.setAttribute('viewBox', '0 0 ' + W + ' ' + linesH);
      rowH = (linesH - axisH - 8) / N;
      lineLayer.style.strokeWidth = clamp(rowH * 0.66, 0.9, 2.4);
      dotR = clamp(mapW / 150, 2.2, 4);
      ring = mapW < 420 ? 1 : 1.5;
      unit = 0;                                   // the dots are placed again

      while (axis.firstChild) axis.removeChild(axis.firstChild);
      var every = W < 520 ? 20 : 10;
      for (var y = FROM; y <= TO; y += 10) {
        svg('line', { x1: X(y), x2: X(y), y1: 2, y2: linesH - axisH, 'class': 'ot-grid' }, axis);
        if ((y - FROM) % every === 0 && y < TO) {
          svg('text', { x: X(y), y: linesH - 6, 'text-anchor': y === FROM ? 'start' : 'middle' }, axis)
            .textContent = y;
        }
      }
      groups.forEach(function (g, i) {
        var l = lines[i];
        l.setAttribute('x1', X(g.s)); l.setAttribute('y1', Y(i)); l.setAttribute('y2', Y(i));
        x2[i] = -1;
      });
      now.setAttribute('y1', 0); now.setAttribute('y2', linesH - axisH);
      return true;
    }

    // The view box that shows a region at the map's present shape
    function fit(name) {
      var b = data.views[name], shape = mapW / mapH;
      var w = b[2] - b[0], h = b[3] - b[1];
      if (w / h < shape) w = h * shape; else h = w / shape;
      w *= 1.05; h *= 1.05;
      return [(b[0] + b[2]) / 2 - w / 2, (b[1] + b[3]) / 2 - h / 2, w, h];
    }
    function between(a, b, t) {
      if (t <= 0) return a;
      if (t >= 1) return b;
      // widths in equal ratios, so that zooming in and out looks even
      var w = a[2] * Math.pow(b[2] / a[2], t), h = a[3] * Math.pow(b[3] / a[3], t);
      var cx = (a[0] + a[2] / 2) + ((b[0] + b[2] / 2) - (a[0] + a[2] / 2)) * t;
      var cy = (a[1] + a[3] / 2) + ((b[1] + b[3] / 2) - (a[1] + a[3] / 2)) * t;
      return [cx - w / 2, cy - h / 2, w, h];
    }
    // A dot keeps its size on the screen whatever the map shows: its place
    // and radius are set in the map's units each time the view changes. The
    // dots of one city move apart as the map zooms in on it. A group is drawn
    // larger while it is new, picked or marked.
    var spread = 0;
    function place(i) {
      var d = dots[i];
      if (!d) return;
      var g = groups[i];
      var k = i === picked ? 1.8 : (marked != null && g.s === marked) ? 1.35 : 1;
      if (grow[i] > 0) k = Math.max(k, 1 + 0.6 * grow[i]);
      d.setAttribute('r', ((dotR + ring / 2) * k * unit).toFixed(3));
      d.setAttribute('cx', (g.x + fan[i][0] * spread * unit).toFixed(2));
      d.setAttribute('cy', (g.y + fan[i][1] * spread * unit).toFixed(2));
    }
    // where a dot is on the screen, for the pointer
    function seat(i, box) {
      var g = groups[i];
      return [(g.x - cam[0]) / cam[2] * box.width + fan[i][0] * spread,
              (g.y - cam[1]) / cam[3] * box.height + fan[i][1] * spread];
    }
    function look(box) {
      cam = box;
      map.setAttribute('viewBox', box.map(function (v) { return v.toFixed(2); }).join(' '));
      var u = box[2] / mapW;
      if (Math.abs(u - unit) > unit * 1e-4) {
        unit = u;
        // a tight knot on the world map, side by side at four times the zoom
        var zoom = (data.views.world[2] - data.views.world[0]) / box[2];
        spread = (2 * dotR + ring) * 0.62 * clamp((zoom - 0.6) / 3, 0.3, 1);
        dotLayer.setAttribute('stroke-width', (ring * unit).toFixed(3));
        for (var i = 0; i < N; i++) place(i);
      }
    }

    // --- drawing a year
    function draw() {
      var whole = Math.floor(year + 1e-6), formed = 0, active = 0;
      var done = year >= TO;                      // the whole record, nothing faded
      for (var i = 0; i < N; i++) {
        var g = groups[i], l = lines[i], d = dots[i];
        var born = g.s <= year;
        if (born !== shown[i]) {
          shown[i] = born;
          l.style.display = born ? '' : 'none';
          if (d) d.style.display = born ? '' : 'none';
        }
        if (!born) continue;
        formed++;
        var last = g.e == null ? g.s : g.e;       // an unknown end is drawn as a stub
        // a line is at least two pixels long, so a group shows in its first year
        var to = Math.max(X(Math.min(last, year)), X(g.s) + 2);
        if (to !== x2[i]) { l.setAttribute('x2', to); x2[i] = to; }
        var over = last < whole;
        if (!over) active++;
        var fade = over && !done;
        if (fade !== ended[i]) {
          ended[i] = fade;
          l.classList.toggle('is-over', fade);
          if (d) d.classList.toggle('is-over', fade);
        }
        var fresh = done ? 0 : clamp(1 - (year - g.s) / 1.6, 0, 1);
        if (fresh !== grow[i]) { grow[i] = fresh; place(i); }
      }
      yearEl.textContent = Math.min(whole, LAST);
      countEl.textContent = done ? N + ' groups' : formed + ' formed, ' + active + ' active';
      var nx = X(Math.min(year, TO));
      now.setAttribute('x1', nx); now.setAttribute('x2', nx);
    }

    // --- picking a group
    function pick(i) {
      if (i === picked) return;
      var was = picked;
      picked = i;
      if (was >= 0) {
        lines[was].classList.remove('is-picked');
        if (dots[was]) dots[was].classList.remove('is-picked');
        place(was);
      }
      read.textContent = '';
      if (i < 0) { read.textContent = HINT; return; }
      var g = groups[i];
      lines[i].classList.add('is-picked');
      if (dots[i]) {
        dots[i].classList.add('is-picked');
        dotLayer.appendChild(dots[i]);            // on top of its neighbours
        place(i);
      }
      // names come from the data file: as text, never as markup
      tag('strong', '', read, g.n);
      var years = g.e == null ? g.s + ', end unknown' : g.e === g.s ? String(g.s) : g.s + '–' + g.e;
      read.appendChild(document.createTextNode(' · ' + KIND[g.i] + ' · ' + g.c + ' · ' + years));
    }
    function passes(i) {
      var only = root.getAttribute('data-only');
      return shown[i] && (!only || hue(groups[i]) === only);
    }
    // The pointer only has to be nearest: a line is a pixel or two thick
    function overChart(ev) {
      if (!W) return;
      var box = chart.getBoundingClientRect();
      var px = ev.clientX - box.left, py = ev.clientY - box.top;
      var at = Math.round((linesH - axisH - 4 - py) / rowH - 0.5);
      var reach = Math.ceil(14 / rowH);
      var best = -1, bestD = 1e9;
      for (var i = Math.max(0, at - reach); i <= Math.min(N - 1, at + reach); i++) {
        if (!passes(i)) continue;
        var g = groups[i], a = X(g.s), b = X(Math.min(g.e == null ? g.s : g.e, year));
        var dx = px < a ? a - px : px > b ? px - b : 0;
        var d = Math.abs(i - at) * rowH + dx * 0.35;
        if (d < bestD) { bestD = d; best = i; }
      }
      if (best >= 0) pick(best);
    }
    function overMap(ev) {
      if (!cam) return;
      var box = map.getBoundingClientRect();
      var px = ev.clientX - box.left, py = ev.clientY - box.top;
      var best = -1, bestD = 24 * 24;
      for (var i = 0; i < N; i++) {
        if (groups[i].x == null || !passes(i)) continue;
        var s = seat(i, box);
        var d = (s[0] - px) * (s[0] - px) + (s[1] - py) * (s[1] - py);
        if (d < bestD) { bestD = d; best = i; }
      }
      if (best >= 0) pick(best);
    }
    chart.addEventListener('pointermove', overChart);
    chart.addEventListener('pointerdown', overChart);
    map.addEventListener('pointermove', overMap);
    map.addEventListener('pointerdown', overMap);
    // The same by keyboard: up and down through the groups that are shown
    chart.addEventListener('keydown', function (ev) {
      var step = ev.key === 'ArrowUp' ? 1 : ev.key === 'ArrowDown' ? -1 : 0;
      if (ev.key === 'Escape') { pick(-1); return; }
      if (!step) return;
      ev.preventDefault();
      var i = picked < 0 ? (step > 0 ? -1 : N) : picked;
      do { i += step; } while (i >= 0 && i < N && !passes(i));
      if (i >= 0 && i < N) pick(i);
    });

    function size() { if (layout()) { look(fit(camName)); draw(); } }
    function setYear(y) { year = clamp(y, FROM, TO); draw(); }
    // glide the map to a region
    function go(name) {
      var a = cam, b = fit(name), t0 = null;
      camName = name;
      if (calm || !a) { look(b); return; }
      function step(ts) {
        if (t0 == null) t0 = ts;
        var t = Math.min(1, (ts - t0) / 800);
        if (camName !== name) return;
        look(between(a, b, ease(t)));
        if (t < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }
    function only(k) {
      if (k) root.setAttribute('data-only', k); else root.removeAttribute('data-only');
      if (picked >= 0 && !passes(picked)) pick(-1);
    }

    // --- the tour: each step beside the figure names a year and a region of
    // the map. A step holds its year while its text is read. Then the years
    // run with the scroll, and arrive at the next step's year as its text
    // does.
    var steps = null;
    function follow() {
      if (!mapW) return;
      if (!steps) {
        var section = root.closest('.cr-section');
        steps = section ? Array.prototype.map.call(section.querySelectorAll('.trigger[data-year]'), function (t) {
          return { el: t, year: +t.getAttribute('data-year'),
                   view: t.getAttribute('data-view') || 'world',
                   mark: t.hasAttribute('data-mark') ? +t.getAttribute('data-mark') : null };
        }) : [];
      }
      if (!steps.length) return;
      // closeread reports the step and the way through it in two messages
      // that can disagree for a moment where one step ends, so the reader's
      // place is read off the page
      var mid = window.innerHeight / 2, i = 0;
      while (i < steps.length - 1 && steps[i + 1].el.getBoundingClientRect().top <= mid) i++;
      var a = steps[i], b = steps[i + 1] || a;
      // On a phone the text is read as it comes in below the figure; beside
      // the figure it is read nearer the middle of the screen
      var u = b === a ? 0 : pace(through(a.el, b.el), window.innerWidth < 576 ? 0.32 : 0.46, 0.96);
      var mark = u < 0.12 ? a.mark : null;
      year = clamp(a.year + (b.year - a.year) * u, FROM, TO);
      camName = u < 0.5 ? a.view : b.view;
      if (mark !== marked) {
        marked = mark;
        root.classList.toggle('has-marks', mark != null);
        groups.forEach(function (g, j) {
          var on = mark != null && g.s === mark;
          lines[j].classList.toggle('is-marked', on);
          if (dots[j]) dots[j].classList.toggle('is-marked', on);
          place(j);
        });
      }
      look(between(fit(a.view), fit(b.view), u));
      draw();
    }
    root.follow = follow;

    // --- the reader's copy: play the years, pick an ideology and a region
    if (!story) {
      var play = tag('button', 'ot-play', controls, 'Play');
      play.type = 'button';
      var range = tag('input', 'ot-range', controls);
      range.type = 'range'; range.min = FROM; range.max = TO; range.step = 1; range.value = TO;
      range.setAttribute('aria-label', 'Year');

      var chips = function (label, items, act) {
        var row = tag('div', 'ot-chips', controls);
        row.setAttribute('role', 'group');
        row.setAttribute('aria-label', label);
        items.forEach(function (it, n) {
          var b = tag('button', '', row, it[1]);
          b.type = 'button';
          b.setAttribute('aria-pressed', n === 0 ? 'true' : 'false');
          b.addEventListener('click', function () {
            each(row.children, function (c) { c.setAttribute('aria-pressed', 'false'); });
            b.setAttribute('aria-pressed', 'true');
            act(it[0]);
          });
        });
      };
      chips('Groups shown', [['', 'all'], ['a', 'anarchist'], ['l', 'leftist'], ['x', 'other']], only);
      chips('Map', [['world', 'world'], ['europe', 'Europe'], ['asia', 'East Asia']], go);

      var running = false, lastT = null;
      var stop = function () { running = false; play.textContent = 'Play'; };
      var frame = function (ts) {
        if (!running) return;
        if (lastT == null) lastT = ts;
        var y = year + (ts - lastT) / 1000 * 7;         // seven years a second
        lastT = ts;
        if (y >= TO) { setYear(TO); range.value = TO; stop(); return; }
        setYear(y); range.value = Math.floor(y);
        requestAnimationFrame(frame);
      };
      play.addEventListener('click', function () {
        if (running) { stop(); return; }
        if (year >= TO - 0.5) setYear(FROM);
        running = true; lastT = null; play.textContent = 'Pause';
        requestAnimationFrame(frame);
      });
      range.addEventListener('input', function () { stop(); setYear(+range.value); });
    }

    // The figure is drawn when it is on the page and has its size, and again
    // when its boxes change: with the window, and on a phone with the
    // address bar
    function fresh() { size(); if (story) follow(); }
    if ('ResizeObserver' in window) {
      var was = '';
      new ResizeObserver(function () {
        var is = chart.clientWidth + ' ' + chart.clientHeight + ' ' + map.clientWidth + ' ' + map.clientHeight;
        if (is === was) return;
        was = is;
        fresh();
      }).observe(root);
    } else {
      window.addEventListener('load', fresh);
      window.addEventListener('resize', fresh);
    }
    return root;
  }
  window.groupsFigure = groupsFigure;

  function begin() { followLines(); pages(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
  else begin();
})();
