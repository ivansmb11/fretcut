const Reel = (() => {
  const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (v) => clamp(v) ** 2 * (3 - 2 * clamp(v));
  const wide = { x: 142, y: 374, a: 0.5, b: -0.317, d: 0.32, e: 0.443 };
  const backdrop = {
    stage: ['#10141d', '#272728', '#0b304d', '#704120'],
    violet: ['#040408', '#1e1e32', '#555575', '#37374f'],
    amber: ['#090506', '#301b17', '#8e5540', '#341d25'],
    ocean: ['#010608', '#0d202d', '#316c79', '#102e40'],
    mono: ['#050506', '#1d1e23', '#54545d', '#232428'],
  };
  function camera(project, tl, t, index) {
    // Average hand position over the phrase. A short look-ahead prevents
    // the camera from jumping between strings on every pluck.
    const locked = project.camera === 'neck';
    const first = locked ? 0 : Math.max(index - 32, 0),
      end = locked ? tl.notes.length : Math.min(index + 35, tl.notes.length);
    let total = 0,
      weight = 0;
    for (let j = first; j < end; j++) {
      const n = tl.notes[j];
      if (n.fret === 'x') continue;
      const playhead = Math.max(t, tl.start) + 0.18;
      const gap = Math.max(n.time - playhead, playhead - n.time - n.length, 0);
      const w = locked ? 1 : Math.exp(-((gap / 0.82) ** 2));
      const frets = Score.tones(n);
      total += (frets.reduce((sum, tone) => sum + Bass.fret(tone.fret), 0) / frets.length) * w;
      weight += w;
    }
    const focus = clamp(weight > 0.001 ? total / weight : Bass.fret(7), 72, 555);
    // Fit jumps across the board inside the portrait crop. The current note
    // stays at full weight throughout its decay, even before a big jump.
    let reach = 104;
    for (let j = first; j < end; j++) {
      const n = tl.notes[j];
      if (n.fret === 'x') continue;
      const distance = Math.max(n.time - t, t - n.time - n.length, 0);
      const importance = locked ? 1 : ease(1 - distance / 0.72);
      for (const tone of Score.tones(n))
        reach = Math.max(reach, Math.abs(Bass.fret(tone.fret) - focus) * importance);
      if (n.slideFrom != null)
        reach = Math.max(reach, Math.abs(Bass.fret(n.slideFrom) - focus) * importance);
    }
    const fit = 104 / reach;
    let zoom = project.camera === 'wide' ? 0 : tl.start ? ease((t - 0.08) / 0.82) : 1;
    // Give the finish screen time in follow mode. Return to the opening
    // composition at the loop point, with the neck in frame for the fills.
    if (project.bass === 'cherry' && project.camera === 'follow' && tl.start) {
      zoom = ease((t - 0.58) / 1.13) * ease((tl.duration - t - 0.13) / 0.94);
    }
    const travel = locked ? 0 : Math.sin(t * 0.73) * 3;
    const close = {
      x: 225 - 1.64 * fit * focus + travel,
      y: 569 - 1.74 * fit * focus + travel,
      a: 3.15 * fit,
      b: -1.62 * fit,
      d: 1.64 * fit,
      e: 1.74 * fit,
    };
    const cam = {};
    for (let key in wide) cam[key] = mix(wide[key], close[key], zoom);
    // Complete the two camera axes as orthogonal vectors of equal
    // length. This keeps the model rigid while zooming and tilting.
    const { a, b, d, e } = cam;
    const skew = a * b + d * e;
    const delta = (a * a + d * d - b * b - e * e) / 2;
    cam.zy = -Math.sqrt(Math.hypot(delta, skew) + delta);
    cam.zx = cam.zy ? -skew / cam.zy : 0;
    cam.focal = focus;
    cam.depth = 0.00067 * zoom * fit;
    if (project.bass === 'cherry') cam.y += (1 - zoom) * 68;
    return { cam, zoom: zoom * fit };
  }
  function lamp(c, x, y, r, alpha = 1, active = false) {
    c.save();
    c.globalAlpha = alpha;
    c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, '#fff5ce');
    g.addColorStop(0.19, '#ffd377d9');
    g.addColorStop(0.42, '#ffbe516e');
    g.addColorStop(1, '#ffbd4000');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
    if (active) {
      c.beginPath();
      c.arc(x, y, r * 0.237, 0, Math.PI * 2);
      c.fillStyle = '#fffbe7';
      c.fill();
      c.strokeStyle = '#ffcd69aa';
      c.lineWidth = 1.3;
      c.beginPath();
      c.arc(x, y, r * 0.42, 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();
  }
  function text(c, str, x, y, size, weight, color, maxWidth = 500) {
    c.font = weight + ' ' + size + 'px Inter, Arial, sans-serif';
    c.fillStyle = color;
    c.fillText(str, x, y, maxWidth);
  }
  function tab(c, project, tl, t, idx, active) {
    c.save();
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    if (project.panel) {
      c.shadowColor = '#070715ba';
      c.shadowBlur = 24;
      c.beginPath();
      c.roundRect(35, 108, 470, 247, 15);
      c.fillStyle = 'rgba(11,11,28,.81)';
      c.fill();
      c.shadowBlur = 0;
      c.lineWidth = 0.9;
      c.strokeStyle = '#ffffff20';
      c.stroke();
    }
    const line = c.createLinearGradient(91, 0, 471, 0);
    line.addColorStop(0, '#eeeeff00');
    line.addColorStop(0.08, '#eeeeff34');
    line.addColorStop(0.92, '#eeeeff34');
    line.addColorStop(1, '#eeeeff00');
    const strings = Score.tuning(project.bass).strings;
    const lineY = (s) => (strings.length === 6 ? 152 + s * 32 : 168 + s * 42);
    for (const [s, string] of strings.entries()) {
      const y = lineY(s);
      text(c, string, 60, y, 15, 600, '#bfbcc0');
      c.fillStyle = line;
      c.fillRect(91, y, 380, 1);
    }
    c.fillStyle = '#ffe3a533';
    c.fillRect(199.5, 119, 1, 217);
    c.fillStyle = '#ffc660';
    c.fillRect(198.5, 119, 3, 13);
    c.fillRect(198.5, 326, 3, 13);
    const spacing = 44;
    for (let i = Math.max(0, idx - 5); i < Math.min(tl.notes.length, idx + 11); i++) {
      const n = tl.notes[i],
        x = 200 + ((n.time - t) * spacing) / tl.step;
      const on = n === active;
      const labelX = on ? Math.max(x, 150) : x;
      if ((n.hold || n.vibrato) && n.length > tl.step * 1.4) {
        const right = Math.min(x + (n.length * spacing) / tl.step - 8, 465);
        const left = Math.max(98, labelX + 13);
        if (right > left) {
          c.globalAlpha = on ? 0.72 : 0.31;
          c.fillStyle = on ? '#ffca62' : '#c8c7ed';
          for (const tone of Score.tones(n)) {
            const y = lineY(tone.string);
            if (n.vibrato) {
              c.beginPath();
              for (let px = left + 5; px < right; px++)
                c.lineTo(px, y - 10 + 2.3 * Math.sin((px - x) * 0.58));
              c.lineWidth = 1.55;
              c.strokeStyle = on ? '#ffda90' : '#fff';
              c.stroke();
            } else c.fillRect(left, y - 1, right - left, 2);
          }
        }
      }
      if (labelX < 92 || x > 470) continue;
      c.globalAlpha = ease((labelX - 92) / 58) * ease((470 - x) / 50) * (x < 200 && !on ? 0.38 : 1);
      const mark = n.chord
        ? (n.stroke?.startsWith('mute') ? '×' : n.chord) +
          (n.stroke === 'up' || n.stroke === 'muteUp' ? ' ↑' : ' ↓')
        : n.slideFrom != null
          ? n.slideFrom < n.fret
            ? '↗'
            : '↘'
          : n.bend
            ? '↗' + n.bend + (n.release ? '↘' : '')
            : n.vibrato
              ? ''
              : n.tech;
      if (mark) text(c, mark, labelX, lineY(0) - 19, 10, 750, '#c6c6d8', 34);
      for (const tone of Score.tones(n)) {
        const struck = on && t - n.time >= (tone.delay || 0);
        text(
          c,
          tone.dead ? '×' : String(tone.fret),
          labelX + Math.min(15, (tone.delay || 0) * 190),
          lineY(tone.string),
          struck ? 27 : 23,
          800,
          struck ? '#ffcd61' : tone.dead ? '#b6adc2' : '#fbfaff',
          34,
        );
      }
    }
    c.restore();
  }
  function ellipse(c, x, y, w, h, color, stroke = false) {
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    if (stroke) {
      c.strokeStyle = color;
      c.lineWidth = 1;
      c.stroke();
    } else {
      c.fillStyle = color;
      c.fill();
    }
  }
  function disc(c, p, cam, number, opacity, phase, ghost = false, radius = 1) {
    if (opacity <= 0.01) return;
    c.save();
    c.globalAlpha = opacity;
    c.translate(p.x, p.y);
    c.rotate(Math.atan2(cam.b, cam.a));
    c.scale(p.scale * radius, p.scale * 0.74 * radius);
    const fill = c.createLinearGradient(-21, -15, 20, 14);
    fill.addColorStop(0, ghost ? '#fcf4ec' : '#ffe4a2');
    fill.addColorStop(1, ghost ? '#d9cfc5' : '#c98b26');
    ellipse(c, 0, 1, 23, 23, '#3a200f88');
    ellipse(c, 0, 0, 22.8, 22.8, fill);
    ellipse(c, 0, 0, 22.8, 22.8, '#ffefc6', true);
    if (number != null) text(c, String(number), 0, 1, 22, 800, '#352110', 36);
    if (phase != null) {
      c.globalAlpha *= 1 - phase;
      const radius = 23 + 21 * phase;
      ellipse(c, 0, 0, radius, radius, '#fff0cc', true);
    }
    c.restore();
  }
  // Derive position from absolute song time, including the lead-in to
  // the next strike. Scrubbing and frame-by-frame exports stay identical.
  function marker(c, cam, point, tl, idx, t, active, zoom) {
    const n = tl.notes[idx],
      next = tl.notes[idx + 1],
      prev = tl.notes[idx - 1];
    const visible = (n) => n && n.fret !== 'x';
    const opacity = ease((zoom - 0.22) / 0.48);
    if (!opacity) return;
    const until = next ? next.time - t : Infinity;
    const stamp = (event, elapsed, alpha, ghost = false) => {
      for (const tone of Score.tones(event)) {
        const number = ghost ? (tone.slideFrom ?? tone.fret) : tone.fret;
        disc(
          c,
          point(tone, elapsed),
          cam,
          number,
          alpha,
          null,
          ghost,
          event.chord || event.pair?.length ? 0.59 : 1,
        );
      }
    };
    if (visible(next) && !next.chord && until < 0.52)
      stamp(next, 0, 0.48 * opacity * ease(1 - until / 0.52), true);
    if (!visible(n)) return;
    const age = t - n.time;
    if (visible(prev) && !prev.chord && age < 0.33 && n.time - prev.time - prev.length < 0.17)
      stamp(prev, prev.length, 0.95 * opacity * ease(1 - age / 0.33));
    // Travel through the actual sequence of string contacts. Interpolate until
    // the next string instead of reversing the sweep on each animation frame.
    function contact(note, at) {
      if (!note.chord) return point(note, at);
      const tones = Score.tones(note);
      for (let j = 1; j < tones.length; j++) {
        const first = tones[j - 1],
          second = tones[j];
        if (at > second.delay) continue;
        const t = clamp((at - first.delay) / (second.delay - first.delay));
        const a = point(first, at),
          b = point(second, at);
        return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), scale: mix(a.scale, b.scale, t) };
      }
      return point(tones.at(-1), at);
    }
    const p = contact(n, Math.min(age, n.length));
    const leave = visible(next)
      ? clamp(1 - until / Math.min(0.17, (next.time - n.time) * 0.62))
      : 0;
    const fade = opacity * Math.max(1 - ease((age - n.length) / 0.2), ease(leave));
    if (fade <= 0.01) return;
    const q = leave ? contact(next, 0) : p;
    const blend = ease(leave);
    const x = mix(p.x, q.x, blend),
      y = mix(p.y, q.y, blend);
    const s = mix(p.scale, q.scale, blend);
    const flight = 4 * leave * (1 - leave);
    const height = flight * (15 + Math.min(36, Math.hypot(q.x - p.x, q.y - p.y) * 0.22));
    const r = (n.chord ? 10.7 : 13.5) * s;
    if (active) {
      // A double-stop has one shared attack but a contact point on each
      // string. Keep the marker small enough for adjacent courses.
      for (const tone of Score.tones(n)) {
        const since = age - (tone.delay || 0);
        if (since >= 0)
          disc(
            c,
            point(tone, age),
            cam,
            tone === n ? null : tone.fret,
            fade,
            clamp(since / 0.34),
            false,
            n.chord || n.pair?.length ? 0.59 : 1,
          );
      }
    }
    c.save();
    c.globalAlpha = fade;
    ellipse(c, x + 2 * s, y + 3 * s, r * 0.95, r * 0.51, '#2d170f64');
    ellipse(c, x + s, y + 2 * s, r * 0.72, r * 0.33, '#2d170f68');
    const cy = y - s * (10 + height + Math.sin(clamp(age / 0.126) * Math.PI) * 3);
    const shine = c.createRadialGradient(x - r * 0.4, cy - r * 0.52, 0, x, cy, r);
    shine.addColorStop(0, '#fff');
    shine.addColorStop(0.6, '#fffdf7');
    shine.addColorStop(0.92, '#ded6cb');
    shine.addColorStop(1, '#beb3a6');
    ellipse(c, x, cy, r, r, shine);
    c.restore();
  }
  function draw(c, project, tl, t) {
    const idx = Score.locate(tl.notes, t),
      last = tl.notes[idx];
    const active = last && t - last.time < last.length ? last : null;
    const { cam, zoom } = camera(project, tl, t, idx);
    c.save();
    const pixelScale = Math.min(c.canvas.width / 540, c.canvas.height / 960);
    const padX = (c.canvas.width / pixelScale - 540) / 2;
    const padY = (c.canvas.height / pixelScale - 960) / 2;
    c.scale(pixelScale, pixelScale);
    c.translate(padX, padY);
    const bg = c.createLinearGradient(0, 0, 0, 960);
    const colors = backdrop[project.theme] || backdrop.violet;
    [0, 0.22, 0.6, 1].forEach((pos, i) => bg.addColorStop(pos, colors[i]));
    c.fillStyle = bg;
    c.fillRect(-padX, -padY, 540 + 2 * padX, 960 + 2 * padY);
    if (project.theme === 'stage') {
      const halo = c.createRadialGradient(532, 777, 0, 532, 777, 480);
      halo.addColorStop(0, '#df843e70');
      halo.addColorStop(1, '#c27d3b00');
      c.fillStyle = halo;
      c.fillRect(0, 0, 540, 960);
    }
    const vignette = c.createRadialGradient(285, 530, 140, 285, 530, 575);
    vignette.addColorStop(0, '#00000000');
    vignette.addColorStop(1, '#00000033');
    c.fillStyle = vignette;
    c.fillRect(0, 0, 540, 960);
    const count = Score.tuning(project.bass).strings.length;
    const bend =
      active && active.fret !== 'x' && (active.bend || active.vibrato)
        ? {
            string: active.string,
            y: Bass.fret(active.fret),
            amount: Score.expression(active, t - active.time, active.length),
          }
        : null;
    const projectPoint = Bass.draw(c, project.bass, cam, bend);
    if (project.showTab && zoom > 0) {
      const shade = c.createLinearGradient(0, 0, 0, 383);
      shade.addColorStop(0, colors[0]);
      shade.addColorStop(0.72, colors[1] + 'd6');
      shade.addColorStop(1, colors[1] + '00');
      c.globalAlpha = Math.min(1, zoom * 2);
      c.fillStyle = shade;
      c.fillRect(0, 0, 540, 383);
      c.globalAlpha = 1;
    }
    const sweep = active && active.fret !== 'x' ? Score.tones(active) : [];
    const sounding = sweep.filter((tone) => t - active.time + 1e-7 >= (tone.delay || 0));
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    const localScale = (v) => zoom / (1 - cam.depth * (v - cam.focal));
    const point = (tone, age) => {
      const v = Bass.fret(tone.fret + Score.slide(tone, age, tone.length));
      const [x, y] = projectPoint(Bass.stringPosition(tone.string, v, count, bend), v, 1.8);
      return { x, y, scale: localScale(v) };
    };
    if (zoom > 0.12) {
      // Start enlarging just before contact and ease back after release.
      // The highlight itself stays on the exact audio attack.
      const accents = new Map();
      for (let j = Math.max(0, idx - 1); j <= Math.min(idx + 1, tl.notes.length - 1); j++) {
        const event = tl.notes[j];
        for (const tone of Score.tones(event)) {
          const onset = event.time + (tone.delay || 0);
          const pre = ease(1 - (onset - t) / 0.1);
          const post = ease(1 - (t - event.time - event.length) / 0.14);
          accents.set(tone.fret, Math.max(accents.get(tone.fret) || 0, pre * post));
        }
      }
      for (let n = 1; n <= 20; n++) {
        const v = Bass.fret(n);
        const edge = projectPoint(Bass.width(v) + 18, v)[0];
        const inset = clamp((edge - 511) / cam.a, 0, 7);
        const [x, y] = projectPoint(Bass.width(v) + 18 - inset, v);
        if (x < 0 || x > 555 || y < 309 || y > 943) continue;
        const lit = sounding.some((note) => note.fret === n);
        const near = 1 - ease(Math.abs(v - cam.focal) / 204);
        c.globalAlpha =
          ease(zoom / 0.6) * ease((y - 310) / 56) * ease((530 - x) / 25) * (0.76 + 0.24 * near);
        text(
          c,
          String(n),
          x,
          y,
          (21 + near * 7 + (accents.get(n) || 0) * 8) * localScale(v),
          lit ? 800 : 700,
          lit ? '#ffd378' : '#e2e1e0',
        );
      }
    }
    c.globalAlpha = 1;
    for (const tone of sounding) {
      const v = Bass.fret(tone.fret + Score.slide(tone, t - active.time, active.length)),
        s = tone.string;
      const [px, py] = projectPoint(Bass.stringPosition(s, v, count, bend), v, 1.8);
      const age = Math.max(0, t - active.time - (tone.delay || 0));
      const pulse = Math.exp(-(tone.brush ? 28 : 9) * age);
      const intensity = tone.dead
        ? 0.83 * Math.exp(-age * 28)
        : tone.brush
          ? 0.46 + 0.54 * pulse
          : 1;
      if (zoom > 0.24) {
        const end = v + 147;
        const [ex, ey] = projectPoint(Bass.stringPosition(s, end, count, bend), end, 1.8);
        c.save();
        const beam = c.createLinearGradient(px, py, ex, ey);
        beam.addColorStop(0, '#fff1bf');
        beam.addColorStop(1, '#ffc06700');
        c.strokeStyle = beam;
        c.beginPath();
        c.moveTo(px, py);
        c.lineTo(ex, ey);
        for (const w of [18, 11, 6, 2]) {
          c.lineWidth = w * zoom;
          c.globalAlpha = intensity * (w === 2 ? 0.94 : 1.4 / w);
          c.stroke();
        }
        c.restore();
      }
      lamp(
        c,
        px,
        py,
        (39 + 16 * pulse) * (0.24 + 0.76 * zoom),
        intensity * 0.79,
        !tone.dead && (zoom < 0.56 || tone.brush),
      );
    }
    marker(c, cam, point, tl, idx, t, active, zoom);
    // Follow the pick across the pickup during wide shots. Its trail
    // follows the same contact times as the individual string attacks.
    if (active?.chord && sweep.length > 1 && zoom < 0.62) {
      const now = t - active.time;
      const span = sweep.at(-1).delay;
      for (let i = 12; i >= 0; i--) {
        const phase = (now - i * 0.004) / span;
        if (phase < -0.15 || phase > 1.15) continue;
        const u = mix(sweep[0].string, sweep.at(-1).string, phase);
        const v = 706 + 10 * Math.sin(phase * Math.PI);
        const [x, y] = projectPoint(Bass.stringX(u, v, count), v, 2);
        lamp(c, x, y, 8 + 6 * (1 - zoom), (0.64 - zoom) * (1 - i / 13));
      }
    }
    if (project.showTab) tab(c, project, tl, t, idx, active);
    c.textAlign = 'left';
    c.globalAlpha = project.keepTitle
      ? 1
      : clamp(1 - ease((t - 2.03) / 0.53) + ease((t - tl.duration + 1.25) / 0.36));
    text(c, project.artist, 45, 53, 16, 600, '#babac5', 450);
    text(c, project.title, 45, 87, 32, 820, '#ffffff', 450);
    c.restore();
  }
  function thumbnail(c, kind) {
    const sc = c.canvas.width / 320;
    c.save();
    c.scale(sc, sc);
    Bass.draw(c, kind, {
      x: 76,
      y: 52,
      a: -0.016,
      b: -0.212,
      d: 0.232,
      e: -0.014,
      zx: 0.022,
      zy: -0.042,
    });
    c.restore();
  }
  return { draw, thumbnail, backdrop };
})();
