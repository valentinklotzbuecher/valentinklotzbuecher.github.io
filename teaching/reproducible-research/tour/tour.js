/* The tour's script. Plain JavaScript, no library, nothing from another server.

   1. A code panel is a window on its file: it scrolls to the lines a step of
      the story points at.
   2. A tall picture is a window on its page: it scrolls with the reader.
   3. ringsFigure() draws the figure of the last part: every artist of the
      example's Spotify history as a dot, in rings by the year of the first
      play. The Observable chunks at the end of the page call it. They hand
      it the table (example/artists.csv, made by example/spotify.R) and, in
      the story, tell it when the reader has scrolled.
   4. mapFigure() draws the map after it: a circle for each country the
      music comes from (tour/world.json, made by _build/make-map.R).

   The sizes and colours are in the theme files ("Scrollytelling"): this
   script measures the boxes it is given and draws into them. It is loaded at
   the end of the page and without `defer`, so that the two functions exist
   when the chunks run. */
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
  function tag(name, cls, parent, text) {
    var e = document.createElement(name);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function count(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ','); }

  // The angle between two seats of a sunflower
  var GOLDEN = Math.PI * (3 - Math.sqrt(5));

  // The table as text: a line with the names of its columns, then one line
  // for each artist. Gives the rows in the figure's order (year, then the
  // most hours first), or null if this is not the table.
  function readTable(text) {
    var lines = String(text).split(/\r?\n/).filter(function (l) { return l.trim() !== ''; });
    if (lines.length < 2) return null;
    var names = lines[0].split(',').map(function (s) { return s.trim().replace(/^"|"$/g, ''); });
    var iy = names.indexOf('first_year'), ih = names.indexOf('hours');
    if (iy < 0 || ih < 0) return null;
    var rows = [];
    for (var i = 1; i < lines.length; i++) {
      var cells = lines[i].split(',');
      var y = +cells[iy], h = +cells[ih];
      if (!isFinite(y) || !isFinite(h) || Math.floor(y) !== y || y < 2000 || y > 2100 || h < 0) return null;
      rows.push([y, h]);
    }
    rows.sort(function (a, b) { return a[0] - b[0] || b[1] - a[1]; });
    return rows;
  }

  // ringsFigure(table) is the reader's copy, with its controls.
  // ringsFigure(table, { story: true }) is the copy in the tour: it has no
  // controls and takes its year from the reader's place in the tour, each
  // time its follow() is called.
  function ringsFigure(table, options) {
    var story = !!(options && options.story);
    var root = tag('div', 'ot-fig ' + (story ? 'ot-story' : 'ot-free'));
    var head = tag('div', 'ot-head', root);
    var yearEl = tag('span', 'ot-year', head);
    var countEl = tag('span', 'ot-count', head);
    // The reader's controls sit above what they change
    var controls = story ? null : tag('div', 'ot-controls', root);
    var canvas = tag('canvas', 'ot-rings', root);
    canvas.setAttribute('role', 'img');
    if (!story) canvas.tabIndex = 0;
    var read = tag('div', 'ot-read', root);
    read.setAttribute('aria-live', 'polite');
    var HINT = story ? '' : 'Point at a ring or tap it.';
    read.textContent = HINT;

    // --- the data. Every artist has a seat on a sunflower, in the order of
    // the table: the seats of one year form a ring around the years before.
    var N = 0, FROM = 0, TO = 0, total = 0;
    var years = [], added = [], upTo = [], hoursOf = [];   // per year
    var X = [], Y = [], S = [], ringOf = [], bySize = [];  // per artist
    function load(rows) {
      N = rows.length;
      FROM = rows[0][0]; TO = rows[N - 1][0];
      years = []; added = []; upTo = []; hoursOf = [];
      for (var y = FROM; y <= TO; y++) { years.push(y); added.push(0); upTo.push(0); hoursOf.push(0); }
      X = new Float32Array(N); Y = new Float32Array(N); S = new Float32Array(N);
      ringOf = new Uint8Array(N);
      total = 0;
      rows.forEach(function (r, n) {
        var k = r[0] - FROM, far = Math.sqrt((n + 0.5) / N), turn = n * GOLDEN;
        X[n] = far * Math.cos(turn); Y[n] = far * Math.sin(turn);
        S[n] = Math.sqrt(r[1]);
        ringOf[n] = k; added[k] += 1; hoursOf[k] += r[1]; total += r[1];
      });
      for (var i = 0, sum = 0; i < years.length; i++) { sum += added[i]; upTo[i] = sum; }
      // The large dots are drawn first, the largest at the bottom
      bySize = [];
      for (var n = 0; n < N; n++) bySize.push(n);
      bySize.sort(function (a, b) { return S[b] - S[a]; });
      canvas.setAttribute('aria-label', 'Every artist as a dot, as large as its hours, in rings by the year ' +
        'of the first play: ' + count(N) + ' artists, ' + FROM + ' to ' + TO + '.');
    }

    // --- what is shown. `at` is a year: the disc holds the rings up to it.
    // Between two years the next ring is on its way, seat by seat.
    var at = 0, marks = null, picked = -1;
    function shown() {
      var f = clamp(at, FROM - 1, TO), whole = Math.floor(f), i = whole - FROM;
      var base = i < 0 ? 0 : upTo[i];
      var next = i + 1 < years.length ? upTo[i + 1] : base;
      return base + (next - base) * (f - whole);
    }
    function lit(k) {
      if (picked >= 0) return k === picked;
      return !marks || marks[years[k]] === true;
    }

    // --- drawing. The colours are the theme's: they are read off the figure.
    var W = 0, ink = null;
    function colours() {
      var css = getComputedStyle(root);
      var get = function (name) { return css.getPropertyValue(name).trim(); };
      ink = { a: get('--ot-a'), b: get('--ot-b'), plate: get('--ot-plate'),
              text: get('--ot-ink'), edge: get('--ot-edge') };
    }
    function draw() {
      if (!W || !N) return;
      if (!ink || !ink.a) colours();
      var dpr = Math.min(window.devicePixelRatio || 1, 3);
      var px = Math.round(W * dpr);
      if (canvas.width !== px) { canvas.width = px; canvas.height = px; }
      var ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, W);
      var c = W / 2, R = W / 2 - 3, M = shown();
      // A dot's area is its artist's hours. All dots together cover a fifth
      // of the disc, whatever the table.
      var K = R * Math.sqrt(0.2 / (total || 1)), least = Math.max(0.5, R * 0.0026), most = R * 0.07;
      var dim = marks != null || picked >= 0;

      // the rim of the whole disc, which shows the room to be filled, and
      // the edge of each ring that is complete
      ctx.lineWidth = 1; ctx.strokeStyle = ink.edge;
      ctx.beginPath(); ctx.arc(c, c, R, 0, 2 * Math.PI); ctx.stroke();
      years.forEach(function (y, k) {
        if (upTo[k] > M + 0.5) return;
        ctx.beginPath(); ctx.arc(c, c, R * Math.sqrt(upTo[k] / N), 0, 2 * Math.PI); ctx.stroke();
      });

      // the large dots, each ringed in the plate's colour
      var SMALL = 1.3;                 // below this radius a square reads as a dot
      ctx.lineWidth = 0.8; ctx.strokeStyle = ink.plate;
      for (var j = 0; j < N; j++) {
        var n = bySize[j], r = Math.min(K * S[n], most);
        if (r < SMALL) break;
        if (n >= M) continue;
        var k = ringOf[n];
        ctx.globalAlpha = dim && !lit(k) ? 0.2 : 1;
        ctx.fillStyle = k % 2 ? ink.b : ink.a;
        ctx.beginPath(); ctx.arc(c + R * X[n], c + R * Y[n], r, 0, 2 * Math.PI);
        ctx.fill(); ctx.stroke();
      }
      // the small ones on top, ring by ring
      var ring = -1, upto = Math.min(N, Math.floor(M));
      for (n = 0; n < upto; n++) {
        r = K * S[n];
        if (r >= SMALL) continue;
        if (ringOf[n] !== ring) {
          ring = ringOf[n];
          ctx.globalAlpha = dim && !lit(ring) ? 0.2 : 1;
          ctx.fillStyle = ring % 2 ? ink.b : ink.a;
        }
        if (r < least) r = least;
        ctx.fillRect(c + R * X[n] - r, c + R * Y[n] - r, 2 * r, 2 * r);
      }
      ctx.globalAlpha = 1;

      // the years, up the middle, where there is room for one
      ctx.font = '500 11px "IBM Plex Mono", ui-monospace, monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round'; ctx.lineWidth = 3.5; ctx.strokeStyle = ink.plate; ctx.fillStyle = ink.text;
      var placed = [];
      var room = function (mid, gap) {
        return placed.every(function (p) { return Math.abs(p - mid) >= gap; });
      };
      var label = function (k, gap) {
        var inner = k ? upTo[k - 1] : 0;
        if (inner >= M || !added[k]) return;
        if (!k && M <= upTo[0] + 0.5) return;          // the head names the first year
        var mid = k ? R * (Math.sqrt(inner / N) + Math.sqrt(Math.min(upTo[k], M) / N)) / 2 : 0;
        if (!room(mid, gap)) return;
        placed.push(mid);
        ctx.strokeText(String(years[k]), c, c - mid); ctx.fillText(String(years[k]), c, c - mid);
      };
      label(0, 0);
      if (dim) years.forEach(function (y, k) { if (lit(k)) label(k, 12); });
      years.forEach(function (y, k) { label(k, 17); });

      var whole = clamp(Math.ceil(at - 1e-6), FROM, TO);
      yearEl.textContent = String(whole);
      countEl.textContent = count(M) + (Math.round(M) === 1 ? ' artist' : ' artists');
    }

    // --- one ring, named
    function name(k) {
      read.textContent = '';
      if (k < 0) { read.textContent = HINT; return; }
      tag('strong', '', read, String(years[k]));
      var share = total ? Math.round(hoursOf[k] / total * 100) : 0;
      read.appendChild(document.createTextNode(' · ' + count(added[k]) + (added[k] === 1 ? ' artist' : ' artists') +
        ' first played · ' + count(hoursOf[k]) + ' hours in all, ' + share + '% of the total'));
    }
    function pick(k) {
      if (k === picked) return;
      picked = k; name(k); draw();
    }
    function ringAt(ev) {
      var box = canvas.getBoundingClientRect();
      var dx = ev.clientX - box.left - W / 2, dy = ev.clientY - box.top - W / 2;
      var far = Math.sqrt(dx * dx + dy * dy) / (W / 2 - 3);
      if (far > 1.02) return -1;
      var n = Math.min(1, far * far) * N;
      if (n > shown()) return -1;
      for (var k = 0; k < years.length; k++) if (n <= upTo[k] && added[k]) return k;
      return -1;
    }

    function size() {
      var w = canvas.clientWidth;
      if (!w) return false;
      W = w; colours();
      return true;
    }

    // --- the tour: each step beside the figure names a year. A step holds
    // its year while its text is read. Then the disc grows with the scroll
    // and arrives at the next step's year as its text does.
    var steps = null, markKey = '';
    function follow() {
      if (!W) return;
      if (!steps) {
        var section = root.closest('.cr-section');
        steps = section ? Array.prototype.map.call(section.querySelectorAll('.trigger[data-year]'), function (t) {
          return { el: t, year: +t.getAttribute('data-year'), mark: t.getAttribute('data-mark') || '' };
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
      at = a.year + (b.year - a.year) * u;
      var key = u < 0.12 ? a.mark : '';
      if (key !== markKey) {
        markKey = key;
        marks = null;
        if (key) { marks = {}; key.split(',').forEach(function (y) { marks[+y] = true; }); }
      }
      draw();
    }
    root.follow = follow;

    load(readTable(table) || [[2000, 0]]);
    at = TO;

    // --- the reader's copy: play the years, point at a ring, open a table
    if (!story) {
      var play = tag('button', 'ot-play', controls, 'Play');
      play.type = 'button';
      var range = tag('input', 'ot-range', controls);
      range.type = 'range'; range.step = 1;
      range.setAttribute('aria-label', 'Year');
      var own = tag('label', 'ot-own', controls, 'Open your table');
      var file = tag('input', '', own);
      file.type = 'file'; file.accept = '.csv,text/csv';

      var sync = function () { range.min = FROM; range.max = TO; range.value = clamp(Math.ceil(at), FROM, TO); };
      sync();

      var running = false, lastT = null;
      var stop = function () { running = false; play.textContent = 'Play'; };
      var frame = function (ts) {
        if (!running) return;
        if (lastT == null) lastT = ts;
        at += (ts - lastT) / 1000 * (TO - FROM + 1) / 9;      // all the years in nine seconds
        lastT = ts;
        if (at >= TO) { at = TO; sync(); draw(); stop(); return; }
        sync(); draw();
        requestAnimationFrame(frame);
      };
      play.addEventListener('click', function () {
        if (running) { stop(); return; }
        pick(-1);
        if (calm) { at = TO; sync(); draw(); return; }
        if (at >= TO - 0.01) at = FROM - 1;
        running = true; lastT = null; play.textContent = 'Pause';
        requestAnimationFrame(frame);
      });
      range.addEventListener('input', function () { stop(); at = +range.value; draw(); });
      // closeread listens for the arrow keys on the whole page
      range.addEventListener('keydown', function (ev) { ev.stopPropagation(); });

      canvas.addEventListener('pointermove', function (ev) { if (ev.pointerType === 'mouse') pick(ringAt(ev)); });
      canvas.addEventListener('pointerdown', function (ev) { pick(ringAt(ev)); });
      canvas.addEventListener('pointerleave', function (ev) { if (ev.pointerType === 'mouse') pick(-1); });
      canvas.addEventListener('keydown', function (ev) {
        var move = ev.key === 'ArrowUp' || ev.key === 'ArrowRight' ? 1
          : ev.key === 'ArrowDown' || ev.key === 'ArrowLeft' ? -1 : 0;
        if (ev.key === 'Escape') { ev.stopPropagation(); pick(-1); return; }
        if (!move) return;
        ev.preventDefault(); ev.stopPropagation();
        var k = picked < 0 ? (move > 0 ? -1 : years.length) : picked;
        do { k += move; } while (k >= 0 && k < years.length && (!added[k] || (k ? upTo[k - 1] : 0) >= shown()));
        if (k >= 0 && k < years.length) pick(k);
      });

      // The reader's own table is read here, by this script, and goes nowhere
      file.addEventListener('change', function () {
        var f = file.files && file.files[0];
        if (!f) return;
        var reader = new FileReader();
        reader.onload = function () {
          var rows = readTable(reader.result);
          file.value = '';
          if (!rows) {
            read.textContent = 'This file is not the table of artists. It needs the columns first_year and hours.';
            return;
          }
          stop(); picked = -1;
          load(rows); at = TO; sync(); draw();
          read.textContent = '';
          tag('strong', '', read, 'Your table');
          read.appendChild(document.createTextNode(' · ' + count(N) + ' artists · ' + FROM + ' to ' + TO));
        };
        reader.readAsText(f);
      });
    }

    // The figure is drawn when it is on the page and has its size, and again
    // when its box changes, when the page's fonts have come and when the
    // reader changes between the light and the dark theme
    function fresh() { if (size()) { if (story) follow(); else draw(); } }
    if ('ResizeObserver' in window) {
      var was = 0;
      new ResizeObserver(function () {
        if (canvas.clientWidth === was) return;
        was = canvas.clientWidth;
        fresh();
      }).observe(root);
    } else {
      window.addEventListener('load', fresh);
      window.addEventListener('resize', fresh);
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fresh);
    if ('MutationObserver' in window) {
      new MutationObserver(function () { setTimeout(fresh, 60); })
        .observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }
    return root;
  }
  window.ringsFigure = ringsFigure;

  // ------------------------------------------------------------------------
  // 4. The map
  // ------------------------------------------------------------------------
  var SVG = 'http://www.w3.org/2000/svg';
  function svg(name, attrs, parent) {
    var e = document.createElementNS(SVG, name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  // mapFigure(data) draws where the music comes from: the land in one colour
  // and one circle for each country, as large as its hours. The reader can
  // look at the world or at Europe and point at a circle.
  function mapFigure(data) {
    // the largest first: it lies at the bottom, the small ones on top
    var places = data.countries.slice().sort(function (a, b) { return b.h - a.h; });
    var most = places[0].h, total = data.hours;
    var root = tag('div', 'ot-fig ot-atlas');
    var head = tag('div', 'ot-head', root);
    var nameEl = tag('span', 'ot-year', head);
    var countEl = tag('span', 'ot-count', head);
    var controls = tag('div', 'ot-controls', root);
    var map = svg('svg', { 'class': 'ot-map', role: 'img', tabindex: '0',
                           'aria-label': 'Map of the world with a circle for each country, as large as the hours ' +
                                         'of music by its artists. The arrow keys step through the countries.' }, root);
    svg('path', { 'class': 'ot-land', d: data.land }, map);
    var layer = svg('g', {}, map);
    var read = tag('div', 'ot-read', root);
    read.setAttribute('aria-live', 'polite');
    var HINT = 'Point at a circle or tap it.';

    var spots = places.map(function (p) {
      return svg('circle', { 'class': 'ot-spot', cx: p.x, cy: p.y, r: 1 }, layer);
    });
    // the two largest carry their code: the plate's colour on the circle
    var codes = places.map(function (p) {
      var t = svg('text', { 'class': 'ot-code', x: p.x, y: p.y }, layer);
      t.textContent = p.c;
      return t;
    });

    // --- the view: a box of the map, widened to the shape of the drawing
    var W = 0, H = 0, cam = null, camName = 'world', picked = -1;
    function fit(name) {
      var v = data.views[name], w = v[2] - v[0], h = v[3] - v[1];
      var shape = W / H;
      if (w / h < shape) { var w2 = h * shape; return [v[0] - (w2 - w) / 2, v[1], w2, h]; }
      var h2 = w / shape;
      return [v[0], v[1] - (h2 - h) / 2, w, h2];
    }
    function between(a, b, t) { return a.map(function (v, i) { return v + (b[i] - v) * t; }); }
    function reach(p) { return Math.max(1.8, clamp(W * 0.11, 26, 64) * Math.sqrt(p.h / most)); }   // on the screen
    function look(c) {
      cam = c;
      map.setAttribute('viewBox', c.map(function (v) { return v.toFixed(2); }).join(' '));
      var unit = c[2] / W;                 // map units to a pixel of the screen
      places.forEach(function (p, i) {
        var r = reach(p);
        spots[i].setAttribute('r', (r * unit).toFixed(3));
        codes[i].style.display = r >= 15 ? '' : 'none';
        codes[i].setAttribute('font-size', (11 * unit).toFixed(3));
      });
    }
    function size() {
      if (!map.clientWidth) return false;
      W = map.clientWidth; H = map.clientHeight;
      look(fit(camName));
      return true;
    }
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

    // --- one country, named
    function name() {
      read.textContent = '';
      if (picked < 0) {
        nameEl.textContent = places.length + ' countries';
        countEl.textContent = count(total) + ' hours';
        read.textContent = HINT;
        return;
      }
      var p = places[picked];
      nameEl.textContent = p.n;
      countEl.textContent = (p.h / total >= 0.01 ? Math.round(p.h / total * 100) : '<1') + '% of the hours';
      read.appendChild(document.createTextNode(count(p.a) + ' artists · ' + count(p.h) + (Math.round(p.h) === 1 ? ' hour' : ' hours')));
    }
    function pick(i) {
      if (i === picked) return;
      if (picked >= 0) spots[picked].classList.remove('is-picked');
      picked = i;
      root.classList.toggle('has-pick', i >= 0);
      if (i >= 0) spots[i].classList.add('is-picked');
      name();
    }
    // The pointer picks the circle whose middle it is nearest to, measured in
    // that circle's own size. A small circle counts as a finger wide, so it
    // can be hit where it lies on a large one.
    function over(ev) {
      if (!cam) return;
      var box = map.getBoundingClientRect(), unit = cam[2] / W;
      var px = ev.clientX - box.left, py = ev.clientY - box.top;
      var best = -1, bestD = 1;
      places.forEach(function (p, i) {
        var dx = (p.x - cam[0]) / unit - px, dy = (p.y - cam[1]) / unit - py;
        var d = Math.sqrt(dx * dx + dy * dy) / Math.max(reach(p), 10);
        if (d <= bestD) { bestD = d; best = i; }
      });
      pick(best);
    }
    map.addEventListener('pointermove', function (ev) { if (ev.pointerType === 'mouse') over(ev); });
    map.addEventListener('pointerdown', over);
    map.addEventListener('pointerleave', function (ev) { if (ev.pointerType === 'mouse') pick(-1); });
    // The same by keyboard: through the countries, from the most hours down
    map.addEventListener('keydown', function (ev) {
      var move = ev.key === 'ArrowDown' || ev.key === 'ArrowRight' ? 1
        : ev.key === 'ArrowUp' || ev.key === 'ArrowLeft' ? -1 : 0;
      if (ev.key === 'Escape') { ev.stopPropagation(); pick(-1); return; }
      if (!move) return;
      ev.preventDefault(); ev.stopPropagation();
      pick(clamp((picked < 0 ? (move > 0 ? -1 : places.length) : picked) + move, 0, places.length - 1));
    });

    var row = tag('div', 'ot-chips', controls);
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Map');
    [['world', 'world'], ['europe', 'Europe']].forEach(function (it, n) {
      var b = tag('button', '', row, it[1]);
      b.type = 'button';
      b.setAttribute('aria-pressed', n === 0 ? 'true' : 'false');
      b.addEventListener('click', function () {
        each(row.children, function (c) { c.setAttribute('aria-pressed', 'false'); });
        b.setAttribute('aria-pressed', 'true');
        go(it[0]);
      });
    });

    name();
    if ('ResizeObserver' in window) {
      var was = '';
      new ResizeObserver(function () {
        var is = map.clientWidth + ' ' + map.clientHeight;
        if (is === was) return;
        was = is;
        size();
      }).observe(root);
    } else {
      window.addEventListener('load', size);
      window.addEventListener('resize', size);
    }
    return root;
  }
  window.mapFigure = mapFigure;

  // ------------------------------------------------------------------------
  // 5. The stream of podcast topics
  // ------------------------------------------------------------------------
  // A table as text into rows, each an object by the names of the columns.
  // A cell may stand in quotes, and then may hold a comma.
  function rowsOf(text) {
    var lines = String(text).split(/\r?\n/).filter(function (l) { return l.trim() !== ''; });
    function cells(line) {
      var out = [], cur = '', quoted = false;
      for (var i = 0; i < line.length; i++) {
        var ch = line[i];
        if (quoted) {
          if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
          else if (ch === '"') quoted = false;
          else cur += ch;
        } else if (ch === '"') quoted = true;
        else if (ch === ',') { out.push(cur); cur = ''; }
        else cur += ch;
      }
      out.push(cur);
      return out;
    }
    var names = cells(lines[0] || '').map(function (s) { return s.trim(); });
    return lines.slice(1).map(function (l) {
      var c = cells(l), row = {};
      names.forEach(function (n, i) { row[n] = c[i]; });
      return row;
    });
  }
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function quarterName(q) {                    // '2026-07-01' -> 'Jul-Sep 2026'
    var m = +q.slice(5, 7) - 1;
    return MONTHS[m] + '\u2013' + MONTHS[m + 2] + ' ' + q.slice(0, 4);
  }
  function hoursText(h) { return count(h) + (Math.round(h) === 1 ? ' hour' : ' hours'); }

  // streamFigure(podcasts, shows) draws what the podcasts are about: one band
  // for each topic, as thick as the hours in each quarter. The reader can
  // change to shares and to languages and point at a band.
  function streamFigure(podcastsText, showsText) {
    var rows = rowsOf(podcastsText), named = rowsOf(showsText);
    var all = 0;
    rows.forEach(function (r) {
      r.hours = +r.hours; all += r.hours;
    });
    named.forEach(function (s) { s.hours = +s.hours; });
    named.sort(function (a, b) { return b.hours - a.hours; });
    // Every quarter from the first to the last one in the table. The drawing
    // starts after the last quarter with next to no listening (under 0.2% of
    // all hours): the quarters before would be a line too thin to see.
    var byQuarter = {};
    rows.forEach(function (r) { byQuarter[r.quarter] = (byQuarter[r.quarter] || 0) + r.hours; });
    var ends = Object.keys(byQuarter).sort();
    var quarters = [];
    for (var y = +ends[0].slice(0, 4), m = +ends[0].slice(5, 7); ; ) {
      var q = y + '-' + (m < 10 ? '0' : '') + m + '-01';
      quarters.push(q);
      if (q >= ends[ends.length - 1]) break;
      m += 3; if (m > 12) { m = 1; y++; }
    }
    var from = 0;
    quarters.forEach(function (q, i) { if ((byQuarter[q] || 0) < all * 0.002) from = i + 1; });
    quarters = quarters.slice(Math.min(from, quarters.length - 2));
    var early = 0;
    rows.forEach(function (r) { if (r.quarter < quarters[0]) early += r.hours; });
    var firstYear = MONTHS[+quarters[0].slice(5, 7) - 1] + ' ' + quarters[0].slice(0, 4);
    var at = {}; quarters.forEach(function (q, i) { at[q] = i; });
    var small = 0;                             // hours of series too small to draw

    // The series of one view, the largest first: the hours by quarter
    function seriesBy(key) {
      var map = {}, list = [];
      rows.forEach(function (r) {
        var s = map[r[key]];
        if (!s) { s = map[r[key]] = { name: r[key], total: 0, v: quarters.map(function () { return 0; }) }; list.push(s); }
        s.total += r.hours;
        if (r.quarter in at) s.v[at[r.quarter]] += r.hours;
      });
      list.sort(function (a, b) { return b.total - a.total; });
      // a series with less than half a percent of the hours is not drawn
      list = list.filter(function (s) {
        if (s.total >= all * 0.005) return true;
        if (key === 'topic') small += s.total;
        return false;
      });
      list.forEach(function (s, k) {
        s.k = k;
        s.shows = named.filter(function (n) { return n[key] === s.name; }).slice(0, 3)
          .map(function (n) { return n.show; });
      });
      return list;
    }
    var views = { topic: seriesBy('topic'), language: seriesBy('language') };
    // the hours of a quarter, as drawn (the two views draw the same hours
    // but for the series left out)
    function sumsOf(list) {
      return quarters.map(function (q, i) { return list.reduce(function (a, s) { return a + s.v[i]; }, 0); });
    }
    var sums = sumsOf(views.topic);
    var most = Math.max.apply(null, sums), mostAt = sums.indexOf(most);

    var root = tag('div', 'ot-fig ot-stream');
    var head = tag('div', 'ot-head', root);
    var nameEl = tag('span', 'ot-year', head);
    var countEl = tag('span', 'ot-count', head);
    var controls = tag('div', 'ot-controls', root);
    var legend = tag('div', 'ot-legend', root);
    var pic = svg('svg', { 'class': 'ot-flow', role: 'img', tabindex: '0' }, root);
    var read = tag('div', 'ot-read', root);
    read.setAttribute('aria-live', 'polite');
    var HINT = 'Point at a band or tap it.';

    var view = 'topic', unit = 'hours', picked = -1, W = 0, H = 0;
    var shown = null;                          // the stacked edges on the screen
    var bands = [], keys = [];

    // The edges of the bands: for each series the lower and the upper line,
    // as shares of the height. Hours lie around the middle, shares fill it.
    function edges() {
      var list = views[view], sums = sumsOf(list);
      return list.map(function (s, k) {
        return quarters.map(function (q, i) {
          var below = 0;
          for (var j = 0; j < k; j++) below += list[j].v[i];
          if (unit === 'hours') {
            var base = 0.5 - sums[i] / most / 2;
            return [base + below / most, base + (below + s.v[i]) / most];
          }
          return sums[i] ? [below / sums[i], (below + s.v[i]) / sums[i]] : [0.5, 0.5];
        });
      });
    }
    var PAD = { top: 22, bottom: 24, side: 4 };
    function px(i) { return PAD.side + (W - 2 * PAD.side) * i / (quarters.length - 1); }
    function py(v) { return H - PAD.bottom - v * (H - PAD.top - PAD.bottom); }
    // one line through the quarters, level at each of them
    function curve(pts, back) {
      var d = '';
      for (var i = 0; i < pts.length; i++) {
        var j = back ? pts.length - 1 - i : i, p = pts[j];
        if (!i) { d += (back ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); continue; }
        var o = pts[back ? j + 1 : j - 1], mid = ((o[0] + p[0]) / 2).toFixed(1);
        d += 'C' + mid + ' ' + o[1].toFixed(1) + ' ' + mid + ' ' + p[1].toFixed(1) + ' ' +
             p[0].toFixed(1) + ' ' + p[1].toFixed(1);
      }
      return d;
    }
    function paint(e) {
      shown = e;
      e.forEach(function (band, k) {
        var lower = band.map(function (b, i) { return [px(i), py(b[0])]; });
        var upper = band.map(function (b, i) { return [px(i), py(b[1])]; });
        bands[k].setAttribute('d', curve(upper, false) + curve(lower, true) + 'Z');
      });
    }
    function move(to) {
      var from = shown, t0 = null;
      if (calm || !from || from.length !== to.length) { paint(to); return; }
      function step(ts) {
        if (t0 == null) t0 = ts;
        var t = Math.min(1, (ts - t0) / 600), e = ease(t);
        paint(to.map(function (band, k) {
          return band.map(function (b, i) {
            var a = from[k][i];
            return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e];
          });
        }));
        if (t < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }

    // --- the fixed parts: the years, the note at the widest quarter
    var back = svg('g', { 'class': 'ot-axis' }, pic);
    var flow = svg('g', {}, pic);
    var note = svg('text', { 'class': 'ot-peak' }, pic);
    function frame() {
      while (back.firstChild) back.removeChild(back.firstChild);
      quarters.forEach(function (q, i) {
        if (q.slice(5, 7) !== '01') return;
        svg('line', { x1: px(i), x2: px(i), y1: PAD.top - 6, y2: H - PAD.bottom + 4 }, back);
        var t = svg('text', { x: px(i) + 3, y: H - 7 }, back);
        t.textContent = q.slice(0, 4);
      });
      if (unit === 'hours') {
        var x = px(mostAt), end = x > W - 150;
        note.setAttribute('x', end ? W - PAD.side : x);
        note.setAttribute('y', 12);
        note.setAttribute('text-anchor', end ? 'end' : 'middle');
        note.textContent = hoursText(most) + ', ' + quarterName(quarters[mostAt]);
        note.style.display = '';
      } else note.style.display = 'none';
    }

    // --- one band, named
    function name() {
      var list = views[view];
      read.textContent = '';
      if (picked < 0) {
        nameEl.textContent = view === 'topic' ? 'Podcasts by topic' : 'Podcasts by language';
        countEl.textContent = hoursText(all);
        read.textContent = HINT;
        return;
      }
      var s = list[picked], share = s.total / all;
      nameEl.textContent = s.name;
      countEl.textContent = hoursText(s.total) + ' \u00b7 ' + (share >= 0.01 ? Math.round(share * 100) : '<1') + '%';
      if (s.shows.length) {
        read.appendChild(document.createTextNode('Most hours: '));
        tag('strong', '', read, s.shows.join(', '));
      }
    }
    function pick(k) {
      if (k === picked) return;
      picked = k;
      root.classList.toggle('has-pick', k >= 0);
      bands.forEach(function (b, i) { b.classList.toggle('is-picked', i === k); });
      keys.forEach(function (b, i) { b.setAttribute('aria-pressed', i === k ? 'true' : 'false'); });
      name();
    }

    // --- the bands and the legend of the view
    function build() {
      while (flow.firstChild) flow.removeChild(flow.firstChild);
      while (legend.firstChild) legend.removeChild(legend.firstChild);
      bands = []; keys = []; shown = null; picked = -1;
      root.classList.remove('has-pick');
      views[view].forEach(function (s, k) {
        var cls = 'ot-band ot-band-' + (k < 7 ? k + 1 : 'rest');
        var b = svg('path', { 'class': cls }, flow);
        b.addEventListener('pointermove', function (ev) { if (ev.pointerType === 'mouse') pick(k); });
        b.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); pick(k); });
        bands.push(b);
        var key = tag('button', 'ot-key', legend);
        key.type = 'button';
        key.setAttribute('aria-pressed', 'false');
        tag('span', cls, key);
        tag('span', '', key, s.name);
        key.addEventListener('click', function () { pick(picked === k ? -1 : k); });
        keys.push(key);
      });
      pic.setAttribute('aria-label', 'Hours of podcasts by quarter from ' + firstYear + ', one band for each ' +
        view + ': ' + views[view].map(function (s) { return s.name + ' ' + hoursText(s.total); }).join(', ') +
        '. The arrow keys step through the bands.');
      name();
      if (W) { frame(); paint(edges()); }
    }
    pic.addEventListener('pointerleave', function (ev) { if (ev.pointerType === 'mouse') pick(-1); });
    pic.addEventListener('pointerdown', function () { pick(-1); });
    pic.addEventListener('keydown', function (ev) {
      var n = views[view].length;
      var step = ev.key === 'ArrowDown' || ev.key === 'ArrowRight' ? 1
        : ev.key === 'ArrowUp' || ev.key === 'ArrowLeft' ? -1 : 0;
      if (ev.key === 'Escape') { ev.stopPropagation(); pick(-1); return; }
      if (!step) return;
      ev.preventDefault(); ev.stopPropagation();
      pick(clamp((picked < 0 ? (step > 0 ? -1 : n) : picked) + step, 0, n - 1));
    });

    // --- the two switches
    function chips(label, items, set) {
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
          set(it[0]);
        });
      });
    }
    chips('Bands', [['topic', 'topics'], ['language', 'languages']], function (v) {
      if (v === view) return;
      view = v; build();
    });
    chips('Height', [['hours', 'hours'], ['shares', 'shares']], function (u) {
      if (u === unit) return;
      unit = u; frame(); move(edges());
    });
    var left = [];
    if (early >= 0.5) left.push(hoursText(early) + ' before ' + firstYear);
    if (small >= 0.5) left.push(hoursText(small) + ' of other topics');
    if (left.length) tag('div', 'ot-foot', root, 'Not drawn: ' + left.join(' and ') + '.');

    function size() {
      if (!pic.clientWidth) return false;
      W = pic.clientWidth; H = pic.clientHeight;
      pic.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      frame(); paint(edges());
      return true;
    }
    build();
    if ('ResizeObserver' in window) {
      var was = '';
      new ResizeObserver(function () {
        var is = pic.clientWidth + ' ' + pic.clientHeight;
        if (is === was) return;
        was = is;
        size();
      }).observe(root);
    } else {
      window.addEventListener('load', size);
      window.addEventListener('resize', size);
    }
    return root;
  }
  window.streamFigure = streamFigure;

  function begin() { followLines(); pages(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
  else begin();
})();
