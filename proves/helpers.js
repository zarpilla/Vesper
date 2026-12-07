window.T = {
  g: __vesper,
  run(sec) { for (let i = 0; i < sec * 30; i++) this.g.step(1 / 30, false); return this.st(); },
  st() { const g = this.g, m = g.mission; return JSON.stringify({ state: g.state, missio: g.missionDef && g.missionDef.id, fase: m && m.current && m.current.id, done: m && m.done, viatge: g.trip && g.trip.id, obj: document.getElementById('objtext').textContent, prompt: document.getElementById('prompt').classList.contains('hidden') ? null : document.getElementById('prompt').textContent, radio: document.getElementById('rtext').textContent, hull: Math.round(g.player.hull), pos: g.player.pos.toArray().map(Math.round) }); },
  at(id, look, speed = 0) { const g = this.g, l = g.world.places[id].pos, k = g.world.places[look] ? g.world.places[look].pos : look; g.player.place(l.clone(), k.clone()); g.player.speed = speed; g.input.throttle = speed / 95; return this.st(); },
  // Posa la nau amb el morro dins de la cistella, mirant la mànega, amb la velocitat de la nau.
  dock(nom = 'cantimplora') { const g = this.g, m = g.hoses.get(nom); const p = g.player; const pos = m.tip.clone().addScaledVector(m.dir, -3.6 + 0.5); p.place(pos, m.tip.clone().addScaledVector(m.dir, 50)); p.vel.copy(m.ship.vel); p.speed = m.ship.speed; g.input.throttle = m.ship.speed / 95; return this.st(); },
};
'ok'
