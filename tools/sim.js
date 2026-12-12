// Simulation d'un joueur « raisonnable » pour vérifier l'équilibrage.
// Usage : node tools/sim.js [minutes=90] [clics_par_seconde=2]
const E = require('../src/engine.js');

const minutes = Number(process.argv[2] || 90);
const cps = Number(process.argv[3] || 2);
const dt = 0.1;
const s = E.newState();
s.log = [];

let t = 0, clickAcc = 0, lastSeason = 1, lastEra = 1;
const fmt = (x) => (x >= 1e6 ? x.toExponential(2) : x.toFixed(0));
const time = () => `${Math.floor(t / 60)}m${String(Math.floor(t % 60)).padStart(2, '0')}`;
const milestones = {};
function mark(key, label) { if (!milestones[key]) { milestones[key] = true; console.log(`${time()}  ${label}`); } }

function shop() {
  // Pièces : la moins chère d'abord.
  for (;;) {
    const opts = Object.keys(E.PARTS).map(k => [k, E.cost(E.PARTS[k], s.parts[k])]).sort((a, b) => a[1] - b[1]);
    if (!E.buy(s, 'parts', opts[0][0])) break;
  }
  if (!s.strategist && s.money >= E.STRATEGIST_COST) E.buy(s, 'strategist');
  for (;;) {
    const opts = [
      ...Object.keys(E.STAFF).map(k => ['staff', k, E.cost(E.STAFF[k], s.staff[k])]),
      ...Object.keys(E.TEAM).map(k => ['team', k, E.cost(E.TEAM[k], s.team[k]) * 1.5]),
    ].sort((a, b) => a[2] - b[2]);
    if (!E.buy(s, opts[0][0], opts[0][1])) break;
  }
}

while (t < minutes * 60) {
  E.tick(s, dt);
  clickAcc += cps * dt;
  while (clickAcc >= 1) { E.attack(s); clickAcc--; }
  if (!s.strategist && s.race.tyre < 30) E.pit(s);
  t += dt;
  if (Math.floor(t * 10) % 10 === 0) shop();

  const r = s.race.result;
  if (r && s.race.resultTimer > 3.95) {
    if (r.pos <= 10) mark('points', `Premiers points (P${r.pos})`);
    if (r.pos <= 3) mark('podium', 'Premier podium');
    if (r.pos === 1) mark('win', 'Première victoire');
  }
  if (s.stats.titles > 0) mark('title', 'Premier titre de champion');
  if (s.season !== lastSeason) {
    lastSeason = s.season;
    const last = s.log.find(l => l.msg.includes('saison') || l.msg.includes('CHAMPION'));
    console.log(`${time()}  [ère ${s.era}] ${last ? last.msg : ''} | vitesse ${s.carSpeed ? '' : ''}${E.carSpeed(s).toFixed(2)} vs diff ${E.difficulty(s).toFixed(2)} | €${fmt(s.money)} R&D ${fmt(s.rd)} R&D/s ${E.rdPerSec(s).toFixed(1)}`);
    // Prestige dès qu'on a un titre et que la saison devient trop dure.
    if (E.canPrestige(s) && E.carSpeed(s) < E.difficulty(s) * 0.9) {
      const g = E.heritageGain(s);
      E.prestige(s);
      console.log(`${time()}  >>> PRESTIGE : +${g} héritage (total ${s.heritage})`);
    }
  }
  if (s.era !== lastEra) lastEra = s.era;
}
console.log(`\nFin à ${time()} : ère ${s.era}, saison ${s.season}, titres ${s.stats.titles}, victoires ${s.stats.wins}, héritage ${s.heritage}`);
