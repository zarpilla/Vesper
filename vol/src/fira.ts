/**
 * Els llocs nous de la temporada 2 que es fan amb peces que ja hi ha (sense model de Blender propi):
 *
 * - **La Fira**: un port franc fet amb bucs vells lligats, a mig camí de Terra-2 i Aqua. Bucs de naus de la flota (la
 *   Tortuga, la Mula, la Cigonya, el Corb) fets grans, lligats amb cables a una plataforma del mig, que és on s'aterra
 *   (i s'obre l'hangar), amb dues plataformes més petites als costats, i garlandes de llums de colors. Les naus grans
 *   s'hi amarren a fora (`<id>-near`). (Cap buc de Cantimplora: n'hi ha una de sola, i és la de l'Iri i la Vet.)
 * - **Els peatges**: les barreres de la Kessel als corredors. Dues torres granat, un anell entre totes dues amb llums
 *   vermells i la cortina de l'escàner, que puja i baixa.
 *
 * - **El Cementiri**: el camp de naus mortes entre Ferrum i Aqua. Bucs de la flota i de la Kessel, foscos i rovellats,
 *   girats de qualsevol manera, que suren entre roques (les roques les posa la zona, `rocks`).
 *
 * Les col·lisions, com als models de Blender: buits `colesf_*` (esferes, el radi és l'escala) i `col_*` (caixes, l'escala
 * és la meitat de la mida), que llegeix `Solid`.
 */
import * as THREE from 'three';
import { instance, type ModelName } from './models';
import { glowSprite } from './world';
import { Lamp } from './compacta';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const paint = (color: string, rough = 0.8, metal = 0.3) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, flatShading: true });

/** Un buit de col·lisió (vegeu `Solid`). */
function colSphere(g: THREE.Object3D, name: string, at: THREE.Vector3, r: number) {
  const o = new THREE.Object3D();
  o.name = `colesf_${name}`;
  o.position.copy(at);
  o.scale.setScalar(r);
  g.add(o);
}
function colBox(g: THREE.Object3D, name: string, at: THREE.Vector3, half: THREE.Vector3) {
  const o = new THREE.Object3D();
  o.name = `col_${name}`;
  o.position.copy(at);
  o.scale.copy(half);
  g.add(o);
}

/** Un cable (un cilindre prim) d'un punt a un altre. */
function cable(g: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r = 0.8, mat = paint('#3a3542', 0.9, 0.5)) {
  const len = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 5, 1), mat);
  m.position.copy(a).lerp(b, 0.5);
  m.quaternion.setFromUnitVectors(v(0, 1, 0), b.clone().sub(a).normalize());
  g.add(m);
}

/** Una garlanda de llums (sprites) entre dos punts, que penja una mica. */
function garland(g: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, colors: string[], n = 9) {
  for (let i = 1; i < n; i++) {
    const k = i / n;
    const p = a.clone().lerp(b, k);
    p.y -= Math.sin(k * Math.PI) * a.distanceTo(b) * 0.06;
    const s = glowSprite(colors[i % colors.length]!, 9, 0.95);
    s.position.copy(p);
    g.add(s);
  }
  cable(g, a, b, 0.3);
}

export interface Built {
  group: THREE.Group;
  /** Els llocs que crea (id → posició i radi). */
  places: Record<string, { pos: THREE.Vector3; radius: number }>;
  /** Les plataformes d'aterrar (id → posició i amunt). */
  pads: Record<string, { pos: THREE.Vector3; up: THREE.Vector3 }>;
}

/** Els bucs de la Fira: quin model, on (al voltant de la plataforma), com de gran i com gira. */
const HULLS: { model: ModelName; at: [number, number, number]; scale: number; yaw: number; roll: number; tint: string }[] = [
  { model: 'stork', at: [-210, 10, 40], scale: 9, yaw: 0.3, roll: 0.15, tint: '#6b4a3a' },
  { model: 'tortoise', at: [190, -20, 60], scale: 6, yaw: -0.5, roll: -0.2, tint: '#556070' },
  { model: 'tortoise', at: [100, 30, -235], scale: 5, yaw: 1.4, roll: 0.3, tint: '#6a5a48' },
  { model: 'mule', at: [-120, -60, -170], scale: 9, yaw: 2.2, roll: 0.5, tint: '#4d5c52' },
  { model: 'mule', at: [130, 70, 220], scale: 8, yaw: -2.6, roll: -0.4, tint: '#5f4b58' },
  { model: 'cormorant', at: [-60, -40, 250], scale: 9, yaw: -1.2, roll: 0.25, tint: '#4a5466' },
];
/** Les plataformes petites, als costats de la del mig (entre cable i cable dels bucs): on són. */
const SIDE_PADS: [number, number, number][] = [[-102, -4, -41], [94, -4, -57]];
const FAIR_LIGHTS = ['#ffd166', '#ff8a4a', '#7ef0d0', '#f4a6ff', '#ffffff'];

/**
 * La Fira: `pos`, el centre (la plataforma); `fwd`, cap on mira la boca (per on s'hi arriba). Crea `<id>` (el lloc),
 * `<id>-pad1` (la plataforma del mig), `<id>-pad2` i `-pad3` (les dels costats), `<id>-near` (on s'amarren les naus grans) i `<id>-outside`.
 */
export function buildFira(id: string, pos: THREE.Vector3, fwd: THREE.Vector3): Built {
  const g = new THREE.Group();
  g.position.copy(pos);
  g.quaternion.setFromUnitVectors(v(0, 0, -1), fwd.clone().setY(0).normalize());
  // La plataforma del mig: un disc gruixut de planxa, amb la vora de llums de menta (la de les estacions de la Confraria).
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(34, 38, 8, 28), paint('#4a4552', 0.85, 0.4));
  g.add(deck);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(31, 0.9, 6, 48), new THREE.MeshBasicMaterial({ color: '#7ef0d0' }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 4.2;
  g.add(rim);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const s = glowSprite('#7ef0d0', 6, 0.9);
    s.position.set(Math.cos(a) * 33, 5, Math.sin(a) * 33);
    g.add(s);
  }
  colBox(g, 'deck', v(0, 0, 0), v(36, 4, 36));
  // Les dels costats, més petites, unides a la del mig amb una passarel·la.
  SIDE_PADS.forEach(([x, y, z], i) => {
    const at = v(x, y, z), far = Math.hypot(x, z);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(20, 23, 6, 22), paint('#4a4552', 0.85, 0.4));
    disc.position.copy(at);
    g.add(disc);
    const edge = new THREE.Mesh(new THREE.TorusGeometry(18, 0.7, 6, 36), new THREE.MeshBasicMaterial({ color: '#7ef0d0' }));
    edge.rotation.x = Math.PI / 2;
    edge.position.copy(at).add(v(0, 3.2, 0));
    g.add(edge);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, s = glowSprite('#7ef0d0', 5, 0.9);
      s.position.copy(at).add(v(Math.cos(a) * 19.5, 4, Math.sin(a) * 19.5));
      g.add(s);
    }
    const walk = new THREE.Mesh(new THREE.BoxGeometry(7, 2.5, far - 52), paint('#3a3542', 0.9, 0.5));
    walk.position.set(x * 0.57, y * 0.57, z * 0.57);
    walk.rotation.y = Math.atan2(x, z);
    g.add(walk);
    colBox(g, `side${i}`, at, v(20, 3, 20));
  });
  // Sota la plataforma, un dipòsit vell (el «magatzem») i un pal amb el rètol de llums.
  const tank = new THREE.Mesh(new THREE.SphereGeometry(30, 14, 10), paint('#5a4a40', 0.9, 0.35));
  tank.position.set(0, -40, 0);
  tank.scale.set(1, 0.8, 1);
  g.add(tank);
  colSphere(g, 'tank', v(0, -40, 0), 30);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 90, 6), paint('#3a3542'));
  mast.position.set(-26, 49, -26);
  g.add(mast);
  const beacon = glowSprite('#ffd166', 40, 1);
  beacon.position.set(-26, 96, -26);
  g.add(beacon);
  // Els bucs, lligats a la plataforma i entre ells.
  const anchors: THREE.Vector3[] = [];
  HULLS.forEach((h, i) => {
    const o = instance(h.model, { '*': h.tint });
    const at = v(...h.at);
    if (o) {
      o.scale.setScalar(h.scale);
      o.position.copy(at);
      o.rotation.set(h.roll * 0.4, h.yaw, h.roll);
      g.add(o);
    } else {
      const box = new THREE.Mesh(new THREE.BoxGeometry(30, 24, 120), paint(h.tint));
      box.position.copy(at);
      box.rotation.y = h.yaw;
      g.add(box);
    }
    const r = h.model === 'tortoise' ? 14 * h.scale : 9 * h.scale;
    colSphere(g, `hull${i}`, at, r * 0.75);
    anchors.push(at);
    // (un cable a la plataforma, des de la vora del buc que mira cap al mig)
    const toward = at.clone().multiplyScalar(-1).normalize();
    cable(g, at.clone().addScaledVector(toward, r * 0.6), toward.clone().multiplyScalar(-34).setY(0), 1.2);
    // una llum de treball a cada buc
    const l = glowSprite(FAIR_LIGHTS[i % FAIR_LIGHTS.length]!, 22, 0.8);
    l.position.copy(at).add(v(0, r * 0.5, 0));
    g.add(l);
  });
  // Les garlandes: de buc a buc, fent la volta, i de la plataforma al pal.
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i]!, b = anchors[(i + 1) % anchors.length]!;
    garland(g, a.clone().add(v(0, 25, 0)), b.clone().add(v(0, 25, 0)), FAIR_LIGHTS, 14);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    garland(g, v(-26, 88, -26), v(Math.cos(a) * 34, 5, Math.sin(a) * 34), FAIR_LIGHTS, 8);
  }
  // Llum perquè la plataforma es vegi (les de sprites no il·luminen).
  const lamp = new Lamp('#ffe2b8', 2600, 420, 1.4);
  lamp.position.set(0, 80, 0);
  g.add(lamp);
  const warm = new Lamp('#ff9a5a', 1800, 520, 1.5);
  warm.position.set(0, -10, 120);
  g.add(warm);
  g.updateMatrixWorld(true);
  const w = (x: number, y: number, z: number) => v(x, y, z).applyMatrix4(g.matrixWorld);
  const up = v(0, 1, 0).applyQuaternion(g.quaternion);
  const f = v(0, 0, -1).applyQuaternion(g.quaternion);
  return {
    group: g,
    places: {
      [id]: { pos: pos.clone(), radius: 450 },
      [`${id}-pad1`]: { pos: w(0, 4.5, 0), radius: 8 },
      ...Object.fromEntries(SIDE_PADS.map(([x, y, z], i) => [`${id}-pad${i + 2}`, { pos: w(x, y + 3.5, z), radius: 8 }])),
      [`${id}-outside`]: { pos: pos.clone().addScaledVector(f, 260).add(v(0, 30, 0)), radius: 80 },
      [`${id}-near`]: { pos: pos.clone().addScaledVector(f, 520).add(v(0, 30, 0)), radius: 200 },
    },
    pads: { [`${id}-pad1`]: { pos: w(0, 4.5, 0), up }, ...Object.fromEntries(SIDE_PADS.map(([x, y, z], i) => [`${id}-pad${i + 2}`, { pos: w(x, y + 3.5, z), up: up.clone() }])) },
  };
}

/** L'amarratge d'una estació, per a les naus grosses: un anell de llums de menta (sense col·lisió) amb quatre balises. */
export function buildBerth(): THREE.Group {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(58, 1, 6, 64), new THREE.MeshBasicMaterial({ color: '#7ef0d0' }));
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, big = i % 4 === 0;
    const s = glowSprite('#7ef0d0', big ? 22 : 8, 0.9);
    s.position.set(Math.cos(a) * 58, big ? 8 : 0, Math.sin(a) * 58);
    g.add(s);
    if (big) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.4, 16, 6), paint('#4a4552', 0.85, 0.4));
      post.position.set(Math.cos(a) * 58, 0, Math.sin(a) * 58);
      g.add(post);
    }
  }
  return g;
}

/**
 * El dipòsit de l'òrbita d'Aqua (tasca 1190): una esfera d'aigua del port, lligada a una plataforma amb mànegues, perquè
 * les naus grosses (que no poden baixar a la superfície) hi carreguin. Crea `<id>` (a tocar, on es carrega).
 */
export function buildTank(id: string, pos: THREE.Vector3, fwd: THREE.Vector3): Built {
  const g = new THREE.Group();
  g.position.copy(pos);
  g.quaternion.setFromUnitVectors(v(0, 0, -1), fwd.clone().setY(0).normalize());
  const white = paint('#e8e4dc', 0.7, 0.15), steel = paint('#4a4652', 0.6, 0.6), rust = paint('#8a5a44', 0.9, 0.3);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(46, 24, 16), white);
  g.add(ball);
  colSphere(g, 'tank', v(0, 0, 0), 47);
  for (const y of [-22, 0, 22]) {
    const r = Math.sqrt(46 * 46 - y * y);
    const band = new THREE.Mesh(new THREE.TorusGeometry(r + 0.6, 1.4, 6, 40), y ? steel : rust);
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    g.add(band);
  }
  // La plataforma de les mànegues, al davant, amb quatre braços.
  const deck = new THREE.Mesh(new THREE.BoxGeometry(64, 5, 30), steel);
  deck.position.set(0, -30, -52);
  g.add(deck);
  colBox(g, 'deck', v(0, -30, -52), v(32, 3, 15));
  cable(g, v(0, -24, -38), v(0, -10, -42), 3, rust);
  for (const x of [-26, -9, 9, 26]) {
    cable(g, v(x, -28, -60), v(x * 1.3, -20, -96), 1.1, rust);
    const tip = glowSprite('#9fd8ff', 14, 0.95);
    tip.position.set(x * 1.3, -20, -97);
    g.add(tip);
  }
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2, 60, 6), steel);
  mast.position.y = 74;
  g.add(mast);
  const top = glowSprite('#9fd8ff', 60, 1);
  top.position.y = 106;
  g.add(top);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, s = glowSprite('#9fd8ff', 8, 0.9);
    s.position.set(Math.cos(a) * 48, 0, Math.sin(a) * 48);
    g.add(s);
  }
  g.updateMatrixWorld(true);
  return { group: g, places: { [id]: { pos: g.localToWorld(v(0, -10, -170)), radius: 190 } }, pads: {} };
}

/** Les cortines dels escàners dels peatges (per fer-les pujar i baixar). */
const curtains: { mesh: THREE.Mesh; phase: number; lights: THREE.Sprite[]; id: string; off: boolean; turn: (off: boolean) => void }[] = [];

/**
 * Un peatge de la Kessel: `pos`, el centre de l'anell; `fwd`, la direcció del corredor (per on es passa). Crea `<id>`
 * (dins de l'anell, on t'aturen), `<id>-before` i `<id>-after` (a 400 m a cada banda) i `<id>-guards`.
 */
export function buildToll(id: string, pos: THREE.Vector3, fwd: THREE.Vector3): Built {
  const g = new THREE.Group();
  g.position.copy(pos);
  g.quaternion.setFromUnitVectors(v(0, 0, -1), fwd.clone().normalize());
  const kessel = paint('#6e1f2a', 0.55, 0.6), dark = paint('#2a1a20', 0.7, 0.5);
  const R = 70;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 5, 8, 48), kessel);
  g.add(ring);
  const innerMat = new THREE.MeshBasicMaterial({ color: '#ff4a4a' });
  innerMat.userData.live = true;
  const inner = new THREE.Mesh(new THREE.TorusGeometry(R - 6, 1.2, 6, 48), innerMat);
  const beacons: THREE.Sprite[] = [];
  g.add(inner);
  // Les dues torres, a banda i banda, amb el logo (un rombe) i un llum vermell a dalt.
  for (const s of [-1, 1]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(18, 190, 18), dark);
    tower.position.set(s * (R + 16), 0, 0);
    g.add(tower);
    const cap = new THREE.Mesh(new THREE.OctahedronGeometry(11), kessel);
    cap.position.set(s * (R + 16), 104, 0);
    g.add(cap);
    const red = glowSprite('#ff3b3b', 34, 1);
    red.position.set(s * (R + 16), 118, 0);
    g.add(red);
    beacons.push(red);
    colBox(g, `tower${s}`, v(s * (R + 16), 0, 0), v(10, 96, 10));
    cable(g, v(s * (R + 16), 90, 0), v(s * R * 0.7, R * 0.7, 0), 1.4, dark);
    cable(g, v(s * (R + 16), -90, 0), v(s * R * 0.7, -R * 0.7, 0), 1.4, dark);
  }
  // L'anell (perquè no s'hi passi pel mig del tor): esferes al voltant.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    colSphere(g, `ring${i}`, v(Math.cos(a) * R, Math.sin(a) * R, 0), 8);
  }
  // La cortina de l'escàner: un pla vermell, transparent, que escombra l'anell amunt i avall.
  const mat = new THREE.MeshBasicMaterial({ color: '#ff4a4a', transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(R * 2 - 12, 6), mat);
  curtain.rotation.x = Math.PI / 2;
  g.add(curtain);
  const lights: THREE.Sprite[] = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const s = glowSprite('#ff5a4a', 8, 0.9);
    s.position.set(Math.cos(a) * (R + 5.5), Math.sin(a) * (R + 5.5), 0);
    g.add(s);
    lights.push(s);
  }
  const lamp = new Lamp('#ff6a5a', 1400, 300, 1.5);
  curtains.push({
    mesh: curtain,
    phase: curtains.length * 1.7,
    lights,
    id,
    off: false,
    turn: (off) => {
      innerMat.color.set(off ? '#2c2226' : '#ff4a4a');
      for (const s of [...lights, ...beacons]) s.visible = !off;
      curtain.visible = !off;
      lamp.intensity = off ? 0 : 1400;
    },
  });
  g.add(lamp);
  g.updateMatrixWorld(true);
  const f = fwd.clone().normalize();
  const side = v(0, 1, 0).cross(f).normalize();
  return {
    group: g,
    places: {
      [id]: { pos: pos.clone(), radius: 55 },
      [`${id}-before`]: { pos: pos.clone().addScaledVector(f, -400), radius: 90 },
      [`${id}-after`]: { pos: pos.clone().addScaledVector(f, 400), radius: 90 },
      [`${id}-guards`]: { pos: pos.clone().addScaledVector(side, 260).add(v(0, 40, 0)), radius: 120 },
    },
    pads: {},
  };
}

/** Els peatges apagats (els corredors que ja són francs: `CorridorDef.free`): sense llums ni cortina (tasca 1201). */
export function setTollsOff(ids: string[]) {
  for (const c of curtains) {
    const off = ids.includes(c.id);
    if (off !== c.off) c.turn((c.off = off));
  }
}

/** Cada pas: les cortines dels escàners pugen i baixen, i els llums de l'anell corren. */
export function tollStep(time: number) {
  for (const c of curtains) {
    if (c.off) continue;
    const k = Math.sin(time * 0.9 + c.phase);
    c.mesh.position.y = k * 58;
    c.mesh.scale.x = Math.sqrt(Math.max(0.05, 1 - k * k));
    const on = Math.floor(time * 6 + c.phase) % c.lights.length;
    c.lights.forEach((s, i) => (s.material.opacity = (i - on + c.lights.length) % c.lights.length < 3 ? 1 : 0.25));
  }
}

/**
 * La Comptadoria (temporada 2): l'estació de la Kessel prop d'Hèlix, on van a parar els peatges. Un hangar enorme, una
 * caixa granat oberta per davant (la boca mira cap a `fwd`), on dorm el Tresorer; al damunt, la torre dels comptes amb
 * el logo. Crea `<id>` (el lloc), `<id>-far` (d'on s'hi arriba), `<id>-mouth` (la boca), `<id>-inside`, `<id>-tresorer`
 * (on és el Tresorer, de cara a la boca), `<id>-pad` (la plataforma del costat, també a `pads`) i `<id>-guards`.
 */
export function buildCounting(id: string, pos: THREE.Vector3, fwd: THREE.Vector3): Built {
  const g = new THREE.Group();
  g.position.copy(pos);
  g.quaternion.setFromUnitVectors(v(0, 0, -1), fwd.clone().normalize());
  const kessel = paint('#6e1f2a', 0.55, 0.6), dark = paint('#2a1a20', 0.7, 0.5), steel = paint('#4a4652', 0.6, 0.6);
  const W = 190, H = 120, L = 320, T = 8;
  // Les parets: el terra, el sostre, els costats i el fons (la boca, a -Z, oberta).
  const walls: [string, THREE.Vector3, THREE.Vector3, THREE.Material][] = [
    ['floor', v(0, -H / 2, 0), v(W, T, L), dark],
    ['roof', v(0, H / 2, 0), v(W, T, L), kessel],
    ['left', v(-W / 2, 0, 0), v(T, H, L), kessel],
    ['right', v(W / 2, 0, 0), v(T, H, L), kessel],
    ['back', v(0, 0, L / 2), v(W, H, T), kessel],
  ];
  for (const [n, at, size, m] of walls) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), m);
    b.position.copy(at);
    g.add(b);
    colBox(g, n, at, size.clone().multiplyScalar(0.5));
  }
  // Costelles per fora (que es vegi que és gran) i el marc de la boca, amb llums vermells.
  for (let k = 0; k < 7; k++) {
    const z = -L / 2 + 20 + k * ((L - 40) / 6);
    // (cada costella, quatre barres per fora de les parets: per dins, l'hangar és buit)
    for (const [x, y, sx, sy] of [[0, H / 2 + 7, W + 26, 6], [0, -H / 2 - 7, W + 26, 6], [-W / 2 - 7, 0, 6, H + 26], [W / 2 + 7, 0, 6, H + 26]] as const) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, 7), steel);
      rib.position.set(x, y, z);
      g.add(rib);
    }
  }
  for (let i = 0; i < 14; i++) {
    const k = i / 13;
    for (const [x, y] of [[-W / 2 + k * W, H / 2 - 3], [-W / 2 + k * W, -H / 2 + 3]] as const) {
      const s = glowSprite('#ff4a4a', 10, 0.95);
      s.position.set(x, y, -L / 2 - 2);
      g.add(s);
    }
  }
  // La torre dels comptes, al damunt: un bloc alt amb finestres, el logo (un rombe) i el llum vermell a dalt.
  const tower = new THREE.Mesh(new THREE.BoxGeometry(46, 120, 46), dark);
  tower.position.set(0, H / 2 + 60, 60);
  g.add(tower);
  colBox(g, 'tower', v(0, H / 2 + 60, 60), v(23, 60, 23));
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 3; c++) {
      const w = glowSprite('#ffb070', 5, 0.8);
      w.position.set(-14 + c * 14, H / 2 + 20 + r * 12, 60 - 23.5);
      g.add(w);
    }
  const logo = new THREE.Mesh(new THREE.OctahedronGeometry(16), kessel);
  logo.position.set(0, H / 2 + 136, 60);
  g.add(logo);
  const red = glowSprite('#ff3b3b', 40, 1);
  red.position.set(0, H / 2 + 160, 60);
  g.add(red);
  // Dins: llums al sostre, i la plataforma del costat del Tresorer.
  for (let k = 0; k < 4; k++) {
    const lamp = new Lamp('#ffd0b0', 2600, 260, 1.4);
    lamp.position.set(0, H / 2 - 16, -L / 2 + 50 + k * 75);
    g.add(lamp);
  }
  const padAt = v(60, -H / 2 + T / 2 + 1.2, 10);
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(14, 15, 2.4, 32), steel);
  pad.position.copy(padAt).add(v(0, -1.2, 0));
  g.add(pad);
  const ringM = new THREE.Mesh(new THREE.TorusGeometry(12, 0.5, 6, 32), new THREE.MeshBasicMaterial({ color: '#ff8a6a' }));
  ringM.rotation.x = Math.PI / 2;
  ringM.position.copy(padAt).add(v(0, 0.2, 0));
  g.add(ringM);
  countingLife(g, W, H, L, padAt, steel);
  g.updateMatrixWorld(true);
  const w = (x: number, y: number, z: number) => g.localToWorld(v(x, y, z));
  const up = v(0, 1, 0).applyQuaternion(g.quaternion);
  const side = v(1, 0, 0).applyQuaternion(g.quaternion);
  const f = fwd.clone().normalize();
  const mouth = w(0, 0, -L / 2);
  return {
    group: g,
    places: {
      [id]: { pos: pos.clone(), radius: 220 },
      [`${id}-far`]: { pos: mouth.clone().addScaledVector(f, 1600), radius: 160 },
      [`${id}-mouth`]: { pos: mouth.clone(), radius: 70 },
      [`${id}-out`]: { pos: mouth.clone().addScaledVector(f, 500), radius: 120 },
      [`${id}-inside`]: { pos: w(0, 0, 40), radius: 90 },
      [`${id}-tresorer`]: { pos: w(-40, -H / 2 + 26, 30), radius: 50 },
      [`${id}-pad`]: { pos: w(padAt.x, padAt.y, padAt.z), radius: 16 },
      [`${id}-guards`]: { pos: mouth.clone().addScaledVector(f, 260).addScaledVector(side, 220).addScaledVector(up, 40), radius: 120 },
    },
    pads: { [`${id}-pad`]: { pos: w(padAt.x, padAt.y, padAt.z), up } },
  };
}

/**
 * El que hi ha dins de l'hangar de la Comptadoria: piles de caixes a les parets, guardes aparcades en prestatges, una
 * grua al sostre, franges de llum i gent que va i ve al voltant de la plataforma.
 */
function countingLife(g: THREE.Group, W: number, H: number, L: number, padAt: THREE.Vector3, steel: THREE.Material) {
  const floor = -H / 2 + 4;
  const r = rng(77);
  // Les caixes, en piles: arran de les parets (el passadís del mig queda lliure per volar-hi).
  const crates = ['#5c3f24', '#4a444e', '#4f2228', '#36424a'].map((c) => paint(c, 0.85, 0.25));
  const lots: THREE.Matrix4[][] = crates.map(() => []);
  const tmp = new THREE.Object3D();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const stack = (n: string, x: number, z: number, cols: number, rows: number, high: number) => {
    const S = 8;
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++)
        for (let k = 0; k < high - Math.floor(r() * 2.4); k++) {
          tmp.scale.setScalar(S * 0.94);
          tmp.position.set(x + (i - (cols - 1) / 2) * S, floor + S * (k + 0.5), z + (j - (rows - 1) / 2) * S);
          tmp.rotation.y = (r() - 0.5) * 0.08;
          tmp.updateMatrix();
          lots[Math.floor(r() * lots.length)]!.push(tmp.matrix.clone());
        }
    colBox(g, n, v(x, floor + (high * S) / 2, z), v((cols * S) / 2, (high * S) / 2, (rows * S) / 2));
  };
  stack('crates1', 78, -115, 3, 6, 4);
  stack('crates2', 78, -50, 3, 4, 3);
  stack('crates3', 76, 100, 3, 8, 5);
  stack('crates4', -80, -120, 2, 7, 3);
  stack('crates5', 20, 142, 6, 3, 4);
  lots.forEach((ms, i) => {
    const m = new THREE.InstancedMesh(box, crates[i]!, ms.length);
    ms.forEach((x, k) => m.setMatrixAt(k, x));
    g.add(m);
  });
  // Les guardes que no són de servei, en prestatges a la paret (aparcades: no es desperten).
  const racks: [ModelName, number, number, number][] = [['guardChaser', 1, 20, -105], ['guard', 1, 20, -60], ['guardChaser', 1, 20, 75], ['guard', 1, 20, 120], ['guard', -1, 24, -110], ['guardChaser', -1, 24, -65]];
  for (const [model, s, y, z] of racks) {
    const shelf = new THREE.Mesh(box, steel);
    shelf.scale.set(26, 1.6, 26);
    shelf.position.set(s * (W / 2 - 17), y - 7, z);
    g.add(shelf);
    colBox(g, `rack${s}${z}`, shelf.position.clone().setY(y), v(13, 8, 13));
    const ship = instance(model);
    if (ship) {
      const size = new THREE.Box3().setFromObject(ship).getSize(v(0, 0, 0));
      ship.scale.multiplyScalar(20 / Math.max(size.x, size.y, size.z, 0.1));
      ship.rotation.y = s * (Math.PI / 2);
      ship.position.set(shelf.position.x, y, z);
      g.add(ship);
    }
    const lamp = glowSprite('#ff8a6a', 5, 0.9);
    lamp.position.set(s * (W / 2 - 5), y + 9, z);
    g.add(lamp);
  }
  // Les franges de llum de les parets i del terra (fins a la plataforma), i la grua del sostre amb una caixa penjada.
  const warm = new THREE.MeshBasicMaterial({ color: '#ffd9b0' }), red = new THREE.MeshBasicMaterial({ color: '#ff6a55' });
  const bar = (m: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    const b = new THREE.Mesh(box, m);
    b.scale.set(sx, sy, sz);
    b.position.set(x, y, z);
    g.add(b);
  };
  for (const s of [-1, 1]) for (let k = 0; k < 6; k++) bar(warm, s * (W / 2 - 4.4), 40, -L / 2 + 35 + k * 50, 0.6, 1.6, 30);
  for (const s of [-1, 1]) for (let k = 0; k < 7; k++) bar(steel, s * (W / 2 - 5), 0, -L / 2 + 10 + k * 50, 2.4, H - 8, 4);
  for (let z = -L / 2 + 12; z < padAt.z - 22; z += 16) for (const x of [-9, 9]) bar(red, padAt.x - 14 + x, floor + 0.2, z, 0.8, 0.3, 8);
  for (const x of [-30, 30]) bar(steel, x, H / 2 - 7, 0, 3, 3, L - 20);
  bar(steel, 0, H / 2 - 10, -70, 76, 4, 8);
  bar(steel, 24, H / 2 - 22, -70, 0.6, 22, 0.6);
  bar(crates[2]!, 24, H / 2 - 37, -70, 9, 8, 9);
  // La gent: vestits foscos amb un llum al casc. Uns miren, els altres van i vénen.
  const suit = [paint('#c9b8a0', 0.9, 0.05), paint('#8a3a40', 0.9, 0.05), paint('#5b6a78', 0.9, 0.05)];
  const body = new THREE.CapsuleGeometry(0.55, 1.5, 3, 8), head = new THREE.SphereGeometry(0.42, 10, 8);
  const person = (x: number, z: number, i: number, walk = 0) => {
    const p = new THREE.Group();
    const b = new THREE.Mesh(body, suit[i % 3]!), h = new THREE.Mesh(head, suit[(i + 1) % 3]!);
    b.position.y = 1.3;
    h.position.y = 2.75;
    const l = glowSprite('#fff0c8', 1.6, 0.9);
    l.position.set(0, 2.9, -0.4);
    p.add(b, h, l);
    p.position.set(x, floor, z);
    p.userData.person = true;
    p.userData.live = walk > 0;
    if (walk) b.onBeforeRender = () => {
      const t = performance.now() / 1000;
      const k = (t * 1.6 + i * 9) % (walk * 2);
      p.position.z = z + (k < walk ? k : walk * 2 - k);
      p.position.y = floor + Math.abs(Math.sin(t * 5 + i)) * 0.12;
    };
    g.add(p);
  };
  [[18, 0], [20.5, 3], [-18, 14], [4, 21], [6.5, 21.5]].forEach(([x, z], i) => person(padAt.x + x!, padAt.z + z!, i));
  person(62, -90, 1, 45);
  person(58, 35, 2, 50);
  person(-66, -140, 0, 40);
  person(40, -30, 4, 30);
}

/** Els bucs del Cementiri: quins models hi pot haver (de la Confraria i de la Kessel). */
const DEAD: ModelName[] = ['tortoise', 'mule', 'gull', 'guard', 'guardLeader', 'guardRam', 'cormorant', 'stork', 'siphon', 'beetle'];

/** Un número a l'atzar, sempre igual per a la mateixa llavor. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * El Cementiri: `count` bucs escampats a menys de `spread` metres de `pos`, sense tocar els llocs d'`avoid` (on ha de
 * quedar lloc per passar). Crea `<id>` (el centre).
 */
export function buildGraveyard(id: string, pos: THREE.Vector3, count: number, spread: number, avoid: { pos: THREE.Vector3; r: number }[], seed = 909): Built {
  const g = new THREE.Group();
  g.position.copy(pos);
  const r = rng(seed);
  const tints = ['#5a4a42', '#4a4650', '#6a4030', '#3e3a44', '#55504a'];
  let made = 0;
  for (let tries = 0; made < count && tries < count * 20; tries++) {
    const at = v((r() * 2 - 1) * spread, (r() * 2 - 1) * spread * 0.35, (r() * 2 - 1) * spread);
    const world = at.clone().add(pos);
    if (avoid.some((a) => a.pos.distanceTo(world) < a.r)) continue;
    const model = DEAD[Math.floor(r() * DEAD.length)]!;
    const big = model === 'tortoise' || model === 'mule' || model === 'stork';
    const scale = (big ? 2.5 : 4) + r() * 3;
    const o = instance(model, { '*': tints[Math.floor(r() * tints.length)]! });
    if (!o) continue;
    o.scale.setScalar(scale);
    o.position.copy(at);
    o.rotation.set(r() * 6.28, r() * 6.28, r() * 6.28);
    g.add(o);
    colSphere(g, `dead${made}`, at, (big ? 12 : 6) * scale * 0.6);
    // (alguns encara fan llum: una llumeta vermella que parpelleja, d'una bateria que no s'acaba)
    if (r() < 0.3) {
      const s = glowSprite('#ff5a4a', 6, 0.7);
      s.position.copy(at).add(v(0, 4 * scale, 0));
      g.add(s);
      blinkers.push({ s, phase: r() * 6.28 });
    }
    made++;
  }
  g.updateMatrixWorld(true);
  return { group: g, places: { [id]: { pos: pos.clone(), radius: spread } }, pads: {} };
}

/** Oblida els peatges i els bucs fets fins ara (el món es torna a fer: vegeu `World.complete`). */
export function forgetPlaces() {
  curtains.length = 0;
  blinkers.length = 0;
}

/** Les llumetes dels bucs morts (parpellegen). */
const blinkers: { s: THREE.Sprite; phase: number }[] = [];
export function graveyardStep(time: number) {
  for (const b of blinkers) b.s.material.opacity = Math.sin(time * 2.3 + b.phase) > 0.6 ? 0.9 : 0.1;
}
