// Paddock Inc. — interface (DOM, SVG, sauvegarde, boucle de jeu).
(function () {
  'use strict';
  const E = window.Engine;
  const SAVE_KEY = 'paddock-inc-v1';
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
  const SUFFIXES = ['', ' k', ' M', ' Md', ' T', ' Qa', ' Qi', ' Sx'];
  function fmt(n) {
    if (!isFinite(n)) return '∞';
    if (n < 0) return '-' + fmt(-n);
    if (n < 10) return n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
    if (n < 1000) return Math.floor(n).toLocaleString('fr-FR');
    const tier = Math.min(SUFFIXES.length - 1, Math.floor(Math.log10(n) / 3));
    if (tier >= SUFFIXES.length - 1 && n >= 1e24) return n.toExponential(2).replace('.', ',');
    const v = n / Math.pow(1000, tier);
    return v.toLocaleString('fr-FR', { maximumFractionDigits: v < 100 ? 2 : 1 }) + SUFFIXES[tier];
  }
  const fmtMoney = (n) => fmt(n) + ' €';
  const fmtSec = (n) => n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  function gpName(name) {
    return /^[AEIOUYÉ]/i.test(name) ? `Grand Prix d'${name}` : `Grand Prix de ${name}`;
  }

  // ---------- Sauvegarde ----------
  function load() {
    const fresh = E.newState();
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { raw = null; }
    if (!raw) return fresh;
    for (const k of Object.keys(fresh)) {
      if (!(k in raw)) continue;
      const v = fresh[k];
      fresh[k] = (v && typeof v === 'object' && !Array.isArray(v) && k !== 'race')
        ? Object.assign(v, raw[k]) : raw[k];
    }
    const off = E.applyOffline(fresh, Date.now());
    if (off.gain >= 1) {
      const min = Math.round(off.elapsed / 60);
      E.log(fresh, `🏭 Pendant ton absence (${min} min), l'usine a produit ${fmt(off.gain)} R&D.`);
    }
    return fresh;
  }
  function save() {
    s.lastSave = Date.now();
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch (e) { /* stockage plein ou interdit */ }
  }

  let s = load();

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
    for (let i = 0; i < N; i++) {
      const th = (i / N) * Math.PI * 2;
      let rad = 1;
      for (const w of h) rad += w.a * Math.sin(w.k * th + w.p);
      pts.push([400 + 280 * rad * Math.cos(th), 230 + 150 * rad * Math.sin(th)]);
    }
    const cum = [0];
    for (let i = 1; i <= N; i++) {
      const a = pts[i - 1], b = pts[i % N];
      cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    return { pts, cum, total: cum[N], N };
  }

  function pointAt(shape, frac) {
    const target = (((frac % 1) + 1) % 1) * shape.total;
    let lo = 0, hi = shape.N;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (shape.cum[mid] <= target) lo = mid; else hi = mid; }
    const a = shape.pts[lo], b = shape.pts[(lo + 1) % shape.N];
    const seg = shape.cum[lo + 1] - shape.cum[lo] || 1;
    const t = (target - shape.cum[lo]) / seg;
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    return { x: a[0] + dx * t, y: a[1] + dy * t, nx: -dy / len, ny: dx / len };
  }

  let shape = null, carNodes = null, drawnTrackIdx = -1;

  function drawTrack() {
    const svg = $('track');
    svg.textContent = '';
    drawnTrackIdx = s.raceIdx;
    shape = buildTrackShape(s.raceIdx);
    const d = 'M' + shape.pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + 'Z';
    const common = { d, fill: 'none', 'stroke-linejoin': 'round' };
    svg.append(
      svgEl('path', { ...common, stroke: '#2c3138', 'stroke-width': 54 }),
      svgEl('path', { ...common, stroke: '#f2f1ec', 'stroke-width': 36 }),
      svgEl('path', { ...common, stroke: '#e2362b', 'stroke-width': 36, 'stroke-dasharray': '12 12' }),
      svgEl('path', { ...common, stroke: '#3d424b', 'stroke-width': 28 }),
    );
    // Ligne de départ en damier.
    const p0 = pointAt(shape, 0);
    for (let i = -3; i < 3; i++) {
      for (let j = 0; j < 2; j++) {
        const cx = p0.x + p0.nx * (i * 4.6 + 2.3), cy = p0.y + p0.ny * (i * 4.6 + 2.3);
        svg.append(svgEl('rect', {
          x: cx - 2.3 + j * 4.6 - 2.3, y: cy - 2.3, width: 4.6, height: 4.6,
          fill: (i + j) % 2 ? '#f2f1ec' : '#22262c',
        }));
      }
    }
    carNodes = [];
    E.RIVALS.forEach(rv => {
      const c = svgEl('circle', { r: 6.5, fill: rv.color, stroke: '#22262c', 'stroke-width': 2, class: 'car' });
      svg.append(c);
      carNodes.push(c);
    });
    const me = svgEl('g', { class: 'car' });
    me.append(
      svgEl('circle', { r: 10, fill: PLAYER.color, stroke: '#22262c', 'stroke-width': 2.5 }),
      Object.assign(svgEl('text', { 'text-anchor': 'middle', y: 4, class: 'car-label' }), { textContent: 'P' }),
    );
    svg.append(me);
    carNodes.push(me);
  }

  function placeCars() {
    const race = s.race;
    E.RIVALS.forEach((rv, i) => {
      const p = pointAt(shape, E.rivalDist(race, race.rivals[i]));
      const off = ((i % 3) - 1) * 6;
      carNodes[i].setAttribute('cx', (p.x + p.nx * off).toFixed(1));
      carNodes[i].setAttribute('cy', (p.y + p.ny * off).toFixed(1));
    });
    const p = pointAt(shape, race.dist);
    carNodes[carNodes.length - 1].setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
  }

  // ---------- Boutique ----------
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
    btn.addEventListener('click', () => { if (cfg.buy()) { render(true); save(); } });
    li.append(info, btn);
    list.append(li);
    shopRows.push({ li, lvl, desc, btn, cfg });
  }

  function buildShop() {
    for (const k in E.PARTS) {
      const def = E.PARTS[k];
      makeRow($('shopParts'), {
        name: def.name, currency: 'rd', group: 'parts',
        level: () => s.parts[k],
        cost: () => E.cost(def, s.parts[k]),
        desc: () => def.desc,
        buy: () => E.buy(s, 'parts', k),
      });
    }
    const staffKeys = Object.keys(E.STAFF);
    staffKeys.forEach((k, i) => {
      const def = E.STAFF[k];
      makeRow($('shopStaff'), {
        name: def.name, currency: 'money', group: 'staff',
        level: () => s.staff[k],
        cost: () => E.cost(def, s.staff[k]),
        desc: () => `+${fmt(def.rd * (1 + 0.1 * s.heritage))} R&D/s chacun`,
        visible: () => i === 0 || s.staff[staffKeys[i - 1]] > 0,
        buy: () => E.buy(s, 'staff', k),
      });
    });
    const teamDesc = {
      sponsor: () => `Argent par tour ×1,3 (actuellement ${fmtMoney(E.moneyPerLap(s))} par tour)`,
      pitcrew: () => `Arrêt au stand ×0,85 (actuellement ${fmtSec(E.pitTime(s))} s)`,
      coach: () => `Chaque attaque fait gagner ×1,3 de terrain`,
    };
    for (const k in E.TEAM) {
      const def = E.TEAM[k];
      makeRow($('shopTeam'), {
        name: def.name, currency: 'money', group: 'team',
        level: () => s.team[k],
        cost: () => E.cost(def, s.team[k]),
        desc: teamDesc[k],
        buy: () => E.buy(s, 'team', k),
      });
    }
    makeRow($('shopTeam'), {
      name: 'Stratège', currency: 'money', group: 'team', once: true,
      level: () => null,
      cost: () => E.STRATEGIST_COST,
      desc: () => 'Rappelle la voiture au stand quand les pneus sont usés',
      buy: () => E.buy(s, 'strategist'),
      owned: () => s.strategist,
    });
  }

  function updateShop() {
    const affordable = { parts: false, staff: false, team: false };
    for (const row of shopRows) {
      const c = row.cfg;
      const visible = c.visible ? c.visible() : true;
      row.li.hidden = !visible;
      if (!visible) continue;
      const lvl = c.level();
      row.lvl.textContent = lvl === null ? '' : `niv. ${lvl}`;
      row.desc.textContent = c.desc();
      if (c.owned && c.owned()) {
        row.btn.textContent = 'Recruté';
        row.btn.disabled = true;
        continue;
      }
      const cost = c.cost();
      const have = c.currency === 'rd' ? s.rd : s.money;
      row.btn.textContent = c.currency === 'rd' ? `${fmt(cost)} R&D` : fmtMoney(cost);
      row.btn.disabled = have < cost;
      if (have >= cost) affordable[c.group] = true;
    }
    setDot('car', affordable.parts);
    setDot('factory', affordable.staff);
    setDot('team', affordable.team);
    setDot('rules', E.canPrestige(s));
  }

  function setDot(tab, on) {
    const t = document.querySelector(`.tab[data-tab="${tab}"]`);
    const dot = t.querySelector('.dot');
    if (on && !dot) { const d = el('span', 'dot'); d.setAttribute('aria-label', 'achat possible'); t.append(d); }
    if (!on && dot) dot.remove();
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

  // ---------- Championnat ----------
  function renderChamp() {
    const cal = $('calendar');
    cal.textContent = '';
    for (let i = 0; i < E.RACES_PER_SEASON; i++) {
      const t = E.TRACKS[i % E.TRACKS.length];
      const li = el('li', i < s.raceIdx ? 'done' : i === s.raceIdx ? 'current' : 'todo');
      li.append(el('span', '', gpName(t.name)));
      const res = s.seasonResults[i];
      li.append(el('span', 'res-pos', res ? `P${res}` : i === s.raceIdx ? 'En cours' : ''));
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
  }

  // ---------- Rendu principal ----------
  let lastLogTop = null;

  function render(full) {
    const race = s.race;
    if (drawnTrackIdx !== s.raceIdx) { drawTrack(); full = true; }

    $('money').textContent = fmtMoney(s.money);
    $('rd').textContent = fmt(s.rd);
    $('rdRate').textContent = `+${fmt(E.rdPerSec(s))}/s`;
    $('heritageBox').hidden = s.heritage === 0 && s.era === 1;
    $('heritage').textContent = fmt(s.heritage);
    $('seasonLabel').textContent = `Ère ${s.era}, saison ${s.season}`;

    const t = E.track(s);
    $('gpName').textContent = gpName(t.name);
    $('gpMeta').textContent = `Course ${s.raceIdx + 1} sur ${E.RACES_PER_SEASON}, vitesse voiture ${fmt(E.carSpeed(s))} contre ${fmt(E.difficulty(s))} pour le plateau`;
    $('posNum').textContent = `P${E.livePosition(s)}`;
    $('lapLabel').textContent = race.finished ? 'Arrivée' : `Tour ${Math.min(E.LAPS_PER_RACE, Math.floor(race.dist) + 1)}/${E.LAPS_PER_RACE}`;

    const tyre = race.tyre;
    $('tyrePct').textContent = `${Math.round(tyre)} %`;
    $('tyreFill').style.width = `${tyre}%`;
    $('tyreFill').classList.toggle('low', tyre < 30);
    let hint = 'Les pneus usés ralentissent la voiture.';
    if (race.finished) hint = 'Pneus neufs au départ de la prochaine course.';
    else if (race.pitTimer > 0) hint = 'Changement de pneus en cours…';
    else if (s.strategist && s.autoPit) hint = `Ton stratège rappelle la voiture sous ${s.autoPitAt} %.`;
    else if (tyre < 30) hint = 'Pneus à bout : passe au stand !';
    $('tyreHint').textContent = hint;

    const busy = race.finished || race.pitTimer > 0;
    $('attackBtn').disabled = busy;
    $('pitBtn').disabled = busy;
    $('pitInfo').textContent = `${fmtSec(E.pitTime(s))} s, pneus neufs`;

    const banner = $('banner');
    if (race.finished) {
      const r = race.result;
      banner.hidden = false;
      banner.innerHTML = '';
      banner.append(el('strong', '', `P${r.pos}`),
        el('span', 'gain', `${r.pts ? `+${r.pts} ${r.pts > 1 ? 'pts' : 'pt'}, ` : ''}+${fmtMoney(r.prize)}`));
    } else if (race.pitTimer > 0) {
      banner.hidden = false;
      banner.innerHTML = '';
      banner.append(el('strong', '', fmtSec(race.pitTimer)), el('span', '', 'Arrêt au stand'));
    } else {
      banner.hidden = true;
    }

    placeCars();

    if (full) {
      updateShop();
      renderTower();
      renderChamp();
      $('strategyBox').hidden = !s.strategist;
      $('autoPitVal').textContent = `${s.autoPitAt} %`;
      $('eraPoints').textContent = fmt(s.stats.eraPoints);
      $('eraTitles').textContent = s.stats.eraTitles;
      $('heritageGain').textContent = `+${E.heritageGain(s)}`;
      $('prestigeBtn').disabled = !E.canPrestige(s);
      renderCareer();
      const top = s.log[0] && s.log[0].t;
      if (top !== lastLogTop) {
        lastLogTop = top;
        const ul = $('radioLog');
        ul.textContent = '';
        s.log.slice(0, 7).forEach(l => ul.append(el('li', '', l.msg)));
      }
    }
  }

  function renderCareer() {
    const st = s.stats;
    const dl = $('career');
    dl.textContent = '';
    const rows = [
      ['Titres', st.titles], ['Victoires', st.wins], ['Podiums', st.podiums],
      ['Courses', st.races], ['Meilleur résultat', st.bestPos <= 20 ? `P${st.bestPos}` : '-'],
    ];
    for (const [k, v] of rows) dl.append(el('dt', '', k), el('dd', '', v));
  }

  // Confirmation intégrée à la page (confirm() est bloqué dans certains cadres).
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

  // ---------- Événements ----------
  function doAttack() { if (E.attack(s)) render(false); }
  function doPit() { if (E.pit(s)) render(true); }

  $('attackBtn').addEventListener('click', doAttack);
  $('pitBtn').addEventListener('click', doPit);
  document.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.tagName === 'INPUT') return;
    if (e.key === 'a' || e.key === 'A') doAttack();
    if (e.key === 's' || e.key === 'S') doPit();
  });

  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(t => t.setAttribute('aria-selected', String(t === tab)));
      document.querySelectorAll('.tab-panel').forEach(p => { p.hidden = p.id !== `tab-${tab.dataset.tab}`; });
    });
  });

  $('autoPitAt').addEventListener('input', (e) => {
    s.autoPitAt = Number(e.target.value);
    $('autoPitVal').textContent = `${s.autoPitAt} %`;
  });
  $('autoPitOn').addEventListener('change', (e) => { s.autoPit = e.target.checked; });

  $('prestigeBtn').addEventListener('click', async () => {
    if (!E.canPrestige(s)) return;
    const gain = E.heritageGain(s);
    const ok = await ask('Nouvelle réglementation ?',
      `Ta voiture, ton usine, ton équipe et ton budget repartent de zéro, comme le niveau des rivaux. Tu gagnes +${gain} Héritage.`,
      'Adopter la réglementation');
    if (!ok || !E.canPrestige(s)) return;
    E.prestige(s);
    drawnTrackIdx = -1;
    render(true);
    save();
  });

  $('resetBtn').addEventListener('click', async () => {
    const ok = await ask('Effacer la sauvegarde ?', 'Toute ta progression sera perdue et la partie recommencera depuis le début.', 'Effacer et recommencer');
    if (!ok) return;
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* stockage indisponible */ }
    s = E.newState();
    drawnTrackIdx = -1;
    render(true);
  });

  // ---------- Boucle ----------
  buildShop();
  $('autoPitAt').value = s.autoPitAt;
  $('autoPitOn').checked = s.autoPit;
  render(true);

  let last = performance.now(), uiAcc = 0, saveAcc = 0;
  function frame(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 2) {
      // Onglet en arrière-plan : seule l'usine a tourné.
      s.rd += E.rdPerSec(s) * dt;
      dt = 0;
    }
    dt *= timeScale;
    while (dt > 0) { const step = Math.min(dt, 0.05); E.tick(s, step); dt -= step; }
    uiAcc += (now - (frame.prev || now)) / 1000;
    saveAcc += (now - (frame.prev || now)) / 1000;
    frame.prev = now;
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
