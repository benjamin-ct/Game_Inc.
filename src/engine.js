// Paddock Inc. — moteur de jeu (logique pure, sans DOM).
// Chargé tel quel par le navigateur (window.Engine) et par Node (module.exports) pour les simulations.
(function (root) {
  'use strict';

  const BASE_LAP_TIME = 12;        // secondes réelles pour un tour à vitesse 1 et pneus neufs
  const LAPS_PER_RACE = 5;
  const RACES_PER_SEASON = 8;
  const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
  const PRIZE = [100, 70, 55, 45, 38, 32, 27, 23, 19, 16, 13, 11, 9, 7, 6, 5, 4, 3, 2, 1];

  const TRACKS = [
    { name: 'Valmont', country: 'FR' },
    { name: 'Port-Azur', country: 'MC' },
    { name: 'Kessel Ring', country: 'DE' },
    { name: 'Montebranca', country: 'IT' },
    { name: 'Silverlake', country: 'GB' },
    { name: 'Qara', country: 'AE' },
    { name: 'Akagiri', country: 'JP' },
    { name: 'Nordhavn', country: 'DK' },
  ];

  // 19 pilotes rivaux fictifs. f = niveau relatif (1 = meilleur du plateau).
  const RIVALS = [
    ['R. Vasquez', 'VAS', '#5b8def', 1.06], ['T. Okonkwo', 'OKO', '#5b8def', 1.03],
    ['L. Brenner', 'BRE', '#3fb68b', 1.04], ['M. Sato', 'SAT', '#3fb68b', 1.00],
    ['A. Lindqvist', 'LIN', '#e07b39', 1.02], ['J. Moreau', 'MOR', '#e07b39', 0.98],
    ['D. Kowalski', 'KOW', '#b06ad9', 0.99], ['E. Ferreira', 'FER', '#b06ad9', 0.96],
    ['N. Haddad', 'HAD', '#d9c34a', 0.97], ['P. Novak', 'NOV', '#d9c34a', 0.94],
    ['S. Achterberg', 'ACH', '#4ac9d9', 0.95], ['K. Mensah', 'MEN', '#4ac9d9', 0.92],
    ['F. Ricci', 'RIC', '#d95a8b', 0.93], ['H. Tanaka', 'TAN', '#d95a8b', 0.90],
    ['B. Oduya', 'ODU', '#8a8f98', 0.91], ['C. Dubois', 'DUB', '#8a8f98', 0.88],
    ['G. Ivanova', 'IVA', '#9c7b5b', 0.89], ['W. Clarke', 'CLA', '#9c7b5b', 0.86],
    ['Y. Benali', 'BEN', '#6b7a5b', 0.84],
  ].map(([name, code, color, f], id) => ({ id, name, code, color, f }));

  // ---------- Améliorations ----------
  // Voiture : payées en R&D, multiplient la vitesse (ou réduisent l'usure).
  const PARTS = {
    engine:  { name: 'Moteur',        desc: 'Vitesse ×1,08',         base: 5,  growth: 1.55, mult: 1.08 },
    aero:    { name: 'Aérodynamique', desc: 'Vitesse ×1,06',         base: 15, growth: 1.50, mult: 1.06 },
    chassis: { name: 'Châssis',       desc: 'Vitesse ×1,05',         base: 40, growth: 1.45, mult: 1.05 },
    tyres:   { name: 'Gommes',        desc: 'Usure des pneus ×0,9',  base: 20, growth: 2.00, mult: 0.90 },
  };

  // Usine : payée en argent, produit de la R&D en continu.
  const STAFF = {
    mech:   { name: 'Mécanicien',  desc: 'R&D en continu', base: 20,     growth: 1.15, rd: 0.3 },
    eng:    { name: 'Ingénieur',   desc: 'R&D en continu', base: 300,    growth: 1.15, rd: 3 },
    tunnel: { name: 'Soufflerie',  desc: 'R&D en continu', base: 5000,   growth: 1.15, rd: 25 },
    sim:    { name: 'Simulateur',  desc: 'R&D en continu', base: 80000,  growth: 1.15, rd: 200 },
  };

  // Équipe : payée en argent, effets divers.
  const TEAM = {
    sponsor: { name: 'Sponsors',        desc: 'Argent par tour ×1,3',        base: 60,  growth: 1.9 },
    pitcrew: { name: 'Équipe de stand', desc: 'Arrêt au stand ×0,85',        base: 100, growth: 1.8 },
    coach:   { name: 'Coach pilote',    desc: 'Puissance de l\'attaque ×1,3', base: 80,  growth: 2.0 },
  };
  const STRATEGIST_COST = 400;

  function cost(def, lvl) { return Math.ceil(def.base * Math.pow(def.growth, lvl)); }

  // ---------- État ----------
  function newState() {
    const s = {
      version: 1,
      money: 0, rd: 0,
      heritage: 0, era: 1, season: 1, raceIdx: 0,
      parts: { engine: 0, aero: 0, chassis: 0, tyres: 0 },
      staff: { mech: 0, eng: 0, tunnel: 0, sim: 0 },
      team: { sponsor: 0, pitcrew: 0, coach: 0 },
      strategist: false, autoPit: true, autoPitAt: 30,
      standings: null,
      stats: { titles: 0, eraTitles: 0, eraPoints: 0, wins: 0, podiums: 0, races: 0, laps: 0, bestPos: 21 },
      race: null,
      log: [],
      lastSave: Date.now(),
    };
    resetStandings(s);
    startRace(s);
    log(s, '📻 Bienvenue dans ta nouvelle écurie. Clique sur Attaquer pour pousser la voiture, et pense aux pneus.');
    return s;
  }

  function resetStandings(s) {
    s.standings = { player: 0, rivals: RIVALS.map(() => 0) };
    s.seasonResults = [];
  }

  // ---------- Calculs dérivés ----------
  function heritageSpeed(s) { return 1 + 0.05 * s.heritage; }
  function heritageEco(s) { return 1 + 0.10 * s.heritage; }

  function carSpeed(s) {
    let v = 1;
    for (const k of ['engine', 'aero', 'chassis']) v *= Math.pow(PARTS[k].mult, s.parts[k]);
    return v * heritageSpeed(s);
  }
  function tyreWearPerLap(s) { return 18 * Math.pow(PARTS.tyres.mult, s.parts.tyres); }
  function tyreFactor(tyre) { return 0.6 + 0.4 * (tyre / 100); }
  function pitTime(s) { return 5 * Math.pow(0.85, s.team.pitcrew); }
  function clickPower(s) { return 0.004 * Math.pow(1.3, s.team.coach); } // fraction de tour
  function moneyPerLap(s) { return 6 * Math.pow(1.3, s.team.sponsor) * heritageEco(s) * difficulty(s); }
  function rdPerLap(s) { return 2 * heritageEco(s); }
  function rdPerSec(s) {
    let r = 0;
    for (const k in STAFF) r += STAFF[k].rd * s.staff[k];
    return r * heritageEco(s);
  }

  // Les rivaux progressent pendant la saison et d'une saison à l'autre.
  // Une nouvelle réglementation (prestige) remet tout le monde à zéro.
  function difficulty(s, raceIdx) {
    const r = raceIdx === undefined ? s.raceIdx : raceIdx;
    return 1.5 * Math.pow(1.06, r) * Math.pow(1.6, s.season - 1);
  }

  function track(s) { return TRACKS[s.raceIdx % TRACKS.length]; }

  // ---------- Course ----------
  function startRace(s) {
    const d = difficulty(s);
    s.race = {
      d, t: 0, dist: 0, tyre: 100, pitTimer: 0, pits: 0,
      finished: false, resultTimer: 0, result: null,
      rivals: RIVALS.map(r => ({
        id: r.id,
        // Rythme des rivaux en tours/seconde. La durée réelle d'une course reste ~1 min :
        // c'est la vitesse du joueur, relative à la difficulté, qui décide du classement.
        lps: r.f * (0.97 + Math.random() * 0.06) * 0.82 / BASE_LAP_TIME,
      })),
    };
  }

  function playerLapsPerSec(s) {
    return carSpeed(s) * tyreFactor(s.race.tyre) / (BASE_LAP_TIME * s.race.d);
  }

  function rivalDist(race, rv) { return Math.min(LAPS_PER_RACE, race.t * rv.lps); }

  function livePosition(s) {
    const race = s.race;
    if (race.finished) return race.result.pos;
    let p = 1;
    for (const rv of race.rivals) if (rivalDist(race, rv) > race.dist) p++;
    return p;
  }

  function addLapProgress(s, amount) {
    const race = s.race;
    const before = Math.floor(race.dist);
    race.dist = Math.min(LAPS_PER_RACE, race.dist + amount);
    const after = Math.floor(race.dist);
    for (let i = before; i < after; i++) completeLap(s);
    if (race.dist >= LAPS_PER_RACE && !race.finished) finishRace(s);
  }

  function completeLap(s) {
    s.money += moneyPerLap(s);
    s.rd += rdPerLap(s);
    s.stats.laps++;
  }

  function finishRace(s) {
    const race = s.race;
    race.finished = true;
    const myTime = race.t;
    const field = race.rivals.map(rv => ({ id: rv.id, time: LAPS_PER_RACE / rv.lps }));
    field.push({ id: -1, time: myTime });
    field.sort((a, b) => a.time - b.time);
    field.forEach((e, i) => {
      const pts = POINTS[i] || 0;
      if (e.id === -1) s.standings.player += pts;
      else s.standings.rivals[e.id] += pts;
    });
    const pos = field.findIndex(e => e.id === -1) + 1;
    const pts = POINTS[pos - 1] || 0;
    const prize = PRIZE[pos - 1] * 3 * difficulty(s) * heritageEco(s);
    s.money += prize;
    s.stats.eraPoints += pts;
    s.stats.races++;
    if (pos === 1) s.stats.wins++;
    if (pos <= 3) s.stats.podiums++;
    s.stats.bestPos = Math.min(s.stats.bestPos, pos);
    race.result = { pos, pts, prize, order: field.map(e => e.id), times: field.map(e => e.time) };
    s.seasonResults[s.raceIdx] = pos;
    race.resultTimer = 4;
    log(s, raceRadio(pos, track(s).name));
  }

  function raceRadio(pos, name) {
    if (pos === 1) return `🏆 VICTOIRE à ${name} ! Fantastique, fantastique !`;
    if (pos <= 3) return `🍾 Podium à ${name} : P${pos}. Superbe travail.`;
    if (pos <= 10) return `✅ P${pos} à ${name}, on marque des points.`;
    if (pos <= 15) return `📻 P${pos} à ${name}. On doit trouver du rythme.`;
    return `📻 P${pos} à ${name}… La voiture n'a pas le niveau, il faut développer.`;
  }

  function nextRace(s) {
    s.raceIdx++;
    if (s.raceIdx >= RACES_PER_SEASON) endSeason(s);
    startRace(s);
  }

  function seasonRanking(s) {
    const rows = RIVALS.map(r => ({ id: r.id, pts: s.standings.rivals[r.id] }));
    rows.push({ id: -1, pts: s.standings.player });
    // À égalité, ton écurie passe derrière : il faut battre les rivaux, pas les égaler.
    rows.sort((a, b) => b.pts - a.pts || (a.id === -1 ? 1 : b.id === -1 ? -1 : 0));
    return rows;
  }

  function endSeason(s) {
    const rank = seasonRanking(s);
    const pos = rank.findIndex(r => r.id === -1) + 1;
    if (pos === 1) {
      s.stats.titles++;
      s.stats.eraTitles++;
      log(s, `👑 CHAMPION DU MONDE ! Saison ${s.season} remportée avec ${s.standings.player} pts.`);
    } else {
      log(s, `🏁 Fin de saison ${s.season} : P${pos} au championnat (${s.standings.player} pts).`);
    }
    s.season++;
    s.raceIdx = 0;
    resetStandings(s);
    log(s, `📈 Les rivaux ont progressé pendant l'intersaison.`);
  }

  function tick(s, dt) {
    s.rd += rdPerSec(s) * dt;
    const race = s.race;
    if (race.finished) {
      race.resultTimer -= dt;
      if (race.resultTimer <= 0) nextRace(s);
      return;
    }
    race.t += dt;
    if (race.pitTimer > 0) {
      race.pitTimer -= dt;
      if (race.pitTimer <= 0) { race.pitTimer = 0; race.tyre = 100; }
      return;
    }
    if (s.strategist && s.autoPit && race.tyre <= s.autoPitAt && race.dist < LAPS_PER_RACE - 0.5) {
      pit(s);
      return;
    }
    const lps = playerLapsPerSec(s);
    const delta = lps * dt;
    race.tyre = Math.max(0, race.tyre - tyreWearPerLap(s) * delta);
    addLapProgress(s, delta);
  }

  // ---------- Actions joueur ----------
  function attack(s) {
    const race = s.race;
    if (race.finished || race.pitTimer > 0) return false;
    const amount = clickPower(s) * tyreFactor(race.tyre);
    race.tyre = Math.max(0, race.tyre - tyreWearPerLap(s) * amount * 1.5);
    addLapProgress(s, amount);
    return true;
  }

  function pit(s) {
    const race = s.race;
    if (race.finished || race.pitTimer > 0) return false;
    race.pitTimer = pitTime(s);
    race.pits++;
    return true;
  }

  function canAfford(s, currency, amount) { return s[currency] >= amount; }

  function buy(s, group, key) {
    if (group === 'strategist') {
      if (s.strategist || s.money < STRATEGIST_COST) return false;
      s.money -= STRATEGIST_COST;
      s.strategist = true;
      log(s, '🧠 Stratège recruté : il gère les arrêts au stand.');
      return true;
    }
    const table = { parts: PARTS, staff: STAFF, team: TEAM }[group];
    const currency = group === 'parts' ? 'rd' : 'money';
    const c = cost(table[key], s[group][key]);
    if (!canAfford(s, currency, c)) return false;
    s[currency] -= c;
    s[group][key]++;
    return true;
  }

  // ---------- Prestige : nouvelle réglementation ----------
  function heritageGain(s) {
    return Math.floor(Math.sqrt(s.stats.eraPoints / 25)) + s.stats.eraTitles;
  }
  function canPrestige(s) { return s.stats.eraTitles > 0 || s.season > 3; }

  function prestige(s) {
    if (!canPrestige(s)) return false;
    const gain = heritageGain(s);
    const keep = { heritage: s.heritage + gain, era: s.era + 1, stats: s.stats, log: s.log, autoPitAt: s.autoPitAt };
    const fresh = newState();
    Object.assign(s, fresh, keep);
    s.stats.eraTitles = 0;
    s.stats.eraPoints = 0;
    log(s, `📜 Nouvelle réglementation ! Ère ${s.era}. +${gain} Héritage.`);
    return true;
  }

  function log(s, msg) {
    s.log.unshift({ msg, t: Date.now() });
    if (s.log.length > 30) s.log.length = 30;
  }

  // Progression hors-ligne : l'usine continue de produire de la R&D (max 8 h).
  function applyOffline(s, now) {
    const elapsed = Math.min(8 * 3600, Math.max(0, (now - s.lastSave) / 1000));
    const gain = rdPerSec(s) * elapsed;
    s.rd += gain;
    return { elapsed, gain };
  }

  const Engine = {
    BASE_LAP_TIME, LAPS_PER_RACE, RACES_PER_SEASON, POINTS, TRACKS, RIVALS,
    PARTS, STAFF, TEAM, STRATEGIST_COST,
    newState, tick, attack, pit, buy, cost, prestige, canPrestige, heritageGain,
    carSpeed, playerLapsPerSec, tyreWearPerLap, tyreFactor, pitTime, clickPower, moneyPerLap, rdPerLap, rdPerSec,
    difficulty, track, livePosition, rivalDist, seasonRanking, applyOffline, log,
  };

  root.Engine = Engine;
  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
