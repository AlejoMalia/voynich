/* Voynich Automaton - web viewer.
 * Data: data/voynich-data.js (window.VOYNICH). Model: ../automaton-engine/js/automaton-engine.js (window.AutomatonEngine). */
(() => {
  'use strict';
  const V = window.VOYNICH, E = window.AutomatonEngine;
  const W = E.Automaton.fromPages(V.pages);
  const NS = 'http://www.w3.org/2000/svg';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const svgEl = (tag, attrs = {}, parent = null, text = null) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text !== null) n.textContent = text;
    if (parent) parent.appendChild(n);
    return n;
  };
  const h = (tag, cls, parent, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html !== undefined) n.innerHTML = html; if (parent) parent.appendChild(n); return n; };
  const HAND_N = { Molay: 1, Troyes: 2, Paris: 3, Roldan: 4, Arthur: 5 };
  const VG = ['q', 'o', 'k', '', 'ch', 'e', 'd', 'a', 'i', 'n', 'l', 'y'];   // representative EVA glyph of each position
  const COLOR = (p) => (p <= 2 ? 'var(--head)' : p === 3 ? 'var(--space)' : 'var(--tail)');
  let script = 'eva';
  const signText = (p) => (p === E.SPACE ? '·' : script === 'voynich' ? VG[p] : E.NAMES[p]);
  const tip = $('#tip');
  const showTip = (e, html) => { tip.innerHTML = html; tip.style.opacity = 1; const x = Math.min(e.clientX + 14, innerWidth - 310); tip.style.left = x + 'px'; tip.style.top = e.clientY + 16 + 'px'; };
  const hideTip = () => { tip.style.opacity = 0; };

  /* ================================================================ navigation */
  function show(view) {
    $$('.mainnav a').forEach((a) => a.classList.toggle('on', a.dataset.view === view));
    { const nav = $('.mainnav'), on = nav.querySelector('a.on'); if (on && nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: on.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2, behavior: 'smooth' }); }
    $$('.view').forEach((v) => v.classList.toggle('on', v.id === view));
    if (view !== 'automaton') pause();
    if (view === 'stairway') Stair.draw();
    if (view === 'data') Data.draw();
    if (view === 'sources') Sources.draw();
    if (view === 'author') Author.draw();
    if (view === 'automaton') requestAnimationFrame(fitText);
    if (view === 'sources') Sources.draw();
    document.body.className = document.body.className.replace(/\bv-\w+/g, '').trim() + ' v-' + view;
    scrollTo({ top: 0, behavior: 'instant' });
  }
  $$('[data-view]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); history.replaceState(null, '', '#' + a.dataset.view); show(a.dataset.view); }));
  const totop = $('#totop');
  addEventListener('scroll', () => totop.classList.toggle('show', scrollY > 500), { passive: true });
  totop.addEventListener('click', () => scrollTo({ top: 0, behavior: 'smooth' }));

  /* script toggle (EVA letters / Voynich glyphs) */
  $$('[data-script]').forEach((b) => b.addEventListener('click', () => {
    script = b.dataset.script;
    $$('[data-script]').forEach((x) => x.classList.toggle('on', x === b));
    document.body.classList.toggle('script-voynich', script === 'voynich');
    Wheel.relabel(); refreshReadout(); Data.relabel();
  }));

  /* ================================================================ sounds */
  const AC = window.AudioContext || window.webkitAudioContext, buf = {}, raw = {}, URLS = { step: 'assets/button001.mp3', reset: 'assets/restart001.mp3' };
  let actx = null;
  Object.entries(URLS).forEach(([k, u]) => fetch(u).then((r) => r.arrayBuffer()).then((x) => { raw[k] = x; if (actx) decode(k); }).catch(() => {}));
  function decode(k) { if (!raw[k] || buf[k]) return; actx.decodeAudioData(raw[k].slice(0)).then((d) => { buf[k] = d; }).catch(() => {}); }
  function unlock() {
    if (!AC) return;
    if (!actx) { actx = new AC(); Object.keys(URLS).forEach(decode); }
    if (actx.state !== 'running') actx.resume();
    const s0 = actx.createBufferSource(); s0.buffer = actx.createBuffer(1, 1, 22050); s0.connect(actx.destination); s0.start(0);
  }
  ['pointerdown', 'keydown', 'touchstart'].forEach((ev) => addEventListener(ev, unlock, { capture: true, passive: true }));
  const fallback = Object.fromEntries(Object.entries(URLS).map(([k, u]) => [k, Array.from({ length: 6 }, () => new Audio(u))]));
  let fbi = 0;
  function sound(kind, delayMs = 0, vol = 0.5) {
    if (!soundOn) return;
    if (actx && actx.state === 'running' && buf[kind]) {
      const src = actx.createBufferSource(), g = actx.createGain(); g.gain.value = vol;
      src.buffer = buf[kind]; src.connect(g).connect(actx.destination); src.start(actx.currentTime + delayMs / 1000);
      return;
    }
    const el = fallback[kind][fbi++ % 6]; el.volume = vol;
    setTimeout(() => { try { el.currentTime = 0; el.play().catch(() => {}); } catch (e) { /* ignore */ } }, delayMs);
  }
  let soundOn = true;
  $('#sound').addEventListener('click', (e) => { soundOn = !soundOn; e.currentTarget.classList.toggle('on', soundOn); });

  /* ================================================================ wheel */
  const Wheel = (() => {
    const svg = $('#wheel'), R = 190;
    const ang = (p) => (Math.PI * 2 * (p + 1)) / 12;
    svgEl('circle', { r: R + 36, class: 'w-ring' }, svg);
    svgEl('circle', { r: R - 36, class: 'w-ring' }, svg);
    const trail = svgEl('g', {}, svg);
    const dots = [], lbls = [];
    for (let p = 0; p < 12; p++) {
      const x = R * Math.sin(ang(p)), y = -R * Math.cos(ang(p)), nx = (R + 58) * Math.sin(ang(p)), ny = -(R + 58) * Math.cos(ang(p));
      const g = svgEl('g', { transform: `translate(${x.toFixed(1)},${y.toFixed(1)})` }, svg);
      dots.push(svgEl('circle', { r: 27, fill: '#f1f1ee', stroke: p === 3 ? '#c9c9c4' : '#e2e2de', 'stroke-dasharray': p === 3 ? '4 3' : '', 'stroke-width': 1.5, class: 'w-dot' }, g));
      lbls.push(svgEl('text', { class: 'w-lbl', style: p === 3 ? 'fill:#8a8a85;font-size:11px' : '' }, g, ''));
      svgEl('text', { x: nx.toFixed(1), y: ny.toFixed(1), class: 'w-num' }, svg, String(p + 1));
    }
    const needle = svgEl('g', {}, svg);
    svgEl('line', { x1: 0, y1: 10, x2: 0, y2: -(R - 44), class: 'w-needle' }, needle);
    svgEl('circle', { r: 10, class: 'w-hub' }, svg);
    const big = { textContent: '' };
    const small = document.createElement('div'); small.className = 'wstatus'; svg.after(small);
    const top = { textContent: '' };
    let deg = 0, lastPos = null;
    function relabel() {
      lbls.forEach((t, p) => { if (p === 3) { t.textContent = 'space'; return; } t.textContent = script === 'voynich' ? VG[p] : E.NAMES[p]; t.classList.toggle('vg', script === 'voynich'); });
      if (lastPos !== null) big.textContent = signText(lastPos);
    }
    relabel();
    function light(c) {
      const col = c.pos === E.SPACE ? '#b9b9b6' : c.head ? '#1e3b6e' : '#d17a00';
      dots.forEach((d, i) => { const on = i === c.pos; d.style.transform = on ? 'scale(1.22)' : ''; d.setAttribute('fill', on ? col : '#f1f1ee'); lbls[i].classList.toggle('on', on && i !== 3); });
      lastPos = c.pos; big.textContent = signText(c.pos);
      small.textContent = c.pos === E.SPACE ? `end of word ${c.word}` : `word ${c.word + 1} · turn ${c.wordTurn}`;
    }
    function set(c, dur = 0) {
      needle.style.transition = dur ? `transform ${dur}ms cubic-bezier(.35,.6,.3,1)` : 'none';
      if (c.reset) { const cur = ((deg % 360) + 360) % 360, target = (30 * (c.pos + 1)) % 360; deg += ((target - cur) + 360) % 360; } else deg += 30 * c.jump;
      needle.style.transform = `rotate(${deg}deg)`;
    }
    function arc(a, b, color) {
      const r = R - 66, d = E.jump(a, b), pts = [];
      for (let k = 0; k <= 24; k++) { const t = ang(a) + (Math.PI * 2 * d * k) / (12 * 24); pts.push(`${(r * Math.sin(t)).toFixed(1)},${(-r * Math.cos(t)).toFixed(1)}`); }
      svgEl('path', { d: 'M' + pts.join(' L'), fill: 'none', stroke: color, 'stroke-width': 3.5, 'stroke-linecap': 'round' }, trail);
      while (trail.childNodes.length > 7) trail.removeChild(trail.firstChild);
      [...trail.childNodes].forEach((n, i, all) => n.setAttribute('stroke-opacity', (0.12 + 0.75 * (i + 1) / all.length).toFixed(2)));
    }
    function clear(id) { trail.innerHTML = ''; deg = 0; needle.style.transition = 'none'; needle.style.transform = 'rotate(0deg)'; dots.forEach((d, i) => { d.style.transform = ''; d.setAttribute('fill', '#f1f1ee'); lbls[i].classList.remove('on'); }); big.textContent = ''; small.textContent = 'press play'; top.textContent = id; lastPos = null; }
    return { set, light, arc, clear, relabel, clearTrail: () => { trail.innerHTML = ''; } };
  })();

  /* ================================================================ page model + playback */
  function segments(word) {
    const segs = [];
    for (const g of E.splitGlyphs(word)) {
      const p = E.GLYPHS[g], last = segs[segs.length - 1];
      if (p === undefined) { segs.push({ text: g, pos: null }); continue; }
      if (last && last.pos === p && (p === 5 || p === 8)) { last.text += g; continue; }
      segs.push({ text: g, pos: p });
    }
    return segs;
  }
  let page = null, steps = [], lineEls = [], lineSteps = [], cur = -1, playing = false, acc = 0, last = 0, tapeLine = -1;
  const textBox = $('#text'), tapeBox = $('#tape');

  function loadPage(id) {
    pause(); clearTimeout(pendingT); pendingFn = null;
    page = V.pages.find((p) => p.id === id);
    textBox.innerHTML = ''; steps = []; lineEls = []; lineSteps = [];
    page.lines.forEach((ln, li) => {
      const row = h('div', 'ln', textBox); h('span', 'no', row, String(ln.n)); const ws = h('div', 'ws', row);
      const coords = W.coordinates(ln.t); const ls = [];
      let block = null;
      ln.w.forEach((w, wi) => {
        if (!block) block = h('span', 'w', ws);
        for (const s of segments(w)) {
          const g = h('span', 'g', block); g.textContent = s.text;
          if (s.pos !== null) ls.push({ gEl: g, wEl: block, pos: s.pos, text: s.text });
        }
        const sep = ln.s[wi];
        if (sep === ',') h('span', 'unc', block, '·');
        else { if (sep === '.') ls.push({ gEl: null, wEl: null, pos: E.SPACE, text: '' }); block = null; }
      });
      const n = Math.min(coords.length, ls.length), startIdx = steps.length;
      for (let k = 0; k < n; k++) {
        if (ls[k].pos !== coords[k].pos) break;   // keep text and tape aligned
        const st = { ...ls[k], c: coords[k], line: li, lineNo: ln.n, k, idx: steps.length };
        if (st.gEl) st.gEl.dataset.idx = st.idx;
        steps.push(st);
      }
      lineSteps.push([startIdx, steps.length]);
      lineEls.push(row);
    });
    cur = -1; tapeLine = -1; tapeBox.innerHTML = '';
    Wheel.clear(page.id); $('#wordbar').innerHTML = '<span class="empty">the word being written appears here</span>';
    const hn = HAND_N[page.hand];
    $('#meta').innerHTML = `<span>Scribe <b>${page.hand}${hn ? ` · Hand ${hn}` : ''}</b></span><span>Language <b>${page.lang}</b></span><span>Topic <b>${page.topic}</b></span><span><b>${page.lines.length}</b> lines · <b>${steps.length.toLocaleString('en')}</b> steps</span>`;
    $('#pk-id').textContent = page.id; $('#pk-sub').textContent = `${page.hand} · ${page.lang} · ${page.topic}`;
    $$('#pp-grid button').forEach((b) => b.classList.toggle('on', b.dataset.id === id));
    textBox.scrollTop = 0; buildTape(0); updateProgress(); refreshReadout(); requestAnimationFrame(fitText);
  }
  function fitText() {
    if (!$('#automaton').classList.contains('on')) return;
    if (matchMedia('(max-width: 760px)').matches) { textBox.style.fontSize = ''; return; }
    let lo = 11, hi = 15;
    const fits = () => textBox.scrollHeight <= textBox.clientHeight + 1 && lineEls.every((r) => r.lastChild.scrollWidth <= r.lastChild.clientWidth + 1);
    if ((textBox.style.fontSize = '11px', !fits())) return;
    for (let k = 0; k < 6; k++) { const m = (lo + hi) / 2; textBox.style.fontSize = m + 'px'; if (fits()) lo = m; else hi = m; }
    textBox.style.fontSize = lo + 'px';
  }
  let fitT; addEventListener('resize', () => { clearTimeout(fitT); fitT = setTimeout(fitText, 120); });
  function buildTape(li) {
    tapeBox.innerHTML = ''; tapeLine = li;
    if (!lineSteps[li]) return;
    const [a, b] = lineSteps[li];
    for (let i = a; i < b; i++) {
      const st = steps[i], c = st.c, cell = h('div', 'cell' + (c.pos === E.SPACE ? ' sp' : ''), tapeBox);
      cell.innerHTML = c.pos === E.SPACE ? '<div class="a"></div><div class="b">4</div><div class="c">·</div>' : `<div class="a">${st.text}</div><div class="b">${c.clock}</div><div class="c">${c.jump ? '+' + c.jump : 'start'}</div>`;
      cell.title = `step ${c.i + 1} · position ${c.clock} (${E.NAMES[c.pos]}) · jump ${c.jump || '—'}`;
      cell.addEventListener('click', () => seek(i));
      st.cell = cell;
    }
  }
  function updateProgress() {
    const done = Math.max(cur + 1, 0);
    $('#progress').style.width = steps.length ? (100 * done) / steps.length + '%' : 0;
    const st = steps[cur];
    $('#progress-t').textContent = st ? `line ${st.lineNo} of ${page.lines[page.lines.length - 1].n} · step ${done} of ${steps.length}` : `${page.lines.length} lines`;
  }
  function refreshReadout() {
    const st = steps[cur], c = st && st.c;
    const cell = (k, v, cls = '') => `<div><small>${k}</small><b class="${cls}">${v}</b></div>`;
    const part = c ? (c.pos === E.SPACE ? 'space' : c.head ? 'head' : 'tail') : '—';
    $('#now').innerHTML = cell('line', st ? st.lineNo : '—') + cell('step', c ? c.i + 1 : '—') + cell('position', c ? c.clock : '—') +
      cell('sign', c ? (c.pos === E.SPACE ? 'space' : script === 'voynich' ? st.text : E.NAMES[c.pos]) : '—', c && c.pos !== E.SPACE && script === 'voynich' ? 'gl' : '') +
      cell('jump', c && c.jump ? '+' + c.jump : '—') + cell('word', c ? c.word + 1 : '—') + cell('turn', c ? c.wordTurn : '—') + cell('part', part);
  }
  function scrollInto(box, el, horizontal = false) {
    if (!el) return;
    if (horizontal) { box.scrollLeft = Math.max(0, el.offsetLeft - box.offsetLeft - box.clientWidth / 2 + el.clientWidth / 2); return; }
    const top = el.offsetTop - box.offsetTop, bottom = top + el.offsetHeight;
    if (top < box.scrollTop + 10 || bottom > box.scrollTop + box.clientHeight - 10) box.scrollTop = top - box.clientHeight / 3;
  }
  function renderWordbar(st) {
    const bar = $('#wordbar');
    if (st.c.pos === E.SPACE) return;
    if (st.c.reset || st.idx === 0 || steps[st.idx - 1].c.pos === E.SPACE || bar.querySelector('.empty')) bar.innerHTML = '';
    if (st.c.silentCrossing) h('span', 'cross', bar);
    const t = h('span', 't ' + (st.c.head ? 'h' : 'l'), bar); t.textContent = st.text;
  }
  let pendingT = null, pendingFn = null;
  function flush() { if (pendingFn) { clearTimeout(pendingT); const f = pendingFn; pendingFn = null; f(); } }
  function advance(silent = false) {
    flush();
    if (cur + 1 >= steps.length) { pause(); return false; }
    const prev = cur >= 0 ? steps[cur] : null, st = steps[++cur], c = st.c;
    const interval = 1000 / +$('#speed').value, dur = silent ? 0 : Math.round(Math.min(260, interval * 0.7));
    Wheel.set(c, dur);   // the needle starts moving now ...
    const newLine = st.line !== tapeLine || !st.cell;
    if (!silent) { if (newLine && cur > 0) sound('reset', dur, 0.6); else if (c.pos !== E.SPACE) sound('step', dur); }
    const commit = () => {   // ... and everything else happens when it lands, with the sound
      if (prev) { if (prev.gEl) prev.gEl.classList.remove('now'); if (prev.cell) prev.cell.classList.remove('now'); if (prev.wEl) prev.wEl.classList.remove('cur'); }
      if (newLine) { buildTape(st.line); Wheel.clearTrail(); }
      lineEls.forEach((r, i) => r.classList.toggle('cur', i === st.line));
      const part = c.pos === E.SPACE ? 'sp' : c.head ? 'h' : 'l';
      if (st.gEl) { st.gEl.classList.add('done', part, 'now'); if (c.rare) st.gEl.classList.add('err'); }
      if (st.wEl) st.wEl.classList.add('done', 'cur');
      if (st.cell) { st.cell.classList.add('done', part, 'now'); if (c.rare) st.cell.classList.add('rare'); }
      if (!c.reset && cur > 0 && prev) Wheel.arc(prev.c.pos, c.pos, c.pos === E.SPACE ? '#b9b9b6' : c.head ? '#1e3b6e' : '#d17a00');
      Wheel.light(c); renderWordbar(st);
      if (!silent) { scrollInto(textBox, lineEls[st.line]); if (st.wEl) { const ws = st.wEl.parentNode; if (ws.scrollWidth > ws.clientWidth) ws.scrollLeft = Math.max(0, st.wEl.offsetLeft - ws.offsetLeft - ws.clientWidth / 2); } scrollInto(tapeBox, st.cell, true); refreshReadout(); updateProgress(); }
    };
    if (dur) { pendingFn = commit; pendingT = setTimeout(flush, dur); } else commit();
    return true;
  }
  function seek(target) {
    const wasPlaying = playing; pause();
    const keep = textBox.scrollTop;
    loadPage(page.id); textBox.scrollTop = keep;
    for (let i = 0; i <= target; i++) advance(true);
    const st = steps[cur];
    scrollInto(textBox, lineEls[st.line]); scrollInto(tapeBox, st.cell, true); refreshReadout(); updateProgress();
    if (wasPlaying) play();
  }
  textBox.addEventListener('click', (e) => { const g = e.target.closest('.g'); if (g && g.dataset.idx) seek(+g.dataset.idx); });
  function tick(ts) {
    if (!playing) return;
    acc += ts - last; last = ts;
    const every = 1000 / +$('#speed').value;
    let guard = 0;
    while (acc >= every && playing && guard++ < 2) { acc -= every; advance(); }
    if (acc > every * 4) acc = 0;
    requestAnimationFrame(tick);
  }
  const ICON_PLAY = '<path d="M8 5v14l11-7z" fill="currentColor"/>', ICON_PAUSE = '<rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor"/><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor"/>';
  function play() { unlock(); if (cur >= steps.length - 1) loadPage(page.id); playing = true; $('#play-ico').innerHTML = ICON_PAUSE; acc = 1e4; last = performance.now(); requestAnimationFrame(tick); }
  function pause() { flush(); playing = false; const i = $('#play-ico'); if (i) i.innerHTML = ICON_PLAY; }
  $('#play').addEventListener('click', () => (playing ? pause() : play()));
  $('#stepf').addEventListener('click', () => { pause(); advance(); });
  $('#restart').addEventListener('click', () => loadPage(page.id));
  $('#speed').addEventListener('input', (e) => { $('#speed-v').textContent = e.target.value; });
  addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT') return; if (e.code === 'Space' && $('#automaton').classList.contains('on')) { e.preventDefault(); playing ? pause() : play(); } });

  /* ================================================================ page picker */
  (() => {
    const pop = $('#picker-pop'), grid = $('#pp-grid'), filters = $('#pp-filters'), search = $('#pp-search');
    const f = { topic: 'All', lang: 'All' };
    const topics = ['All', ...new Set(V.pages.map((p) => p.topic))];
    function renderFilters() {
      filters.innerHTML = '';
      topics.forEach((t) => { const b = h('button', f.topic === t ? 'on' : '', filters, t); b.onclick = (e) => { e.stopPropagation(); f.topic = t; renderFilters(); renderGrid(); }; });
      h('span', 'sep', filters);
      ['All', 'A', 'B'].forEach((L) => { const b = h('button', f.lang === L ? 'on' : '', filters, L === 'All' ? 'Both languages' : 'Language ' + L); b.onclick = (e) => { e.stopPropagation(); f.lang = L; renderFilters(); renderGrid(); }; });
    }
    function renderGrid() {
      grid.innerHTML = ''; const q = search.value.trim().toLowerCase();
      V.pages.filter((p) => (f.topic === 'All' || p.topic === f.topic) && (f.lang === 'All' || p.lang === f.lang) && (!q || p.id.toLowerCase().includes(q))).forEach((p) => {
        const b = h('button', page && p.id === page.id ? 'on' : '', grid, `<b>${p.id}</b>`);
        b.dataset.id = p.id; const pal = p.lang === 'A' ? ['#d9dee8', '#1e3b6e'] : p.lang === 'B' ? ['#f4e2c4', '#9c5b00'] : ['#ececea', '#6b6b67']; b.style.setProperty('--bg-c', pal[0]); b.style.setProperty('--fg-c', pal[1]);
        b.title = `${p.id} · ${p.hand} · language ${p.lang} · ${p.topic}`;
        b.onclick = () => { loadPage(p.id); pop.hidden = true; };
      });
      if (!grid.children.length) h('div', 'muted', grid, 'No pages match.');
    }
    $('#picker-btn').addEventListener('click', (e) => { e.stopPropagation(); pop.hidden = !pop.hidden; if (!pop.hidden) { renderGrid(); search.focus(); } });
    search.addEventListener('input', renderGrid);
    document.addEventListener('click', (e) => { if (!pop.hidden && !e.target.closest('#picker')) pop.hidden = true; });
    addEventListener('keydown', (e) => { if (e.key === 'Escape') pop.hidden = true; });
    renderFilters();
  })();
  loadPage(V.pages.some((p) => p.id === 'f25v') ? 'f25v' : V.pages[0].id);

  /* ================================================================ stairway */
  const GROUP_EN = { 'abre la palabra': 'opens the word', 'abre e interior': 'opens and inside', interior: 'inside', 'interior y cierre': 'inside and closes', 'cierra la palabra': 'closes the word', 'abre o cierra, casi nunca dentro': 'opens or closes, almost never inside', 'raro (menos de 100 veces)': 'rare (fewer than 100 times)' };
  const Stair = (() => {
    const S = V.stairway; let built = false, locked = null;
    const group = Object.fromEntries(S.order.map((x) => [x, GROUP_EN[S.group[x]] || S.group[x]]));
    const colors = Object.fromEntries(Object.entries(S.colors).map(([g, c]) => [GROUP_EN[g] || g, c]));
    const svg = $('#stair'), info = $('#stair-info');
    const sqEls = {}, arcEls = [];
    function draw() {
      if (built) { arcEls.forEach(({ p, down, a, b }) => { if (down || a === b) { p.classList.remove('draw'); void p.getBBox(); p.classList.add('draw'); } }); return; }
      built = true;
      $('#stair-lead').innerHTML = `Inside a word the signs go down a fixed order of ${S.order.length} rungs. <b>${S.pct_pairs} %</b> of the pairs of consecutive signs follow it, and <b>${S.pct_words} %</b> of the words only go down from start to end.`;
      const sq = 38, gap = 9, step = sq + gap, x0 = 14, n = S.order.length, Wd = x0 * 2 + n * step - gap, y0 = 330, H = 560, maxd = (n - 1) * step;
      svg.setAttribute('viewBox', `0 0 ${Wd} ${H}`);
      const rk = Object.fromEntries(S.order.map((x, i) => [x, i])), cx = (x) => x0 + rk[x] * step + sq / 2;
      const tint = (c) => { const v = [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)); return `rgb(${v.map((t) => Math.round(255 - (255 - t) * 0.26)).join(',')})`; };
      const defs = svgEl('defs', {}, svg);
      const gList = Object.keys(colors), mi = Object.fromEntries(gList.map((g, i) => [g, i]));
      gList.forEach((g, i) => { const m = svgEl('marker', { id: 'sa' + i, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 9, markerHeight: 9, markerUnits: 'userSpaceOnUse', orient: 'auto-start-reverse' }, defs); svgEl('path', { d: 'M0,0 L10,5 L0,10 z', fill: colors[g] }, m); });
      svgEl('line', { x1: x0, y1: y0, x2: Wd - x0, y2: y0, stroke: '#e4e4e0', 'stroke-width': 1.5 }, svg);
      const gA = svgEl('g', {}, svg), gS = svgEl('g', {}, svg), gL = svgEl('g', {}, svg);
      const arcH = (dx, room) => 26 + (dx / maxd) * room;
      [...S.links].sort((a, b) => a[2] - b[2]).forEach(([a, b, v]) => {
        const c = colors[group[a]], sw = 1.2 + 60 * v, down = rk[a] < rk[b]; let d, lx, ly;
        if (a === b) { const x = cx(a), y = y0 - sq / 2; d = `M${x - 8},${y} C${x - 30},${y - 58} ${x + 30},${y - 58} ${x + 8},${y}`; lx = x; ly = y - 52; }
        else if (down) { const xa = cx(a), xb = cx(b), y = y0 - sq / 2, hh = arcH(xb - xa, 330); d = `M${xa},${y} C${xa},${y - hh} ${xb},${y - hh} ${xb},${y}`; lx = (xa + xb) / 2; ly = y - hh * 0.75 - 6; }
        else { const xa = cx(a), xb = cx(b), y = y0 + sq / 2, hh = arcH(xa - xb, 190); d = `M${xa},${y} C${xa},${y + hh} ${xb},${y + hh} ${xb},${y}`; lx = (xa + xb) / 2; ly = y + hh * 0.75 + 16; }
        const p = svgEl('path', { d, class: 'arc', stroke: c, 'stroke-width': sw.toFixed(1), 'stroke-opacity': 0.85, 'marker-end': `url(#sa${mi[group[a]]})` }, gA);
        const len = p.getTotalLength();
        if (!down && a !== b) p.style.strokeDasharray = '7 5'; else { p.style.strokeDasharray = len; p.style.strokeDashoffset = len; p.classList.add('draw'); }
        const lab = svgEl('text', { x: lx, y: ly, class: 'lbl', 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 600, fill: '#1c1604', stroke: '#efe8d8', 'stroke-width': 4, 'paint-order': 'stroke', opacity: 0 }, gL, `${a === b ? a + ' → ' + a : a + ' → ' + b}  ${(100 * v).toFixed(1)} %`);
        const rec = { p, lab, a, b, v, down }; arcEls.push(rec);
        p.addEventListener('mouseenter', () => focus({ arc: rec })); p.addEventListener('mouseleave', () => focus(locked));
        p.addEventListener('click', (e) => { e.stopPropagation(); locked = locked && locked.arc === rec ? null : { arc: rec }; focus(locked); });
      });
      S.order.forEach((x, i) => {
        const c = colors[group[x]], px = x0 + i * step, g = svgEl('g', { class: 'sq' }, gS);
        svgEl('rect', { x: px, y: y0 - sq / 2, width: sq, height: sq, rx: 6, fill: tint(c), stroke: c, 'stroke-width': 2 }, g);
        svgEl('text', { x: px + sq / 2, y: y0 + 6, 'text-anchor': 'middle', 'font-size': 15, 'font-weight': 700, fill: '#1c1604', class: 'gl' }, g, x);
        svgEl('text', { x: px + sq / 2, y: y0 + sq / 2 + 15, 'text-anchor': 'middle', 'font-size': 10, fill: '#a3a39e' }, g, String(i + 1));
        sqEls[x] = { g, i };
        g.addEventListener('mouseenter', () => focus({ sign: x })); g.addEventListener('mouseleave', () => focus(locked));
        g.addEventListener('click', (e) => { e.stopPropagation(); locked = locked && locked.sign === x ? null : { sign: x }; focus(locked); });
      });
      svg.addEventListener('click', () => { locked = null; focus(null); });
      $('#stair-legend').innerHTML = gList.map((g) => `<span><i style="background:${colors[g]}"></i>${g}: <span style="font-family:var(--glyph)">${S.order.filter((x) => group[x] === g).join(' ')}</span></span>`).join('');
    }
    function focus(sel) {
      $$('.hi', svg).forEach((n) => n.classList.remove('hi'));
      arcEls.forEach((r) => r.lab.setAttribute('opacity', 0));
      if (!sel) { svg.classList.remove('focus'); info.innerHTML = 'Hover a sign or a link to highlight it; click to keep it selected.'; return; }
      svg.classList.add('focus');
      const mark = (r) => { r.p.classList.add('hi'); r.lab.classList.add('hi'); r.lab.setAttribute('opacity', 1); sqEls[r.a].g.classList.add('hi'); sqEls[r.b].g.classList.add('hi'); };
      if (sel.sign) {
        const x = sel.sign, pr = S.profile[x] || {}, st = pr.principio || 0, ins = pr.interior || 0, en = pr.final || 0, t = st + ins + en || 1;
        sqEls[x].g.classList.add('hi');
        arcEls.filter((r) => r.a === x || r.b === x).forEach(mark);
        info.innerHTML = `<b>${x}</b>&nbsp;rung ${sqEls[x].i + 1} · ${group[x]} · ${(S.count[x] || 0).toLocaleString('en')} times · at word start ${Math.round(100 * st / t)} %, inside ${Math.round(100 * ins / t)} %, at word end ${Math.round(100 * en / t)} %`;
      } else {
        const r = sel.arc; mark(r);
        info.innerHTML = `<b>${r.a} → ${r.b}</b>&nbsp;${(100 * r.v).toFixed(1)} % of all links between consecutive signs · ${r.a === r.b ? 'the same sign repeated' : r.down ? 'goes down the stairway (order kept)' : 'goes up the stairway (order broken)'}`;
      }
    }
    return { draw };
  })();

  /* ================================================================ data */
  const TIMELINE = [
    ['Parchment (calfskin vellum, radiocarbon)', 1404, 1438, '#0f1f3b'],
    ['Regiomontanus (Johannes Küngsperg)', 1436, 1476, '#162d54'],
    ['Carl Widemann, the seller (sale to Rudolf II, 1599)', 1555, 1637, '#1e3b6e'],
    ['Emperor Rudolf II', 1576, 1612, '#3d5582'],
    ['Jacobus Horčický de Tepenec', 1608, 1622, '#6f7690'],
    ['Georg Baresch', 1637, 1662, '#9c8f78'],
    ['Johannes Marcus Marci', 1662, 1666, '#b08f55'],
    ['Athanasius Kircher · Collegio Romano', 1666, 1873, '#c0862a'],
    ['Jesuits · Villa Mondragone (Frascati)', 1873, 1912, '#d7973d'],
    ['Wilfrid Voynich', 1912, 1930, '#d17a00'],
    ['Ethel Voynich and Anne Nill', 1930, 1961, '#b36900'],
    ['H. P. Kraus, bookseller', 1961, 1969, '#965700'],
    ['Yale University · Beinecke Library (MS 408)', 1969, new Date().getFullYear(), '#784600'],
  ];
  const Data = (() => {
    let built = false, abTimer = null, layerPath = null;
    function box(id, hgt) { const s = $(id); const w = Math.max(s.clientWidth, 320); s.setAttribute('viewBox', `0 0 ${w} ${hgt}`); s.setAttribute('height', hgt); s.innerHTML = ''; return [s, w]; }
    function hbars(id, rows, o = {}) {
      const rh = o.rh || 30, top = 6, hgt = rows.length * rh + top + (o.ticks ? 26 : 8), [s, w] = box(id, hgt), lw = o.lw || 190, gw = w - lw - 90;
      const max = o.max || Math.max(...rows.map((r) => r[1])), sc = (v) => Math.max((o.log ? Math.log10(Math.max(v, 1)) / Math.log10(max) : v / max) * gw, 3);
      if (o.ticks) o.ticks.forEach(([v, lab]) => { const x = lw + (o.log ? Math.log10(v) / Math.log10(max) : v / max) * gw; svgEl('line', { x1: x, x2: x, y1: top, y2: hgt - 22, stroke: '#eeeeea' }, s); svgEl('text', { x, y: hgt - 6, 'text-anchor': 'middle', class: 'm' }, s, lab); });
      rows.forEach(([name, v, color, note], i) => {
        const y = top + i * rh, bw = sc(v);
        svgEl('text', { x: lw - 12, y: y + rh / 2 + 4, 'text-anchor': 'end' }, s, name);
        const r = svgEl('rect', { x: lw, y: y + 5, width: bw, height: rh - 10, rx: 4, fill: color || 'var(--head)', class: 'grow' }, s); r.style.transitionDelay = i * 50 + 'ms';
        const t = svgEl('text', { x: lw + bw + 8, y: y + rh / 2 + 4, class: 'fade', fill: 'var(--ink2)', 'font-weight': 600 }, s, note || v);
        t.style.transitionDelay = 400 + i * 50 + 'ms';
      });
    }
    function timeline() {
      const old = $('#tl-list'); if (old) old.remove();
      $('#ch-timeline').style.display = '';
      if (innerWidth <= 760) {
        const y1n = new Date().getFullYear(), ul = h('ul', 'tl-list'); ul.id = 'tl-list';
        TIMELINE.forEach(([name, a, b, c]) => { const li = h('li', '', ul); li.innerHTML = `<i style="background:${c}"></i><span><b>${name}</b><small>${a} – ${b === y1n ? 'today' : b}</small></span>`; });
        $('#ch-timeline').style.display = 'none'; $('#ch-timeline').after(ul); return;
      }
      const rh = 30, hgt = TIMELINE.length * rh + 44, [s, w] = box('#ch-timeline', hgt), y0 = 1400, y1 = new Date().getFullYear(), gx = 8, gw = w - 16;
      const X = (y) => gx + ((y - y0) / (y1 - y0)) * gw;
      for (let y = 1400; y <= y1; y += 50) { svgEl('line', { x1: X(y), x2: X(y), y1: 0, y2: hgt - 28, stroke: '#f0f0ec' }, s); svgEl('text', { x: X(y), y: hgt - 8, 'text-anchor': 'middle', class: 'm' }, s, String(y)); }
      TIMELINE.forEach(([name, a, b, c], i) => {
        const y = 4 + i * rh, r = svgEl('rect', { x: X(a), y, width: Math.max(X(b) - X(a), 5), height: rh - 11, rx: 5, fill: c, class: 'grow' }, s); r.style.transitionDelay = i * 80 + 'ms';
        const label = `${name} · ${a}–${b === y1 ? 'today' : b}`, right = X(b) + 10 + label.length * 6.6 < w;
        const t = svgEl('text', { x: right ? X(b) + 10 : X(a) - 10, y: y + (rh - 11) / 2 + 4, 'text-anchor': right ? 'start' : 'end', class: 'fade' }, s, label); t.style.transitionDelay = 300 + i * 80 + 'ms';
      });
    }
    function matrix() {
      const st = V.stats, F = new Set(st.forbidden.map(([a, b]) => a * 12 + b)), lw = innerWidth <= 760 ? 40 : 52, cs = Math.min(36, Math.floor((Math.max($('#ch-matrix').clientWidth, 280) - lw - 4) / 12)), [s, w] = box('#ch-matrix', 12 * cs + 40), nf = cs < 30 ? 9 : 10.5;
      const lab = (p) => (p === 3 ? 'sp' : signText(p));
      for (let j = 0; j < 12; j++) svgEl('text', { x: lw + j * cs + cs / 2, y: 16, 'text-anchor': 'middle', class: 'm', style: (j === 3 ? '' : 'font-family:var(--glyph);') + (cs < 30 ? 'font-size:' + (j === 4 || j === 2 || j === 10 ? 8.5 : 11) + 'px' : (j === 3 ? '' : 'font-size:14px')) }, s, lab(j));
      for (let i = 0; i < 12; i++) {
        svgEl('text', { x: lw - 10, y: 26 + i * cs + cs / 2 + 4, 'text-anchor': 'end', class: 'm', style: i === 3 ? '' : 'font-family:var(--glyph);font-size:14px' }, s, lab(i));
        for (let j = 0; j < 12; j++) {
          const v = st.matrix[i][j], g = svgEl('g', { class: 'fade' }, s); g.style.transitionDelay = (i + j) * 25 + 'ms';
          svgEl('rect', { x: lw + j * cs + 1, y: 26 + i * cs + 1, width: cs - 2, height: cs - 2, rx: 4, fill: '#1e3b6e', 'fill-opacity': Math.min(1, v / 0.35).toFixed(2), stroke: '#eeeeea' }, g);
          if (F.has(i * 12 + j)) svgEl('text', { x: lw + j * cs + cs / 2, y: 26 + i * cs + cs / 2 + 5, 'text-anchor': 'middle', 'font-size': 15, fill: '#d64040' }, g, '×');
          else if (v >= 0.15) svgEl('text', { x: lw + j * cs + cs / 2, y: 26 + i * cs + cs / 2 + 4, 'text-anchor': 'middle', 'font-size': nf, fill: v / 0.35 >= 0.6 ? '#f5eedf' : '#1c1604', 'font-weight': 600 }, g, Math.round(100 * v));
          g.addEventListener('mousemove', (e) => showTip(e, `<b>${E.NAMES[i]} → ${E.NAMES[j]}</b><br>${(100 * v).toFixed(2)} % of the exits of ${E.NAMES[i]}${F.has(i * 12 + j) ? '<br>forbidden step' : ''}`)); g.addEventListener('mouseleave', hideTip);
        }
      }
      const lx = lw + 12 * cs + 30;
      if (w - lx > 220) [['× forbidden step (18 of 144)', '#d64040'], ['number = % of exits (shown if ≥ 15 %)', 'var(--muted)'], ['darker = more frequent', 'var(--muted)']].forEach(([t, c], k) => svgEl('text', { x: lx, y: 44 + k * 22, fill: c }, s, t));
      if ($('#d-matrix').classList.contains('seen')) requestAnimationFrame(() => $('#d-matrix').classList.add('seen'));
    }
    function turns() {
      const T = { A: [26.4, 47.3, 21.5, 3.5], B: [26.7, 58.0, 13.5, 1.6] }, hgt = 250, [s, w] = box('#ch-turns', hgt), base = 205, max = 60, groupW = (w - 40) / 4, bw = Math.min(44, groupW / 3);
      [0, 20, 40, 60].forEach((v) => { const y = base - (v / max) * 175; svgEl('line', { x1: 30, x2: w, y1: y, y2: y, stroke: '#f0f0ec' }, s); svgEl('text', { x: 24, y: y + 4, 'text-anchor': 'end', class: 'm' }, s, v + '%'); });
      ['1 turn', '2 turns', '3 turns', '4 turns'].forEach((lab, k) => {
        const gx = 40 + k * groupW + groupW / 2 - bw - 3;
        ['A', 'B'].forEach((L, m) => {
          const v = T[L][k], hh = (v / max) * 175, x = gx + m * (bw + 6);
          const r = svgEl('rect', { x, y: base - hh, width: bw, height: hh, rx: 4, fill: L === 'A' ? '#1e3b6e' : '#d17a00', class: 'growy' }, s); r.style.transitionDelay = (k * 2 + m) * 70 + 'ms';
          svgEl('text', { x: x + bw / 2, y: base - hh - 7, 'text-anchor': 'middle', class: 'fade', 'font-weight': 600 }, s, v + '%');
          r.addEventListener('mousemove', (e) => showTip(e, `Language ${L}: ${v} % of words make ${lab}`)); r.addEventListener('mouseleave', hideTip);
        });
        svgEl('text', { x: gx + bw + 3, y: base + 22, 'text-anchor': 'middle', class: 'm' }, s, lab);
      });
    }
    /* A and B: two animated wheels writing a typical two-turn word */
    const AB = (() => {
      const words = {
        A: { eva: ['ch', 'e', 'o', 'l'], pos: [4, 5, 1, 10], title: 'Language A', sub: 'long head, short tail: ch e o | l', two: 47.3 },
        B: { eva: ['q', 'o', 'k', 'e', 'd', 'y'], pos: [0, 1, 2, 5, 6, 11], title: 'Language B', sub: 'short head, long tail: q o k | e d y', two: 58.0 },
      };
      const nodes = {};
      const R = 112, ang = (p) => (Math.PI * 2 * (p + 1)) / 12;
      function build() {
        const wrap = $('#ab'); wrap.innerHTML = '';
        for (const L of ['A', 'B']) {
          const d = words[L], col = h('div', 'abw', wrap);
          h('h4', '', col, d.title); h('p', '', col, d.sub);
          const s = svgEl('svg', { viewBox: '-150 -150 300 300' }, col);
          svgEl('circle', { r: R, fill: 'none', stroke: '#e6e6e2', 'stroke-width': 1.5 }, s);
          const arcs = svgEl('g', {}, s), dots = [], labs = [];
          for (let p = 0; p < 12; p++) {
            const g = svgEl('g', { transform: `translate(${(R * Math.sin(ang(p))).toFixed(1)},${(-R * Math.cos(ang(p))).toFixed(1)})` }, s);
            dots.push(svgEl('circle', { r: 15, fill: '#faf7f0', stroke: p === 3 ? '#c9c9c4' : '#e2e2de', 'stroke-dasharray': p === 3 ? '3 2' : '', 'stroke-width': 1.2, class: 'w-dot' }, g));
            labs.push(svgEl('text', { class: 'w-lbl', style: `font-size:${p === 3 ? 8 : 11}px;${p === 3 ? 'fill:#8a8a85' : ''}` }, g, p === 3 ? 'space' : E.NAMES[p]));
          }
          const needle = svgEl('g', {}, s); svgEl('line', { x1: 0, y1: 0, x2: 0, y2: -(R - 30), class: 'w-needle', 'stroke-width': 3 }, needle); svgEl('circle', { r: 6, class: 'w-hub' }, s);
          const turnT = h('div', 'wstatus', col);
          const wd = h('div', 'wd', col); h('div', 'stat', col, `${d.two} % of the words of language ${L} make exactly two turns`);
          nodes[L] = { s, arcs, dots, labs, needle, turnT, wd, deg: 0, k: -1, sc: E.Automaton.silentCrossings(d.pos) };
        }
        relabel();
      }
      function relabel() { for (const L of ['A', 'B']) { const n = nodes[L]; if (!n) continue; n.labs.forEach((t, p) => { if (p !== 3) { t.textContent = script === 'voynich' ? VG[p] : E.NAMES[p]; t.classList.toggle('vg', script === 'voynich'); } }); } }
      function stepAll() {
        for (const L of ['A', 'B']) {
          const d = words[L], n = nodes[L], path = [E.SPACE, ...d.pos, E.SPACE];
          n.k++;
          if (n.k === 0 || n.k >= path.length + 3) {   // (re)start at the space
            n.k = 0; n.arcs.innerHTML = ''; n.wd.innerHTML = ''; n.turnT.textContent = '';
            n.deg = 30 * (E.SPACE + 1); n.needle.style.transition = 'none'; n.needle.style.transform = `rotate(${n.deg}deg)`;
            n.dots.forEach((dd, i) => { dd.style.transform = ''; dd.setAttribute('fill', '#faf7f0'); n.labs[i].classList.remove('on'); });
            continue;
          }
          if (n.k >= path.length) continue;   // pause at the end
          n.needle.style.transition = 'transform .45s cubic-bezier(.3,.7,.3,1)';
          const a = path[n.k - 1], b = path[n.k], j = E.jump(a, b);
          let dist = 0; for (let q = 1; q <= n.k; q++) dist += E.jump(path[q - 1], path[q]);
          const before = dist - j, turn = Math.floor(before / 12) + 1;
          const wi = n.k - 1, head = b !== E.SPACE && (n.sc.length ? wi < n.sc[0] : true);
          const color = b === E.SPACE ? '#a3a39e' : head ? '#1e3b6e' : '#d17a00', r = turn === 1 ? R - 40 : R - 62, pts = [];
          for (let q = 0; q <= 30; q++) { const t = ang(a) + (Math.PI * 2 * j * q) / (12 * 30); pts.push(`${(r * Math.sin(t)).toFixed(1)},${(-r * Math.cos(t)).toFixed(1)}`); }
          svgEl('path', { d: 'M' + pts.join(' L'), fill: 'none', stroke: color, 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-opacity': 0.9 }, n.arcs);
          n.deg += 30 * j; n.needle.style.transform = `rotate(${n.deg}deg)`;
          n.dots.forEach((dd, i) => { const on = i === b; dd.style.transform = on ? 'scale(1.3)' : ''; dd.setAttribute('fill', on ? color : '#faf7f0'); n.labs[i].classList.toggle('on', on && i !== 3); });
          n.turnT.textContent = b === E.SPACE ? `word closed · ${Math.round(dist / 12)} full turns` : `turn ${turn}`;
          if (b !== E.SPACE) { if (!head && n.sc[0] === wi) h('span', 'cross', n.wd); const sp = h('span', '', n.wd); sp.textContent = d.eva[wi]; sp.style.background = head ? 'var(--head)' : 'var(--tail)'; }
        }
      }
      function start() { if (!abTimer) { stepAll(); abTimer = setInterval(stepAll, 800); } }
      return { build, start, relabel };
    })();
    function layers() {
      const Ly = [['signs only', 11.31], ['+ word shape', 11.26], ['+ vocabulary and section', 11.19], ['+ memory of the lines above', 10.99], ['+ neighbouring word', 10.77], ['+ line rules', 10.64], ['+ paragraph and page rules', 10.58], ['+ bifolium, line state, repetition', 10.55], ['+ joint calibration', 10.43], ['+ self-improvement engine', 10.373]];
      const hgt = 300, [s, w] = box('#ch-layers', hgt), lx = 48, gw = w - lx - 30, top = 30, bh = 220, lo = 10.3, hi = 11.4;
      const X = (i) => lx + (i / (Ly.length - 1)) * gw, Y = (v) => top + ((hi - v) / (hi - lo)) * bh;
      [10.4, 10.6, 10.8, 11.0, 11.2, 11.4].forEach((v) => { svgEl('line', { x1: lx, x2: lx + gw, y1: Y(v), y2: Y(v), stroke: '#f0f0ec' }, s); svgEl('text', { x: lx - 10, y: Y(v) + 4, 'text-anchor': 'end', class: 'm' }, s, v.toFixed(1)); });
      svgEl('text', { x: lx, y: 12, class: 'm' }, s, 'bits per word (lower = the rules explain more)');
      const p = svgEl('path', { d: 'M' + Ly.map((r, i) => `${X(i)},${Y(r[1])}`).join(' L'), fill: 'none', stroke: '#1e3b6e', 'stroke-width': 2.5 }, s);
      const len = p.getTotalLength(); p.style.strokeDasharray = len; p.style.strokeDashoffset = len; p.style.transition = 'stroke-dashoffset 1.6s ease';
      Ly.forEach(([n, v], i) => {
        const c = svgEl('circle', { cx: X(i), cy: Y(v), r: 5.5, fill: '#1e3b6e', stroke: '#f5eedf', 'stroke-width': 2, class: 'fade' }, s); c.style.transitionDelay = i * 130 + 'ms';
        c.addEventListener('mousemove', (e) => showTip(e, `<b>${n}</b><br>${v} bits per word`)); c.addEventListener('mouseleave', hideTip);
        const t = svgEl('text', { x: X(i), y: top + bh + 26, 'text-anchor': 'middle', class: 'm fade', 'font-size': 11 }, s, String(i + 1)); t.style.transitionDelay = i * 130 + 'ms';
      });
      // end labels: placed in clear space (first above-right of its point, last below-left), never over the line
      svgEl('text', { x: X(0) + 12, y: Y(Ly[0][1]) - 12, class: 'fade', 'font-weight': 600 }, s, `${Ly[0][0]}: ${Ly[0][1]}`);
      const L9 = Ly.length - 1; svgEl('text', { x: X(L9), y: Y(Ly[L9][1]) + 24, 'text-anchor': 'end', class: 'fade', 'font-weight': 600 }, s, `${Ly[L9][0]}: ${Ly[L9][1]}`);
      let key = $('#layers-key'); if (!key) { key = h('ol', 'lkey'); key.id = 'layers-key'; s.after(key); }
      key.innerHTML = Ly.map(([n]) => `<li>${n.replace(/^\+ /, '')}</li>`).join('');
      return p;
    }
    const GL = ['q v', 'c o', 'f k p t', '·', 'ch sh z', 'cfh ckh e h', 'cph cth d s x', 'a', 'i', 'n', 'j l m r', 'b g u y'];
    const ZONE = (p) => (p <= 2 ? '#1e3b6e' : p === 3 ? '#d6d6d3' : '#d17a00');
    function ladder() {
      const [s, w] = box('#ch-ladder', 400), lx = 70, gw = w - lx - 6, bw = gw / 12, base = 250, step = 17;
      GL.forEach((g, p) => {
        const x = lx + p * bw, hh = 30 + p * step;
        const r = svgEl('rect', { x: x + 3, y: base - hh, width: bw - 6, height: hh, rx: 4, fill: ZONE(p), class: 'growy' }, s); r.style.transitionDelay = p * 60 + 'ms';
        const lbl = p === 3 ? 'space' : signText(p), stack = bw < 40 && p !== 3 && lbl.includes('/');
        const lt = svgEl('text', { x: x + bw / 2, y: base - hh + 18, 'text-anchor': 'middle', 'font-weight': 700, fill: p === 3 ? '#333' : '#f5eedf', class: 'fade', style: p === 3 ? `font-size:${bw < 40 ? 8 : 10.5}px` : 'font-family:var(--glyph);font-size:13px' }, s, stack ? '' : lbl);
        if (stack) { lt.style.fontSize = '11px'; const parts = lbl.split('/'); [parts[0], '/', parts[1]].forEach((t, k) => svgEl('tspan', { x: x + bw / 2, dy: k ? 11 : 0 }, lt, t)); }
        svgEl('text', { x: x + bw / 2, y: base + 20, 'text-anchor': 'middle', class: 'm' }, s, String(p + 1));
        g.split(' ').forEach((t, k) => svgEl('text', { x: x + bw / 2, y: base + 42 + k * 15, 'text-anchor': 'middle', style: `font-family:var(--glyph);font-size:${bw < 40 ? (t.length > 2 ? 8.5 : 10.5) : 12}px` }, s, t));
      });
      svgEl('text', { x: lx - 8, y: base + 20, 'text-anchor': 'end', class: 'm' }, s, 'position');
      svgEl('text', { x: lx - 8, y: base + 40, 'text-anchor': 'end', class: 'm' }, s, 'EVA glyphs');
      (w < 560 ? ['Inside a word the needle only moves forward;', 'past 12 it returns to 1 (one turn), like a clock hand.'] : ['Inside a word the needle only moves forward; past 12 it returns to 1 (one turn), like the hand of a clock.']).forEach((t, k) => svgEl('text', { x: w < 560 ? 8 : lx, y: base + 140 + k * 17, class: 'm' }, s, t));
    }
    function spaceWheels() {
      // sign indices in wheel order (3 = space); colour from the measured share of each sign in the head
      const HEAD12 = { 0: 98, 1: 57, 2: 69, 4: 78, 5: 73, 6: 64, 7: 71, 8: 68, 9: 67, 10: 55, 11: 61 };
      const HEAD4 = { 0: 99, 1: 78, 2: 90, 4: 64, 5: 36, 6: 41, 7: 36, 8: 32, 9: 31, 10: 27, 11: 31 };
      [['#ch-sp12', [0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 3], HEAD12], ['#ch-sp4', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], HEAD4]].forEach(([id, order, HD]) => {
        const s = $(id); if (!s) return; s.innerHTML = '';
        const cx = 180, cy = 180, R = 122;
        svgEl('circle', { cx, cy, r: R, fill: 'none', stroke: '#e3e3df', 'stroke-width': 2 }, s);
        order.forEach((p, i) => {
          const a = (Math.PI * 2 * (i + 1)) / 12, x = cx + R * Math.sin(a), y = cy - R * Math.cos(a);
          const c = svgEl('circle', { cx: x, cy: y, r: 19, fill: p === 3 ? '#d6d6d3' : HD[p] > 50 ? '#1e3b6e' : '#d17a00', class: 'fade' }, s); c.style.transitionDelay = i * 50 + 'ms';
          svgEl('text', { x, y: y + 4, 'text-anchor': 'middle', 'font-weight': 700, fill: p === 3 ? '#333' : '#f5eedf', class: 'fade', style: p === 3 ? 'font-size:9px' : 'font-family:var(--glyph);font-size:12px' }, s, p === 3 ? 'space' : signText(p));
          svgEl('text', { x: cx + (R + 34) * Math.sin(a), y: cy - (R + 34) * Math.cos(a) + 4, 'text-anchor': 'middle', class: 'm' }, s, String(i + 1));
        });
        const r2 = 70, a0 = Math.PI * 2 * 0.6 / 12, a1 = Math.PI * 2 * 3.3 / 12, mid = id.slice(1) + '-ar';
        const m = svgEl('marker', { id: mid, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 8, markerHeight: 8, orient: 'auto' }, svgEl('defs', {}, s)); svgEl('path', { d: 'M0,0 L10,5 L0,10 z', fill: '#777' }, m);
        svgEl('path', { d: `M${cx + r2 * Math.sin(a0)},${cy - r2 * Math.cos(a0)} A${r2},${r2} 0 0 1 ${cx + r2 * Math.sin(a1)},${cy - r2 * Math.cos(a1)}`, fill: 'none', stroke: '#777', 'stroke-width': 2, 'marker-end': `url(#${mid})` }, s);
        svgEl('text', { x: cx, y: cy + 4, 'text-anchor': 'middle', class: 'm', style: 'font-size:11px' }, s, 'one direction only');
      });
    }
    function foldWheel() {
      const [s, w] = box('#ch-fold', 400), cx = w / 2, cy = 160, R = 120;
      svgEl('circle', { cx, cy, r: R, fill: 'none', stroke: '#e3e3df', 'stroke-width': 2 }, s);
      for (let p = 0; p < 12; p++) {
        const a = (Math.PI * 2 * (p + 1)) / 12, x = cx + R * Math.sin(a), y = cy - R * Math.cos(a);
        const c = svgEl('circle', { cx: x, cy: y, r: 18, fill: ZONE(p), class: 'fade' }, s); c.style.transitionDelay = p * 60 + 'ms';
        svgEl('text', { x, y: y + 4, 'text-anchor': 'middle', 'font-weight': 700, fill: p === 3 ? '#333' : '#f5eedf', class: 'fade', style: p === 3 ? 'font-size:9px' : 'font-family:var(--glyph);font-size:12px' }, s, p === 3 ? 'space' : signText(p));
        svgEl('text', { x: cx + (R + 32) * Math.sin(a), y: cy - (R + 32) * Math.cos(a) + 4, 'text-anchor': 'middle', class: 'm' }, s, String(p + 1));
      }
      const r2 = 70, a0 = Math.PI * 2 * 0.6 / 12, a1 = Math.PI * 2 * 3.3 / 12;
      svgEl('path', { d: `M${cx + r2 * Math.sin(a0)},${cy - r2 * Math.cos(a0)} A${r2},${r2} 0 0 1 ${cx + r2 * Math.sin(a1)},${cy - r2 * Math.cos(a1)}`, fill: 'none', stroke: '#777', 'stroke-width': 2, 'marker-end': 'url(#fold-ar)' }, s);
      const m = svgEl('marker', { id: 'fold-ar', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 8, markerHeight: 8, orient: 'auto' }, svgEl('defs', {}, s)); svgEl('path', { d: 'M0,0 L10,5 L0,10 z', fill: '#777' }, m);
      svgEl('text', { x: cx, y: cy + 4, 'text-anchor': 'middle', class: 'm' }, s, 'one direction only');
      [['#1e3b6e', w < 420 ? 'head ends: q o k/t (before the space)' : 'where the head ends: q o k/t (just before the space)'], ['#d6d6d3', 'the space (position 4)'], ['#d17a00', w < 420 ? 'tail runs: ch/sh e d a i n l/r y' : 'where the tail runs: ch/sh e d a i n l/r y']].forEach(([c, t], k) => {
        svgEl('circle', { cx: 20, cy: 330 + k * 24, r: 6, fill: c }, s); svgEl('text', { x: 34, y: 334 + k * 24 }, s, t);
      });
    }
    function shape() {
      const G = [['Voynich A', 26, 47, 26], ['Voynich B', 27, 58, 15], ['Latin', 4, 16, 79], ['German', 22, 34, 44], ['Bavarian', 27, 32, 41], ['Italian', 30, 28, 42], ['Czech', 22, 25, 53], ['Hungarian', 55, 24, 21]];
      const C = ['#a5b1c5', '#1e3b6e', '#d17a00'], rh = 28, [s, w] = box('#ch-shape', G.length * rh + 40), lw = w < 420 ? 86 : 120, gw = w - lw - 10, lgx = w < 420 ? 8 : lw, lgs = w < 420 ? 96 : 110;
      G.forEach(([n, a, b, c], i) => {
        const y = 4 + i * rh; let x = lw; const tot = a + b + c;
        svgEl('text', { x: lw - 12, y: y + rh / 2 + 3, 'text-anchor': 'end', 'font-weight': n.startsWith('Voy') ? 700 : 500 }, s, n);
        [a, b, c].forEach((v, k) => {
          const ww = (v / tot) * gw;
          const r = svgEl('rect', { x: x + 1, y: y + 4, width: Math.max(ww - 2, 1), height: rh - 9, rx: 4, fill: C[k], class: 'grow' }, s); r.style.transitionDelay = i * 60 + 'ms';
          if (v >= 9) svgEl('text', { x: x + ww / 2, y: y + rh / 2 + 3, 'text-anchor': 'middle', 'font-size': 11, fill: k ? '#f5eedf' : '#1f3d66', 'font-weight': 600, class: 'fade' }, s, v + ' %');
          x += ww;
        });
      });
      const ly = G.length * rh + 26;
      [['1 turn', C[0]], ['2 turns', C[1]], ['3 or more', C[2]]].forEach(([t, c], k) => { svgEl('circle', { cx: lgx + 6 + k * lgs, cy: ly - 4, r: 6, fill: c }, s); svgEl('text', { x: lgx + 18 + k * lgs, y: ly }, s, t); });
    }
    const blueScale = (t) => { t = Math.max(0, Math.min(1, t)); const a = [197, 205, 220], b = [30, 59, 110]; return `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * t)).join(',')})`; };
    function charts() {
      timeline(); matrix(); turns(); ladder(); foldWheel(); spaceWheels(); shape();
      hbars('#ch-reset', [['A · inside the line', 21.7, '#1e3b6e', '21.7× chance'], ['A · from one line to the next', 1.0, '#a5b1c5', '1.0×'], ['B · inside the line', 71.9, '#d17a00', '71.9× chance'], ['B · from one line to the next', 1.4, '#ecc999', '1.4×']], { log: true, max: 100, lw: 220, ticks: [[1, '1×'], [10, '10×'], [100, '100×']] });
      const st = V.stats; const order = ['Troyes', 'Paris', 'Arthur', 'Molay', 'Roldan'];
      hbars('#ch-errors', order.filter((k) => st.scribe_errors_per_mille[k]).map((k) => [`${k} · Hand ${HAND_N[k]}`, st.scribe_errors_per_mille[k], blueScale(st.scribe_errors_per_mille[k] / 10), st.scribe_errors_per_mille[k] + ' ‰']), { lw: 160, max: 10 });
      const L = [['Voynich manuscript', 1.754, '#1e3b6e'], ['Recovery test', 1.930, '#a5b1c5'], ['Hungarian', 3.013], ['Italian', 3.280], ['Catalan', 3.334], ['Czech', 3.354], ['German without Bavarian', 3.359], ['Castilian', 3.373], ['German', 3.395], ['Bavarian', 3.395], ['Occitan', 3.419], ['Polish', 3.422], ['French', 3.505], ['Middle English', 3.523], ['Latin', 3.544]];
      hbars('#ch-langs', L.map(([n, v, c]) => [n, v, c || '#d17a00', v.toFixed(2) + ' bits']), { max: 3.6, lw: 190, rh: 25 });
      layerPath = layers();
      $$('#data .dsec.seen').forEach(reveal);
    }
    function reveal(c) { c.classList.add('seen'); if (c.id === 'd-layers' && layerPath) requestAnimationFrame(() => { layerPath.style.strokeDashoffset = 0; }); if (c.id === 'd-ab') AB.start(); }
    function draw() {
      if (built) return; built = true;
      $('#tiles').innerHTML = [['12', 'positions on the wheel; the space is a tooth, at hour 4'], ['18 / 144', 'steps never taken (forbidden)'], ['86 %', 'of sign pairs follow the stairway order'], ['1.75', 'bits per step in language B (1.97 in A)'], ['3.01 – 3.54', 'bits per step for 13 period languages'], ['5', 'scribes, one wheel underneath']]
        .map(([b, s]) => `<div class="tile"><b>${b}</b><span>${s}</span></div>`).join('');
      const nav = $('#subnav');
      $$('#data .dsec').forEach((sct) => { const a = h('a', '', nav, sct.dataset.title); a.href = '#' + sct.id; a.addEventListener('click', (e) => { e.preventDefault(); scrollTo({ top: sct.getBoundingClientRect().top + scrollY - 150, behavior: 'smooth' }); }); });
      AB.build(); charts();
      const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) reveal(e.target); }), { threshold: 0.15 });
      $$('#data .dsec').forEach((c) => io.observe(c));
      const spy = () => { let on = $$('#data .dsec')[0].id; $$('#data .dsec').forEach((sct) => { if (sct.getBoundingClientRect().top < 220) on = sct.id; }); $$('#subnav a').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + on)); };
      addEventListener('scroll', spy, { passive: true }); spy();
      let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if ($('#data').classList.contains('on')) charts(); }, 200); });
    }
    function relabel() { if (built) { matrix(); ladder(); foldWheel(); spaceWheels(); AB.relabel(); } }
    return { draw, relabel };
  })();

  /* ================================================================ sources */
  const Sources = (() => {
    let built = false;
    function draw() {
      if (built || !window.SOURCES) return; built = true;
      const S = window.SOURCES, list = $('#src-list'), nav = $('#src-nav');
      $('#src-intro').innerHTML = S.intro;
      S.groups.forEach((g, i) => {
        const sec = h('div', 'card src-group', list); sec.id = 'src-' + i;
        const title = g.title.replace(/\s*\(\d+\)\s*$/, '');
        h('h3', '', sec, `${title}<small>${g.items.length}</small>`);
        h('ol', '', sec, g.items.map((x) => `<li>${x}</li>`).join(''));
        const SHORT = { 'Studies, editions and books': 'Studies and books', 'Period documents and works studied': 'Period documents', 'Archives and collections': 'Archives', 'Manuscripts consulted or catalogued': 'Manuscripts', 'Data and corpora': 'Data', 'Online resources': 'Online resources', 'Images used on this site': 'Images' };
        const a = h('a', '', nav, SHORT[title] || title); a.href = '#src-' + i;
        a.addEventListener('click', (e) => { e.preventDefault(); scrollTo({ top: sec.getBoundingClientRect().top + scrollY - 150, behavior: 'smooth' }); });
      });
      const spy = () => { if (!$('#sources').classList.contains('on')) return; let on = 'src-0'; $$('.src-group').forEach((x) => { if (x.getBoundingClientRect().top < 220) on = x.id; }); $$('#src-nav a').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + on)); };
      addEventListener('scroll', spy, { passive: true }); spy();
    }
    return { draw };
  })();

  addEventListener('scroll', () => document.body.classList.toggle('scrolled', scrollY > 40), { passive: true });

  /* ================================================================ author */
  const Author = (() => {
    let built = false;
    function draw() {
      if (built || !window.AUTHOR) return; built = true;
      const A = window.AUTHOR, list = $('#au-list'), nav = $('#au-nav');
      $('#au-intro').innerHTML = A.intro;
      $('#au-facts').innerHTML = A.facts.map(([b, t]) => `<div class="tile"><b>${b}</b><span>${t}</span></div>`).join('');
      A.groups.forEach((g, i) => {
        const sec = h('div', 'card src-group au-group', list); sec.id = 'au-' + i;
        h('h3', '', sec, g.title);
        h('ul', 'au-items', sec, g.items.map(([k, t]) => `<li><span class="tag ${k === 'H' ? 'h' : 'd'}" title="${k === 'H' ? 'hypothesis' : 'documented'}">${k}</span><span>${t}</span></li>`).join(''));
        const a = h('a', '', nav, g.short); a.href = '#au-' + i;
        a.addEventListener('click', (e) => { e.preventDefault(); scrollTo({ top: sec.getBoundingClientRect().top + scrollY - 150, behavior: 'smooth' }); });
      });
      const spy = () => { if (!$('#author').classList.contains('on')) return; let on = 'au-0'; $$('.au-group').forEach((x) => { if (x.getBoundingClientRect().top < 220) on = x.id; }); $$('#au-nav a').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + on)); };
      addEventListener('scroll', spy, { passive: true }); spy();
    }
    return { draw };
  })();

  const startView = (location.hash || '#automaton').slice(1);
  show(['stairway', 'author', 'data', 'paper', 'sources'].includes(startView) ? startView : 'automaton');
})();
