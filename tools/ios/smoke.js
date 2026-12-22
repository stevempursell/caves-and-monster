// Runs inside the real WKWebView in the iOS Simulator (never in a shipped build): tools/ios/simulate.sh adds
// it to the synced web assets. First launch: plays into a fight through the UI. Second launch: checks that the
// run came back from native storage. It talks to the shell script through console lines starting with "SMOKE".
history.replaceState(null, '', location.pathname + '?e2e=1'); // same hook the browser tests use
(() => {
  const say = (...a) => console.log('SMOKE ' + a.join(' '));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (f, ms, what) => {
    for (const t = Date.now(); Date.now() - t < ms; await wait(50)) { const v = f(); if (v) return v; }
    throw new Error('timed out waiting for ' + what);
  };
  window.addEventListener('error', (e) => say('FAIL js error:', e.message));
  window.addEventListener('unhandledrejection', (e) => say('FAIL rejection:', String(e.reason)));
  // the shell takes the picture when it sees the line, so hold still
  const shot = async (name) => { say('shot', name); await wait(4000); };
  // the UI listens for pointer events, not clicks
  const press = (el) => {
    if (!el) return;
    const r = el.getBoundingClientRect();
    const o = { bubbles: true, cancelable: true, isPrimary: true, pointerId: 1, pointerType: 'touch', clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 };
    el.dispatchEvent(new PointerEvent('pointerdown', o));
    el.dispatchEvent(new PointerEvent('pointerup', o));
  };
  const sig = (run) => { const c = run.cave; return JSON.stringify([run.seed, run.phase, c.turn, c.pos, c.hp, c.light, c.energy, c.steps, c.hand.map((k) => k.uid)]); };
  const fps = async (ms) => {
    let n = 0, worst = 0, last = performance.now(); const t0 = last;
    while (performance.now() - t0 < ms) { const t = await new Promise(requestAnimationFrame); n++; worst = Math.max(worst, t - last); last = t; }
    return `${Math.round((n * 1000) / ms)} fps, worst frame ${Math.round(worst)} ms`;
  };
  (async () => {
    const app = await until(() => window.__app && window.__app.screen && window.__bot && window.__app, 20000, 'the title screen');
    await wait(2500);
    const inset = (k) => getComputedStyle(document.documentElement).getPropertyValue(k).trim();
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)';
    document.body.appendChild(probe);
    const ps = getComputedStyle(probe);
    say('info', `${innerWidth}x${innerHeight} @${devicePixelRatio}x, safe area top ${ps.paddingTop} bottom ${ps.paddingBottom}, native ${window.Capacitor?.isNativePlatform?.()}, ${navigator.userAgent}`);
    say('info fonts', ['Bungee', 'Rubik', 'Space Mono'].map((f) => `${f}: ${document.fonts.check(`20px "${f}"`)}`).join(', '), inset('--bg'));

    const before = localStorage.getItem('smoke');
    if (before) {
      if (!app.run) return say('FAIL the run was not restored after a relaunch');
      if (sig(app.run) !== before) return say('FAIL restored run differs:', before, '->', sig(app.run));
      await shot('4-relaunched-title');
      app.goRun();
      await wait(1500);
      await shot('5-resumed-cave');
      return say('done resume');
    }

    await shot('1-title');
    app.profile.introSeen = app.profile.tutorialDone = true;
    app.saveProfile();
    app.startRun({ explorer: 'surveyor', patch: 0, seed: 7 });
    press(await until(() => document.querySelector('.options .opt'), 5000, 'the route screen'));
    await until(() => document.querySelector('.cave-screen'), 5000, 'the cave');
    await wait(3000);
    await shot('2-cave');
    let acts = 0;
    for (; acts < 120; acts++) {
      const run = app.run;
      if (!run || run.phase !== 'cave' || run.cave.phase !== 'play') break;
      await until(() => !app.screen.busy, 15000, 'an action to finish');
      press(document.querySelector('.cave-intro:not(.out)'));
      press([...document.querySelectorAll('.modal-back.in .modal .btn')].pop());
      const c = run.cave;
      if (c.turn >= 2 && c.mobs.some((m) => m.awake && m.hp > 0)) break; // mid-fight: stop here
      const a = window.__bot.nextAction(run);
      if (a.kind === 'tap') app.screen.tapCell(a.cell);
      // cards capture the pointer, which a made-up touch is not allowed to do
      else if (a.kind === 'play') { app.screen.tapCard(a.i); if (a.target >= 0) app.screen.tapCell(a.target); else app.screen.tapCard(a.i); }
      else press(document.querySelector(a.kind === 'end' ? '.controls .end' : '.controls .descend'));
      await wait(120);
    }
    if (app.run?.phase !== 'cave') return say('FAIL left the cave before a fight');
    await until(() => !app.screen.busy, 15000, 'the last action');
    say('info', `played ${acts} actions, turn ${app.run.cave.turn}`);
    say('info in a cave:', await fps(4000));
    await shot('3-fight');
    app.saveRunNow();
    localStorage.setItem('smoke', sig(app.run));
    await wait(1500);
    say('done first');
  })().catch((e) => say('FAIL', e.message));
})();
