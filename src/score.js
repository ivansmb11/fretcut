// A step is a sixteenth note. Index 0 is the highest string, as in bass tab.
const Score = (() => {
  const strings = ['G', 'D', 'A', 'E'],
    openMidi = [43, 38, 33, 28],
    maxBars = 128;
  const bass = { strings, openMidi };
  const guitar = { strings: ['e', 'B', 'G', 'D', 'A', 'E'], openMidi: [64, 59, 55, 50, 45, 40] };
  const isGuitar = (kind) => kind === 'guitar' || kind === 'cherry';
  const tuning = (kind) => (isGuitar(kind) ? guitar : bass);
  // Voicings are ordered treble to bass. The rhythm part often leaves
  // the high E unplayed so the melody has room on top.
  const shapes = {
    Dm: { first: 1, frets: [6, 7, 7, 5], root: 38 },
    C: { first: 1, frets: [5, 5, 5, 3], root: 36 },
    Bb: { first: 1, frets: [3, 3, 3, 1], root: 34 },
    A: { first: 0, frets: [0, 2, 2, 2, 0], root: 33 },
    A7: { first: 0, frets: [0, 2, 0, 2, 0], root: 33 },
    F: { first: 0, frets: [5, 6, 5], root: 29 },
  };
  // The synth, animated strings and tablature share a single stroke clock.
  function tones(n, duration = n.length || 0.5) {
    if (n.pair)
      return [n, ...n.pair.map((tone, j) => ({ ...tone, delay: 0.004 * (j + 1), level: 0.87 }))];
    if (!n.chord) return [n];
    const { first, frets } = shapes[n.chord];
    const up = n.stroke === 'up' || n.stroke === 'muteUp';
    const dead = n.stroke === 'muteDown' || n.stroke === 'muteUp';
    const count = Math.min(frets.length, up ? 3 : 5);
    const spread =
      n.stroke === 'roll' ? 0.113 : dead ? 0.029 : up ? 0.038 : duration > 0.5 ? 0.084 : 0.054;
    const span = Math.min(duration * 0.47, spread * (1 + 0.095 * Math.sin((n.index || 0) * 5.6)));
    return Array.from({ length: count }, (_, j) => {
      const k = up ? j : count - 1 - j;
      const string = k + first;
      const progress = j / (count - 1);
      const delay = span * (progress + 0.05 * Math.sin(Math.PI * progress));
      return {
        ...(k === 0 ? n : { string, fret: frets[k], tech: '' }),
        delay,
        dead,
        brush: true,
        level: (up ? 1.03 : 1.07) - progress * (up ? 0.31 : 0.2),
        variation: (n.index || 0) * 7 + string * 13 + 1,
      };
    });
  }
  // First beat subdivision, muted backbeats and short treble returns.
  // The verse replaces the first flourish with a sustained downstroke.
  function rhythm(index, pattern = 'intro') {
    const i = index % 16;
    if (pattern === 'verse' && (i === 2 || i === 3)) return null;
    const notes = {
      0: ['down', pattern === 'verse' ? 4 : 2, 0.77, 0],
      2: ['down', 1, 0.58, 0.038],
      3: ['up', 1, 0.56, 0.04],
      4: ['muteDown', 1, 0.61, 0.024],
      6: ['up', 2, 0.73, 0.06],
      8: ['down', 2, 0.69, -0.008],
      10: ['up', 2, 0.66, 0.056],
      12: ['muteDown', 1, 0.63, 0.016],
      14: ['up', 2, 0.74, 0.042],
    };
    if (!notes[i]) return null;
    const [stroke, hold, velocity, shift] = notes[i];
    return {
      stroke,
      hold,
      velocity: velocity * (1 + 0.028 * Math.sin(index * 1.23)),
      shift: shift + 0.016 * Math.sin(index * 0.82),
    };
  }
  const clean = { drive: 0, chorus: 0, delay: 0, reverb: 0 };
  const pitchName = (midi) =>
    ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][midi % 12] +
    (Math.floor(midi / 12) - 1);
  function slide(n, t, duration) {
    if (n.slideFrom == null) return 0;
    const x = Math.max(0, Math.min(1, t / Math.min(0.096, duration * 0.54)));
    return (n.slideFrom - n.fret) * (1 - x * x * (3 - 2 * x));
  }
  // Audio and string displacement share the same semitone envelope.
  function expression(note, elapsed, duration) {
    const ramp = (t) => {
      const x = Math.min(1, Math.max(0, t));
      return x * x * (3 - 2 * x);
    };
    const attack = Math.min(0.32, duration * 0.48);
    const bend = (note.bend || 0) * ramp((elapsed - 0.1 * attack) / attack);
    // Leave a short return to the original pitch before damping the string.
    const settle = Math.min(0.09, duration * 0.1);
    const release = note.release
      ? ramp((duration - elapsed - settle) / Math.min(0.29, duration * 0.32))
      : 1;
    const vibrato = note.vibrato
      ? 0.16 * ramp(elapsed / 0.28) * Math.sin(2 * Math.PI * 5.6 * elapsed)
      : 0;
    return bend * release + vibrato;
  }
  const presets = [
    {
      title: 'Root fifth',
      tempo: 96,
      bars: [
        'A7 - - - A7 - D9 - A7 - - - A7 - D7 D9',
        'E5 - - - E5 - A7 - E5 - - - E5 - A5 A7',
        'A7 - - - A7 - D9 - A7 - - - A7 - D7 D9',
        'E5 - E5 - A7 - - - E5 - - - A5 A6 A7 -',
      ],
    },
    {
      title: 'Octave pop',
      tempo: 110,
      bars: [
        'A7s - G9p - Ax G7p A7s G9p - Ax G7p - E7s - D9p -',
        'E5s - D7p - Ex D5p E5s Dx - E5s D7p - E3s - D5p -',
        'A7s - G9p - Ax G7p A7s G9p - Ax G7p - E7s - D9p -',
        'A5s - G7p - Ax G5p A5s G7p - E5s D7p - A5s - A6s -',
      ],
    },
    {
      title: 'Walk up',
      tempo: 88,
      bars: [
        'E3 - E5 - E7 - A3 - A5 - A7 - D4 - D5 -',
        'A3 - A5 - A7 - D3 - D5 - D7 - G4 - G5 -',
        'A5 - A7 - A9 - D5 - D7 - D9 - G6 - G7 -',
        'G5 - G4 - D7 - D5 - A7 - A5 - E7 - E5 -',
      ],
    },
    {
      title: 'Lead guitar',
      tempo: 96,
      bars: [
        'G7 - - - - - - - G5 - D7 - G5 - G7 -',
        'B8 - - - B5 - G7 - G5 - - - - - - -',
        'G7 - - - - - - - B8 - B5 - G7 - G5 -',
        'D7 - - - - - - - - - - - - - - -',
      ],
    },
  ];
  function parseNote(s, kind) {
    if (s === '-') return null;
    const m = /^([BGDAE])(\d{1,2}|x)(s|p)?$/i.exec(s);
    if (!m || +m[2] > 20)
      throw Error('Use a string and fret from 0 to 20, such as A7, or x for a muted note.');
    return {
      string: tuning(kind).strings.indexOf(
        m[1] === 'e' && isGuitar(kind) ? 'e' : m[1].toUpperCase(),
      ),
      fret: m[2].toLowerCase() === 'x' ? 'x' : Number(m[2]),
      tech: m[3]?.toUpperCase() || '',
    };
  }
  function preset(index) {
    const { title, tempo, bars } = presets[index];
    const bass = index === 3 ? 'guitar' : 'jazz';
    const steps = bars.flatMap((b) => b.split(' ').map((s) => parseNote(s, bass)));
    if (index === 3) {
      Object.assign(steps[0], { hold: 8, bend: 2, release: true, vibrato: true });
      Object.assign(steps[16], { hold: 4, bend: 1 });
      Object.assign(steps[24], { hold: 8, vibrato: true });
      Object.assign(steps[32], { hold: 8, bend: 2, vibrato: true });
      Object.assign(steps[48], { hold: 16, vibrato: true });
    }
    return {
      version: 1,
      title,
      artist: 'Fretcut',
      tempo,
      steps,
      bass,
      pedals: index === 3 ? { drive: 43, chorus: 12, delay: 23, reverb: 22 } : { ...clean },
      camera: 'follow',
      intro: true,
      panel: false,
      showTab: true,
      theme: 'violet',
      keepTitle: false,
      offset: 0,
    };
  }
  function validate(p) {
    if (
      !p ||
      p.version !== 1 ||
      !Array.isArray(p.steps) ||
      p.steps.length === 0 ||
      p.steps.length > 16 * maxBars ||
      p.steps.length % 16 !== 0 ||
      !Number.isInteger(p.tempo) ||
      p.tempo < 40 ||
      p.tempo > 240 ||
      !['jazz', 'precision', 'rick', 'guitar', 'cherry'].includes(p.bass) ||
      !['wide', 'follow', 'neck'].includes(p.camera) ||
      typeof p.title !== 'string' ||
      typeof p.artist !== 'string' ||
      !Number.isFinite(p.offset) ||
      p.offset < 0 ||
      p.offset > 3600 ||
      typeof p.intro !== 'boolean' ||
      typeof p.panel !== 'boolean'
    )
      throw Error('Choose a valid Fretcut project.');
    function readNote(n) {
      if (n === null) return null;
      if (
        !n ||
        !Number.isInteger(n.string) ||
        !tuning(p.bass).strings[n.string] ||
        !(n.fret === 'x' || (Number.isInteger(n.fret) && n.fret >= 0 && n.fret <= 20)) ||
        !['', 'S', 'P'].includes(n.tech)
      )
        throw Error('A note is outside the instrument range.');
      const note = { string: n.string, fret: n.fret, tech: n.tech };
      if (n.hold != null) {
        if (!Number.isInteger(n.hold) || n.hold < 1 || n.hold > 2048)
          throw Error('Invalid hold length.');
        note.hold = n.hold;
      }
      if (n.bend != null) {
        if (!Number.isFinite(n.bend) || n.bend < 0 || n.bend > 4) throw Error('Invalid bend.');
        note.bend = n.bend;
      }
      if (n.vibrato) note.vibrato = true;
      if (n.release) note.release = true;
      if (
        n.chord &&
        isGuitar(p.bass) &&
        n.fret !== 'x' &&
        Object.hasOwn(shapes, n.chord) &&
        n.string === shapes[n.chord].first
      )
        note.chord = n.chord;
      if (note.chord && ['down', 'up', 'muteUp', 'muteDown', 'roll'].includes(n.stroke))
        note.stroke = n.stroke;
      if (n.change && Object.hasOwn(shapes, n.change)) note.change = n.change;
      if (Number.isFinite(n.shift) && Math.abs(n.shift) < 0.5) note.shift = n.shift;
      if (Number.isFinite(n.velocity) && n.velocity > 0 && n.velocity <= 1.25)
        note.velocity = n.velocity;
      if (Number.isInteger(n.slideFrom) && n.slideFrom >= 0 && n.slideFrom <= 20 && n.fret !== 'x')
        note.slideFrom = n.slideFrom;
      if (n.rhythm && note.chord) note.rhythm = true;
      if (n.ring && Number.isInteger(n.ring) && n.ring > 0 && n.ring <= 32) note.ring = n.ring;
      if (n.pair && !note.chord && Array.isArray(n.pair) && n.pair.length <= 4) {
        note.pair = n.pair.map(({ string, fret }) => {
          if (
            !Number.isInteger(string) ||
            !tuning(p.bass).strings[string] ||
            !Number.isInteger(fret) ||
            fret < 0 ||
            fret > 20
          )
            throw Error('Invalid double stop.');
          return { string, fret };
        });
      }
      return note;
    }
    const steps = p.steps.map(readNote);
    const accompaniment =
      Array.isArray(p.accompaniment) && p.accompaniment.length === steps.length
        ? p.accompaniment.map(readNote)
        : null;
    const pedals = { ...clean };
    for (const name in pedals) {
      const amount = p.pedals?.[name] ?? 0;
      if (!Number.isFinite(amount) || amount < 0 || amount > 100)
        throw Error('Invalid pedal amount.');
      pedals[name] = amount;
    }
    return {
      version: 1,
      pedals,
      steps,
      title: p.title.slice(0, 70),
      artist: p.artist.slice(0, 70),
      tempo: p.tempo,
      bass: p.bass,
      camera: p.camera,
      theme: ['stage', 'violet', 'amber', 'ocean', 'mono'].includes(p.theme) ? p.theme : 'violet',
      showTab: p.showTab !== false,
      keepTitle: p.keepTitle === true,
      intro: p.intro,
      panel: p.panel,
      offset: p.offset,
      ...(p.introBeats === 2 ? { introBeats: 2 } : {}),
      ...(accompaniment ? { accompaniment } : {}),
      ...(p.band === true ? { band: true } : {}),
    };
  }
  function parseTab(text, division = 16, kind = 'jazz') {
    const { strings } = tuning(kind),
      count = strings.length;
    const rows = text
      .trim()
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const steps = [];
    if (!rows.length || rows.length % count)
      throw Error(
        'Paste ' + count + ' aligned lines per section, ordered ' + strings.join(', ') + '.',
      );
    for (let i = 0; i < rows.length; i += count) {
      const section = rows.slice(i, i + count).map((row, s) => {
        const body = row
          .replace(/^([BbGgDdAaEe])?\s*\|?/, (_, str) => {
            if (str && str.toUpperCase() !== strings[s].toUpperCase())
              throw Error('Order the lines ' + strings.join(', ') + ' from top to bottom.');
            return '';
          })
          .replace(/[ |]/g, '');
        if (!/^[-\dxX]+$/.test(body))
          throw Error('Use fret numbers, dashes, x and bar lines only.');
        return body;
      });
      if (section.some((r) => r.length !== section[0].length))
        throw Error(
          'Each line must have the same number of columns. Count both digits of frets 10–20.',
        );
      const length = (section[0].length * 16) / division;
      if (length + steps.length > maxBars * 16)
        throw Error('Use a shorter tab of up to ' + maxBars + ' bars.');
      const part = Array(length).fill(null);
      for (const [s, row] of section.entries()) {
        for (const m of row.matchAll(/\d+|x/gi)) {
          const at = (m.index * 16) / division;
          if (part[at]) throw Error('Only one string can play in each column.');
          part[at] = parseNote(strings[s] + m[0], kind);
        }
      }
      steps.push(...part);
    }
    if (!steps.some(Boolean)) throw Error('Add at least one note.');
    while (steps.length % 16) steps.push(null);
    return steps;
  }
  function timeline(p) {
    const step = 15 / p.tempo,
      start = p.intro ? (p.introBeats === 2 ? step * 8 : 1) : 0;
    const duration = start + p.steps.length * step;
    function events(steps) {
      const notes = [];
      for (const [index, n] of steps.entries())
        if (n)
          notes.push({ ...n, index, time: start + step * Math.max(0, index + (n.shift || 0)) });
      for (const [i, n] of notes.entries())
        n.length = Math.min((notes[i + 1]?.time ?? duration) - n.time, step * (n.hold || 4));
      return notes;
    }
    const notes = events(p.steps);
    const rhythmNotes = p.accompaniment
      ? events(p.steps.map((n, i) => (n?.rhythm ? n : p.accompaniment[i])))
      : [];
    return {
      step,
      start,
      notes,
      rhythmNotes,
      duration,
      kind: p.bass,
      pedals: p.pedals,
      band: !!p.band,
    };
  }
  function locate(notes, time) {
    let lo = 0,
      hi = notes.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (notes[mid].time <= time + 1e-7) lo = mid + 1;
      else hi = mid;
    }
    return lo - 1;
  }
  return {
    strings,
    isGuitar,
    shapes,
    rhythm,
    tones,
    openMidi,
    tuning,
    clean,
    expression,
    slide,
    pitchName,
    maxBars,
    preset,
    presets,
    validate,
    parseTab,
    timeline,
    locate,
  };
})();
if (typeof module !== 'undefined') module.exports = Score;
