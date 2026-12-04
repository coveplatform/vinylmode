// Runs inside Bandcamp's embedded player. It changes the speed of the player's
// own audio element and reports where it is. It never reads or sends the audio.
(() => {
  // The Vinyl Mode site, and a copy running on this computer. No other page can steer the player.
  const APP_ORIGIN = /^(https:\/\/vinylmode\.vercel\.app|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/;
  const audio = () => document.querySelector('audio');
  let origin = null;
  // Play, pause and seek that the app asked for. Anything else came from a person using the player.
  let commandedUntil = 0;
  let loadingUntil = 0;
  const commanded = () => { commandedUntil = Date.now() + 700; };
  const report = (action) => {
    const a = audio();
    if (!origin || !a || Date.now() < commandedUntil || Date.now() < loadingUntil) return;
    if (action === 'pause' && a.ended) return;
    window.parent.postMessage({ vinyl: 'user', action, seconds: a.currentTime }, origin);
  };
  // Media events do not bubble, so listen while they pass through the document.
  document.addEventListener('play', () => report('play'), true);
  document.addEventListener('pause', () => report('pause'), true);
  document.addEventListener('seeked', () => report('seek'), true);
  // A new track loading pauses and seeks on its own; that is not a person.
  document.addEventListener('loadstart', () => { loadingUntil = Date.now() + 1500; }, true);

  const start = () => {
    const a = audio();
    if (a?.src) void a.play().catch(() => undefined);
    else document.querySelector('#big_play_button, .playbutton, #play')?.click();
  };

  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || !APP_ORIGIN.test(event.origin)) return;
    const message = event.data;
    if (message?.vinyl !== 'command') return;
    origin = event.origin;
    const a = audio();
    if (message.type === 'play' || message.type === 'pause' || message.type === 'seek') commanded();
    if (message.type === 'play') start();
    else if (!a) return;
    else if (message.type === 'pause') a.pause();
    else if (message.type === 'mute') a.muted = !!message.muted;
    else if (message.type === 'seek') a.currentTime = Number(message.seconds) || 0;
    else if (message.type === 'speed') {
      a.preservesPitch = false;
      a.playbackRate = Math.max(0.25, Math.min(2, Number(message.rate) || 1));
    }
  });

  setInterval(() => {
    const a = audio();
    if (!origin || !a) return;
    window.parent.postMessage({
      vinyl: 'state',
      seconds: a.currentTime,
      duration: Number.isFinite(a.duration) ? a.duration : 0,
      paused: a.paused,
      title: document.querySelector('#currenttitle, .currenttitle, #trackname')?.textContent?.trim() ?? '',
    }, origin);
  }, 60);
})();
