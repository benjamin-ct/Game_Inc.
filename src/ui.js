// Paddock Inc. — interface (DOM, SVG, sons, sauvegarde, boucle de jeu).
(function () {
  'use strict';
  const E = window.Engine;
  const SAVE_KEY = 'paddock-inc-v1';
  const SETTINGS_KEY = 'paddock-inc-settings';
  const PLAYER = { name: 'Ton écurie', code: 'PDK', color: '#f5c518' };
  const timeScale = Number(new URLSearchParams(location.search).get('vitesse')) || 1;

  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const svgEl = (tag, attrs) => {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  };

  // ---------- Formatage ----------
  const SUFFIXES = ['', ' k', ' M', ' Md', ' T', ' Qa', ' Qi', ' Sx', ' Sp', ' Oc'];
  function fmt(n) {
    if (!isFinite(n)) return '∞';
    if (n < 0) return '-' + fmt(-n);
    if (n < 10) return n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
    if (n < 1000) return Math.floor(n).toLocaleString('fr-FR');
    const tier = Math.floor(Math.log10(n) / 3);
    if (tier >= SUFFIXES.length) return n.toExponential(2).replace('.', ',');
    const v = n / Math.pow(1000, tier);
    return v.toLocaleString('fr-FR', { maximumFractionDigits: v < 100 ? 2 : 1 }) + SUFFIXES[tier];
  }
  const fmtMoney = (n) => fmt(n) + ' €';
  const fmtSec = (n) => n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const pct = (x) => Math.round(x * 100) + ' %';
  function gpName(name) {
    return /^[AEIOUYÉ]/i.test(name) ? `Grand Prix d'${name}` : `Grand Prix de ${name}`;
  }

  // ---------- Réglages et sauvegarde ----------
  const settings = { sound: false, buyMode: 1 };
  try { Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}); } catch (e) { /* réglages par défaut */ }
  function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* ignoré */ } }

  const serialize = () => JSON.stringify(s, (k, v) => (k === 'ev' ? undefined : v));

  function load() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { raw = null; }
    const st = E.restore(raw);
    if (raw) {
      const off = E.applyOffline(st, Date.now());
      if (off.gain >= 1) {
        E.log(st, `🏭 Pendant ton absence (${Math.round(off.elapsed / 60)} min), l'usine a produit ${fmt(off.gain)} R&D.`);
      }
    }
    return st;
  }
  function save() {
    s.lastSave = Date.now();
    try { localStorage.setItem(SAVE_KEY, serialize()); } catch (e) { /* stockage plein ou interdit */ }
  }

  let s = load();

  // ---------- Sons (synthétisés, coupés par défaut) ----------
  let actx = null;
  function audio() {
    if (!settings.sound) return null;
    if (!actx) {
      try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
    }
    if (actx.state === 'suspended') actx.resume().catch(() => {});
    return actx;
  }
  function tone(freq, dur, type, vol, when) {
    const a = audio();
    if (!a) return;
    const t = a.currentTime + (when || 0);
    const o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.06, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  const arpeggio = (notes, step) => notes.forEach((f, i) => tone(f, 0.18, 'triangle', 0.07, i * (step || 0.09)));
  const SFX = {
    attack: () => tone(130 + Math.random() * 40, 0.05, 'sawtooth', 0.025),
    lap: () => tone(880, 0.07, 'square', 0.03),
    pitIn: () => { tone(520, 0.1, 'square', 0.05); tone(390, 0.12, 'square', 0.05, 0.12); },
    pitOut: () => tone(700, 0.12, 'triangle', 0.05),
    up: () => tone(660, 0.07, 'triangle', 0.04),
    down: () => tone(280, 0.09, 'triangle', 0.04),
    issue: () => tone(95, 0.35, 'sawtooth', 0.06),
    rain: () => tone(180, 0.5, 'sine', 0.05),
    win: () => arpeggio([523, 659, 784, 1047]),
    podium: () => arpeggio([523, 659, 784]),
    finish: () => tone(440, 0.2, 'triangle', 0.05),
    achievement: () => arpeggio([880, 1175, 1568], 0.07),
    buy: () => tone(1200, 0.04, 'sine', 0.03),
  };

  // ---------- Circuit ----------
  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Chaque Grand Prix a son propre tracé, généré à partir de son numéro.
  function buildTrackShape(seed) {
    const r = rng(seed * 7919 + 13);
    const h = [
      { k: 2, a: 0.06 + r() * 0.12, p: r() * 6.28 },
      { k: 3, a: 0.06 + r() * 0.12, p: r() * 6.28 },
      { k: 4, a: r() * 0.08, p: r() * 6.28 },
      { k: 5, a: r() * 0.05, p: r() * 6.28 },
    ];
    const N = 480, pts = [];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < N; i++) {
      const th = (i / N) * Math.PI * 2;
      let rad = 1;
      for (const w of h) rad += w.a * Math.sin(w.k * th + w.p);
      const x = 400 + 280 * rad * Math.cos(th), y = 230 + 150 * rad * Math.sin(th);
      pts.push([x, y]);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const cum = [0];
    for (let i = 1; i <= N; i++) {
      const a = pts[i - 1], b = pts[i % N];
      cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    const pad = 32;
    const box = { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad };
    return { pts, cum, total: cum[N], N, box };
  }

  function pointAt(shape, frac) {
    const target = (((frac % 1) + 1) % 1) * shape.total;
    let lo = 0, hi = shape.N;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (shape.cum[mid] <= target) lo = mid; else hi = mid; }
    const a = shape.pts[lo], b = shape.pts[(lo + 1) % shape.N];
    const seg = shape.cum[lo + 1] - shape.cum[lo] || 1;
    const t = (target - shape.cum[lo]) / seg;
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    return { x: a[0] + dx * t, y: a[1] + dy * t, tx: dx / len, ty: dy / len, nx: -dy / len, ny: dx / len };
  }

  let shape = null, carNodes = null, drawnTrackIdx = -1, playerXY = { x: 400, y: 230 };

  function carShape(color, w, h, player) {
    const g = svgEl('g', {});
    const body = svgEl('g', { class: 'body' });
    body.append(
      svgEl('rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx: h / 2.6, fill: color, stroke: '#15181c', 'stroke-width': player ? 2 : 1.4 }),
      svgEl('rect', { x: w / 2 - 3, y: -h / 2 - 1.5, width: 3, height: h + 3, rx: 1, fill: '#15181c' }),   // aileron avant
      svgEl('rect', { x: -w / 2 - 1, y: -h / 2 - 1, width: 3, height: h + 2, rx: 1, fill: '#15181c' }),    // aileron arrière
      svgEl('circle', { cx: -1, cy: 0, r: h / 4, fill: '#15181c' }),                                          // cockpit
    );
    if (player) g.append(svgEl('circle', { r: 16, fill: 'none', stroke: color, 'stroke-width': 2, opacity: 0.4 }));
    g.append(body);
    return g;
  }

  function drawTrack() {
    const svg = $('track');
    svg.textContent = '';
    drawnTrackIdx = s.raceIdx;
    shape = buildTrackShape(s.raceIdx);
    const b = shape.box;
    svg.setAttribute('viewBox', `${b.x.toFixed(0)} ${b.y.toFixed(0)} ${b.w.toFixed(0)} ${b.h.toFixed(0)}`);
    $('trackWrap').style.setProperty('--ar', `${b.w.toFixed(0)} / ${b.h.toFixed(0)}`);
    const d = 'M' + shape.pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + 'Z';
    const common = { d, fill: 'none', 'stroke-linejoin': 'round' };
    svg.append(
      svgEl('path', { ...common, stroke: '#2c3138', 'stroke-width': 54 }),
      svgEl('path', { ...common, stroke: '#f2f1ec', 'stroke-width': 36 }),
      svgEl('path', { ...common, stroke: '#e2362b', 'stroke-width': 36, 'stroke-dasharray': '12 12' }),
      svgEl('path', { ...common, stroke: '#3d424b', 'stroke-width': 28, class: 'asphalt' }),
    );
    // Ligne de départ en damier.
    const p0 = pointAt(shape, 0);
    for (let i = -3; i < 3; i++) {
      for (let j = 0; j < 2; j++) {
        const cx = p0.x + p0.nx * (i * 4.6 + 2.3) + p0.tx * (j * 4.6 - 2.3);
        const cy = p0.y + p0.ny * (i * 4.6 + 2.3) + p0.ty * (j * 4.6 - 2.3);
        svg.append(svgEl('rect', { x: cx - 2.3, y: cy - 2.3, width: 4.6, height: 4.6, fill: (i + j) % 2 ? '#f2f1ec' : '#15181c' }));
      }
    }
    carNodes = E.RIVALS.map(rv => { const c = carShape(rv.color, 15, 7.5, false); svg.append(c); return c; });
    const me = carShape(PLAYER.color, 21, 10, true);
    svg.append(me);
    carNodes.push(me);
  }

  function pose(node, p, off) {
    const x = p.x + p.nx * off, y = p.y + p.ny * off;
    const ang = Math.atan2(p.ty, p.tx) * 180 / Math.PI;
    node.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    node.lastChild.setAttribute('transform', `rotate(${ang.toFixed(1)})`);
    return { x, y };
  }

  function placeCars() {
    const race = s.race;
    E.RIVALS.forEach((rv, i) => {
      pose(carNodes[i], pointAt(shape, E.rivalDist(race, race.rivals[i])), ((i % 3) - 1) * 6);
    });
    playerXY = pose(carNodes[carNodes.length - 1], pointAt(shape, race.dist), 0);
  }

  // ---------- Effets : textes qui s'envolent et notifications ----------
  function toWrap(x, y) {
    const svg = $('track');
    const m = svg.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = x; pt.y = y;
    const p = pt.matrixTransform(m);
    const r = $('trackWrap').getBoundingClientRect();
    return { x: p.x - r.left, y: p.y - r.top };
  }
  function floatText(text, cls, dy) {
    const p = toWrap(playerXY.x, playerXY.y);
    const f = el('span', 'float ' + cls, text);
    f.style.left = p.x + 'px';
    f.style.top = (p.y - 16 - (dy || 0)) + 'px';
    $('floats').append(f);
    setTimeout(() => f.remove(), 1400);
  }
  let toastTimer = 0;
  function toast(text) {
    const t = $('toast');
    t.textContent = text;
    t.hidden = false;
    t.style.animation = 'none';
    void t.offsetWidth;
    t.style.animation = '';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 3300);
  }

  function handleEvents() {
    for (const ev of s.ev) {
      switch (ev.type) {
        case 'lap':
          floatText('+' + fmtMoney(ev.money), 'money', 0);
          floatText('+' + fmt(ev.rd) + ' R&D', 'rd', -20);
          SFX.lap();
          break;
        case 'issue': floatText('Panne', 'bad'); SFX.issue(); break;
        case 'pitIn': SFX.pitIn(); break;
        case 'pitOut': SFX.pitOut(); break;
        case 'rainStart': SFX.rain(); break;
        case 'finish': (ev.pos === 1 ? SFX.win : ev.pos <= 3 ? SFX.podium : SFX.finish)(); break;
        case 'title': toast('Champion du monde !'); break;
        case 'achievement': toast(`Objectif atteint : ${ev.name}`); SFX.achievement(); break;
      }
    }
    s.ev.length = 0;
  }

  // ---------- Pneus ----------
  function buildCompounds() {
    const box = $('compounds');
    box.append(el('span', 'lbl', 'Prochaine gomme'));
    Object.keys(E.COMPOUNDS).forEach((k, i) => {
      const c = E.COMPOUNDS[k];
      const b = el('button');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.dataset.c = k;
      b.title = `${c.desc} (touche ${i + 1})`;
      const chip = el('span', 'chip', c.short);
      chip.style.color = c.color;
      b.append(chip, document.createTextNode(c.name));
      b.addEventListener('click', () => { E.setCompound(s, k); renderCompounds(); });
      box.append(b);
    });
  }
  function renderCompounds() {
    for (const b of $('compounds').querySelectorAll('button')) b.setAttribute('aria-checked', String(b.dataset.c === s.nextCompound));
  }

  // ---------- Boutiques ----------
  const shopRows = [];

  function makeRow(list, cfg) {
    const li = el('li');
    const info = el('div');
    const name = el('div', 'name', cfg.name);
    const lvl = el('span', 'lvl');
    name.append(lvl);
    const desc = el('div', 'desc');
    info.append(name, desc);
    const btn = el('button', cfg.currency);
    btn.type = 'button';
    btn.addEventListener('click', () => {
      const n = cfg.bulk ? E.buyMany(s, cfg.group, cfg.key, settings.buyMode) : (cfg.buy() ? 1 : 0);
      if (n) { SFX.buy(); updateShop(); save(); }
    });
    li.append(info, btn);
    list.append(li);
    shopRows.push({ li, lvl, desc, btn, cfg });
  }

  function buildShop() {
    for (const k in E.PARTS) {
      const def = E.PARTS[k];
      makeRow($('shopParts'), {
        name: def.name, currency: 'rd', group: 'parts', key: k, bulk: true,
        level: () => s.parts[k],
        desc: () => k === 'reliability' ? `${def.desc} (actuellement ${pct(E.issueChance(s))} par tour)` : def.desc,
        locked: () => (s.era < def.era ? `Ère ${def.era}` : null),
      });
    }
    const staffKeys = Object.keys(E.STAFF);
    staffKeys.forEach((k, i) => {
      const def = E.STAFF[k];
      makeRow($('shopStaff'), {
        name: def.name, currency: 'money', group: 'staff', key: k, bulk: true,
        level: () => s.staff[k],
        desc: () => `+${fmt(def.rd * E.rdMult(s))} R&D/s chacun`,
        visible: () => i === 0 || s.staff[staffKeys[i - 1]] > 0,
        locked: () => (s.era < def.era ? `Ère ${def.era}` : null),
      });
    });
    const teamDesc = {
      sponsor: () => `Argent par tour ×1,3 (${fmtMoney(E.moneyPerLap(s))} par tour)`,
      pitcrew: () => `Arrêt au stand ×0,85 (${fmtSec(E.pitTime(s))} s)`,
      coach: () => 'Chaque attaque fait gagner ×1,3 de terrain',
    };
    for (const k in E.TEAM) {
      makeRow($('shopTeam'), {
        name: E.TEAM[k].name, currency: 'money', group: 'team', key: k, bulk: true,
        level: () => s.team[k],
        desc: teamDesc[k],
      });
    }
    makeRow($('shopTeam'), {
      name: 'Stratège', currency: 'money', group: 'team',
      level: () => null,
      price: () => fmtMoney(E.STRATEGIST_COST),
      affordable: () => s.money >= E.STRATEGIST_COST,
      desc: () => 'Gère les arrêts au stand et les changements de météo',
      buy: () => E.buy(s, 'strategist'),
      owned: () => (s.strategist ? 'Recruté' : null),
    });
    for (const k in E.LEGACY) {
      const def = E.LEGACY[k];
      makeRow($('shopLegacy'), {
        name: def.name, currency: 'heritage', group: 'legacy',
        level: () => (def.max > 1 ? `${s.legacy[k]}/${def.max}` : null),
        desc: () => def.desc(Math.max(1, s.legacy[k])),
        price: () => `${fmt(E.legacyCost(s, k))} Héritage`,
        affordable: () => E.heritageAvailable(s) >= E.legacyCost(s, k),
        buy: () => E.buyLegacy(s, k),
        owned: () => (s.legacy[k] >= def.max ? (def.max > 1 ? 'Maximum' : 'Acquis') : null),
      });
    }
  }

  function setButton(btn, qty, price) {
    btn.textContent = '';
    if (qty) btn.append(el('span', 'qty', qty));
    btn.append(document.createTextNode(price));
  }

  function updateShop() {
    const affordable = { parts: false, staff: false, team: false, legacy: false };
    for (const row of shopRows) {
      const c = row.cfg;
      const visible = c.visible ? c.visible() : true;
      row.li.hidden = !visible;
      if (!visible) continue;
      const lvl = c.level();
      row.lvl.textContent = lvl === null ? '' : (typeof lvl === 'number' ? `niv. ${lvl}` : lvl);
      row.desc.textContent = c.desc();
      const locked = c.locked && c.locked();
      row.li.classList.toggle('locked', !!locked);
      if (locked) { setButton(row.btn, null, locked); row.btn.disabled = true; continue; }
      const owned = c.owned && c.owned();
      if (owned) { setButton(row.btn, null, owned); row.btn.disabled = true; continue; }
      if (c.bulk) {
        const info = E.bulkInfo(s, c.group, c.key, settings.buyMode);
        const price = c.currency === 'rd' ? `${fmt(info.cost)} R&D` : fmtMoney(info.cost);
        setButton(row.btn, settings.buyMode === 1 ? null : `×${info.n}`, price);
        row.btn.disabled = !info.ok;
        if (E.bulkInfo(s, c.group, c.key, 1).ok) affordable[c.group] = true;
      } else {
        const ok = c.affordable();
        setButton(row.btn, null, c.price());
        row.btn.disabled = !ok;
        if (ok) affordable[c.group] = true;
      }
    }
    setDot('car', affordable.parts);
    setDot('factory', affordable.staff);
    setDot('team', affordable.team);
    setDot('legacy', affordable.legacy || E.canPrestige(s));
  }

  function setDot(tab, on) {
    const t = document.querySelector(`.tab[data-tab="${tab}"]`);
    const dot = t.querySelector('.dot');
    if (on && !dot) { const d = el('span', 'dot'); d.setAttribute('aria-label', 'achat possible'); t.append(d); }
    if (!on && dot) dot.remove();
  }

  // ---------- Comparaison avec le plateau ----------
  function renderCompare() {
    const mine = E.carSpeed(s), field = E.difficulty(s);
    const top = Math.max(mine, field * 1.06) * 1.1;
    const r = mine / field;
    const verdict = r < 0.8 ? 'Fond de grille' : r < 0.9 ? 'Milieu de peloton' : r < 1 ? 'Aux portes du podium'
      : r < 1.15 ? 'Candidat à la victoire' : 'Intouchable';
    const box = $('compare');
    box.textContent = '';
    const row = (label, v, color) => {
      const d = el('div', 'row');
      const bar = el('div', 'bar');
      const fill = el('i');
      fill.style.width = Math.min(100, (v / top) * 100) + '%';
      fill.style.background = color;
      bar.append(fill);
      d.append(el('span', '', label), bar, el('span', 'val', fmt(v)));
      return d;
    };
    box.append(
      row('Ta voiture', mine, 'var(--medium)'),
      row('Meilleur rival', field * 1.06, '#8a8f98'),
      el('p', 'note', `${verdict}. Le plateau progresse à chaque course, et encore plus à l'intersaison.`),
    );
  }

  // ---------- Tour de chronométrage ----------
  function towerEntries() {
    const race = s.race;
    if (race.finished) {
      const t0 = race.result.times[0];
      return race.result.order.map((id, i) => ({ id, gap: i === 0 ? 'Vainqueur' : `+${fmtSec(race.result.times[i] - t0)}` }));
    }
    const cars = race.rivals.map(rv => ({ id: rv.id, dist: E.rivalDist(race, rv), lps: rv.lps }));
    cars.push({ id: -1, dist: race.dist, lps: Math.max(1e-6, E.playerLapsPerSec(s)) });
    cars.sort((a, b) => b.dist - a.dist);
    const lead = cars[0].dist, leadLps = cars[0].lps;
    return cars.map((c, i) => {
      const behind = lead - c.dist;
      let gap = 'Tête';
      if (i > 0) gap = behind >= 1 ? `+${Math.floor(behind)} t.` : `+${fmtSec(behind / leadLps)}`;
      return { id: c.id, gap };
    });
  }

  function renderTower() {
    const list = $('towerList');
    const rows = towerEntries();
    if (list.children.length !== rows.length) {
      list.textContent = '';
      rows.forEach(() => {
        const li = el('li');
        li.append(el('span', 'p'), el('span', 'swatch'), el('span', 'code'), el('span', 'gap'));
        list.append(li);
      });
    }
    rows.forEach((r, i) => {
      const li = list.children[i];
      const who = r.id === -1 ? PLAYER : E.RIVALS[r.id];
      li.classList.toggle('me', r.id === -1);
      li.children[0].textContent = i + 1;
      li.children[1].style.background = who.color;
      li.children[2].textContent = who.code;
      li.children[2].title = who.name;
      li.children[3].textContent = r.gap;
    });
  }

  // ---------- Saison, objectifs, héritage ----------
  function renderSeason() {
    const cal = $('calendar');
    cal.textContent = '';
    for (let i = 0; i < E.RACES_PER_SEASON; i++) {
      const t = E.TRACKS[i % E.TRACKS.length];
      const li = el('li', i < s.raceIdx ? 'done' : i === s.raceIdx ? 'current' : 'todo');
      const res = s.seasonResults[i];
      li.append(
        el('span', '', gpName(t.name)),
        el('span', 'wx', t.rain ? `pluie ${pct(t.rain)}` : ''),
        el('span', 'res-pos', res ? `P${res}` : i === s.raceIdx ? 'En cours' : ''),
      );
      cal.append(li);
    }
    const body = $('standings');
    body.textContent = '';
    E.seasonRanking(s).forEach((r, i) => {
      const tr = el('tr', r.id === -1 ? 'me' : '');
      const who = r.id === -1 ? PLAYER : E.RIVALS[r.id];
      tr.append(el('td', '', i + 1), el('td', '', who.name), el('td', '', r.pts));
      body.append(tr);
    });
    const st = s.stats;
    const dl = $('career');
    dl.textContent = '';
    const rows = [
      ['Titres', st.titles], ['Victoires', st.wins], ['Podiums', st.podiums], ['Courses', st.races],
      ['Meilleur résultat', st.bestPos <= 20 ? `P${st.bestPos}` : '-'], ['Tours bouclés', fmt(st.laps)],
      ['Arrêts au stand', fmt(st.pits)], ['Pannes', fmt(st.issues)], ['Argent gagné', fmtMoney(st.moneyEarned)],
    ];
    for (const [k, v] of rows) dl.append(el('dt', '', k), el('dd', '', v));
  }

  function renderGoals() {
    const n = E.achCount(s);
    $('goalsIntro').textContent = `${n} objectifs sur ${E.ACHIEVEMENTS.length}. Chacun donne +4 % d'argent et de R&D, pour toujours (actuellement +${n * 4} %).`;
    const ul = $('goals');
    if (ul.children.length !== E.ACHIEVEMENTS.length) {
      ul.textContent = '';
      for (const a of E.ACHIEVEMENTS) {
        const li = el('li');
        li.append(el('strong', '', a.name), el('span', '', a.desc));
        ul.append(li);
      }
    }
    E.ACHIEVEMENTS.forEach((a, i) => ul.children[i].classList.toggle('got', !!s.ach[a.id]));
  }

  function renderLegacy() {
    $('eraPoints').textContent = fmt(s.stats.eraPoints);
    $('eraTitles').textContent = s.stats.eraTitles;
    $('heritageGain').textContent = `+${E.heritageGain(s)}`;
    $('prestigeBtn').disabled = !E.canPrestige(s);
    $('prestigeHint').hidden = E.canPrestige(s);
    $('heritageAvail').textContent = `${fmt(E.heritageAvailable(s))} disponible`;
  }

  // ---------- Rendu principal ----------
  let lastLogTop = null, prevPos = null, prevRaceKey = '', lastPosFx = 0;

  function weatherInfo(race) {
    const w = race.weather;
    if (E.isWet(race)) return { text: 'Pluie', cls: 'weather wet' };
    const passed = w.rain && race.t >= w.to;
    if (w.chance > 0 && !passed && race.dist < w.forecastLap + 1 && !race.finished) {
      return { text: `Risque de pluie ${pct(w.chance)}, vers le tour ${w.forecastLap}`, cls: 'weather risk' };
    }
    return { text: 'Piste sèche', cls: 'weather' };
  }

  function tyreHint(race) {
    const wet = E.isWet(race);
    if (race.finished) return ['Pneus neufs au départ de la prochaine course.', false];
    if (race.pitTimer > 0) return [`Changement de pneus : ${E.COMPOUNDS[race.pitTo].name}…`, false];
    if (race.issueTimer > 0) return ['Panne ! La voiture est immobilisée.', true];
    if (s.strategist && s.autoPit) return [`Ton stratège gère les arrêts sous ${s.autoPitAt} % et la météo.`, false];
    if (wet && race.compound !== 'wet') return ['Il pleut : choisis les pneus Pluie et passe au stand !', true];
    if (!wet && race.compound === 'wet') return ['La piste est sèche : repasse en pneus slicks.', true];
    if (race.tyre < 30) return ['Pneus à bout : passe au stand !', true];
    return [E.COMPOUNDS[race.compound].desc + '.', false];
  }

  function render(full) {
    const race = s.race;
    const raceKey = `${s.era}-${s.season}-${s.raceIdx}`;
    if (drawnTrackIdx !== s.raceIdx || raceKey !== prevRaceKey) {
      if (drawnTrackIdx !== s.raceIdx) drawTrack();
      prevRaceKey = raceKey;
      prevPos = null;
      full = true;
    }

    $('money').textContent = fmtMoney(s.money);
    $('rd').textContent = fmt(s.rd);
    $('rdRate').textContent = `+${fmt(E.rdPerSec(s))}/s`;
    $('heritageBox').hidden = s.heritage === 0;
    $('heritage').textContent = fmt(s.heritage);
    $('seasonLabel').textContent = `Ère ${s.era}, saison ${s.season}`;

    const tuto = E.tutorialText(s);
    $('tuto').hidden = !tuto;
    if (tuto) $('tutoText').textContent = tuto;

    $('gpName').textContent = gpName(E.track(s).name);
    $('gpMeta').textContent = `Course ${s.raceIdx + 1} sur ${E.RACES_PER_SEASON}`;
    const wx = weatherInfo(race);
    $('weather').textContent = wx.text;
    $('weather').className = wx.cls;
    $('trackWrap').classList.toggle('wet', E.isWet(race));

    // Les dépassements sont regroupés (une animation par seconde au plus) :
    // en peloton serré, la position oscille d'une image à l'autre.
    const pos = E.livePosition(s);
    const posNode = $('posNum');
    posNode.textContent = `P${pos}`;
    const nowMs = performance.now();
    if (prevPos === null || race.finished || race.t < 3) prevPos = pos;
    else if (pos !== prevPos && nowMs - lastPosFx > 1000) {
      const up = pos < prevPos;
      posNode.classList.remove('up', 'down');
      void posNode.offsetWidth;
      posNode.classList.add(up ? 'up' : 'down');
      floatText(up ? `+${prevPos - pos}` : `-${pos - prevPos}`, up ? 'good' : 'bad', 20);
      (up ? SFX.up : SFX.down)();
      prevPos = pos;
      lastPosFx = nowMs;
    }
    $('lapLabel').textContent = race.finished ? 'Arrivée' : `Tour ${Math.min(E.LAPS_PER_RACE, Math.floor(race.dist) + 1)}/${E.LAPS_PER_RACE}`;

    const comp = E.COMPOUNDS[race.compound];
    $('tyreChip').textContent = comp.short;
    $('tyreChip').style.color = comp.color;
    $('tyreName').textContent = comp.name;
    $('tyrePct').textContent = `${Math.round(race.tyre)} %`;
    $('tyreFill').style.width = `${race.tyre}%`;
    $('tyreFill').classList.toggle('low', race.tyre < 30);
    const [hint, alert] = tyreHint(race);
    $('tyreHint').textContent = hint;
    $('tyreHint').classList.toggle('alert', alert);

    const busy = race.finished || race.pitTimer > 0;
    $('attackBtn').disabled = busy || race.issueTimer > 0;
    $('pitBtn').disabled = busy;
    $('pitBtn').classList.toggle('urgent', alert && !busy);
    $('pitInfo').textContent = `${fmtSec(E.pitTime(s))} s, pneus ${E.COMPOUNDS[s.nextCompound].name}`;

    const banner = $('banner');
    banner.textContent = '';
    if (race.finished) {
      const r = race.result;
      banner.append(el('strong', '', `P${r.pos}`),
        el('span', 'gain', `${r.pts ? `+${r.pts} ${r.pts > 1 ? 'pts' : 'pt'}, ` : ''}+${fmtMoney(r.prize)}`));
    } else if (race.pitTimer > 0) {
      banner.append(el('strong', '', fmtSec(race.pitTimer)), el('span', '', `Arrêt au stand, pneus ${E.COMPOUNDS[race.pitTo].name}`));
    } else if (race.issueTimer > 0) {
      banner.append(el('strong', '', fmtSec(race.issueTimer)), el('span', '', 'Panne, les mécaniciens réparent'));
    }
    banner.hidden = !banner.firstChild;

    placeCars();
    handleEvents();

    if (full) {
      updateShop();
      renderCompare();
      renderTower();
      renderSeason();
      renderGoals();
      renderLegacy();
      $('strategyBox').hidden = !s.strategist;
      $('autoPitVal').textContent = `${s.autoPitAt} %`;
      $('autoPartsBox').hidden = !s.legacy.autoParts;
      $('autoStaffBox').hidden = !s.legacy.autoStaff;
      const top = s.log[0] && s.log[0].t + s.log[0].msg;
      if (top !== lastLogTop) {
        lastLogTop = top;
        const ul = $('radioLog');
        ul.textContent = '';
        s.log.slice(0, 8).forEach(l => ul.append(el('li', '', l.msg)));
      }
    }
  }

  // ---------- Fenêtres ----------
  function ask(title, text, okLabel) {
    const dlg = $('confirmDlg');
    $('confirmTitle').textContent = title;
    $('confirmText').textContent = text;
    $('confirmOk').textContent = okLabel;
    return new Promise((resolve) => {
      dlg.addEventListener('close', () => resolve(dlg.returnValue === 'ok'), { once: true });
      dlg.returnValue = '';
      dlg.showModal();
    });
  }

  const encode = (str) => btoa(unescape(encodeURIComponent(str)));
  const decode = (code) => decodeURIComponent(escape(atob(code.trim())));

  function resetAll() {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* stockage indisponible */ }
    s = E.newState();
    drawnTrackIdx = -1;
    syncControls();
    render(true);
  }

  // ---------- Événements ----------
  function doAttack() { if (E.attack(s)) { SFX.attack(); render(false); } }
  function doPit() { if (E.pit(s)) render(true); }
  const dialogOpen = () => document.querySelector('dialog[open]');

  $('attackBtn').addEventListener('click', doAttack);
  $('pitBtn').addEventListener('click', doPit);
  document.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || dialogOpen()) return;
    if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if (k === 'a') doAttack();
    else if (k === 's') doPit();
    else if (['1', '2', '3', '4'].includes(k)) { E.setCompound(s, Object.keys(E.COMPOUNDS)[Number(k) - 1]); renderCompounds(); }
  });

  function showTab(name) {
    document.querySelectorAll('.tab').forEach(t => t.setAttribute('aria-selected', String(t.dataset.tab === name)));
    document.querySelectorAll('.tab-panel').forEach(p => { p.hidden = p.id !== `tab-${name}`; });
    $('buybar').hidden = !['car', 'factory', 'team'].includes(name);
  }
  document.querySelectorAll('.tab').forEach(tab => tab.addEventListener('click', () => showTab(tab.dataset.tab)));

  document.querySelectorAll('.seg button').forEach(b => b.addEventListener('click', () => {
    settings.buyMode = b.dataset.mode === 'max' ? 'max' : Number(b.dataset.mode);
    saveSettings();
    syncControls();
    updateShop();
  }));

  $('autoPitAt').addEventListener('input', (e) => {
    s.autoPitAt = Number(e.target.value);
    $('autoPitVal').textContent = `${s.autoPitAt} %`;
  });
  $('autoPitOn').addEventListener('change', (e) => { s.autoPit = e.target.checked; });
  $('autoParts').addEventListener('change', (e) => { s.auto.parts = e.target.checked; });
  $('autoStaff').addEventListener('change', (e) => { s.auto.staff = e.target.checked; });
  $('tutoSkip').addEventListener('click', () => { E.skipTutorial(s); render(true); });

  $('soundBtn').addEventListener('click', () => {
    settings.sound = !settings.sound;
    saveSettings();
    syncControls();
    if (settings.sound) SFX.pitOut();
  });

  $('prestigeBtn').addEventListener('click', async () => {
    if (!E.canPrestige(s)) return;
    const gain = E.heritageGain(s);
    const ok = await ask('Nouvelle réglementation ?',
      `Ta voiture, ton usine, ton équipe et ton budget repartent de zéro, comme le niveau des rivaux. Tu gagnes +${gain} Héritage.`,
      'Adopter la réglementation');
    if (!ok || !E.canPrestige(s)) return;
    E.prestige(s);
    drawnTrackIdx = -1;
    syncControls();
    render(true);
    toast(`Ère ${s.era} : +${gain} Héritage`);
    save();
  });

  $('optionsBtn').addEventListener('click', () => {
    $('saveCode').value = encode(serialize());
    $('saveMsg').textContent = '';
    $('optionsDlg').showModal();
  });
  $('copySave').addEventListener('click', async () => {
    const area = $('saveCode');
    try {
      await navigator.clipboard.writeText(area.value);
      $('saveMsg').textContent = 'Code copié.';
    } catch (e) {
      area.focus();
      area.select();
      $('saveMsg').textContent = 'Le code est sélectionné : copie-le avec Ctrl+C.';
    }
  });
  $('loadSave').addEventListener('click', async () => {
    let raw;
    try { raw = JSON.parse(decode($('saveCode').value)); } catch (e) {
      $('saveMsg').textContent = 'Ce code est illisible : vérifie qu\'il est complet.';
      return;
    }
    if (!raw || typeof raw !== 'object' || !('money' in raw)) {
      $('saveMsg').textContent = 'Ce code ne contient pas de partie de Paddock Inc.';
      return;
    }
    const ok = await ask('Charger cette partie ?', 'Ta partie actuelle sera remplacée.', 'Charger la partie');
    if (!ok) return;
    s = E.restore(raw);
    drawnTrackIdx = -1;
    syncControls();
    render(true);
    save();
    $('optionsDlg').close();
    toast('Partie chargée');
  });
  $('resetBtn').addEventListener('click', async () => {
    const ok = await ask('Effacer la sauvegarde ?', 'Toute ta progression sera perdue et la partie recommencera depuis le début.', 'Effacer et recommencer');
    if (!ok) return;
    resetAll();
    $('optionsDlg').close();
  });

  function syncControls() {
    $('autoPitAt').value = s.autoPitAt;
    $('autoPitOn').checked = s.autoPit;
    $('autoParts').checked = s.auto.parts;
    $('autoStaff').checked = s.auto.staff;
    $('soundBtn').textContent = settings.sound ? 'Son activé' : 'Son coupé';
    $('soundBtn').setAttribute('aria-pressed', String(settings.sound));
    document.querySelectorAll('.seg button').forEach(b => {
      b.setAttribute('aria-pressed', String(String(settings.buyMode) === b.dataset.mode));
    });
    renderCompounds();
  }

  // ---------- Boucle ----------
  buildCompounds();
  buildShop();
  syncControls();
  showTab('car');
  render(true);

  let last = performance.now(), uiAcc = 0, saveAcc = 0;
  function frame(now) {
    const real = (now - last) / 1000;
    last = now;
    let dt = real;
    if (dt > 2) {
      // Onglet en arrière-plan : seule l'usine a tourné.
      s.rd += E.rdPerSec(s) * dt;
      dt = 0;
    }
    dt *= timeScale;
    while (dt > 0) { const step = Math.min(dt, 0.05); E.tick(s, step); dt -= step; }
    uiAcc += real;
    saveAcc += real;
    const full = uiAcc > 0.2;
    if (full) uiAcc = 0;
    render(full);
    if (saveAcc > 5) { saveAcc = 0; save(); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.addEventListener('beforeunload', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
})();
