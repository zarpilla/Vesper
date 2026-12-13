// El bot de les proves: el pilot del joc (vol/src/pilot.ts) vola la nau de la jugadora, i això en porta el compte (fases,
// buc, morts, onades que no han sortit, línies de ràdio perdudes) i l'ajuda de quan s'encalla contra un sòlid (la posa a la vora d'on va, i ho apunta a `ajudes`).
window.AP = (() => {
  const g = __vesper;
  const st = { log: [], fase: null, t0: 0, minHull: 999, ajudes: [], encallat: 0, radio: [], linia: null, tria: 0, onades: new Map(), perdudes: [] };
  const pilot = (g.autopilot = g.makePilot());
  // (el joc no es dibuixa ni corre sol entre crida i crida: només avança amb `corre`, i va molt més de pressa)
  g.frame = () => {};

  // Les onades (tasca 1210): de cada fase per on passa la missió, quines han sortit (en algun dels intents) i, de les que
  // no, per què: `abans` (la fase s'ha acabat abans del seu `at`) o `condicio` (el seu `when` no s'ha complert mai).
  function apuntaOnades(m) {
    const f = m.current;
    if (!f || !f.waves || !m.phaseTime) return;
    f.waves.forEach((o, i) => {
      const k = `${f.id}/${i}`, abans = st.onades.get(k);
      if (abans && abans.surt) return;
      st.onades.set(k, { surt: m.wavesSpawned.has(i), motiu: m.phaseTime < o.at ? 'abans' : 'condicio', at: o.at, durada: +m.phaseTime.toFixed(1) });
    });
  }
  // (s'embolcalla la missió la primera vegada que es veu: el que ha sortit s'esborra en canviar de fase o en un rescat)
  function vigila(m) {
    if (!m || m.vigilada) return;
    m.vigilada = true;
    for (const k of ['enter', 'rescued']) {
      const fn = m[k];
      m[k] = function (...a) {
        apuntaOnades(m);
        return fn.apply(m, a);
      };
    }
    const update = m.update;
    m.update = function (dt) {
      const r = update.call(m, dt);
      if (m.done) apuntaOnades(m);
      return r;
    };
  }

  // La ràdio: les línies que surten de la cua sense dir-se. `vella` (esperava d'una fase d'abans: `dropStale`), `esborrada`
  // (`clear`) o `sense-valor` (el text demana un valor que no hi és). De cada una, la fase on s'hi havia posat.
  const r = g.radio;
  const fora = (abans, motiu) => {
    for (const q of abans) if (!r.queue.includes(q)) st.perdudes.push([q.id, q.fase ?? null, motiu, +(g.now - q.at).toFixed(1)]);
  };
  const embolcalla = (nom, fes) => {
    const fn = r[nom].bind(r);
    r[nom] = (...a) => fes(() => fn(...a));
  };
  embolcalla('say', (fn) => {
    fn();
    const fase = (g.mission && g.mission.current && g.mission.current.id) ?? null;
    for (const q of r.queue) if (!('fase' in q)) q.fase = fase;
  });
  embolcalla('dropStale', (fn) => {
    const abans = r.queue.slice();
    fn();
    fora(abans, 'vella');
  });
  embolcalla('clear', (fn) => {
    const abans = r.queue.slice();
    fn();
    fora(abans, 'esborrada');
  });
  embolcalla('update', (fn) => {
    const abans = r.queue.slice();
    fn();
    // (la que ara sona també ha sortit de la cua: és l'última de les que falten)
    const treta = abans.filter((q) => !r.queue.includes(q));
    if (treta.length && treta.at(-1).id === r.current) treta.pop();
    fora(treta, 'sense-valor');
  });

  // Encallada més de 4 s lluny d'on va (i no perquè hi sigui quieta expressament)
  function ajuda(p) {
    const aim = pilot.aim;
    // (davant d'un blanc o d'una xucladora s'hi atura expressament, a uns 70 m)
    const aprop = ['attack', 'siphon'].includes(pilot.goal.k) ? 110 : 45;
    // (a la superfície, a sobre de la plataforma, baixant a poc a poc: no és encallada, encara que sigui al fons d'un forat)
    const sobre = !!aim && g.atm.inside && Math.hypot(aim.x - p.pos.x, aim.z - p.pos.z) <= aprop;
    if (!p.alive || g.state !== 'game' || g.landed || !aim || p.speed >= 4 || sobre || aim.distanceTo(p.pos) <= aprop) {
      st.encallat = 0;
      return;
    }
    st.encallat += 1 / 30;
    if (st.encallat <= 4) return;
    st.encallat = 0;
    st.ajudes.push([st.fase, +(g.now - st.t0).toFixed(1)]);
    const ru = g.route && g.world.routes[g.route];
    if (ru && ru.next && ru.next.equals(aim)) {
      const k = ru.points.findIndex((q) => q.equals(aim));
      const prev = k > 0 ? ru.points[k - 1] : p.pos;
      p.obj.position.copy(aim.clone().addScaledVector(aim.clone().sub(prev).normalize(), -14));
    } else {
      const so = g.world.solids.slice().sort((a, b) => a.centre.distanceTo(aim) - b.centre.distanceTo(aim))[0];
      const fora = (so ? aim.clone().sub(so.centre) : p.pos.clone().sub(aim)).normalize();
      p.obj.position.copy(aim.clone().addScaledVector(fora, 90));
    }
    p.obj.lookAt(aim.clone().multiplyScalar(2).sub(p.obj.position));
  }

  function corre(segons) {
    for (let i = 0; i < Math.round(segons * 30); i++) {
      if (g.state === 'end' || (g.mission && g.mission.done && g.completedAt !== null && g.now - g.completedAt > 2)) break;
      // (a les decisions, l'opció que toca provar: `AP.st.tria`, la mateixa a totes)
      if (g.state === 'choice') g.closeChoice(Math.min(st.tria, document.getElementById('choiceops').children.length - 1));
      vigila(g.mission);
      g.step(1 / 30, false);
      // (en dibuixar, la càmera s'actualitza; aquí no es dibuixa, i el raig la fa servir per trobar els blancs)
      g.camera.updateMatrixWorld();
      const p = g.player;
      ajuda(p);
      if (p.alive) st.minHull = Math.min(st.minHull, p.hull / p.spec.hull);
      const fase = g.mission && g.mission.current && g.mission.current.id;
      if (fase !== st.fase) {
        st.log.push([fase, +(g.now - st.t0).toFixed(1), Math.round(p.hull)]);
        st.fase = fase;
      }
      // La ràdio: cada línia, quan comença i a quina fase (si no és la seva, és que anava amb retard).
      if (g.radio.current !== st.linia) {
        st.linia = g.radio.current;
        if (st.linia) st.radio.push([st.linia, +(g.now - st.t0).toFixed(1), st.fase]);
      }
    }
    return estat();
  }

  function estat() {
    const p = g.player, pr = document.getElementById('prompt');
    return JSON.stringify({ missio: g.missionDef && g.missionDef.id, fase: st.fase, t: +(g.now - st.t0).toFixed(1), done: !!(g.mission && g.mission.done), completed: g.completedAt !== null, state: g.state, hull: Math.round(p.hull), minHull: +st.minHull.toFixed(2), morts: g.deaths, log: st.log, ajudes: st.ajudes, radio: st.radio, onades: [...st.onades].filter(([, o]) => !o.surt).map(([k, o]) => [k, o.motiu, o.at, o.durada]), perdudes: st.perdudes, tria: st.tria, objectiu: pilot.goal.k, obj: document.getElementById('objtext').textContent.slice(0, 90), prompt: pr.classList.contains('hidden') ? null : pr.textContent.slice(0, 80) });
  }

  function reset() {
    Object.assign(st, { log: [], fase: null, t0: g.now, minHull: 999, ajudes: [], encallat: 0, radio: [], linia: null, onades: new Map(), perdudes: [] });
  }

  return { corre, estat, reset, st };
})();
'ok'
