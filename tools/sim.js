// Simulation d'un joueur « raisonnable » pour vérifier l'équilibrage.
// Usage : node tools/sim.js [minutes=90] [clics_par_seconde=2] [gomme=medium]
const E = require('../src/engine.js');

const minutes = Number(process.argv[2] || 90);
const cps = Number(process.argv[3] || 2);
const compound = process.argv[4] || 'medium';
const dt = 0.1;
const s = E.newState();
E.skipTutorial(s);
E.setCompound(s, compound);

let t = 0, clickAcc = 0, lastSeason = 1;
const fmt = (x) => (x >= 1e6 ? x.toExponential(2) : x.toFixed(0));
const time = () => `${Math.floor(t / 60)}m${String(Math.floor(t % 60)).padStart(2, '0')}`;
const milestones = {};
function mark(key, label) { if (!milestones[key]) { milestones[key] = true; console.log(`${time()}  ${label}`); } }

function shop() {
  for (;;) {
    const opts = Object.keys(E.PARTS).filter(k => E.available(s, 'parts', k))
      .map(k => [k, E.cost(E.PARTS[k], s.parts[k])]).sort((a, b) => a[1] - b[1]);
    if (!E.buy(s, 'parts', opts[0][0])) break;
  }
  if (!s.strategist && s.money >= E.STRATEGIST_COST) E.buy(s, 'strategist');
  for (;;) {
    const opts = [
      ...Object.keys(E.STAFF).filter(k => E.available(s, 'staff', k)).map(k => ['staff', k, E.cost(E.STAFF[k], s.staff[k])]),
      ...Object.keys(E.TEAM).map(k => ['team', k, E.cost(E.TEAM[k], s.team[k]) * 1.5]),
    ].sort((a, b) => a[2] - b[2]);
    if (!E.buy(s, opts[0][0], opts[0][1])) break;
  }
  const order = ['autoParts', 'strategist', 'rdBoost', 'prize', 'startMoney', 'autoStaff', 'tyreLab', 'click'];
  for (const k of order) while (E.buyLegacy(s, k));
}

let rainRaces = 0, rainRaceWins = 0;
while (t < minutes * 60) {
  E.tick(s, dt);
  clickAcc += cps * dt;
  while (clickAcc >= 1) { E.attack(s); clickAcc--; }
  const r0 = s.race;
  if (!s.strategist && !r0.finished && r0.pitTimer === 0) {
    const wet = E.isWet(r0);
    if (wet && r0.compound !== 'wet') E.pit(s, 'wet');
    else if (!wet && r0.compound === 'wet') E.pit(s, compound);
    else if (r0.tyre < 30 && r0.dist < 4.4) E.pit(s);
  }
  t += dt;
  if (Math.floor(t * 10) % 10 === 0) shop();
  s.ev.length = 0;

  const r = s.race.result;
  if (r && s.race.resultTimer > 3.95) {
    if (s.race.wasWet) { rainRaces++; if (r.pos === 1) rainRaceWins++; }
    if (r.pos <= 10) mark('points', `Premiers points (P${r.pos})`);
    if (r.pos <= 3) mark('podium', 'Premier podium');
    if (r.pos === 1) mark('win', 'Première victoire');
  }
  if (s.stats.titles > 0) mark('title', 'Premier titre de champion');
  if (s.season !== lastSeason) {
    lastSeason = s.season;
    console.log(`${time()}  [ère ${s.era} s${s.season}] vitesse ${E.carSpeed(s).toFixed(2)} vs diff ${E.difficulty(s).toFixed(2)} | €${fmt(s.money)} R&D/s ${E.rdPerSec(s).toFixed(1)} | titres ${s.stats.titles} objectifs ${E.achCount(s)}`);
    if (E.canPrestige(s) && E.carSpeed(s) < E.difficulty(s) * 0.9) {
      const g = E.heritageGain(s);
      E.prestige(s);
      console.log(`${time()}  >>> PRESTIGE : +${g} héritage (total ${s.heritage})`);
    }
  }
}
console.log(`\nFin à ${time()} : ère ${s.era}, saison ${s.season}, titres ${s.stats.titles}, victoires ${s.stats.wins}, héritage ${s.heritage}`);
console.log(`Pannes ${s.stats.issues}, arrêts ${s.stats.pits}, courses sous la pluie ${rainRaces} (victoires ${rainRaceWins}), objectifs ${E.achCount(s)}/${E.ACHIEVEMENTS.length}`);
console.log('Objectifs manquants :', E.ACHIEVEMENTS.filter(a => !s.ach[a.id]).map(a => a.id).join(', '));
