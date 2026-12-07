window.T = {
  g: __vesper,
  run(sec) { for (let i = 0; i < sec * 30; i++) this.g.step(1 / 30, false); return this.st(); },
  st() { const g = this.g, m = g.mission; return JSON.stringify({ state: g.state, missio: g.missio && g.missio.id, fase: m && m.current && m.current.id, done: m && m.done, viatge: g.viatge && g.viatge.id, obj: document.getElementById('objtext').textContent, prompt: document.getElementById('prompt').classList.contains('hidden') ? null : document.getElementById('prompt').textContent, radio: document.getElementById('rtext').textContent, hull: Math.round(g.player.hull), pos: g.player.pos.toArray().map(Math.round) }); },
  at(id, look, speed = 0) { const g = this.g, l = g.world.llocs[id].pos, k = g.world.llocs[look] ? g.world.llocs[look].pos : look; g.player.place(l.clone(), k.clone()); g.player.speed = speed; g.input.throttle = speed / 95; return this.st(); },
  // Posa la nau amb el morro dins de la cistella, mirant la mànega, amb la velocitat de la nau.
  acobla(nom = 'cantimplora') { const g = this.g, m = g.manegues.get(nom); const p = g.player; const pos = m.punta.clone().addScaledVector(m.dir, -3.6 + 0.5); p.place(pos, m.punta.clone().addScaledVector(m.dir, 50)); p.vel.copy(m.nau.vel); p.speed = m.nau.speed; g.input.throttle = m.nau.speed / 95; return this.st(); },
};
'ok'
