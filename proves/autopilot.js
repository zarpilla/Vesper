window.AP = (() => {
  const g = __vesper;
  const V = g.player.pos.constructor;
  const clamp = (v, a = -1, b = 1) => Math.max(a, Math.min(b, v));
  const st = { log: [], fase: null, t0: 0, minHull: 999, morts: 0, ajudes: [], creuer: false, eTog: false, encallat: 0, lastPos: null, amagatall: null };
  const frame = () => ({ pitch: 0, yaw: 0, roll: 0, throttle: 0.6, boost: false, fire: false, interact: false, act: false, pause: false, cruise: false, map: false });

  function enemics() {
    return g.ships.filter((s) => s.alive && s.equip === 'draga' && !s.passive);
  }

  function amagatall(p) {
    const en = enemics();
    if (!en.length) return null;
    const c = new V();
    for (const s of en) c.add(s.pos);
    c.multiplyScalar(1 / en.length);
    let best = null, bd = 1e9;
    for (const r of g.world.rocks) {
      if (r.r < 14) continue;
      const d = r.pos.distanceTo(p.pos);
      // una roca entre la nau i les guardes, o a l'altra banda, no gaire lluny
      const lluny = r.pos.distanceTo(c);
      const score = d - lluny * 0.6;
      if (d < 900 && score < bd) { bd = score; best = r; }
    }
    if (!best) return p.pos.clone().add(p.pos.clone().sub(c).normalize().multiplyScalar(600));
    return best.pos.clone().add(best.pos.clone().sub(c).normalize().multiplyScalar(best.r + 18));
  }

  // A la superfície d'una lluna: aterrar a la plataforma de la vila (a poc a poc, en suspensió), tombar la torre de la
  // Kessel si la fase ho demana, i pujar fins a l'espai quan toca sortir.
  function superficie(f, p, sup, fq) {
    const fqs = JSON.stringify(fq ?? null);
    const fwd = p.forward(), right = new V(1, 0, 0).applyQuaternion(p.obj.quaternion), up = new V(0, 1, 0).applyQuaternion(p.obj.quaternion);
    const amunt = /"not":\{"surface"/.test(fqs) || g.returning || !!(g.mission && g.mission.done);
    const cap = (tgt, k = 2.2) => {
      const d = tgt.clone().sub(p.pos).normalize();
      f.yaw = clamp(Math.atan2(d.dot(right), d.dot(fwd)) * k);
      f.pitch = clamp(Math.atan2(d.dot(up), d.dot(fwd)) * k);
      f.roll = clamp(right.y * 2.5);
    };
    if (sup.landed) {
      f.throttle = amunt ? 1 : 0;
      return f;
    }
    if (amunt) {
      f.throttle = 1;
      f.boost = true;
      f.pitch = clamp((0.75 - fwd.y) * 3);
      f.roll = clamp(right.y * 2.5);
      return f;
    }
    if (/"destroyed":"tower"/.test(fqs) && !sup.towerDown) {
      const tw = sup.towerCentre, dist = tw.distanceTo(p.pos);
      if (dist < 380) st.fugir = true;
      if (dist > 1000) st.fugir = false;
      const tgt = st.fugir ? tw.clone().add(p.pos.clone().sub(tw).setY(0).normalize().multiplyScalar(1200)).setY(tw.y + 120) : tw;
      cap(tgt);
      f.throttle = 0.7;
      f.fire = !st.fugir && dist < 1300 && tw.clone().sub(p.pos).normalize().dot(fwd) > 0.96;
      // (el raig: es deixa anar el clic quan ja ha fixat la torre)
      if (g.atm.ray.held && g.atm.ray.phase === 'lock') f.fire = false;
      return f;
    }
    const pad = sup.pad, dxz = Math.hypot(pad.x - p.pos.x, pad.z - p.pos.z), alt = p.pos.y - pad.y;
    if (dxz > 380) {
      cap(pad.clone().setY(pad.y + 160));
      f.throttle = clamp(dxz / 900, 0.55, 1);
      return f;
    }
    // A prop: es frena fins a la suspensió (aquí amunt/avall fa pujar i baixar) i s'hi va a poc a poc; a sobre, avall.
    const h = pad.clone().sub(p.pos).setY(0).normalize();
    f.yaw = clamp(Math.atan2(h.dot(right), h.dot(fwd)) * 2);
    f.roll = clamp(right.y * 2.5);
    f.throttle = dxz < 22 ? 0 : clamp(dxz / 600, 0.06, 0.3);
    f.pitch = dxz > 60 ? clamp((50 - alt) / 30) : alt > 12 ? -0.6 : 0;
    return f;
  }

  function read() {
    const f = frame();
    const p = g.player;
    if (!p.alive || g.state !== 'game') return f;
    const fq = g.fq;
    const sup = g.atm && g.atm.inside && g.atm.sup;
    if (sup) {
      // (sense destí de l'espai: l'ajuda de quan s'encalla no s'hi fa, que és en coordenades de l'espai)
      st.tgt = null;
      superficie(f, p, sup, fq);
      const prompt = document.getElementById('prompt');
      const ptxt = prompt.classList.contains('hidden') ? '' : prompt.textContent || '';
      if (/Prem E|Press E|\bE\b per|amb E|\(E\)/.test(ptxt)) { st.eTog = !st.eTog; f.interact = st.eTog; }
      return f;
    }
    const am = fq && JSON.stringify(fq).includes('"hidden"');
    const fwd = p.forward(), right = new V(1, 0, 0).applyQuaternion(p.obj.quaternion), up = new V(0, 1, 0).applyQuaternion(p.obj.quaternion);
    let desti = g.currentDestination();
    let tgt = desti ? desti.pos.clone() : null;
    const rem = g.tow && !g.tow.attached && g.objects.get(g.tow.id);
    if (rem) tgt = rem.obj.position.clone();
    else if (am && enemics().length) {
      if (!st.amagatall || g.now % 3 < 0.04) st.amagatall = amagatall(p);
      tgt = st.amagatall;
    }
    // les xucladores per tapar, primer: si no, buiden el far mentre caces guardes (sting)
    if (!tgt) {
      const x = g.ships.filter((s) => s.alive && s.kind === 'siphon' && !s.capped && !s.passive).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0];
      if (x) tgt = x.pos.clone();
    }
    // el fibló (fase que demana guardes sense motors): a la cua de la guarda activa més propera
    if (!tgt && g.cls.abilities.includes('sting') && fq && JSON.stringify(fq).includes('"stunned"')) {
      const gu = enemics().filter((s) => s.kind === 'guard' && s.stunned <= g.now).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0];
      if (gu) tgt = gu.pos.distanceTo(p.pos) > 120 ? gu.pos.clone().addScaledVector(gu.forward(), -60) : gu.pos.clone();
    }
    if (!tgt && g.mission) {
      const wi = g.mission.waitingInteractions.map((id) => g.world.places[id]).filter(Boolean).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0];
      if (wi) tgt = wi.pos.clone();
    }
    if (!tgt && g.pieces && g.world.pieces[g.pieces]) {
      const q = g.world.pieces[g.pieces].remaining.slice().sort((a, b) => a.distanceTo(p.pos) - b.distanceTo(p.pos))[0];
      if (q) tgt = q.clone();
    }
    if (!tgt) {
      // sense destí: si hi ha xucladores per tapar, la més propera; si no, endavant poc a poc
      const x = g.ships.filter((s) => s.alive && s.kind === 'siphon' && !s.capped && !s.passive).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0];
      if (x) tgt = x.pos.clone();
      else {
        const e = enemics().sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0];
        if (e && (g.canFire)) tgt = e.pos.clone();
      }
    }
    st.tgt = tgt;
    if (tgt) {
      const d = tgt.clone().sub(p.pos);
      const dist = d.length();
      d.normalize();
      // esquivar roques: si n'hi ha una al camí (fins a 260 m, o fins al destí), desviar-se cap a fora
      let pitjor = null, pd = 1e9;
      for (const r of g.world.rocks) {
        const v = r.pos.clone().sub(p.pos);
        const al = v.dot(d);
        if (al < 0 || al > Math.min(260, dist + r.r)) continue;
        const lat = v.clone().sub(d.clone().multiplyScalar(al));
        const marge = r.r + 16;
        if (lat.length() < marge && al < pd) { pd = al; pitjor = { lat, marge, r }; }
      }
      if (pitjor && pitjor.r.pos.distanceTo(tgt) > pitjor.r.r + 4) {
        const fora = pitjor.lat.lengthSq() > 1 ? pitjor.lat.clone().normalize().multiplyScalar(-1) : up.clone();
        d.add(fora.multiplyScalar(1.4)).normalize();
      }
      const x = d.dot(right), y = d.dot(up), z = d.dot(fwd);
      f.yaw = clamp(Math.atan2(x, z) * 2.2);
      f.pitch = clamp(Math.atan2(y, z) * 2.2);
      f.roll = clamp(right.y * 2.5);
      const alin = z > 0.95;
      const lent = fq && (JSON.stringify(fq).includes('"land"') || JSON.stringify(fq).includes('"dock"'));
      const vmax = g.route && g.world.routes[g.route] ? g.world.routes[g.route].vmax : Infinity;
      let thr = clamp(dist / 260, 0.18, 1);
      if (pitjor) thr = Math.min(thr, 0.5);
      if (lent) thr = clamp(dist / 500, 0.04, 0.8);
      if (!alin) thr = Math.min(thr, 0.45);
      if (vmax < 1e5) thr = Math.min(thr, (vmax * 0.8) / 95);
      // un blanc: s'hi acosta fins a tret i s'hi queda davant (no s'hi estampa)
      const esBlanc = g.targets.some((b) => !b.done && b.pos.equals(tgt));
      if (esBlanc) thr = clamp((dist - 70) / 200, 0, 0.6);
      // una xucladora: s'hi acosta a poc a poc i s'hi queda davant, apuntant-la, mentre la tapa
      const esXucladora = g.ships.some((s) => s.kind === 'siphon' && !s.capped && s.pos.equals(tgt));
      if (esXucladora) thr = clamp((dist - 18) / 150, 0, 0.6);
      f.throttle = thr;
      // la mànega (que es mou): entrar per darrere, encarada com la mànega, a la velocitat de la nau i una mica més
      const mg = lent && JSON.stringify(fq).includes('"dock"') && [...g.hoses.values()].sort((a, b) => a.tip.distanceTo(p.pos) - b.tip.distanceTo(p.pos))[0];
      if (mg) {
        const dm = mg.tip.distanceTo(p.pos);
        const ap = mg.tip.clone().addScaledVector(mg.dir, -Math.min(40, dm * 0.6));
        const dd = ap.sub(p.pos).normalize();
        const x2 = dd.dot(right), y2 = dd.dot(up), z2 = dd.dot(fwd);
        f.yaw = clamp(Math.atan2(x2, z2) * 2.5);
        f.pitch = clamp(Math.atan2(y2, z2) * 2.5);
        const vol = mg.ship.speed + clamp(dm * 0.2, 1.5, 9);
        f.throttle = clamp(vol / p.spec.maxSpeed, 0.02, 1);
        f.boost = false;
      }
      f.boost = dist > 700 && alin && !lent && vmax > 1e5;
      const enRuta = g.route && g.world.routes[g.route] && g.world.routes[g.route].next && vmax > 1e5;
      if (enRuta && z > 0.9 && !esBlanc) { f.throttle = 1; f.boost = z > 0.985 && g.world.routes[g.route].radius >= 12; }
      // el creuer per anar lluny (un cop)
      if (dist > 3000 && alin && !p.cruising && !st.cruise) { f.cruise = true; st.cruise = true; }
      if (p.cruising && dist < 1500) f.cruise = true;
      if (dist < 1500) st.cruise = false;
      // disparar: si es pot i el que hi ha davant és un blanc o una guarda
      if (g.canFire && g.cls.cannons) {
        const davant = (q, r) => { const v = q.clone().sub(p.pos); const dd = v.length(); return dd < 420 && v.normalize().dot(fwd) > Math.cos(Math.atan2(r, dd)); };
        if (g.targets.some((b) => !b.done && davant(b.pos, (b.def.radius || 14) * 0.9)) || enemics().some((s) => davant(s.pos, 10))) f.fire = true;
        // (el raig: es deixa anar el clic quan ja ha fixat el blanc)
        if (g.ray.held && g.ray.phase === 'lock') f.fire = false;
      }
      if (g.cls.abilities.includes('sting') && enemics().some((s) => s.kind === 'guard' && s.stunned <= g.now && s.pos.distanceTo(p.pos) < 300 && s.pos.clone().sub(p.pos).normalize().dot(fwd) > 0.97)) f.fire = true;
    } else {
      f.throttle = 0.3;
      f.roll = clamp(right.y * 2.5);
    }
    // si en Fibló: anar a caçar guardes quan la fase ho demana
    const prompt = document.getElementById('prompt');
    const ptxt = prompt.classList.contains('hidden') ? '' : prompt.textContent || '';
    if (/Prem E|Press E|\bE\b per|amb E|\(E\)/.test(ptxt)) { st.eTog = !st.eTog; f.interact = st.eTog; }
    // (tapar una xucladora: apuntar-la i mantenir E uns segons)
    if (g.siphonInReach()) f.act = true;
    if (g.landed) {
      const lluny = tgt && tgt.distanceTo(p.pos) > 60;
      f.throttle = lluny ? 1 : 0;
      if (lluny) f.pitch = 0.6;
    }
    return f;
  }

  function opcions() {
    // les decisions en vol: tria la primera
    if (g.choiceOpen || (document.getElementById('choice') && !document.getElementById('choice').classList.contains('hidden'))) {
      try { g.closeChoice(0); } catch (e) { /* res */ }
    }
  }

  function corre(segons) {
    const orig = g.input.read.bind(g.input);
    g.input.read = () => read();
    const n = Math.round(segons * 30);
    for (let i = 0; i < n; i++) {
      opcions();
      if (g.state === 'end' || (g.mission && g.mission.done && g.completedAt !== null && g.now - g.completedAt > 2)) break;
      g.step(1 / 30, false);
      const p = g.player;
      // ajuda: encallada contra un sòlid més de 4 s lluny del destí → es posa a la vora del destí, per la banda de fora
      if (p.alive && g.state === 'game' && !g.landed && st.tgt && p.speed < 4 && st.tgt.distanceTo(p.pos) > 45) {
        st.encallat += 1 / 30;
        if (st.encallat > 4) {
          const so = g.world.solids.slice().sort((a, b) => a.centre.distanceTo(st.tgt) - b.centre.distanceTo(st.tgt))[0];
          const ru = g.route && g.world.routes[g.route];
          // (acabada la missió no hi ha fase: es torna a una estació, i el destí és la seva plataforma)
          const fqs = JSON.stringify(g.fq ?? null);
          const at = (fqs.match(/"land":"([^"]+)"/) || [])[1];
          const pl = (at && g.world.pads[at]) || (g.returning && Object.values(g.world.pads).find((x) => x.pos.distanceTo(st.tgt) < 60));
          if (ru && ru.next && ru.next.equals(st.tgt)) {
            const i = ru.points.findIndex((q) => q.equals(st.tgt));
            const prev = i > 0 ? ru.points[i - 1] : p.pos;
            p.obj.position.copy(st.tgt.clone().addScaledVector(st.tgt.clone().sub(prev).normalize(), -14));
          } else if (pl) p.obj.position.copy(pl.pos.clone().addScaledVector(pl.up, 10));
          else if (g.targets.some((b) => b.pos.equals(st.tgt)) && (g.world.routes[(fqs.match(/"rings":"([^"]+)"/) || [])[1]])) {
            const ru = g.world.routes[(fqs.match(/"rings":"([^"]+)"/) || [])[1]];
            // un blanc a la paret d'un túnel: des del punt del túnel més proper
            const q = ru.points.slice().sort((a, b) => a.distanceTo(st.tgt) - b.distanceTo(st.tgt))[0];
            p.obj.position.copy(q);
          }
          else {
            const fora = so ? st.tgt.clone().sub(so.centre).normalize() : new V(0, 1, 0);
            p.obj.position.copy(st.tgt.clone().addScaledVector(fora, 90));
          }
          p.obj.lookAt(st.tgt.clone().multiplyScalar(2).sub(p.obj.position));
          st.ajudes.push([st.fase, +(g.now - st.t0).toFixed(1)]);
          st.encallat = 0;
        }
      } else st.encallat = 0;
      if (p.alive) st.minHull = Math.min(st.minHull, p.hull / p.spec.hull);
      const fase = g.mission && g.mission.current && g.mission.current.id;
      if (fase !== st.fase) {
        st.log.push([fase, +(g.now - st.t0).toFixed(1), Math.round(p.hull)]);
        st.fase = fase;
      }
    }
    g.input.read = orig;
    return estat();
  }

  function estat() {
    const g2 = g, p = g2.player;
    return JSON.stringify({ missio: g2.missionDef && g2.missionDef.id, fase: st.fase, t: +(g2.now - st.t0).toFixed(1), done: !!(g2.mission && g2.mission.done), completed: g2.completedAt !== null, state: g2.state, hull: Math.round(p.hull), minHull: +st.minHull.toFixed(2), morts: g2.deaths, log: st.log, ajudes: st.ajudes, obj: document.getElementById('objtext').textContent.slice(0, 90), prompt: document.getElementById('prompt').classList.contains('hidden') ? null : document.getElementById('prompt').textContent.slice(0, 80) });
  }

  function reset() {
    st.log = []; st.fase = null; st.t0 = g.now; st.minHull = 999; st.cruise = false; st.amagatall = null; st.ajudes = []; st.encallat = 0;
  }

  return { corre, estat, reset, st };
})();
'ok'
