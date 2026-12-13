/**
 * Prova de les onades amb condició (`when`), amb un joc de mentida: una onada espera que la seva condició es compleixi, i
 * mentre no es compleix no atura la fase (tasca 1195: els reforços de «La barrera» no sortien mai).
 *
 *   npm run waves:check
 */
import assert from 'node:assert/strict';
import { MissionRunner, type Mission, type MissionHost } from '../src/mission';

const STEP = 0.1;

/** Una fase com la de «La barrera»: tres guardes de bon començament, i dues quan cau el primer generador. */
function game(doneWhen: object) {
  const g = { down: 0, alive: 0, out: [] as string[], t: 0, ended: false };
  const host = new Proxy({} as MissionHost, {
    get: (_, k) => {
      if (k === 'destroyed') return () => ({ doneCount: g.down, total: 3 });
      if (k === 'enemiesAlive' || k === 'hunters') return () => g.alive;
      if (k === 'spawn') return (type: string) => (g.out.push(`${type}@${g.t.toFixed(0)}`), g.alive++);
      if (k === 'completed') return () => (g.ended = true);
      if (k === 'radioQuiet') return () => true;
      return () => 0;
    },
  });
  const m = new MissionRunner({
    id: 'prova',
    start: {},
    phases: [{
      id: 'a',
      waves: [
        { at: 0, ships: { guard: 3 }, from: 'x', attitude: 'patrol' },
        { at: 0, ships: { ram: 2 }, from: 'x', attitude: 'attack', when: { destroyed: 'gen', atLeast: 1 } },
      ],
      doneWhen,
      end: true,
    }],
    onEnd: [],
  } as unknown as Mission, host);
  m.start();
  const run = (s: number) => {
    for (let i = 0; i < s / STEP; i++) {
      g.t += STEP;
      m.update(STEP);
    }
  };
  return { g, m, run };
}

{
  const { g, run } = game({ destroyed: 'gen' });
  run(20);
  assert.equal(g.out.filter((x) => x.startsWith('guard')).length, 3, 'les tres primeres surten de seguida');
  assert.equal(g.out.filter((x) => x.startsWith('ram')).length, 0, 'els reforços no surten fins que cau un generador');
  g.down = 1;
  run(1);
  assert.deepEqual(g.out.filter((x) => x.startsWith('ram')).length, 2, 'en caure el primer generador, surten els reforços');
  run(10);
  assert.equal(g.out.length, 5, 'i només un cop');
}
{
  // Una onada que encara espera no deixa la fase encallada: sense cap guarda viva, s'acaba.
  const { g, run } = game({ wavesDone: true });
  run(5);
  assert.equal(g.ended, false, 'amb guardes vives, no s\'acaba');
  g.alive = 0;
  run(1);
  assert.equal(g.ended, true, 'sense guardes, s\'acaba encara que els reforços no hagin sortit');
}
{
  // El far s'apaga: un moment a les fosques, i només tornen les xucladores que faltaven.
  const g = { light: 70, capped: 0, alive: 0, out: [] as string[], dark: 0, ended: false };
  const host = new Proxy({} as MissionHost, {
    get: (_, k) => {
      if (k === 'beaconLight') return () => g.light;
      if (k === 'setBeaconLight') return (_f: string, v: number) => (g.light = v);
      if (k === 'beaconOut') return () => g.dark++;
      if (k === 'capped') return () => g.capped;
      if (k === 'enemiesAlive') return () => g.alive;
      if (k === 'clearEnemies') return () => (g.alive = 0);
      if (k === 'spawn') return (type: string) => (g.out.push(type), type === 'siphon' && g.alive++);
      if (k === 'completed') return () => (g.ended = true);
      return () => 0;
    },
  });
  const m = new MissionRunner({
    id: 'prova', start: {}, onEnd: [],
    phases: [{
      id: 'cap',
      waves: [{ at: 3, ships: { siphon: 3 }, from: 'x' }, { at: 50, ships: { siphon: 2, guard: 3 }, from: 'x' }],
      failWhen: { beaconLight: 'far', lessThan: 1 },
      onFail: { effects: [{ beaconLight: 'far', set: 60 }], backTo: 'cap' },
      doneWhen: { wavesDone: true },
      end: true,
    }],
  } as unknown as Mission, host);
  const run = (s: number) => { for (let i = 0; i < s / STEP; i++) m.update(STEP); };
  const cap = (n: number) => { g.capped += n; g.alive -= n; };
  const siphons = () => g.out.filter((x) => x === 'siphon').length;
  m.start();
  run(10);
  cap(1);
  g.light = 0;
  run(2);
  assert.deepEqual([g.light, g.dark], [0, 1], 'el far es queda apagat un moment, i s\'avisa un sol cop');
  g.out = [];
  run(6);
  assert.deepEqual([g.light, siphons()], [60, 2], 'de la primera onada, només tornen les dues que faltaven');
  cap(2);
  run(45);
  cap(1);
  g.light = 0;
  run(4.2);
  g.out = [];
  run(8);
  assert.deepEqual([siphons(), g.out.length], [1, 4], 'amb la primera onada feta, la segona surt de seguida, i només amb la que falta');
  assert.equal(g.ended, false, 'encara en queda una');
  cap(1);
  run(1);
  assert.deepEqual([g.ended, g.capped], [true, 5], 'amb les cinc tapades, en total, s\'acaba');
}
console.log('Les onades amb condició van bé.');
