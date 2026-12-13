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
            mux.addAudioChunk(chunk, m);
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
      return new Blob([target.buffer], { type: 'video/mp4' });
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
