const Sound = ((Score) => {
  const rate = 48000;
  let ctx;
  function context() {
    if (!ctx) ctx = new AudioContext({ sampleRate: rate });
    return ctx;
  }
  // Each preview and export uses the same PCM mix and sample clock.
  function pluck(samples, at, n, duration, kind = 'jazz') {
    const muted = n.fret === 'x';
    const midi = Score.tuning(kind).openMidi[n.string] + (muted ? 0 : n.fret);
    const human = Math.sin((n.variation || 0) * 1.61);
    const f = 440 * 2 ** ((midi - 69 + human * 0.025) / 12);
    const size = Math.min(
      samples.length - at,
      Math.round(rate * (muted ? Math.min(0.075, duration) : duration)),
    );
    const bright = n.tech === 'P' ? 1.55 : n.tech === 'S' ? 1.2 : 1;
    const guitar = Score.isGuitar(kind);
    const strat = kind === 'cherry';
    // Model the pickup and pluck positions with a comb of partials. The
    // high partials decay faster and the pick attack varies with string.
    const tones = [];
    if (guitar && !muted) {
      const pick = n.brush
        ? 0.124 + 0.008 * n.string + 0.016 * human
        : strat
          ? 0.177 + 0.007 * n.string + 0.008 * Math.sin(at * 0.01)
          : 0.145 + n.string * 0.009;
      const scale = 2 ** (n.fret / 12);
      for (let h = 1; h <= Math.min(24, 16500 / f); h++) {
        // Two single coils sample different points of the vibrating string.
        const pickup = strat
          ? 0.56 * Math.sin(h * 0.058 * scale * Math.PI) +
            0.44 * Math.sin(h * 0.152 * scale * Math.PI)
          : Math.sin(h * 0.27 * Math.PI);
        tones.push({
          amplitude: ((strat ? 0.89 : 0.59) * Math.sin(h * pick * Math.PI) * pickup) / h,
          ratio: h * Math.sqrt(1 + 0.000019 * h * h),
          decay: Math.exp(-(0.42 + h * 0.33 + h * h * 0.045) / rate),
        });
      }
    }
    let angle = 0;
    const slow = n.hold || n.bend || n.vibrato;
    let seed = 499 + (n.variation || 0) * 719,
      noise = 0,
      prev = 0;
    for (let i = 0; i < size; i++) {
      const t = i / rate;
      seed = (seed * 16807) % 2147483647;
      prev = noise;
      noise = noise * 0.52 + (seed / 2147483647 - 0.5);
      const phase = angle + 2 * Math.PI * f * 0.00022 * (1 - Math.exp(-50 * t));
      angle +=
        ((2 * Math.PI * f) / rate) *
        (n.bend || n.vibrato || n.slideFrom != null
          ? 2 ** ((Score.expression(n, t, duration) + Score.slide(n, t, duration)) / 12)
          : 1);
      const click = noise * Math.exp(-100 * t);
      const env = Math.min(1, i / 75, (size - i) / 480);
      if (guitar && !muted) {
        let sample = 0;
        for (const tone of tones) {
          sample += tone.amplitude * Math.sin(tone.ratio * phase);
          tone.amplitude *= tone.decay;
        }
        const sustain = n.hold
          ? (strat ? 0.075 : 0.19) * Math.sin(phase) * Math.min(1, t * 2.3)
          : 0;
        if (n.brush) {
          // Short pick scrape, then palm/finger damping before the next pass.
          const scrape = (noise - 0.69 * prev) * Math.exp(-(n.dead ? 95 : 153) * t);
          const end = Math.min(1, (size - i) / Math.min(1150, size * 0.32));
          const ring = n.dead
            ? 0.42 * Math.exp(-92 * t)
            : Math.exp(-t * (duration < 0.14 ? 4.2 : 1.49));
          samples[at + i] = env * end * (sample * ring + (n.dead ? 0.87 : 0.235) * scrape);
          continue;
        }
        samples[at + i] = env * (sample + sustain + (strat ? 0.075 : 0.15) * click);
        continue;
      }
      const wave =
        0.46 * Math.sin(phase) +
        0.24 * Math.sin(2 * phase) * Math.exp(-4 * t) +
        0.125 * Math.sin(3 * phase) * Math.exp(-7 * t) +
        bright *
          Math.exp(-14 * t) *
          (0.089 * Math.sin(4 * phase) + 0.07 * Math.sin(7 * phase) + 0.04 * Math.sin(11 * phase));
      samples[at + i] =
        env *
        (muted
          ? 0.63 * noise * Math.exp(-46 * t)
          : wave * (slow ? 0.46 + 0.54 * Math.exp(-1.6 * t) : Math.exp(-2.6 * t)) +
            0.32 * bright * click);
    }
  }

  // In-place offline pedal chain. Zero levels are a true bypass, so the
  // exported samples match playback even when encoding runs faster than real time.
  function pedals(samples, fx, step) {
    if (!fx || !Object.values(fx).some(Boolean)) return;
    const drive = fx.drive / 100,
      chorus = fx.chorus / 100,
      delay = fx.delay / 100,
      room = fx.reverb / 100;
    const echo = new Float32Array(Math.max(1, Math.round(rate * step * 3)));
    const swirl = new Float32Array(2048);
    const combs = [1423, 1669, 1789, 2027].map((len) => new Float32Array(len));
    let highPass = 0,
      lowPass = 0;
    for (let i = 0; i < samples.length; i++) {
      let x = samples[i];
      if (drive) {
        highPass += 0.012 * (x - highPass);
        const saturated = Math.tanh((x - highPass * 0.67) * (1 + drive * 30)) * 0.58;
        lowPass += 0.41 * (saturated - lowPass);
        x = x * (1 - Math.sqrt(drive)) + lowPass * Math.sqrt(drive);
      }
      if (chorus) {
        swirl[i % 2048] = x;
        const tap = i + 2048 - 720 - 190 * Math.sin((i * 2 * Math.PI * 0.83) / rate);
        const a = Math.floor(tap),
          fraction = tap - a;
        const wet = swirl[a % 2048] * (1 - fraction) + swirl[(a + 1) % 2048] * fraction;
        x += chorus * 0.55 * (wet - x);
      }
      if (delay) {
        const slot = i % echo.length,
          tail = echo[slot];
        echo[slot] = x + tail * (0.25 + delay * 0.39);
        x += tail * delay * 0.78;
      }
      if (room) {
        let wet = 0;
        for (const comb of combs) {
          const slot = i % comb.length,
            tail = comb[slot];
          comb[slot] = x + tail * (0.54 + room * 0.28);
          wet += tail;
        }
        x = x * (1 - room * 0.24) + wet * room * 0.21;
      }
      samples[i] = Math.tanh(x * 1.18) * Math.min(1, (samples.length - i) / 800);
    }
  }
  function playShape(pcm, at, n, duration, kind) {
    const tones = Score.tones(n, duration);
    if (tones.length === 1 && !n.velocity && !n.ring) return pluck(pcm, at, n, duration, kind);
    const gain = (n.velocity || 1) / Math.sqrt(tones.length);
    for (const tone of tones) {
      const delay = Math.round(rate * (tone.delay || 0));
      const tmp = new Float32Array(
        Math.max(0, Math.min(pcm.length - at, Math.round(duration * rate)) - delay),
      );
      pluck(tmp, 0, tone, tmp.length / rate, kind);
      const volume = gain * (tone.level || 1);
      for (let i = 0; i < tmp.length; i++) pcm[at + delay + i] += tmp[i] * volume;
    }
  }
  function mix(tl, recording, offset = 0) {
    const size = Math.ceil(rate * tl.duration);
    const band = tl.band && !!tl.rhythmNotes?.length;
    const buffer = context().createBuffer(
      recording ? Math.min(2, recording.numberOfChannels) : band ? 2 : 1,
      size,
      rate,
    );
    if (recording) {
      const from = Math.round((offset - tl.start) * rate);
      for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
        const src = recording.getChannelData(channel);
        const begin = Math.max(0, from),
          end = Math.min(src.length, size + from);
        if (end <= begin) continue;
        const pcm = buffer.getChannelData(channel);
        pcm.set(src.subarray(begin, end), begin - from);
        // Fade just the cut edges, preserving the attacks inside the excerpt.
        const fade = Math.min(720, Math.floor((end - begin) / 2));
        for (let i = 0; i < fade; i++) {
          pcm[begin - from + i] *= Math.min(1, i / 80);
          pcm[end - from - i - 1] *= i / fade;
        }
      }
    } else {
      const pcm = buffer.getChannelData(0);
      for (const n of tl.notes) {
        if (band && n.rhythm) continue;
        playShape(
          pcm,
          Math.round(n.time * rate),
          n,
          Math.min(tl.duration - n.time, n.ring ? tl.step * n.ring : n.length),
          tl.kind,
        );
      }
      pedals(pcm, tl.pedals, tl.step);
      if (band) {
        const backing = typeof module === 'undefined' ? Backing : require('./backing.js');
        backing(tl, buffer, Score, playShape);
      }
    }
    return buffer;
  }
  function play(buffer, from, muted = false, output) {
    const audio = context();
    if (audio.state === 'suspended') audio.resume();
    const source = audio.createBufferSource(),
      volume = audio.createGain();
    source.buffer = buffer;
    volume.gain.value = muted ? 0 : 1;
    source.connect(volume);
    volume.connect(output || audio.destination);
    const start = audio.currentTime;
    source.start(start, from);
    return {
      time: () => audio.currentTime - start + from,
      mute: (value) => (volume.gain.value = value ? 0 : 1),
      stop() {
        source.stop();
        source.disconnect();
        volume.disconnect();
      },
    };
  }
  let preview;
  function audition(note, project, duration = 0.5) {
    preview?.stop();
    const step = 15 / project.tempo;
    const seconds = Math.min(8, duration),
      tail = project.pedals.delay || project.pedals.reverb ? step * 6 : 0;
    const buffer = context().createBuffer(1, Math.ceil(rate * (seconds + tail)), rate);
    const pcm = buffer.getChannelData(0);
    playShape(pcm, 0, note, seconds, project.bass);
    pedals(pcm, project.pedals, step);
    preview = play(buffer, 0);
  }
  function stopPreview() {
    preview?.stop();
    preview = null;
  }
  function wav(buffer) {
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
      buffer.getChannelData(i),
    );
    const frame = channels.length * 2;
    const data = new DataView(new ArrayBuffer(44 + buffer.length * frame));
    function write(at, str) {
      for (let i = 0; i < str.length; i++) data.setUint8(at + i, str.charCodeAt(i));
    }
    write(0, 'RIFF');
    data.setUint32(4, data.byteLength - 8, true);
    write(8, 'WAVEfmt ');
    data.setUint32(16, 16, true);
    data.setUint16(20, 1, true);
    data.setUint16(22, channels.length, true);
    data.setUint32(24, buffer.sampleRate, true);
    data.setUint32(28, buffer.sampleRate * frame, true);
    data.setUint16(32, frame, true);
    data.setUint16(34, 16, true);
    write(36, 'data');
    data.setUint32(40, data.byteLength - 44, true);
    let offset = 44;
    for (let i = 0; i < buffer.length; i++)
      for (const ch of channels) {
        data.setInt16(offset, Math.round(Math.max(-1, Math.min(1, ch[i])) * 32767), true);
        offset += 2;
      }
    return new Blob([data], { type: 'audio/wav' });
  }
  return { mix, play, context, audition, stopPreview, pluck, pedals, wav };
})(typeof module === 'undefined' ? Score : require('./score.js'));
if (typeof module !== 'undefined') module.exports = Sound;
