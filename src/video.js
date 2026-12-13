const Video = (() => {
  const fps = 30;
  const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));
  function configuration(canvas, audio) {
    const video = {
      codec: 'avc1.420028',
      width: canvas.width,
      height: canvas.height,
      framerate: fps,
      bitrate: canvas.height === 1920 ? 11000000 : 5800000,
      latencyMode: 'realtime',
      avc: { format: 'avc' },
    };
    const sound = audio && {
      codec: 'mp4a.40.2',
      sampleRate: audio.sampleRate,
      numberOfChannels: audio.numberOfChannels,
      bitrate: 160000,
    };
    return { video, sound };
  }
  // Apple's AAC-LC encoder adds 2112 leading samples and rounds the end to a
  // complete packet. Only adjust our in-memory muxer's known 32-bit layout.
  // This leaves every encoded sample intact and selects a gapless time range.
  function appleTiming(buffer, samples, frames) {
    const bytes = new Uint8Array(buffer);
    const view = new DataView(buffer);
    const get = (i) => view.getUint32(i);
    const put = (i, n) => view.setUint32(i, n);
    function boxes(start, end, tag) {
      const result = [];
      for (let i = start; i + 8 <= end;) {
        const size = get(i);
        if (size < 8 || i + size > end) break;
        if (String.fromCharCode(...bytes.subarray(i + 4, i + 8)) === tag) result.push(i);
        i += size;
      }
      return result;
    }
    const children = (parent, tag) => boxes(parent + 8, parent + get(parent), tag);
    const child = (parent, tag) => children(parent, tag)[0];
    const [moov] = boxes(0, bytes.length, 'moov');
    const [mdat] = boxes(0, bytes.length, 'mdat');
    if (!(moov < mdat)) return [buffer];
    const mvhd = child(moov, 'mvhd');
    if (!mvhd || bytes[mvhd + 8] !== 0 || get(mvhd + 20) !== 1000) return [buffer];
    const offsets = [];
    let track, header, insert;
    for (const tr of children(moov, 'trak')) {
      const media = child(tr, 'mdia'),
        mdhd = child(media, 'mdhd'),
        hdr = child(tr, 'tkhd');
      if (child(tr, 'edts') || bytes[mdhd + 8] !== 0 || bytes[hdr + 8] !== 0) return [buffer];
      if (get(mdhd + 20) === 48000) {
        const padding = get(mdhd + 24) - samples;
        if (padding < 2112 || padding >= 4160) return [buffer];
        track = tr;
        header = hdr;
        insert = media;
      }
      const table = child(child(child(media, 'minf'), 'stbl'), 'stco');
      if (!table) return [buffer];
      for (let i = 0; i < get(table + 12); i++) offsets.push(table + 16 + i * 4);
    }
    if (!track || offsets.some((i) => get(i) < mdat + 8 || get(i) > 0xffffffff - 36))
      return [buffer];
    const ms = Math.round(samples / 48);
    const edit = new DataView(new ArrayBuffer(36));
    // edts > elst, one interval, media start in 48 kHz samples, rate 1.0.
    [36, 0x65647473, 28, 0x656c7374, 0, 1, ms, 2112, 65536].forEach((v, i) =>
      edit.setUint32(i * 4, v),
    );
    for (const i of offsets) put(i, get(i) + 36);
    put(moov, get(moov) + 36);
    put(track, get(track) + 36);
    put(header + 28, ms);
    put(mvhd + 24, Math.round((frames * 1000) / fps));
    return [bytes.subarray(0, insert), edit, bytes.subarray(insert)];
  }
  async function encode(canvas, tl, audio, draw, progress, signal) {
    const { video, sound } = configuration(canvas, audio);
    const supported =
      window.VideoEncoder &&
      (!audio || window.AudioEncoder) &&
      (await VideoEncoder.isConfigSupported(video)).supported &&
      (!audio || (await AudioEncoder.isConfigSupported(sound)).supported);
    if (!supported) return record(canvas, tl, audio, draw, progress, signal);
    const target = new Mp4Muxer.ArrayBufferTarget();
    const mux = new Mp4Muxer.Muxer({
      target,
      fastStart: 'in-memory',
      firstTimestampBehavior: 'offset',
      video: { codec: 'avc', width: video.width, height: video.height, frameRate: fps },
      audio: sound
        ? { codec: 'aac', sampleRate: sound.sampleRate, numberOfChannels: sound.numberOfChannels }
        : undefined,
    });
    let problem;
    const error = (err) => {
      problem = err;
    };
    const v = new VideoEncoder({
      output: (chunk, m) => {
        try {
          mux.addVideoChunk(chunk, m);
        } catch (e) {
          error(e);
        }
      },
      error,
    });
    const a =
      audio &&
      new AudioEncoder({
        output: (chunk, m) => {
          try {
            // WebKit passes a complete MPEG-4 ES descriptor (tag 3).
            // mp4-muxer writes its own wrapper using our AAC-LC sample
            // rate and channel count. Avoid nesting the second descriptor.
            const desc = m?.decoderConfig?.description;
            const wrapped = desc && new Uint8Array(desc)[0] === 3;
            mux.addAudioChunk(chunk, wrapped ? undefined : m);
          } catch (e) {
            error(e);
          }
        },
        error,
      });
    const check = () => {
      signal.throwIfAborted();
      if (problem) throw problem;
    };
    try {
      v.configure(video);
      a?.configure(sound);
      const frames = Math.ceil(tl.duration * fps);
      let position = 0;
      for (let f = 0; f < frames; f++) {
        check();
        while (v.encodeQueueSize > 5 || a?.encodeQueueSize > 12) {
          await nextTask();
          check();
        }
        draw(f / fps);
        const timestamp = Math.round((f * 1e6) / fps);
        const frame = new VideoFrame(canvas, {
          timestamp,
          duration: Math.round(((f + 1) * 1e6) / fps) - timestamp,
        });
        try {
          v.encode(frame, { keyFrame: f % 60 === 0 });
        } finally {
          frame.close();
        }
        while (audio && position < Math.min(audio.length, ((f + 1) * audio.sampleRate) / fps)) {
          const count = Math.min(1024, audio.length - position);
          const data = new Float32Array(count * audio.numberOfChannels);
          for (let ch = 0; ch < audio.numberOfChannels; ch++)
            data.set(audio.getChannelData(ch).subarray(position, position + count), ch * count);
          const chunk = new AudioData({
            format: 'f32-planar',
            sampleRate: audio.sampleRate,
            numberOfFrames: count,
            numberOfChannels: audio.numberOfChannels,
            timestamp: Math.round((position * 1e6) / audio.sampleRate),
            data,
          });
          try {
            a.encode(chunk);
          } finally {
            chunk.close();
          }
          position += count;
        }
        if (f % 4 === 0) {
          progress(f / frames);
          await nextTask();
        }
      }
      await Promise.all([v.flush(), a?.flush()]);
      check();
      mux.finalize();
      const parts =
        audio && audio.sampleRate === 48000 && /Mac/.test(navigator.platform)
          ? appleTiming(target.buffer, audio.length, frames)
          : [target.buffer];
      return new Blob(parts, { type: 'video/mp4' });
    } finally {
      if (v.state !== 'closed') v.close();
      if (a && a.state !== 'closed') a.close();
    }
  }
  async function record(canvas, tl, audio, draw, progress, signal) {
    const mimeType =
      window.MediaRecorder &&
      [
        'video/mp4;codecs=avc1.420028,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm',
      ].find((t) => MediaRecorder.isTypeSupported(t));
    if (!mimeType || !canvas.captureStream)
      throw Error('Video export needs a recent version of Chrome or Safari.');
    const ctx = Sound.context();
    await ctx.resume();
    const dest = ctx.createMediaStreamDestination(),
      stream = canvas.captureStream(fps);
    if (audio) stream.addTrack(dest.stream.getAudioTracks()[0]);
    const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 11000000 });
    const chunks = [];
    let sound, raf;
    try {
      return await new Promise((resolve, reject) => {
        const abort = () => reject(signal.reason);
        signal.addEventListener('abort', abort, { once: true });
        rec.ondataavailable = (e) => {
          if (e.data.size) chunks.push(e.data);
        };
        rec.onerror = (e) => reject(e.error || Error('Recording failed.'));
        rec.onstop = () => {
          signal.removeEventListener('abort', abort);
          resolve(new Blob(chunks, { type: mimeType.split(';')[0] }));
        };
        signal.throwIfAborted();
        draw(0);
        rec.start();
        const started = performance.now();
        if (audio) sound = Sound.play(audio, 0, false, dest);
        function capture() {
          if (document.hidden) {
            reject(Error('Keep this window visible during real-time export.'));
            return;
          }
          const t = sound ? sound.time() : (performance.now() - started) / 1000;
          if (t >= tl.duration) {
            rec.stop();
            return;
          }
          draw(t);
          progress(t / tl.duration);
          raf = requestAnimationFrame(capture);
        }
        capture();
      });
    } finally {
      cancelAnimationFrame(raf);
      sound?.stop();
      if (rec.state !== 'inactive') rec.stop();
      stream.getTracks().forEach((track) => track.stop());
    }
  }
  async function render(project, tl, audio, height, progress, signal) {
    await document.fonts.ready;
    const canvas = document.createElement('canvas');
    canvas.width = (height * 9) / 16;
    canvas.height = height;
    const c = canvas.getContext('2d', { alpha: false });
    return encode(canvas, tl, audio, (t) => Reel.draw(c, project, tl, t), progress, signal);
  }
  return { render };
})();
