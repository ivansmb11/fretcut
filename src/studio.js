(() => {
  const $ = (id) => document.getElementById(id);
  const icons = {
    find: 'M20 20l-4-4M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0',
    spark: 'M10 3c0 6-2 8-8 9 6 1 8 3 8 9 1-6 3-8 9-9-6-1-8-3-9-9zM19 2v6m-3-3h6',
    edit: 'm4 16 12-12 4 4L8 20l-5 1z M14 6l4 4',
    down: 'm6 10 6 6 6-6',
    guitar: 'M5 14q-6 6 1 8c3 0 4-3 5-4q6 0 3-6l7-7-2-2-7 7q-5-3-6 3zM8 15l2 2',
    video: 'M3 5h13v14H3zM16 10l5-4v12l-5-4z',
    vertical: 'M6 2h12v20H6zM10 19h4',
    skip: 'M5 6l8 6-8 6M18 5v14',
    notes:
      'M8 17V6l12-3v11M8 10l12-3M8 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0M20 14a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    tempo: 'M8 3h6l6 18H3zM10 17l9-14M5 16h13',
    loop: 'M4 12V9a4 4 0 0 1 4-4h11m-3-3 3 3-3 3M20 12v3a4 4 0 0 1-4 4H5m3-3-3 3 3 3',
    pedal: 'M5 2h14v20H5zM8 6h1m3 0h1m3 0h1M14.5 15a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
    folder: 'M3 19V5h7l2 3h9v11z M3 12h18',
    save: 'M4 3h13l4 4v14H3V3z M8 3v6h8V3M8 21v-7h8v7',
    export: 'M4 14v6h16v-6M12 3v13M7 11l5 5 5-5',
    expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
    restart: 'M5 5v14M19 5L8 12l11 7z',
    play: 'M6 4L20 12L6 20Z',
    pause: 'M6 5H9V19H6ZM15 5H18V19H15Z',
    sound: 'M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8M19 5q7 7 0 14',
    mute: 'M3 9h4l5-4v14l-5-4H3z M16 9l6 6m-6 0l6-6',
    sliders:
      'M3 7h4m5 0h9M3 17h9m5 0h4M12 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M17 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
    wave: 'M3 10v4M7.5 6v12M12 2v20M16.5 7v10M21 10v4',
    grid: 'M3 5h18v14H3z M3 12h18M9 5v14m6-14v14',
    focus: 'M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
    zoom: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6M7 10h6m-3-3v6',
    wide: 'M3 5h18v14H3z M8 8l8 8',
    text: 'M4 4h16v3m-16 0V4m8 0v16m-4 0h8',
    file: 'M5 3h10l4 4v14H5zM9 11h6M9 15h6',
    next: 'M9 5l7 7-7 7',
    back: 'M15 5l-7 7 7 7',
    undo: 'M3 10h11a6 6 0 0 1 0 12M9 4l-6 6 6 6',
    close: 'M6 6l12 12M6 18L18 6',
    trash: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15',
    plus: 'M12 4v16M4 12h16',
    copy: 'M9 8h12v13H9z M15 5V3H3v13h3',
  };
  function icon(el, name) {
    el.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true" fill="' +
      (['play', 'pause', 'restart'].includes(name) ? 'currentColor' : 'none') +
      '" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
      icons[name] +
      '"/></svg>';
  }
  document.querySelectorAll('[data-icon]').forEach((el) => icon(el, el.dataset.icon));
  const embedded = document.getElementById('openingProject');
  let project = embedded ? Score.validate(JSON.parse(embedded.textContent)) : openingSong(Score),
    tl = Score.timeline(project),
    position = tl.start,
    selected = 0,
    player,
    raf,
    muted = false,
    initial = true;
  let audio = null,
    recording = null,
    expectedFile = '',
    version = 0,
    filename = '',
    pcm = null,
    undo = [],
    tab = 'style',
    toastTimer,
    videoURL,
    controller;
  const c = $('preview').getContext('2d', { alpha: false });
  const time = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const slug = () =>
    project.title
      .trim()
      .replace(/[^a-zA-Z0-9_ -]/g, '')
      .trim() || 'Video de Fretcut';
  const toast = (str) => {
    clearTimeout(toastTimer);
    $('toast').hidden = false;
    $('toast').textContent = str;
    toastTimer = setTimeout(() => ($('toast').hidden = true), 4600);
  };
  let looping = false;
  const transport = createTransport({
    getState: () => ({ project, tl, pcm, position }),
    changeTab,
    startMix: mix,
    toggleLoop: (on) => (looping = on),
    seek: (value) => {
      const running = !!player;
      pause();
      initial = false;
      position = value;
      draw();
      if (running) play();
    },
  });
  const currentBar = () => Math.floor(selected / 16);
  const bars = () => project.steps.length / 16;
  const recorded = () => audio && !$('synthOnly').checked;
  function changeTone() {
    const running = !!player;
    pause();
    Sound.stopPreview();
    pcm = null;
    transport.update();
    if (running) play();
  }
  const showPedals = pedalBoard((fx) => {
    project.pedals = fx;
    tl.pedals = fx;
    if (recorded()) toast('Activa el sintetizador para escuchar los pedales.');
    else changeTone();
  });
  function fxInfo() {
    $('synthChoice').hidden = !audio;
    $('fxHint').textContent = recorded()
      ? 'La grabación está activa. Los pedales se aplican al sintetizador.'
      : 'Este sonido se aplica al video y al WAV. Clean desactiva todos los pedales.';
  }
  $('synthOnly').onchange = () => {
    changeTone();
    fxInfo();
  };
  $('wav').onclick = () => download(Sound.wav(mix()), slug() + '.wav');
  $('hearRiff').onclick = play;
  function changeTab(name) {
    tab = name;
    if (name === 'fx') {
      showPedals(project.pedals);
      fxInfo();
    }
    for (const key of tabs) {
      $(key + '-tab').setAttribute('aria-selected', key === name);
      $(key + '-tab').tabIndex = key === name ? 0 : -1;
      $(key + '-panel').hidden = key !== name;
    }
    if (tab === 'notes') {
      selected = clamp(
        Math.floor((position - tl.start) / tl.step + 0.000001),
        0,
        project.steps.length - 1,
      );
      drawGrid();
    }
    if (tab === 'song') showSong();
  }
  const tabs = ['style', 'song', 'notes', 'fx'];
  tabs.forEach((name, i) => {
    $(name + '-tab').onclick = () => changeTab(name);
    $(name + '-tab').onkeydown = (e) => {
      if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
      const next = tabs[(i + (e.key === 'ArrowLeft' ? tabs.length - 1 : 1)) % tabs.length];
      changeTab(next);
      $(next + '-tab').focus();
    };
  });
  $('toNotes').onclick = () => changeTab('notes');
  function draw() {
    Reel.draw(c, project, tl, position);
    $('seek').value = position;
    transport.position(position / tl.duration);
    $('seek').style.setProperty('--amount', (100 * position) / tl.duration + '%');
    $('elapsed').textContent = time(position);
    if (tab === 'notes') {
      const step = clamp(
        Math.floor((position - tl.start) / tl.step + 0.000001),
        0,
        project.steps.length - 1,
      );
      if (step !== selected) {
        selected = step;
        drawGrid();
      }
    }
  }
  function refresh(reset = false) {
    pcm = null;
    tl = Score.timeline(project);
    if (reset) {
      selected = 0;
      initial = true;
      position = tl.notes[0]?.time ?? tl.start;
    } else position = clamp(position, 0, tl.duration);
    $('seek').max = tl.duration;
    $('length').textContent = time(tl.duration);
    transport.update();
    if (tab === 'song') showSong();
    if (tab === 'notes') drawGrid();
    draw();
  }
  function showStyle() {
    $('panelOption').hidden = !project.showTab;
    $('selection').textContent = document.querySelector(
      '[data-bass="' + project.bass + '"] span',
    ).textContent;
    const { strings, openMidi } = Score.tuning(project.bass);
    $('string').replaceChildren(
      ...strings.map((str, i) => new Option(Score.pitchName(openMidi[i]), str)),
    );
    $('pitch').replaceChildren(new Option('Silencio', '-'));
    for (let m = openMidi.at(-1); m <= openMidi[0] + 20; m++)
      $('pitch').add(new Option(Score.pitchName(m), m));
    $('tabHint').textContent =
      'Pega ' +
      strings.length +
      ' líneas alineadas en el orden ' +
      strings.join(', ') +
      '. Usa guiones para separar y x para apagar. Los trastes de dos dígitos ocupan dos columnas.';
    $('tabText').placeholder =
      (strings.length === 6 ? 'e|----------------|\nB|----------------|\n' : '') +
      'G|--------9-------|\nD|----7-------7---|\nA|5---------------|\nE|----------------|';
    showPedals(project.pedals);
    fxInfo();
    for (const k of ['title', 'artist']) $(k).value = project[k];
    for (const k of ['intro', 'panel', 'keepTitle', 'showTab']) $(k).checked = project[k];
    $('introLabel').textContent =
      project.camera === 'wide'
        ? project.introBeats
          ? 'Entrada de dos pulsos'
          : 'Entrada de un segundo'
        : 'Abrir con plano general';
    for (const k of ['bass', 'theme', 'camera']) {
      document
        .querySelectorAll('[data-' + k + ']')
        .forEach((b) => b.setAttribute('aria-pressed', b.dataset[k] === project[k]));
    }
  }
  for (const k of ['title', 'artist'])
    $(k).oninput = (e) => {
      project[k] = e.target.value;
      $('projectName').textContent = project.title || 'Sin título';
      draw();
    };
  for (const k of ['intro', 'panel', 'keepTitle', 'showTab'])
    $(k).onchange = (e) => {
      project[k] = e.target.checked;
      $('panelOption').hidden = !project.showTab;
      if (k === 'intro') {
        pause();
        refresh(true);
      } else draw();
    };
  for (const k of ['bass', 'theme', 'camera']) {
    document.querySelectorAll('[data-' + k + ']').forEach((b) => {
      const value = b.dataset[k];
      if (k === 'bass') Reel.thumbnail(b.querySelector('canvas').getContext('2d'), value);
      if (k === 'theme')
        b.querySelector('em').style.background =
          'linear-gradient(' + Reel.backdrop[value].join(',') + ')';
      b.onclick = () => {
        if (k === 'bass' && value !== project.bass) {
          const wasGuitar = Score.isGuitar(project.bass),
            nowGuitar = Score.isGuitar(value);
          pause();
          saveUndo();
          if (wasGuitar !== nowGuitar) {
            delete project.accompaniment;
            project.steps = project.steps.map((note) => {
              if (!note) return null;
              if (nowGuitar) return { ...note, string: note.string + 2 };
              const { chord, pair, rhythm, stroke, ...single } = note;
              note = single;
              if (note.string >= 2) return { ...note, string: note.string - 2 };
              if (note.fret === 'x') return { ...note, string: 0 };
              let pitch = Score.tuning('guitar').openMidi[note.string] + note.fret - 12;
              while (pitch > 63) pitch -= 12;
              return { ...note, ...RiffImport.fingering(pitch, note.fret) };
            });
            toast(
              nowGuitar
                ? 'Riff trasladado a la guitarra una octava arriba.'
                : 'Adapté las notas al registro del bajo.',
            );
          }
          project.bass = value;
          refresh(true);
        } else project[k] = value;
        showStyle();
        draw();
      };
    });
  }
  function mix() {
    return (pcm ??= Sound.mix(tl, recorded() ? audio : null, project.offset));
  }
  function pause() {
    if (player) {
      position = Math.min(tl.duration, player.time());
      player.stop();
      player = null;
      cancelAnimationFrame(raf);
    }
    $('hearRiff').querySelector('span').textContent = 'Reproducir';
    icon($('hearRiff').firstElementChild, 'play');
    icon($('play').firstElementChild, 'play');
    $('play').setAttribute('aria-label', 'Reproducir');
  }
  function play() {
    if (player) {
      pause();
      draw();
      return;
    }
    if (initial || position >= tl.duration - 0.005) position = 0;
    initial = false;
    Sound.stopPreview();
    $('hearRiff').querySelector('span').textContent = 'Pausar';
    icon($('hearRiff').firstElementChild, 'pause');
    player = Sound.play(mix(), position, muted);
    transport.paint();
    icon($('play').firstElementChild, 'pause');
    $('play').setAttribute('aria-label', 'Pausar');
    function tick() {
      position = Math.min(tl.duration, player.time());
      draw();
      if (position >= tl.duration) {
        pause();
        if (looping) {
          position = 0;
          play();
        }
        return;
      }
      raf = requestAnimationFrame(tick);
    }
    tick();
  }
  $('play').onclick = $('preview').onclick = play;
  $('mute').onclick = () => {
    muted = !muted;
    if (muted) Sound.stopPreview();
    if (tab === 'notes') drawGrid();
    player?.mute(muted);
    $('mute').title = muted ? 'Activar sonido' : 'Silenciar';
    $('mute').setAttribute('aria-label', $('mute').title);
    icon($('mute').firstElementChild, muted ? 'mute' : 'sound');
  };
  $('restart').onclick = () => {
    const running = !!player;
    pause();
    initial = false;
    position = 0;
    draw();
    if (running) play();
  };
  let resume = false;
  $('seek').oninput = () => {
    resume ||= !!player;
    pause();
    initial = false;
    position = Number($('seek').value);
    draw();
  };
  $('seek').onchange = () => {
    if (resume) play();
    resume = false;
  };
  $('expand').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await $('preview').parentNode.requestFullscreen();
    } catch {
      toast('Pantalla completa no disponible.');
    }
  };
  document.addEventListener('keydown', (e) => {
    if (
      $('studio').hidden ||
      e.code !== 'Space' ||
      e.target.matches('button, input, textarea, select, a') ||
      document.querySelector('dialog[open]')
    )
      return;
    e.preventDefault();
    play();
  });
  function saveUndo() {
    undo.push({
      steps: project.steps.slice(),
      accompaniment: project.accompaniment?.slice(),
      selected,
      tempo: project.tempo,
      title: project.title,
      artist: project.artist,
      offset: project.offset,
      recording: filename,
      bass: project.bass,
      band: project.band,
      introBeats: project.introBeats,
      pedals: { ...project.pedals },
    });
    if (undo.length > 50) undo.shift();
  }
  function move(to) {
    pause();
    initial = false;
    selected = clamp(to, 0, project.steps.length - 1);
    position = tl.start + tl.step * selected;
    drawGrid();
    draw();
  }
  function edited(to = selected) {
    pause();
    selected = clamp(to, 0, project.steps.length - 1);
    refresh();
    move(to);
  }
  $('undo').onclick = () => {
    const item = undo.pop();
    if (!item) return;
    project.steps = item.steps;
    project.accompaniment = item.accompaniment;
    project.tempo = item.tempo;
    project.title = item.title;
    project.artist = item.artist;
    project.bass = item.bass;
    project.band = item.band;
    project.introBeats = item.introBeats;
    project.pedals = item.pedals;
    if (filename === item.recording) project.offset = item.offset;
    showStyle();
    edited(item.selected);
  };
  $('prev').onclick = () => move((currentBar() - 1) * 16);
  $('next').onclick = () => move((currentBar() + 1) * 16);
  $('addBar').onclick = () => {
    saveUndo();
    const at = (currentBar() + 1) * 16;
    project.steps.splice(at, 0, ...Array(16).fill(null));
    project.accompaniment?.splice(at, 0, ...Array(16).fill(null));
    edited(at);
  };
  $('duplicate').onclick = () => {
    saveUndo();
    const at = (currentBar() + 1) * 16;
    project.steps.splice(at, 0, ...project.steps.slice(at - 16, at));
    project.accompaniment?.splice(at, 0, ...project.accompaniment.slice(at - 16, at));
    edited(at);
  };
  $('removeBar').onclick = () => {
    saveUndo();
    const at = currentBar() * 16;
    project.steps.splice(at, 16);
    project.accompaniment?.splice(at, 16);
    edited(Math.min(at, project.steps.length - 16));
  };
  $('clear').onclick = () => {
    saveUndo();
    project.steps[selected] = null;
    edited();
  };
  for (const n of ['-', ...Array.from({ length: 21 }, (_, i) => String(i)), 'x'])
    $('fret').add(new Option(n === '-' ? 'Silencio' : n === 'x' ? 'Apagado' : n, n));
  const hearNote = () => {
    const n = tl.notes.find((note) => note.index === selected);
    if (n && !muted) Sound.audition(n, project, n.length);
  };
  $('listen').onclick = () => {
    pause();
    hearNote();
  };
  $('hold').add(new Option('Auto', 0));
  for (const chord of Object.keys(Score.shapes)) $('chord').add(new Option(chord, chord));
  $('chord').onchange = $('stroke').onchange = () => {
    saveUndo();
    const chord = $('chord').value;
    const previous = project.steps[selected];
    const note = { ...previous };
    if (chord) {
      Object.assign(note, {
        chord,
        stroke: $('stroke').value,
        string: Score.shapes[chord].first,
        fret: Score.shapes[chord].frets[0],
        tech: '',
      });
      if (note.change) note.change = chord;
      delete note.slideFrom;
      delete note.pair;
    } else {
      delete note.chord;
      delete note.stroke;
      delete note.rhythm;
    }
    project.steps[selected] = note;
    edited();
    hearNote();
  };
  for (let i = 1; i <= 64; i++) {
    const beats = i / 4;
    $('hold').add(new Option(beats + (beats === 1 ? ' pulso' : ' pulsos'), i));
  }
  for (const id of ['hold', 'bend', 'release', 'vibrato']) {
    $(id).onchange = () => {
      if (!project.steps[selected]) return;
      saveUndo();
      const n = { ...project.steps[selected] };
      for (const key of ['hold', 'bend']) {
        if (+$(key).value) n[key] = +$(key).value;
        else delete n[key];
      }
      if ($('release').checked && n.bend) n.release = true;
      else delete n.release;
      if ($('vibrato').checked) n.vibrato = true;
      else delete n.vibrato;
      project.steps[selected] = n;
      edited();
      hearNote();
    };
  }
  $('pitch').onchange = () => {
    if ($('pitch').value === '-') {
      editNote(0, '-', '');
      return;
    }
    const n = RiffImport.fingering(
      +$('pitch').value,
      Number(project.steps[selected]?.fret) || 5,
      project.bass,
    );
    editNote(n.string, n.fret, $('tech').value);
  };
  function editNote(string, fret, tech) {
    saveUndo();
    const note =
      fret === '-'
        ? null
        : { ...project.steps[selected], string, fret: fret === 'x' ? 'x' : Number(fret), tech };
    if (
      note?.chord &&
      (string !== Score.shapes[note.chord].first || note.fret !== Score.shapes[note.chord].frets[0])
    ) {
      delete note.chord;
      delete note.stroke;
      delete note.rhythm;
    }
    project.steps[selected] = note;
    edited();
    hearNote();
  }
  for (const id of ['string', 'fret', 'tech'])
    $(id).onchange = () => editNote($('string').selectedIndex, $('fret').value, $('tech').value);
  function drawGrid() {
    const bar = currentBar(),
      n = project.steps[selected];
    $('prev').disabled = bar === 0;
    $('next').disabled = bar + 1 === bars();
    $('addBar').disabled = $('duplicate').disabled = bars() >= Score.maxBars;
    $('trim').disabled = $('removeBar').disabled = bars() === 1;
    $('undo').disabled = !undo.length;
    $('clear').disabled = !n;
    $('barLabel').textContent = 'Compás ' + (bar + 1) + ' de ' + bars();
    $('string').selectedIndex = n?.string ?? 2;
    $('fret').value = n?.fret ?? '-';
    $('tech').value = n?.tech ?? '';
    $('tech').disabled = !n || !!n.chord;
    $('strumming').hidden = !Score.isGuitar(project.bass);
    $('chord').value = n?.chord || '';
    $('stroke').value = n?.stroke || 'down';
    $('stroke').disabled = !n?.chord;
    const { strings, openMidi } = Score.tuning(project.bass);
    const pitched = n && n.fret !== 'x';
    $('pitch').value = pitched ? openMidi[n.string] + n.fret : '-';
    $('hold').disabled = $('bend').disabled = $('vibrato').disabled = !pitched;
    $('release').disabled = !pitched || !n.bend;
    $('listen').disabled = !n || muted;
    if (n?.hold > 64 && !Array.from($('hold').options).some((opt) => +opt.value === n.hold))
      $('hold').add(new Option(n.hold / 4 + ' pulsos', n.hold));
    $('hold').value = n?.hold || 0;
    $('bend').value = n?.bend || 0;
    $('vibrato').checked = !!n?.vibrato;
    $('release').checked = !!n?.release;
    const playing = tl.notes.find((note) => note.index === selected);
    $('noteInfo').textContent = recorded()
      ? 'Grabación activa. Activa el sintetizador en Pedales para escuchar los cambios.'
      : playing
        ? 'Duración de ' + playing.length.toFixed(2) + ' s. La nota siguiente termina el sonido.'
        : 'Elige una nota para empezar aquí.';
    const grid = $('roll');
    grid.style.gridTemplateRows = '20px repeat(' + strings.length + ',32px)';
    grid.replaceChildren();
    for (let s = -1; s < strings.length; s++) {
      const label = document.createElement('span');
      label.textContent = strings[s] || '';
      grid.append(label);
      for (let i = 0; i < 16; i++) {
        const pos = bar * 16 + i,
          note = project.steps[pos],
          tone =
            note &&
            Score.tones(note, tl.notes.find((part) => part.index === pos)?.length).find(
              (part) => part.string === s,
            ),
          on = !!tone;
        const cell = document.createElement(s < 0 ? 'span' : 'button');
        cell.dataset.pos = pos;
        if (pos === selected) cell.className = on ? 'selected' : 'current';
        if (on && note.bend && selected !== pos) cell.classList.add('bent');
        const prev = tl.notes[Score.locate(tl.notes, tl.start + pos * tl.step)];
        if (!note && prev?.hold && prev.string === s && pos < prev.index + prev.hold)
          cell.classList.add('tail');
        cell.textContent =
          s < 0 ? (i % 4 ? '·' : i / 4 + 1) : on ? (tone.dead ? '×' : tone.fret) : '';
        if (s >= 0)
          cell.setAttribute(
            'aria-label',
            'Paso ' + (i + 1) + ', ' + strings[s] + (on ? ' ' + tone.fret : ''),
          );
        cell.onclick = () => {
          move(pos);
          if (s >= 0 && !on) editNote(s, note?.fret ?? 5, note?.tech ?? '');
          else if (note) hearNote();
        };
        grid.append(cell);
      }
    }
  }
  $('band').onchange = () => {
    project.band = tl.band = $('band').checked;
    changeTone();
  };
  function showSong() {
    $('bandOption').hidden = !tl.rhythmNotes.length && !tl.notes.some((n) => n.change);
    $('band').checked = !!project.band;
    $('tempo').value = project.tempo;
    $('bars').value = bars();
    $('summary').textContent =
      tl.notes.length +
      (tl.notes.length === 1 ? ' nota · ' : ' notas · ') +
      bars() +
      (bars() === 1 ? ' compás · ' : ' compases · ') +
      tl.duration.toFixed(2) +
      ' segundos';
    $('audioLabel').textContent = filename || 'Añadir audio';
    $('audioHint').textContent = audio
      ? 'Ajusta el primer pulso, el tempo y los compases antes de detectar notas en una pista aislada.'
      : 'El sintetizador está activo. Puedes sustituirlo con una grabación.';
    $('waveform').hidden = !audio;
    const choices = $('presets').children;
    Score.presets.forEach((_, i) =>
      choices[i].setAttribute(
        'aria-pressed',
        JSON.stringify(project.steps) === JSON.stringify(Score.preset(i).steps),
      ),
    );
    if (audio) showAudio();
  }
  function replaceRiff(steps, tempo, title, preset) {
    pause();
    saveUndo();
    delete project.band;
    delete project.accompaniment;
    delete project.introBeats;
    if (preset) {
      if (Score.isGuitar(preset.bass) || Score.isGuitar(project.bass)) project.bass = preset.bass;
      project.pedals = preset.pedals;
      if (audio) $('synthOnly').checked = true;
    }
    project.steps = steps;
    if (preset) project.artist = 'Fretcut';
    if (tempo) project.tempo = tempo;
    if (title !== undefined) project.title = title;
    refresh(true);
    showStyle();
  }
  Score.presets.forEach((p, i) => {
    const b = document.createElement('button');
    b.textContent = p.title;
    b.onclick = () => {
      const preset = Score.preset(i);
      replaceRiff(preset.steps, p.tempo, p.title, preset);
    };
    $('presets').append(b);
  });
  $('blank').onclick = () => {
    replaceRiff(Array(16).fill(null), project.tempo, 'Sin título');
    changeTab('notes');
  };
  $('tempo').onchange = () => {
    pause();
    saveUndo();
    project.tempo = clamp(Math.round(+$('tempo').value || project.tempo), 40, 240);
    refresh(true);
  };
  $('bars').onchange = () => {
    const n = clamp(Math.round(+$('bars').value || bars()), 1, Score.maxBars);
    pause();
    saveUndo();
    if (n > bars()) project.steps.push(...Array(16 * (n - bars())).fill(null));
    else project.steps.length = n * 16;
    if (project.accompaniment) {
      const arr = project.accompaniment;
      const end = arr.length;
      arr.length = 16 * n;
      if (arr.length > end) arr.fill(null, end);
    }
    refresh(true);
  };
  function trimRange() {
    const first = Number($('firstBar').value),
      last = Number($('lastBar').value);
    const valid =
      Number.isInteger(first) &&
      Number.isInteger(last) &&
      first >= 1 &&
      last <= bars() &&
      first <= last;
    const offset = project.offset + (first - 1) * 16 * tl.step;
    const reason = !valid
      ? 'Elige un rango entre 1 y ' + bars() + '.'
      : audio && offset >= audio.duration
        ? 'Este fragmento comienza después del final del audio.'
        : '';
    $('trimInfo').textContent =
      reason || ((last - first + 1) * 16 * tl.step + tl.start).toFixed(2) + ' segundos';
    $('applyTrim').disabled = !!reason;
    return { first, last, offset, reason };
  }
  $('trim').onclick = () => {
    pause();
    $('firstBar').max = $('lastBar').max = bars();
    $('firstBar').value = currentBar() + 1;
    $('lastBar').value = bars();
    trimRange();
    $('trimDialog').showModal();
  };
  $('firstBar').oninput = $('lastBar').oninput = trimRange;
  $('applyTrim').onclick = () => {
    const { first, last, offset, reason } = trimRange();
    if (reason) return;
    saveUndo();
    if (audio) project.offset = offset;
    project.steps = project.steps.slice((first - 1) * 16, last * 16);
    if (project.accompaniment)
      project.accompaniment = project.accompaniment.slice((first - 1) * 16, last * 16);
    $('trimDialog').close();
    refresh(true);
  };
  $('paste').onclick = () => {
    pause();
    $('tabError').textContent = '';
    $('tabDialog').showModal();
    $('tabText').focus();
  };
  $('applyTab').onclick = () => {
    try {
      const steps = Score.parseTab($('tabText').value, +$('resolution').value, project.bass);
      replaceRiff(steps);
      $('tabDialog').close();
    } catch (e) {
      $('tabError').textContent = e.message;
    }
  };
  function fileInput(button, id, handler) {
    $(button).onclick = () => {
      pause();
      $(id).click();
    };
    $(id).onchange = async () => {
      const file = $(id).files[0];
      $(id).value = '';
      if (!file) return;
      $(button).disabled = true;
      try {
        await handler(file);
        library.persist();
      } catch (e) {
        toast(e.message || 'No se pudo leer el archivo.');
      } finally {
        $(button).disabled = false;
      }
    };
  }
  fileInput('importFile', 'riffFile', async (file) => {
    if (file.size > 8e6) throw Error('Elige un archivo MIDI o TAB de menos de 8 MB.');
    const opened = version;
    const title = file.name.replace(/\.[^.]+$/, '').slice(0, 70);
    const m = /\.midi?$/i.test(file.name)
      ? RiffImport.midi(await file.arrayBuffer(), project.bass)
      : { steps: Score.parseTab(await file.text(), 16, project.bass) };
    if (opened !== version) return;
    replaceRiff(m.steps, m.tempo, title);
    toast(m.message || 'Riff importado. Puedes ajustar las notas y el tempo.');
  });
  let peaks = [];
  function showAudio() {
    const max = Math.min(3600, audio.duration - 0.001);
    $('offset').max = $('start').max = max;
    $('offset').value = $('start').value = project.offset.toFixed(3);
    const w = $('wave'),
      ctx = w.getContext('2d');
    const units = w.width / audio.duration,
      x = project.offset * units;
    ctx.clearRect(0, 0, w.width, w.height);
    ctx.fillStyle = '#ffc26420';
    ctx.fillRect(x - tl.start * units, 0, tl.duration * units, w.height);
    peaks.forEach((p, i) => {
      ctx.fillStyle =
        i * 4 >= x && i * 4 < x + (tl.duration - tl.start) * units ? '#ffc264' : '#827b8d';
      ctx.fillRect(i * 4, 60 - p, 2, 2 * p);
    });
    ctx.fillStyle = '#ffe6ab';
    ctx.fillRect(x, 0, 3, w.height);
    const gap = project.offset + tl.duration - tl.start - audio.duration;
    $('audioStatus').textContent =
      gap > 0.01
        ? 'Los últimos ' +
          gap.toFixed(2) +
          ' segundos quedarán en silencio. Ajusta el primer pulso o acorta el riff.'
        : 'Duración del audio ' + time(audio.duration);
  }
  function setOffset(v) {
    pause();
    pcm = null;
    project.offset = clamp(v, 0, Math.max(0, Math.min(audio.duration - 0.001, 3600)));
    showAudio();
    transport.update();
    initial = true;
    position = tl.start;
    draw();
  }
  $('offset').onchange = () => setOffset(+$('offset').value);
  $('start').oninput = () => setOffset(+$('start').value);
  fileInput('addAudio', 'music', async (file) => {
    if (file.size > 160e6) throw Error('Elige un audio de menos de 160 MB.');
    const opened = version;
    const bytes = await file.arrayBuffer();
    const decoded = await Sound.context().decodeAudioData(bytes.slice(0));
    if (opened !== version) return;
    attachAudio(decoded, bytes, file.name);
    setOffset(project.offset);
    showSong();
  });
  function attachAudio(decoded, bytes, name) {
    recording = bytes;
    expectedFile = name;
    filename = name;
    audio = decoded;
    const samples = decoded.getChannelData(0);
    peaks = Array.from({ length: 250 }, (_, i) => {
      let peak = 0;
      for (
        let j = Math.floor((i * samples.length) / 250);
        j < ((i + 1) * samples.length) / 250;
        j += 4
      )
        peak = Math.max(peak, Math.abs(samples[j]));
      return clamp(peak * 59, 1, 59);
    });
    $('synthOnly').checked = false;
  }
  $('detect').onclick = () => {
    try {
      const steps = RiffImport.detect(
        audio.getChannelData(0),
        project.offset,
        project.tempo,
        project.steps.length,
        project.bass,
      );
      replaceRiff(steps, null, filename.replace(/\.[^.]+$/, '').slice(0, 70));
      changeTab('notes');
      toast('Detecté ' + tl.notes.length + ' notas. Revisa el resultado o deshaz los cambios.');
    } catch (e) {
      toast(e.message);
    }
  };
  $('removeAudio').onclick = () => {
    pause();
    audio = null;
    recording = null;
    expectedFile = '';
    filename = '';
    project.offset = 0;
    refresh(true);
  };
  function download(blob, name) {
    if (nativeBridge)
      return saveNative(blob, name)
        .then((saved) => {
          if (saved) toast('Archivo guardado.');
        })
        .catch((e) => toast(e.message || String(e)));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  $('save').onclick = () => {
    download(
      new Blob([JSON.stringify({ ...project, audioFile: expectedFile }, null, 2)], {
        type: 'application/json',
      }),
      slug() + '.riff.json',
    );
    if (audio) toast('Vuelve a adjuntar tu grabación al abrir el proyecto.');
  };
  fileInput('open', 'projectFile', async (file) => {
    if (file.size > 2e6) throw Error('Elige un proyecto de Fretcut de menos de 2 MB.');
    const data = JSON.parse(await file.text());
    Score.validate(data);
    await library.switchTo(data);
  });
  document
    .querySelectorAll('[data-close]')
    .forEach((b) => (b.onclick = () => b.closest('dialog').close()));
  function exportView(which) {
    for (const id of ['exportOptions', 'busy', 'ready']) $(id).hidden = which !== id;
  }
  $('export').onclick = () => {
    Sound.stopPreview();
    pause();
    exportView('exportOptions');
    $('videoError').textContent = '';
    $('spec').textContent =
      '9:16 vertical · 30 fps · ' +
      tl.duration.toFixed(2) +
      ' segundos · ' +
      (recorded() ? 'Grabación' : 'Sintetizador');
    $('exportDialog').showModal();
  };
  $('exportDialog').onclose = () => {
    controller?.abort();
    $('result').pause();
    $('result').removeAttribute('src');
    if (videoURL) URL.revokeObjectURL(videoURL);
    $('download').onclick = null;
    videoURL = null;
  };
  $('render').onclick = async () => {
    const operation = new AbortController();
    controller = operation;
    $('videoError').textContent = '';
    const progress = (f) => {
      $('progress').value = f;
      $('percent').textContent = 'Procesando ' + Math.floor(f * 100) + '%';
    };
    exportView('busy');
    progress(0);
    try {
      const blob = await Video.render(
        project,
        tl,
        $('silent').checked ? null : mix(),
        +$('quality').value,
        progress,
        operation.signal,
      );
      operation.signal.throwIfAborted();
      if (!blob.size) throw Error('Prueba con la resolución HD o un riff más corto.');
      videoURL = URL.createObjectURL(blob);
      $('result').src = videoURL;
      $('download').href = videoURL;
      if (nativeBridge)
        $('download').onclick = (e) => {
          e.preventDefault();
          download(blob, $('download').download);
        };
      const extension = blob.type === 'video/mp4' ? 'mp4' : 'webm';
      $('download').download = slug() + '.' + extension;
      $('download').textContent =
        'Descargar ' + extension.toUpperCase() + ' · ' + (blob.size / 1e6).toFixed(1) + ' MB';
      exportView('ready');
    } catch (e) {
      if (operation.signal.aborted) return;
      $('videoError').textContent = 'Error al exportar. ' + e.message;
      exportView('exportOptions');
    } finally {
      if (controller === operation) controller = null;
    }
  };
  const stopEditing = () => {
    pause();
    Sound.stopPreview();
  };
  const library = projectLibrary({
    icon,
    toast,
    pause: stopEditing,
    embedded: embedded ? project : null,
    snapshot: () => ({
      song: project,
      recording,
      audioName: expectedFile,
      synthOnly: $('synthOnly').checked,
    }),
    restore(next, nextTab, { decoded, bytes, name, synthOnly }) {
      version++;
      project = next;
      undo = [];
      audio = null;
      recording = null;
      filename = '';
      expectedFile = typeof name === 'string' ? name : '';
      if (decoded) attachAudio(decoded, bytes, name);
      $('synthOnly').checked = synthOnly;
      if (looping) $('loop').click();
      changeTab('style');
      showStyle();
      refresh(true);
      changeTab(nextTab);
      if (expectedFile && !decoded)
        toast('Vuelve a adjuntar ' + expectedFile + ' para usar tu grabación.');
    },
  });
  connectDesktop((next) => library.switchTo(next), toast, stopEditing);
  document.fonts.ready.then(() => {
    if (!$('studio').hidden) draw();
  });
})();
