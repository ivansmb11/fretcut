const nativeBridge = globalThis.webkit?.messageHandlers?.fretcut;
async function saveNative(blob, name) {
  const send = (message) => nativeBridge.postMessage(message);
  const id = await send({ action: 'save', name });
  if (!id) return false;
  try {
    const size = 768 * 1024;
    for (let i = 0; i < blob.size; i += size) {
      const chunk = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob.slice(i, i + size));
      });
      await send({ action: 'write', id, chunk });
    }
    await send({ action: 'finish', id });
    return true;
  } catch (e) {
    await send({ action: 'discard', id }).catch(() => {});
    throw e;
  }
}
function projectFromDraft(score, draft) {
  const { instrument: bass, title, bpm: tempo, bars, events, pedals } = draft;
  if (!Number.isInteger(bars) || bars < 1 || bars > 128 || !Array.isArray(events) || !events.length)
    throw Error('Duración o notas no válidas.');
  const steps = Array(16 * bars).fill(null);
  for (const event of events) {
    const { step, string, fret, chord, stroke, hold, bend, vibrato, slideFrom, release } = event;
    if (!Number.isInteger(step) || step < 0 || step >= steps.length || steps[step])
      throw Error('Se repite una posición o queda fuera del arreglo.');
    if (chord && (!Object.hasOwn(score.shapes, chord) || !score.isGuitar(bass)))
      throw Error('Acorde no disponible.');
    if (!chord && !Number.isInteger(string)) throw Error('Falta la cuerda de una nota.');
    const shape = chord ? score.shapes[chord] : null;
    steps[step] = {
      string: shape ? shape.first : string - 1,
      fret: shape ? shape.frets[0] : fret,
      tech: '',
      hold,
      bend,
      vibrato,
      release,
      slideFrom,
      chord,
      stroke,
    };
  }
  return score.validate({
    ...score.preset(3),
    bass,
    title,
    tempo,
    steps,
    pedals,
    artist: 'Fretcut',
    theme: 'stage',
    intro: false,
  });
}
function connectDesktop(open, toast) {
  const $ = (id) => document.getElementById(id);
  if (!nativeBridge) {
    $('compose').hidden = true;
    return;
  }
  const dialog = $('aiDialog'),
    prompt = $('prompt'),
    status = $('aiStatus'),
    error = $('aiError');
  let provider = 'codex',
    session = '',
    draft = null,
    timer;
  const message = (action, data = {}) => nativeBridge.postMessage({ action, ...data });
  const fail = (e) => (error.textContent = e.message || String(e));
  $('compose').onclick = () => {
    dialog.showModal();
    prompt.focus();
    if (session) poll(session);
  };
  $('services')
    .querySelectorAll('button')
    .forEach(
      (b) =>
        (b.onclick = () => {
          provider = b.dataset.provider;
          for (const item of $('services').children) item.setAttribute('aria-pressed', item === b);
          $('ask').querySelector('span').textContent =
            provider === 'codex' ? 'Abrir Codex' : 'Abrir Claude Code';
        }),
    );
  async function poll(id) {
    clearTimeout(timer);
    if (!dialog.open || id !== session) return;
    try {
      const data = await message('poll', { id });
      if (id !== session) return;
      if (data) {
        draft = projectFromDraft(Score, data);
        $('aiPreview').querySelector('p').textContent =
          draft.title +
          ' · ' +
          draft.tempo +
          ' BPM · ' +
          draft.steps.length / 16 +
          ' compases. Al abrirlo sustituirás el proyecto actual.';
        $('aiPreview').hidden = false;
        status.textContent = 'Arreglo recibido';
        error.textContent = '';
        session = '';
        return;
      }
    } catch (e) {
      fail(e);
    }
    if (id === session) timer = setTimeout(() => poll(id), 1100);
  }
  dialog.onclose = () => clearTimeout(timer);
  $('ask').onclick = async () => {
    error.textContent = '';
    if (!prompt.value.trim()) {
      prompt.focus();
      fail('Describe la música que quieres crear.');
      return;
    }
    $('ask').disabled = true;
    $('aiPreview').hidden = true;
    status.textContent = '';
    try {
      session = await message('compose', { provider, prompt: prompt.value.trim() });
      status.textContent =
        'En Terminal, revisa la petición y autoriza create_riff. Puedes cerrar este diálogo y volver después.';
      poll(session);
    } catch (e) {
      fail(e);
    } finally {
      $('ask').disabled = false;
    }
  };
  $('useSong').onclick = () => {
    if (draft) {
      open(draft);
      dialog.close();
      $('aiPreview').hidden = true;
      draft = null;
      toast('Arreglo abierto.');
    }
  };
}
if (typeof module !== 'undefined') module.exports = projectFromDraft;
