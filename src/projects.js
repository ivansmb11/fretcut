// Project IDs identify local copies. Opening a .riff.json never writes back to
// the imported file. Keep recordings in their own store to avoid copying large
// audio buffers on every edit.
function projectStore(factory) {
  const ready = new Promise((resolve, reject) => {
    const req = (factory ?? globalThis.indexedDB).open('fretcut-studio', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('songs', { keyPath: 'id' });
      req.result.createObjectStore('recordings');
    };
    req.onsuccess = () => resolve(req.result);
    req.onblocked = req.onerror = () => reject(Error('Almacenamiento local no disponible.'));
  });
  async function transact(mode, run) {
    const db = await ready;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['songs', 'recordings'], mode);
      const req = run(tx.objectStore('songs'), tx.objectStore('recordings'));
      tx.oncomplete = () => resolve(req?.result);
      tx.onabort = () => reject(tx.error || Error('Error de almacenamiento.'));
    });
  }
  return {
    list: () => transact('readonly', (s) => s.getAll()),
    audio: (id) => transact('readonly', (_, a) => a.get(id)),
    write: (row, recording) =>
      transact('readwrite', (s, a) => {
        if (recording === null) a.delete(row.id);
        else if (recording !== undefined) a.put(recording, row.id);
        return s.put(row);
      }),
    remove: (id) =>
      transact('readwrite', (s, a) => {
        a.delete(id);
        return s.delete(id);
      }),
  };
}

function blankProject(score, { name, instrument, bpm, bars }) {
  return score.validate({
    ...score.preset(3),
    title: name.trim() || 'Sin título',
    artist: '',
    bass: instrument,
    pedals: { ...score.clean },
    tempo: bpm,
    theme: 'stage',
    intro: false,
    steps: Array(16 * bars).fill(null),
  });
}
function filterProjects(rows, query) {
  const fold = (s) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  return rows
    .filter(({ song }) => fold(song.title + ' ' + song.artist).includes(fold(query)))
    .sort((a, b) => b.updated - a.updated);
}
function projectLibrary({ icon, pause, snapshot, restore, toast, embedded }) {
  const $ = (id) => document.getElementById(id);
  const vault = projectStore();
  const rows = new Map(),
    sessionAudio = new Map();
  let current = null,
    saving = Promise.resolve(),
    previous = '',
    previousAudio = null,
    busy = false,
    temporary = false,
    removeId;
  let sequence = 0;
  const names = new Map(
    Array.from(document.querySelectorAll('[data-bass]'), (b) => [
      b.dataset.bass,
      b.querySelector('span').textContent,
    ]),
  );
  $('newKind').replaceChildren(...Array.from(names, ([value, label]) => new Option(label, value)));
  function state(text, bad = false) {
    $('localState').textContent = text;
    $('localState').dataset.state = bad ? 'error' : 'ok';
  }
  function memoryOnly() {
    temporary = true;
    $('storageHint').textContent =
      'El almacenamiento está bloqueado. Guarda una copia de cada proyecto antes de salir de Fretcut.';
    state('Solo en memoria', true);
  }
  const ready = vault
    .list()
    .then((data) => {
      for (const row of data) {
        try {
          row.song = Score.validate(row.song);
          rows.set(row.id, row);
        } catch {
          /* preserve unreadable entries on disk */
        }
      }
    })
    .catch(memoryOnly);

  function save(force = false) {
    if (!current) return saving;
    const { song, recording, audioName, synthOnly } = snapshot();
    const json = JSON.stringify({ song, audioName, synthOnly });
    if (!force && previous === json && previousAudio === recording) return saving;
    const update = previousAudio !== recording;
    const row = { ...JSON.parse(json), id: current, updated: Date.now() };
    const serial = ++sequence;
    previous = json;
    previousAudio = recording;
    rows.set(row.id, row);
    if (temporary) {
      if (update) sessionAudio.set(row.id, recording);
      state('Solo en memoria', true);
      return saving;
    }
    state('Guardando…');
    const write = (bytes) => vault.write(row, bytes);
    // If the previous transaction failed, retry the audio as well as the
    // score so that a later title edit cannot hide a failed attachment.
    saving = saving
      .then(
        () => write(update ? recording : undefined),
        () => write(recording),
      )
      .then(() => {
        if (serial === sequence) state('Guardado local');
      })
      .catch(() => {
        if (serial === sequence) {
          previous = '';
          previousAudio = null;
          state('Error al guardar', true);
        }
        throw Error(
          'No se pudo guardar el borrador. Guarda una copia o libera espacio antes de cambiar de canción.',
        );
      });
    return saving;
  }
  const persist = () => {
    if (current && !busy) save().catch((e) => toast(e.message));
  };
  // An event may also be a transport click. The snapshot check skips unchanged projects.
  for (const event of ['click', 'input', 'change']) document.addEventListener(event, persist);
  window.addEventListener('pagehide', persist);
  function showHome(on) {
    document.body.classList.toggle('browsing', on);
    $('home').hidden = !on;
    $('studio').hidden = on;
    $('createProject').hidden = !on;
    $('library').classList.remove('open');
    $('mobileGuitar').setAttribute('aria-expanded', 'false');
    if (on) {
      $('projectSearch').value = '';
      paintRecent();
      $('homeTitle').focus();
    }
    window.scrollTo(0, 0);
  }

  async function switchTo(next, id = null, tab = 'style') {
    if (busy) return false;
    busy = true;
    pause();
    try {
      await ready;
      await save();
      if (!next) {
        current = null;
        previous = '';
        previousAudio = null;
        showHome(true);
        return true;
      }
      const row = id ? rows.get(id) : null;
      const bytes = row?.audioName
        ? temporary
          ? sessionAudio.get(id)
          : await vault.audio(id)
        : null;
      const data = Score.validate(next);
      const decoded = bytes ? await Sound.context().decodeAudioData(bytes.slice(0)) : null;
      current = id || crypto.randomUUID();
      previous = '';
      previousAudio = bytes || null;
      showHome(false);
      restore(data, tab, {
        decoded,
        bytes,
        name: row?.audioName || next.audioFile || '',
        synthOnly: row?.synthOnly || false,
      });
      await save(true);
      return true;
    } catch (e) {
      toast(e.message || 'No se pudo abrir la canción.');
      return false;
    } finally {
      busy = false;
    }
  }

  function node(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
  }
  function glyph(key) {
    const el = node('i');
    icon(el, key);
    return el;
  }
  function cover(song, sample) {
    const canvas = node('canvas');
    canvas.width = sample ? 330 : 660;
    canvas.height = 300;
    const ctx = canvas.getContext('2d');
    const colors = Reel.backdrop[song.theme];
    const fill = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    colors.forEach((color, i) => fill.addColorStop(i / (colors.length - 1), color));
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(sample ? -0.48 : -0.19);
    const w = sample ? 462 : 674;
    const guitar = node('canvas');
    guitar.width = 640;
    guitar.height = 180;
    Reel.thumbnail(guitar.getContext('2d'), song.bass);
    ctx.drawImage(guitar, sample ? -315 : -w / 2, (-w * 90) / 640, w, (w * 180) / 640);
    ctx.restore();
    canvas.setAttribute('aria-hidden', 'true');
    return canvas;
  }
  function card(song, id) {
    const sample = !id;
    const button = node('button', sample ? 'sample' : 'cardMain');
    const caption = node('div', 'cardCaption');
    const title = song.title || 'Sin título';
    caption.append(
      node('strong', '', title),
      node(
        'span',
        '',
        [sample ? '' : song.artist, names.get(song.bass), song.tempo + ' BPM']
          .filter(Boolean)
          .join(' · '),
      ),
    );
    button.append(cover(song, sample), caption);
    button.onclick = () => switchTo(song, id);
    if (sample) return button;
    const tile = node('article', 'projectCard');
    const footer = node('div', 'cardFoot');
    const date = new Date(rows.get(id).updated);
    const when = date.toLocaleString('es-MX', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
    const del = node('button');
    del.title = 'Quitar de Mis proyectos';
    del.setAttribute('aria-label', 'Quitar ' + title);
    del.append(glyph('trash'));
    del.onclick = () => {
      removeId = id;
      $('removeInfo').textContent =
        'Se eliminará la copia local de «' +
        title +
        '» y su audio guardado. Los archivos que exportaste se conservarán.';
      $('removeDialog').showModal();
    };
    footer.append(
      node('span', '', when + ' · ' + Math.round(Score.timeline(song).duration) + ' s'),
      del,
    );
    tile.append(button, footer);
    return tile;
  }
  function begin() {
    pause();
    $('newForm').reset();
    $('newDialog').showModal();
    $('newName').focus();
  }
  function paintRecent() {
    const query = $('projectSearch').value;
    const results = filterProjects([...rows.values()], query);
    const list = $('recent');
    list.replaceChildren();
    for (const row of results) list.append(card(row.song, row.id));
    $('noMatch').hidden = !query.trim() || !!results.length;
    if (!query.trim()) {
      const add = node('button', 'startCard');
      add.append(
        glyph('plus'),
        node('span', '', 'Nuevo proyecto'),
        node('small', '', 'Elige instrumento, tempo y compases'),
      );
      add.onclick = begin;
      list.append(add);
    }
  }
  $('projectSearch').oninput = paintRecent;
  $('removeProject').onclick = async () => {
    const id = removeId;
    try {
      if (!temporary) await vault.remove(id);
      sessionAudio.delete(id);
      rows.delete(id);
      paintRecent();
      $('removeDialog').close();
    } catch {
      toast('No se pudo quitar el proyecto.');
    }
  };
  $('newForm').onsubmit = (e) => {
    e.preventDefault();
    const song = blankProject(Score, {
      name: $('newName').value,
      instrument: $('newKind').value,
      bpm: +$('newTempo').value,
      bars: +$('newBars').value,
    });
    $('newDialog').close();
    switchTo(song, null, 'notes');
  };
  $('createProject').onclick = begin;
  $('projects').onclick = () => switchTo(null);
  $('examples').replaceChildren(
    ...[
      openingSong(Score),
      { ...Score.preset(3), title: 'Solo eléctrico', theme: 'ocean' },
      { ...Score.preset(1), title: 'Octavas de bajo', theme: 'violet' },
    ].map((song) => card(song)),
  );
  window.projectCommand = (action) => {
    if (busy || document.querySelector('dialog[open]')) return;
    if (action === 'home') return switchTo(null);
    if (action === 'new') return begin();
    if (['open', 'compose', 'save'].includes(action) && (action !== 'save' || current))
      $(action).click();
  };
  if (embedded) switchTo(embedded);
  else {
    showHome(true);
    ready.then(() => {
      if (!current) paintRecent();
    });
  }
  return { switchTo, persist };
}
if (typeof module !== 'undefined') module.exports = { blankProject, filterProjects, projectStore };
