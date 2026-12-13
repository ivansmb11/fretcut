// The overview is a peak envelope of the same PCM used for the export.
// Until the first mix is ready, show the actual attacks and sustain intervals.
function createTransport({ getState, seek, changeTab, startMix, toggleLoop }) {
  const $ = (id) => document.getElementById(id);
  const strip = $('strip'),
    canvas = $('peaks'),
    g = canvas.getContext('2d');
  let mixTimer;
  function paint() {
    const { tl, pcm } = getState();
    const { width: w, height: h } = canvas.getBoundingClientRect();
    if (!w || !h) return;
    const scale = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = w * scale;
    canvas.height = h * scale;
    g.scale(scale, scale);
    const center = (h + 21) / 2;
    g.font = '500 11px Inter,system-ui';
    const stride =
      [0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find((v) => (v * w) / tl.duration > 76) ||
      1200;
    for (let i = 0; i < (tl.duration / stride) * 4; i++) {
      const seconds = (i * stride) / 4,
        x = (seconds / tl.duration) * w;
      if (x > w - 18) break;
      g.fillStyle = '#5a5867';
      g.fillRect(x, 15, 1, i % 4 ? 3 : 6);
      if (i % 4 === 0) {
        g.fillStyle = '#aba9ba';
        g.fillText(
          Math.floor(seconds / 60) +
            ':' +
            String(Math.floor(seconds) % 60).padStart(2, '0') +
            (seconds % 1 ? String(seconds % 1).slice(1) : ''),
          x + 3,
          11,
        );
      }
    }
    g.beginPath();
    g.roundRect(0, 22, w, h - 22, 6);
    g.fillStyle = '#2b283e';
    g.fill();
    const colors = g.createLinearGradient(0, 0, w, 0);
    colors.addColorStop(0, '#a894f1');
    colors.addColorStop(0.5, '#c1b3ff');
    colors.addColorStop(1, '#978bea');
    g.fillStyle = colors;
    if (pcm) {
      const data = pcm.getChannelData(0);
      const bars = Math.max(1, Math.floor(w / 3)),
        unit = data.length / bars;
      for (let b = 0; b < bars; b++) {
        let high = 0,
          power = 0,
          k = 0;
        for (
          let i = Math.floor(b * unit);
          i < Math.floor((b + 1) * unit);
          i += Math.max(1, Math.floor(unit / 360))
        ) {
          const f = data[i];
          high = Math.max(high, Math.abs(f));
          power += f * f;
          k++;
        }
        const strength = Math.min(0.98, high * 0.49 + Math.sqrt(power / Math.max(k, 1)) * 1.23);
        const hh = Math.max(1, (strength * (h - 24)) / 2);
        g.fillRect((b * w) / bars + 1, center - hh, 1.85, 2 * hh);
      }
    } else {
      for (const n of tl.notes)
        for (const tone of Score.tones(n)) {
          const x = (n.time * w) / tl.duration,
            y = 25 + (tone.string * (h - 28)) / 6;
          g.fillRect(
            x,
            y,
            Math.max(2, (n.length * w) / tl.duration - 1),
            Math.max(2, (h - 30) / 7),
          );
        }
    }
  }
  const update = () => {
    clearTimeout(mixTimer);
    const { tl, project } = getState();
    $('bpm').textContent = project.tempo + ' BPM';
    $('projectName').textContent = project.title || 'Sin título';
    paint();
    if (tl.duration < 75)
      mixTimer = setTimeout(() => {
        startMix();
        paint();
      }, 260);
  };
  new ResizeObserver(paint).observe(canvas);
  $('projectTitle').onclick = () => {
    changeTab('style');
    $('title').focus();
    $('title').select();
  };
  $('metre').onclick = () => {
    changeTab('song');
    $('tempo').focus();
    $('tempo').select();
  };
  $('loop').onclick = () => {
    const value = $('loop').getAttribute('aria-pressed') !== 'true';
    $('loop').setAttribute('aria-pressed', value);
    toggleLoop(value);
  };
  for (const [id, dir] of [
    ['prevBar', -1],
    ['nextBar', 1],
  ])
    $(id).onclick = () => {
      const { tl, position } = getState();
      const phase = (position - tl.start) / (tl.step * 16);
      const destination =
        dir > 0 ? Math.floor(phase + 0.00001) + 1 : Math.ceil(phase - 0.00001) - 1;
      seek(Math.min(tl.duration, Math.max(0, tl.start + Math.max(-1, destination) * tl.step * 16)));
    };
  const menu = (visible) => {
    $('library').classList.toggle('open', visible);
    $('mobileGuitar').setAttribute('aria-expanded', visible);
    if (visible) $('closeLibrary').focus();
  };
  $('mobileGuitar').onclick = () => menu(true);
  $('closeLibrary').onclick = () => menu(false);
  $('library').addEventListener('click', (e) => {
    if (e.target.closest('[data-bass]')) menu(false);
  });
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('#library,#mobileGuitar') && $('library').classList.contains('open'))
      menu(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') menu(false);
  });
  return {
    update,
    paint,
    position(value) {
      strip.style.setProperty('--amount', value * 100 + '%');
    },
  };
}
