// Paddock Inc. — moteur de jeu (logique pure, sans DOM).
// Chargé tel quel par le navigateur (window.Engine) et par Node (module.exports) pour les simulations.
(function (root) {
  'use strict';

  const VERSION = 2;
  const BASE_LAP_TIME = 12;        // secondes réelles pour un tour à vitesse 1 et pneus neufs
  const RIVAL_LAP_TIME = BASE_LAP_TIME / 0.82; // durée moyenne d'un tour de rival
  const LAPS_PER_RACE = 5;
  const RACES_PER_SEASON = 8;
  const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
  const PRIZE = [100, 70, 55, 45, 38, 32, 27, 23, 19, 16, 13, 11, 9, 7, 6, 5, 4, 3, 2, 1];
  const WET_GRIP = 0.85;           // tout le plateau ralentit sous la pluie

  const TRACKS = [
    { name: 'Valmont', rain: 0.2 },
    { name: 'Port-Azur', rain: 0.1 },
    { name: 'Kessel Ring', rain: 0.45 },
    { name: 'Montebranca', rain: 0.25 },
    { name: 'Silverlake', rain: 0.55 },
    { name: 'Qara', rain: 0 },
    { name: 'Akagiri', rain: 0.4 },
    { name: 'Nordhavn', rain: 0.5 },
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

  // ---------- Pneus ----------
  // speed : multiplicateur de vitesse sur piste sèche / mouillée. wear : usure.
  const COMPOUNDS = {
    soft:   { name: 'Tendre', short: 'T', color: '#e2362b', dry: 1.08, wet: 0.55, wearDry: 1.7, wearWet: 1.7,
              desc: 'Très rapide, s\'use vite' },
    medium: { name: 'Medium', short: 'M', color: '#f5c518', dry: 1.00, wet: 0.55, wearDry: 1.0, wearWet: 1.0,
              desc: 'Le bon compromis' },
    hard:   { name: 'Dur',    short: 'D', color: '#f2f1ec', dry: 0.94, wet: 0.55, wearDry: 0.55, wearWet: 0.55,
              desc: 'Plus lent, très durable' },
    wet:    { name: 'Pluie',  short: 'P', color: '#4a90e2', dry: 0.80, wet: 1.00, wearDry: 2.5, wearWet: 0.8,
              desc: 'Indispensable sous la pluie' },
  };

  // ---------- Améliorations ----------
  // Voiture : payées en R&D. era = ère à partir de laquelle la pièce est disponible.
  const PARTS = {
    engine:      { name: 'Moteur',          desc: 'Vitesse ×1,08',            base: 5,     growth: 1.55, mult: 1.08, speed: true, era: 1 },
    aero:        { name: 'Aérodynamique',   desc: 'Vitesse ×1,06',            base: 15,    growth: 1.50, mult: 1.06, speed: true, era: 1 },
    chassis:     { name: 'Châssis',         desc: 'Vitesse ×1,05',            base: 40,    growth: 1.45, mult: 1.05, speed: true, era: 1 },
    tyres:       { name: 'Gommes',          desc: 'Usure des pneus ×0,9',     base: 20,    growth: 2.00, mult: 0.90, era: 1 },
    reliability: { name: 'Fiabilité',       desc: 'Risque de panne ×0,8',     base: 25,    growth: 1.90, mult: 0.80, era: 1 },
    hybrid:      { name: 'Système hybride', desc: 'Vitesse ×1,07',            base: 800,   growth: 1.50, mult: 1.07, speed: true, era: 2 },
    groundfx:    { name: 'Effet de sol',    desc: 'Vitesse ×1,09',            base: 60000, growth: 1.55, mult: 1.09, speed: true, era: 3 },
  };

  // Usine : payée en argent, produit de la R&D en continu.
  const STAFF = {
    mech:   { name: 'Mécanicien',     base: 20,      growth: 1.15, rd: 0.3,  era: 1 },
    eng:    { name: 'Ingénieur',      base: 300,     growth: 1.15, rd: 3,    era: 1 },
    tunnel: { name: 'Soufflerie',     base: 5000,    growth: 1.15, rd: 25,   era: 1 },
    sim:    { name: 'Simulateur',     base: 80000,   growth: 1.15, rd: 200,  era: 1 },
    super:  { name: 'Supercalculateur', base: 2e6,   growth: 1.15, rd: 2000, era: 2 },
  };

  // Équipe : payée en argent, effets divers.
  const TEAM = {
    sponsor: { name: 'Sponsors',        desc: 'Argent par tour ×1,3',          base: 60,  growth: 1.9 },
    pitcrew: { name: 'Équipe de stand', desc: 'Arrêt au stand ×0,85',          base: 100, growth: 1.8 },
    coach:   { name: 'Coach pilote',    desc: 'Puissance de l\'attaque ×1,3',  base: 80,  growth: 2.0 },
  };
  const STRATEGIST_COST = 400;

  // Boutique d'Héritage : améliorations permanentes, payées en points d'Héritage.
  const LEGACY = {
    startMoney:  { name: 'Budget de départ',      base: 1, growth: 2,   max: 8,  desc: (l) => `Chaque ère commence avec ${l ? 150 * Math.pow(4, l - 1) : 0} €` },
    rdBoost:     { name: 'Centre de recherche',   base: 2, growth: 2.2, max: 10, desc: () => 'R&D ×1,5 par niveau' },
    prize:       { name: 'Contrats longue durée', base: 2, growth: 2.2, max: 10, desc: () => 'Argent ×1,5 par niveau' },
    tyreLab:     { name: 'Laboratoire pneus',     base: 1, growth: 2,   max: 5,  desc: () => 'Usure des pneus ×0,9 par niveau' },
    click:       { name: 'Préparation physique',  base: 1, growth: 2,   max: 5,  desc: () => 'Attaque ×1,5 par niveau' },
    strategist:  { name: 'Stratège sous contrat', base: 2, growth: 1,   max: 1,  desc: () => 'Le stratège est là dès le début de chaque ère' },
    autoParts:   { name: 'Bureau d\'études',      base: 3, growth: 1,   max: 1,  desc: () => 'Achète automatiquement les pièces de la voiture' },
    autoStaff:   { name: 'Direction des RH',      base: 5, growth: 1,   max: 1,  desc: () => 'Recrute automatiquement le personnel de l\'usine' },
  };

  // Objectifs : chacun donne +4 % d'argent et de R&D, pour toujours.
  const ACHIEVEMENTS = [
    { id: 'lap1',      name: 'Premier tour',          desc: 'Boucler un tour',                         test: s => s.stats.laps >= 1 },
    { id: 'points',    name: 'Dans les points',       desc: 'Finir dans le top 10',                    test: s => s.stats.bestPos <= 10 },
    { id: 'podium',    name: 'Sur la boîte',          desc: 'Monter sur le podium',                    test: s => s.stats.bestPos <= 3 },
    { id: 'win',       name: 'Première victoire',     desc: 'Gagner un Grand Prix',                    test: s => s.stats.wins >= 1 },
    { id: 'win10',     name: 'Habitué du podium',     desc: 'Gagner 10 Grands Prix',                   test: s => s.stats.wins >= 10 },
    { id: 'win50',     name: 'Machine à gagner',      desc: 'Gagner 50 Grands Prix',                   test: s => s.stats.wins >= 50 },
    { id: 'win200',    name: 'Légende des circuits',  desc: 'Gagner 200 Grands Prix',                  test: s => s.stats.wins >= 200 },
    { id: 'title',     name: 'Champion',              desc: 'Remporter un titre',                      test: s => s.stats.titles >= 1 },
    { id: 'title3',    name: 'Dynastie',              desc: 'Remporter 3 titres',                      test: s => s.stats.titles >= 3 },
    { id: 'title10',   name: 'Monument',              desc: 'Remporter 10 titres',                     test: s => s.stats.titles >= 10 },
    { id: 'perfect',   name: 'Grand chelem',          desc: 'Gagner les 8 courses d\'une saison',      test: s => s.stats.perfectSeasons >= 1 },
    { id: 'rainWin',   name: 'Maître de la pluie',    desc: 'Gagner une course sous la pluie',         test: s => s.stats.rainWins >= 1 },
    { id: 'noPit',     name: 'Sans s\'arrêter',       desc: 'Gagner sans passer au stand',             test: s => s.stats.noPitWins >= 1 },
    { id: 'comeback',  name: 'Remontée fantastique',  desc: 'Gagner après être tombé hors du top 10',          test: s => s.stats.comebackWins >= 1 },
    { id: 'fastPit',   name: 'Arrêt éclair',          desc: 'Arrêt au stand sous 2 secondes',          test: s => pitTime(s) < 2 },
    { id: 'staff50',   name: 'Grande usine',          desc: 'Employer 50 personnes à l\'usine',        test: s => staffCount(s) >= 50 },
    { id: 'tunnel',    name: 'Souffleur',             desc: 'Construire une soufflerie',               test: s => s.staff.tunnel >= 1 },
    { id: 'era2',      name: 'Nouvelle ère',          desc: 'Adopter une nouvelle réglementation',     test: s => s.era >= 2 },
    { id: 'era5',      name: 'Survivant',             desc: 'Atteindre l\'ère 5',                      test: s => s.era >= 5 },
    { id: 'million',   name: 'Millionnaire',          desc: 'Gagner 1 million d\'euros au total',      test: s => s.stats.moneyEarned >= 1e6 },
    { id: 'laps1000',  name: 'Kilométrage',           desc: 'Boucler 1 000 tours',                     test: s => s.stats.laps >= 1000 },
  ];

  const TUTORIAL = [
    { text: 'Clique sur Attaquer (ou touche A) pour pousser la voiture.', done: s => s.stats.clicks >= 8 },
    { text: 'Chaque tour rapporte de la R&D. Achète une amélioration Moteur dans l\'onglet Voiture.', done: s => s.parts.engine >= 1 },
    { text: 'Chaque tour rapporte aussi de l\'argent. Recrute un mécanicien dans l\'onglet Usine : il produit de la R&D en continu.', done: s => s.staff.mech >= 1 },
    { text: 'Les pneus s\'usent. Choisis une gomme sous la jauge, puis passe au stand (touche S) quand ils sont usés.', done: s => s.stats.pits >= 1 },
    { text: 'Regarde la météo avant la course : sous la pluie, seuls les pneus Pluie tiennent la route.', done: s => s.stats.races >= 3 },
  ];

  function cost(def, lvl) { return Math.ceil(def.base * Math.pow(def.growth, lvl)); }

  // ---------- État ----------
  function newState() {
    const s = {
      version: VERSION,
      money: 0, rd: 0,
      heritage: 0, heritageSpent: 0, era: 1, season: 1, raceIdx: 0,
      parts: zeroes(PARTS), staff: zeroes(STAFF), team: zeroes(TEAM), legacy: zeroes(LEGACY),
      strategist: false, autoPit: true, autoPitAt: 30,
      auto: { parts: true, staff: true },
      nextCompound: 'medium',
      ach: {},
      tuto: 0,
      standings: null, seasonResults: [],
      stats: {
        titles: 0, eraTitles: 0, eraPoints: 0, wins: 0, podiums: 0, races: 0, laps: 0, bestPos: 21,
        clicks: 0, pits: 0, issues: 0, moneyEarned: 0, rainWins: 0, noPitWins: 0, comebackWins: 0,
        seasonWins: 0, perfectSeasons: 0,
      },
      race: null,
      log: [],
      ev: [],
      lastSave: Date.now(),
    };
    resetStandings(s);
    startRace(s);
    log(s, '📻 Bienvenue dans ta nouvelle écurie. Clique sur Attaquer pour pousser la voiture, et pense aux pneus.');
    return s;
  }

  function zeroes(table) { const o = {}; for (const k in table) o[k] = 0; return o; }

  function resetStandings(s) {
    s.standings = { player: 0, rivals: RIVALS.map(() => 0) };
    s.seasonResults = [];
    s.stats.seasonWins = 0;
  }

  // ---------- Calculs dérivés ----------
  function heritageSpeed(s) { return 1 + 0.05 * s.heritage; }
  function achCount(s) { return ACHIEVEMENTS.filter(a => s.ach[a.id]).length; }
  function moneyMult(s) { return (1 + 0.10 * s.heritage) * (1 + 0.04 * achCount(s)) * Math.pow(1.5, s.legacy.prize); }
  function rdMult(s) { return (1 + 0.10 * s.heritage) * (1 + 0.04 * achCount(s)) * Math.pow(1.5, s.legacy.rdBoost); }
  function staffCount(s) { let n = 0; for (const k in STAFF) n += s.staff[k]; return n; }

  function carSpeed(s) {
    let v = 1;
    for (const k in PARTS) if (PARTS[k].speed) v *= Math.pow(PARTS[k].mult, s.parts[k]);
    return v * heritageSpeed(s);
  }
  function wearMult(s) { return Math.pow(PARTS.tyres.mult, s.parts.tyres) * Math.pow(0.9, s.legacy.tyreLab); }
  function tyreWearPerLap(s) {
    const c = COMPOUNDS[s.race.compound];
    return 18 * wearMult(s) * (isWet(s.race) ? c.wearWet : c.wearDry);
  }
  function tyreFactor(tyre) { return 0.6 + 0.4 * (tyre / 100); }
  function gripFactor(race) {
    const c = COMPOUNDS[race.compound];
    return isWet(race) ? c.wet * WET_GRIP : c.dry;
  }
  function issueChance(s) { return 0.10 * Math.pow(PARTS.reliability.mult, s.parts.reliability); }
  function pitTime(s) { return 5 * Math.pow(0.85, s.team.pitcrew); }
  function clickPower(s) { return 0.004 * Math.pow(1.3, s.team.coach) * Math.pow(1.5, s.legacy.click); } // fraction de tour
  function moneyPerLap(s) { return 6 * Math.pow(1.3, s.team.sponsor) * moneyMult(s) * difficulty(s); }
  function rdPerLap(s) { return 2 * rdMult(s); }
  function rdPerSec(s) {
    let r = 0;
    for (const k in STAFF) r += STAFF[k].rd * s.staff[k];
    return r * rdMult(s);
  }

  // Les rivaux progressent pendant la saison et d'une saison à l'autre.
  // Une nouvelle réglementation (prestige) remet tout le monde à zéro.
  function difficulty(s, raceIdx) {
    const r = raceIdx === undefined ? s.raceIdx : raceIdx;
    return 1.65 * Math.pow(1.06, r) * Math.pow(1.6, s.season - 1);
  }

  function track(s) { return TRACKS[s.raceIdx % TRACKS.length]; }
  function partAvailable(s, k) { return s.era >= PARTS[k].era; }
  function staffAvailable(s, k) { return s.era >= STAFF[k].era; }

  // ---------- Météo ----------
  // La pluie est définie en temps de course : tout le plateau la subit en même temps.
  function makeWeather(tr) {
    const chance = tr.rain;
    const w = { chance, rain: false, from: 0, to: 0, forecastLap: 0 };
    if (chance <= 0) return w;
    w.forecastLap = 1 + Math.floor(Math.random() * 3);              // tour annoncé : 1 à 3
    if (Math.random() < chance) {
      const startLap = w.forecastLap - 0.5 + Math.random();         // à ±½ tour de l'annonce
      const length = 1.5 + Math.random() * 1.5;                      // 1,5 à 3 tours
      w.rain = true;
      w.from = startLap * RIVAL_LAP_TIME;
      w.to = (startLap + length) * RIVAL_LAP_TIME;
    }
    return w;
  }
  function isWet(race) { const w = race.weather; return w.rain && race.t >= w.from && race.t < w.to; }

  // Temps « efficace » : sous la pluie, une seconde ne vaut que WET_GRIP seconde de course.
  function effTime(race, t) {
    const w = race.weather;
    if (!w.rain) return t;
    const wetPart = Math.max(0, Math.min(t, w.to) - w.from);
    return t - wetPart * (1 - WET_GRIP);
  }
  function invEffTime(race, e) {
    const w = race.weather;
    if (!w.rain || e <= w.from) return e;
    const wetEff = (w.to - w.from) * WET_GRIP;
    if (e <= w.from + wetEff) return w.from + (e - w.from) / WET_GRIP;
    return w.to + (e - w.from - wetEff);
  }

  // ---------- Course ----------
  function startRace(s) {
    const d = difficulty(s);
    const tr = track(s);
    s.race = {
      d, t: 0, dist: 0, tyre: 100, pitTimer: 0, pitTo: null, issueTimer: 0, pits: 0,
      compound: s.nextCompound === 'wet' ? 'medium' : s.nextCompound,
      weather: makeWeather(tr),
      wasWet: false, worstPos: 1,
      finished: false, resultTimer: 0, result: null,
      rivals: RIVALS.map(r => ({
        id: r.id,
        // Rythme des rivaux en tours/seconde. La durée réelle d'une course reste ~1 min :
        // c'est la vitesse du joueur, relative à la difficulté, qui décide du classement.
        lps: r.f * (0.97 + Math.random() * 0.06) / RIVAL_LAP_TIME,
      })),
    };
  }

  function playerLapsPerSec(s) {
    const race = s.race;
    return carSpeed(s) * tyreFactor(race.tyre) * gripFactor(race) / (BASE_LAP_TIME * race.d);
  }

  function rivalDist(race, rv) { return Math.min(LAPS_PER_RACE, effTime(race, race.t) * rv.lps); }
  function rivalFinishTime(race, rv) { return invEffTime(race, LAPS_PER_RACE / rv.lps); }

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

  function earn(s, money) { s.money += money; s.stats.moneyEarned += money; }

  function completeLap(s) {
    const money = moneyPerLap(s), rd = rdPerLap(s);
    earn(s, money);
    s.rd += rd;
    s.stats.laps++;
    emit(s, 'lap', { money, rd });
    const race = s.race;
    if (race.dist < LAPS_PER_RACE && Math.random() < issueChance(s)) {
      const lost = 2 + Math.random() * 3;
      race.issueTimer = lost;
      s.stats.issues++;
      const what = ['Problème de boîte de vitesses', 'Capteur défaillant', 'Surchauffe des freins', 'Perte de puissance moteur'][Math.floor(Math.random() * 4)];
      log(s, `🔧 ${what} : ${lost.toFixed(1).replace('.', ',')} s perdues. Améliore la fiabilité.`);
      emit(s, 'issue', { lost });
    }
  }

  function finishRace(s) {
    const race = s.race;
    race.finished = true;
    const field = race.rivals.map(rv => ({ id: rv.id, time: rivalFinishTime(race, rv) }));
    field.push({ id: -1, time: race.t });
    field.sort((a, b) => a.time - b.time);
    field.forEach((e, i) => {
      const pts = POINTS[i] || 0;
      if (e.id === -1) s.standings.player += pts;
      else s.standings.rivals[e.id] += pts;
    });
    const pos = field.findIndex(e => e.id === -1) + 1;
    const pts = POINTS[pos - 1] || 0;
    const prize = PRIZE[pos - 1] * 3 * difficulty(s) * moneyMult(s);
    earn(s, prize);
    const st = s.stats;
    st.eraPoints += pts;
    st.races++;
    if (pos === 1) {
      st.wins++;
      st.seasonWins++;
      if (race.wasWet) st.rainWins++;
      if (race.pits === 0) st.noPitWins++;
      if (race.worstPos > 10) st.comebackWins++;
    }
    if (pos <= 3) st.podiums++;
    st.bestPos = Math.min(st.bestPos, pos);
    race.result = { pos, pts, prize, order: field.map(e => e.id), times: field.map(e => e.time) };
    s.seasonResults[s.raceIdx] = pos;
    race.resultTimer = 4;
    log(s, raceRadio(pos, track(s).name, race));
    emit(s, 'finish', { pos, pts, prize });
  }

  function raceRadio(pos, name, race) {
    const rain = race.wasWet ? ' sous la pluie' : '';
    if (pos === 1) return `🏆 VICTOIRE à ${name}${rain} ! Fantastique, fantastique !`;
    if (pos <= 3) return `🍾 Podium à ${name}${rain} : P${pos}. Superbe travail.`;
    if (pos <= 10) return `✅ P${pos} à ${name}, on marque des points.`;
    if (pos <= 15) return `📻 P${pos} à ${name}. On doit trouver du rythme.`;
    return `📻 P${pos} à ${name}… La voiture n'a pas le niveau, il faut développer.`;
  }

  function nextRace(s) {
    s.raceIdx++;
    if (s.raceIdx >= RACES_PER_SEASON) endSeason(s);
    startRace(s);
    const w = s.race.weather;
    if (w.chance >= 0.3) log(s, `🌦️ ${track(s).name} : ${Math.round(w.chance * 100)} % de risque de pluie vers le tour ${w.forecastLap}.`);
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
    if (s.stats.seasonWins >= RACES_PER_SEASON) s.stats.perfectSeasons++;
    if (pos === 1) {
      s.stats.titles++;
      s.stats.eraTitles++;
      log(s, `👑 CHAMPION DU MONDE ! Saison ${s.season} remportée avec ${s.standings.player} pts.`);
      emit(s, 'title', {});
    } else {
      log(s, `🏁 Fin de saison ${s.season} : P${pos} au championnat (${s.standings.player} pts).`);
    }
    s.season++;
    s.raceIdx = 0;
    resetStandings(s);
    log(s, `📈 Les rivaux ont progressé pendant l'intersaison.`);
  }

  // ---------- Boucle ----------
  let autoAcc = 0;
  function tick(s, dt) {
    s.rd += rdPerSec(s) * dt;
    autoAcc += dt;
    if (autoAcc >= 0.5) { autoAcc = 0; automation(s); checkAchievements(s); advanceTutorial(s); }

    const race = s.race;
    if (race.finished) {
      race.resultTimer -= dt;
      if (race.resultTimer <= 0) nextRace(s);
      return;
    }
    const wetBefore = isWet(race);
    race.t += dt;
    const wetNow = isWet(race);
    if (wetNow !== wetBefore) {
      emit(s, wetNow ? 'rainStart' : 'rainEnd', {});
      log(s, wetNow ? '🌧️ Il commence à pleuvoir ! Il faut des pneus Pluie.' : '☀️ La piste sèche, les pneus slicks redeviennent rapides.');
    }
    if (wetNow) race.wasWet = true;

    if (race.pitTimer > 0) {
      race.pitTimer -= dt;
      if (race.pitTimer <= 0) {
        race.pitTimer = 0;
        race.tyre = 100;
        race.compound = race.pitTo;
        emit(s, 'pitOut', {});
      }
      return;
    }
    if (race.issueTimer > 0) {
      race.issueTimer = Math.max(0, race.issueTimer - dt);
      return;
    }
    if (s.strategist && s.autoPit) strategist(s);
    if (race.pitTimer > 0) return;

    const delta = playerLapsPerSec(s) * dt;
    race.tyre = Math.max(0, race.tyre - tyreWearPerLap(s) * delta);
    addLapProgress(s, delta);
    const pos = livePosition(s);
    if (pos > race.worstPos) race.worstPos = pos;
  }

  // Le stratège change de pneus quand ils sont usés, et réagit à la météo.
  function strategist(s) {
    const race = s.race;
    if (race.dist >= LAPS_PER_RACE - 0.35) return;
    const wet = isWet(race);
    if (wet && race.compound !== 'wet') return pit(s, 'wet');
    if (!wet && race.compound === 'wet') return pit(s, s.nextCompound === 'wet' ? 'medium' : s.nextCompound);
    if (race.tyre <= s.autoPitAt && race.dist < LAPS_PER_RACE - 0.6) return pit(s);
  }

  function automation(s) {
    if (s.legacy.autoParts && s.auto.parts) {
      for (let i = 0; i < 100; i++) {
        const keys = Object.keys(PARTS).filter(k => partAvailable(s, k));
        keys.sort((a, b) => cost(PARTS[a], s.parts[a]) - cost(PARTS[b], s.parts[b]));
        if (!buy(s, 'parts', keys[0])) break;
      }
    }
    if (s.legacy.autoStaff && s.auto.staff) {
      for (let i = 0; i < 100; i++) {
        const keys = Object.keys(STAFF).filter(k => staffAvailable(s, k));
        // Le meilleur rapport R&D par euro d'abord.
        keys.sort((a, b) => cost(STAFF[a], s.staff[a]) / STAFF[a].rd - cost(STAFF[b], s.staff[b]) / STAFF[b].rd);
        if (!buy(s, 'staff', keys[0])) break;
      }
    }
  }

  function checkAchievements(s) {
    for (const a of ACHIEVEMENTS) {
      if (!s.ach[a.id] && a.test(s)) {
        s.ach[a.id] = true;
        log(s, `🎖️ Objectif atteint : ${a.name}. +4 % d'argent et de R&D.`);
        emit(s, 'achievement', { id: a.id, name: a.name });
      }
    }
  }

  function advanceTutorial(s) {
    while (s.tuto < TUTORIAL.length && TUTORIAL[s.tuto].done(s)) s.tuto++;
  }
  function tutorialText(s) { return s.tuto < TUTORIAL.length ? TUTORIAL[s.tuto].text : null; }
  function skipTutorial(s) { s.tuto = TUTORIAL.length; }

  // ---------- Actions joueur ----------
  function attack(s) {
    const race = s.race;
    if (race.finished || race.pitTimer > 0 || race.issueTimer > 0) return false;
    const amount = clickPower(s) * tyreFactor(race.tyre) * gripFactor(race);
    race.tyre = Math.max(0, race.tyre - tyreWearPerLap(s) * amount * 1.5);
    s.stats.clicks++;
    addLapProgress(s, amount);
    return true;
  }

  function pit(s, compound) {
    const race = s.race;
    if (race.finished || race.pitTimer > 0) return false;
    race.pitTimer = pitTime(s) + race.issueTimer;
    race.issueTimer = 0;
    race.pitTo = compound || s.nextCompound;
    race.pits++;
    s.stats.pits++;
    emit(s, 'pitIn', { compound: race.pitTo });
    return true;
  }

  function setCompound(s, c) { if (COMPOUNDS[c]) s.nextCompound = c; }

  const TABLES = { parts: PARTS, staff: STAFF, team: TEAM };

  function available(s, group, key) {
    if (group === 'parts') return partAvailable(s, key);
    if (group === 'staff') return staffAvailable(s, key);
    return true;
  }

  function buy(s, group, key) {
    if (group === 'strategist') {
      if (s.strategist || s.money < STRATEGIST_COST) return false;
      s.money -= STRATEGIST_COST;
      s.strategist = true;
      log(s, '🧠 Stratège recruté : il gère les arrêts au stand et la météo.');
      return true;
    }
    if (!available(s, group, key)) return false;
    const currency = group === 'parts' ? 'rd' : 'money';
    const c = cost(TABLES[group][key], s[group][key]);
    if (s[currency] < c) return false;
    s[currency] -= c;
    s[group][key]++;
    return true;
  }

  // Coût de n niveaux (mode : 1, 10 ou 'max').
  function bulkInfo(s, group, key, mode) {
    const def = TABLES[group][key];
    const have = group === 'parts' ? s.rd : s.money;
    let lvl = s[group][key], total = 0, n = 0;
    const limit = mode === 'max' ? 1000 : mode;
    while (n < limit) {
      const c = cost(def, lvl + n);
      if (mode === 'max' && total + c > have) break;
      total += c;
      n++;
    }
    if (n === 0) return { n: 1, cost: cost(def, lvl), ok: false };
    return { n, cost: total, ok: have >= total };
  }

  function buyMany(s, group, key, mode) {
    const info = bulkInfo(s, group, key, mode);
    if (!info.ok) return 0;
    let n = 0;
    while (n < info.n && buy(s, group, key)) n++;
    return n;
  }

  // ---------- Héritage ----------
  function heritageAvailable(s) { return s.heritage - s.heritageSpent; }
  function legacyCost(s, key) { return cost(LEGACY[key], s.legacy[key]); }
  function buyLegacy(s, key) {
    const def = LEGACY[key];
    if (s.legacy[key] >= def.max) return false;
    const c = legacyCost(s, key);
    if (heritageAvailable(s) < c) return false;
    s.heritageSpent += c;
    s.legacy[key]++;
    if (key === 'strategist') s.strategist = true;
    return true;
  }

  function heritageGain(s) {
    return Math.floor(Math.sqrt(s.stats.eraPoints / 25)) + s.stats.eraTitles;
  }
  function canPrestige(s) { return s.stats.eraTitles > 0 || s.season > 3; }

  function prestige(s) {
    if (!canPrestige(s)) return false;
    const gain = heritageGain(s);
    const keep = {
      heritage: s.heritage + gain, heritageSpent: s.heritageSpent, legacy: s.legacy, ach: s.ach, auto: s.auto,
      era: s.era + 1, stats: s.stats, log: s.log, autoPitAt: s.autoPitAt, autoPit: s.autoPit,
      nextCompound: s.nextCompound, tuto: s.tuto,
    };
    const fresh = newState();
    Object.assign(s, fresh, keep);
    s.stats.eraTitles = 0;
    s.stats.eraPoints = 0;
    s.stats.seasonWins = 0;
    s.strategist = s.legacy.strategist > 0;
    if (s.legacy.startMoney) s.money = 150 * Math.pow(4, s.legacy.startMoney - 1);
    s.log.shift(); // retire le message de bienvenue
    log(s, `📜 Nouvelle réglementation ! Ère ${s.era}. +${gain} Héritage.`);
    if (s.era === 2) log(s, '🔓 Nouveautés : système hybride et supercalculateur.');
    if (s.era === 3) log(s, '🔓 Nouveauté : effet de sol.');
    return true;
  }

  // ---------- Divers ----------
  function log(s, msg) {
    s.log.unshift({ msg, t: Date.now() });
    if (s.log.length > 40) s.log.length = 40;
  }
  function emit(s, type, data) {
    if (!s.ev) s.ev = [];
    s.ev.push({ type, ...data });
    if (s.ev.length > 50) s.ev.shift();
  }

  // Progression hors-ligne : l'usine continue de produire de la R&D (max 8 h).
  function applyOffline(s, now) {
    const elapsed = Math.min(8 * 3600, Math.max(0, (now - s.lastSave) / 1000));
    const gain = rdPerSec(s) * elapsed;
    s.rd += gain;
    return { elapsed, gain };
  }

  // Charge une sauvegarde (y compris de la version 1) dans un état neuf.
  function restore(raw) {
    const s = newState();
    if (!raw || typeof raw !== 'object') return s;
    for (const k of Object.keys(s)) {
      if (!(k in raw) || k === 'race' || k === 'ev' || k === 'version') continue;
      const v = s[k];
      s[k] = (v && typeof v === 'object' && !Array.isArray(v)) ? Object.assign(v, raw[k]) : raw[k];
    }
    if (raw.version === VERSION && raw.race) s.race = raw.race;
    else startRace(s);
    s.ev = [];
    return s;
  }

  const Engine = {
    VERSION, BASE_LAP_TIME, LAPS_PER_RACE, RACES_PER_SEASON, POINTS, TRACKS, RIVALS,
    COMPOUNDS, PARTS, STAFF, TEAM, LEGACY, ACHIEVEMENTS, STRATEGIST_COST,
    newState, restore, tick, attack, pit, setCompound, buy, buyMany, bulkInfo, cost, available,
    prestige, canPrestige, heritageGain, heritageAvailable, legacyCost, buyLegacy,
    carSpeed, playerLapsPerSec, tyreWearPerLap, tyreFactor, pitTime, clickPower, issueChance,
    moneyPerLap, rdPerLap, rdPerSec, moneyMult, rdMult, achCount, staffCount,
    difficulty, track, isWet, livePosition, rivalDist, seasonRanking, applyOffline, log,
    tutorialText, skipTutorial,
  };

  root.Engine = Engine;
  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
