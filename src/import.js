// Standard MIDI 0/1 files. Choose the channel with the strongest evidence
// of a bass part, then quantize its attacks to the editor's sixteenth grid.
const RiffImport = ((Score) => {
  function fingering(midi, last = 5, kind) {
    let best,
      score = Infinity;
    for (const [string, base] of Score.tuning(kind).openMidi.entries()) {
      const fret = midi - base;
      if (fret < 0 || fret > 20) continue;
      const cost = Math.abs(fret - last) + Math.abs(fret - 5) * 0.74;
      if (cost < score) {
        best = { string, fret, tech: '' };
        score = cost;
      }
    }
    return best;
  }
  function midi(data, kind = 'jazz') {
    const { openMidi } = Score.tuning(kind);
    const low = openMidi.at(-1),
      high = openMidi[0] + 20;
    const guitar = Score.isGuitar(kind);
    const bytes = new Uint8Array(data);
    let ptr = 0,
      end = bytes.length;
    const check = (ok) => {
      if (!ok) throw Error('Choose a standard, uncompressed MIDI file with a pitched track.');
    };
    const read = (n = 1) => {
      check(ptr + n <= end);
      let value = 0;
      while (n--) value = 256 * value + bytes[ptr++];
      return value;
    };
    const variable = () => {
      let val = 0;
      for (let i = 0; i < 4; i++) {
        const b = read();
        val = val * 128 + (b & 127);
        if (b < 128) return val;
      }
      check(false);
    };
    check(read(4) === 0x4d546864);
    const header = read(4);
    check(header >= 6 && read(2) <= 1);
    const tracks = read(2),
      ticks = read(2);
    check(ticks > 0 && ticks < 32768);
    ptr = 8 + header;
    let tempo,
      changes = false;
    const parts = [];
    for (let track = 0; track < tracks; track++) {
      end = bytes.length;
      check(read(4) === 0x4d54726b);
      const len = read(4);
      end = ptr + len;
      check(end <= bytes.length);
      let tick = 0,
        status,
        name = '';
      const channels = new Map();
      while (ptr < end) {
        tick += variable();
        if (bytes[ptr] >= 128) status = read();
        check(status);
        if (status === 255) {
          const type = read(),
            size = variable();
          check(ptr + size <= end);
          if (type === 3) name = new TextDecoder().decode(bytes.subarray(ptr, ptr + size));
          if (type === 81 && size === 3) {
            const bpm = Math.round(6e7 / read(3));
            changes ||= tempo !== undefined && bpm !== tempo;
            tempo ??= bpm;
          } else ptr += size;
          status = null;
        } else if (status === 240 || status === 247) {
          const size = variable();
          ptr += size;
          check(ptr <= end);
          status = null;
        } else {
          check(status < 240);
          const key = status & 15,
            opcode = status >> 4,
            first = read(),
            second = opcode === 12 || opcode === 13 ? 0 : read();
          if (key === 9) continue;
          if (!channels.has(key)) channels.set(key, { notes: [], matches: false, held: new Map() });
          const part = channels.get(key);
          if (opcode === 12 && (guitar ? first >= 24 && first <= 31 : first >= 32 && first <= 39))
            part.matches = true;
          if (opcode === 9 && second && first >= low && first <= high) {
            const note = { tick, pitch: first };
            part.held.set(first, note);
            part.notes.push(note);
          } else if (opcode === 8 || (opcode === 9 && !second)) {
            const note = part.held.get(first);
            if (note) note.hold = Math.max(1, Math.round(((tick - note.tick) * 4) / ticks));
            part.held.delete(first);
          } else if (opcode === 14) {
            const bend = Math.round(((second * 128 + first - 8192) / 8192) * 4) / 2;
            for (const note of part.held.values()) {
              if (bend > 0) note.bend = Math.max(note.bend || 0, bend);
              if (!bend && note.bend) note.release = true;
            }
          }
        }
      }
      for (const part of channels.values()) {
        if (part.notes.length)
          parts.push({
            ...part,
            score:
              ((guitar ? /guitar|lead/i.test(name) && !/bass/i.test(name) : /bass/i.test(name)) ||
              part.matches
                ? 10000
                : 0) + part.notes.filter((n) => (guitar ? n.pitch >= 48 : n.pitch < 48)).length,
          });
      }
    }
    parts.sort((a, b) => b.score - a.score);
    if (!parts.length)
      throw Error(
        'No playable notes between ' + Score.pitchName(low) + ' and ' + Score.pitchName(high) + '.',
      );
    const notes = parts[0].notes,
      first = notes[0].tick;
    const steps = Array(Score.maxBars * 16).fill(null);
    let size = 0,
      prev = 5,
      trimmed = false;
    for (const note of notes) {
      const index = Math.round(((note.tick - first) * 4) / ticks);
      if (index >= steps.length) {
        trimmed = true;
        break;
      }
      if (steps[index] && openMidi[steps[index].string] + steps[index].fret < note.pitch) continue;
      const n = fingering(note.pitch, prev, kind);
      if (note.hold) n.hold = Math.min(note.hold, steps.length - index);
      if (note.bend) n.bend = note.bend;
      if (note.release) n.release = true;
      steps[index] = n;
      prev = n.fret;
      size = Math.max(size, index + (n.hold || 1));
    }
    const bpm = Math.min(240, Math.max(40, tempo || 120));
    return {
      steps: steps.slice(0, Math.ceil(size / 16) * 16),
      tempo: bpm,
      message: [
        trimmed ? 'Kept the first 128 bars.' : '',
        changes ? 'Used the first tempo.' : '',
        bpm !== tempo ? 'Set tempo to ' + bpm + ' BPM.' : '',
      ]
        .filter(Boolean)
        .join(' '),
    };
  }

  // Cumulative mean normalized difference (YIN) on an isolated, monophonic
  // bass stem. Average the 48 kHz signal into 4 kHz windows before matching.
  function pitch(signal, kind) {
    const cost = new Float64Array(104);
    let cumulative = 0;
    for (let lag = 1; lag < cost.length; lag++) {
      let diff = 0;
      for (let i = 0; i < 192; i++) {
        const d = signal[i] - signal[i + lag];
        diff += d * d;
      }
      cumulative += diff;
      cost[lag] = cumulative ? (diff * lag) / cumulative : 1;
      const n = lag - 1;
      if (
        n < (Score.isGuitar(kind) ? 4 : 13) ||
        cost[n] > 0.21 ||
        cost[n] > cost[n - 1] ||
        cost[n] >= cost[lag]
      )
        continue;
      const shift = (0.5 * (cost[n - 1] - cost[lag])) / (cost[n - 1] + cost[lag] - 2 * cost[n]);
      return Math.round(69 + 12 * Math.log2(4000 / (n + shift) / 440));
    }
    return null;
  }
  function detect(samples, offset, tempo, steps, kind = 'jazz') {
    const interval = 720000 / tempo;
    const result = Array(steps).fill(null);
    const frame = new Float32Array(296);
    let previous = null,
      lastFret = 5,
      previousEnergy = 0,
      count = 0;
    for (let i = 0; i < steps; i++) {
      const at = Math.round(offset * 48000 + interval * i);
      if (at >= samples.length) break;
      const skip = clampSkip(interval);
      let energy = 0;
      for (let j = 0; j < frame.length; j++) {
        let sum = 0;
        for (let k = 0; k < 12; k++) sum += samples[at + skip + j * 12 + k] || 0;
        frame[j] = sum / 12;
        energy += frame[j] ** 2;
      }
      const note = energy > 0.003 ? pitch(frame, kind) : null;
      if (note !== null && (note !== previous || energy > previousEnergy * 2.2 || i - count >= 4)) {
        const placed = fingering(note, lastFret, kind);
        if (placed) {
          result[i] = placed;
          lastFret = placed.fret;
          count = i;
        }
      }
      previous = note;
      previousEnergy = energy;
    }
    if (!result.some(Boolean))
      throw Error('No clear notes detected. Try an isolated track, tab or MIDI.');
    return result;
  }
  function clampSkip(interval) {
    return Math.max(0, Math.min(Math.round(interval * 0.21), Math.round(interval - 3552)));
  }
  return { midi, fingering, detect };
})(typeof module === 'undefined' ? Score : require('./score.js'));
if (typeof module !== 'undefined') module.exports = RiffImport;
