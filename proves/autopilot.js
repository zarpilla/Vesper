// El bot de les proves: el pilot del joc (vol/src/pilot.ts) vola la nau de la jugadora, i això en porta el compte (fases,
// buc, morts) i l'ajuda de quan s'encalla contra un sòlid (la posa a la vora d'on va, i ho apunta a `ajudes`).
window.AP = (() => {
  const g = __vesper;
  const st = { log: [], fase: null, t0: 0, minHull: 999, ajudes: [], encallat: 0, radio: [], linia: null, tria: 0 };
  const pilot = (g.autopilot = g.makePilot());
  // (el joc no es dibuixa ni corre sol entre crida i crida: només avança amb `corre`, i va molt més de pressa)
  g.frame = () => {};

  // Encallada més de 4 s lluny d'on va (i no perquè hi sigui quieta expressament)
  function ajuda(p) {
    const aim = pilot.aim;
    // (davant d'un blanc o d'una xucladora s'hi atura expressament, a uns 70 m)
    const aprop = ['attack', 'siphon'].includes(pilot.goal.k) ? 110 : 45;
    if (!p.alive || g.state !== 'game' || g.landed || !aim || p.speed >= 4 || aim.distanceTo(p.pos) <= aprop) {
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
    return JSON.stringify({ missio: g.missionDef && g.missionDef.id, fase: st.fase, t: +(g.now - st.t0).toFixed(1), done: !!(g.mission && g.mission.done), completed: g.completedAt !== null, state: g.state, hull: Math.round(p.hull), minHull: +st.minHull.toFixed(2), morts: g.deaths, log: st.log, ajudes: st.ajudes, radio: st.radio, tria: st.tria, objectiu: pilot.goal.k, obj: document.getElementById('objtext').textContent.slice(0, 90), prompt: pr.classList.contains('hidden') ? null : pr.textContent.slice(0, 80) });
  }

  function reset() {
    Object.assign(st, { log: [], fase: null, t0: g.now, minHull: 999, ajudes: [], encallat: 0, radio: [], linia: null });
  }

  return { corre, estat, reset, st };
})();
'ok'
