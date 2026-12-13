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
function connectDesktop(open, toast, pause) {
  const $ = (id) => document.getElementById(id);
  if (!nativeBridge) {
    $('compose').hidden = true;
    return;
  }
  const dialog = $('aiDialog'),
    prompt = $('prompt'),
    status = $('aiStatus'),
    error = $('aiError');
  const providers = Array.from($('services').children);
  const send = (action, extra = {}) => nativeBridge.postMessage({ action, ...extra });
  let provider = 'codex',
    account = '',
    session = '',
    timer,
    draft = null,
    busy = '',
    canceled = false;
  const label = {
    connected: 'ChatGPT conectado con Codex',
    signedOut: 'Sesión de ChatGPT pendiente',
    missing: 'Codex no está instalado',
    other: 'Codex usa otro método de acceso',
    failed: 'No se pudo verificar la sesión',
  };
  function update() {
    const chat = provider === 'codex';
    dialog.classList.toggle('busy', !!busy);
    for (const item of providers) {
      item.setAttribute('aria-pressed', item.dataset.provider === provider);
      item.disabled = !!busy;
    }
    $('accountRow').hidden = !chat;
    $('accountState').textContent = label[account] || 'Comprobando sesión…';
    $('accountState').dataset.state = account;
    $('authAction').hidden = !!busy || account === 'connected';
    $('authAction').textContent =
      account === 'signedOut' ? 'Conectar ChatGPT' : 'Volver a comprobar';
    $('aiHelp').textContent = !chat
      ? 'Claude Code se abrirá en Terminal. Autoriza create_riff para recibir aquí el arreglo.'
      : account === 'missing'
        ? 'Instala Codex e inicia sesión con ChatGPT para usar tu suscripción.'
        : account === 'other'
          ? 'Selecciona tu cuenta de ChatGPT en Codex y vuelve a comprobarla.'
          : account === 'signedOut'
            ? 'Inicia sesión una vez en el navegador. Codex gestionará el acceso en esta Mac.'
            : 'Se enviará solo tu descripción. El arreglo se creará aquí con tu suscripción de ChatGPT y contará para su límite de uso.';
    $('ask').querySelector('span').textContent = chat ? 'Generar arreglo' : 'Abrir Claude Code';
    $('ask').disabled = !!busy || (chat && account !== 'connected');
    $('cancelAI').hidden = !busy || busy === 'account' || busy === 'compose';
    $('cancelAI').textContent = busy === 'loginChat' ? 'Cancelar conexión' : 'Cancelar generación';
    $('aiPreview').hidden = !draft;
    prompt.disabled = !!busy;
  }
  const fail = (e) => {
    error.textContent = e.message || String(e);
  };
  async function check() {
    if (busy || provider !== 'codex') return;
    busy = 'account';
    account = '';
    error.textContent = '';
    update();
    try {
      account = await send('account');
    } catch (e) {
      account = 'failed';
      fail(e);
    } finally {
      busy = '';
      update();
      if (dialog.open && account === 'connected') prompt.focus();
    }
  }
  $('authAction').onclick = async () => {
    if (account !== 'signedOut') return check();
    canceled = false;
    busy = 'loginChat';
    status.textContent = 'Termina el inicio de sesión en tu navegador.';
    error.textContent = '';
    update();
    try {
      await send(busy);
      status.textContent = '';
      busy = '';
      await check();
    } catch (e) {
      if (!canceled) fail(e);
      status.textContent = '';
    } finally {
      busy = '';
      update();
    }
  };
  $('compose').onclick = () => {
    pause();
    dialog.showModal();
    if (!busy) prompt.focus();
    if (session && provider === 'claude') poll(session);
    else if (!draft) check();
  };
  for (const item of providers)
    item.onclick = () => {
      if (busy || provider === item.dataset.provider) return;
      provider = item.dataset.provider;
      status.textContent = '';
      error.textContent = '';
      draft = null;
      clearTimeout(timer);
      update();
      if (provider === 'codex') check();
      else if (session) poll(session);
    };
  function preview(data) {
    draft = projectFromDraft(Score, data);
    $('aiPreview').querySelector('p').textContent =
      (draft.title || 'Sin título') +
      ' · ' +
      draft.tempo +
      ' BPM · ' +
      draft.steps.length / 16 +
      ' compases';
    status.textContent = 'Arreglo listo';
    error.textContent = '';
    update();
  }
  async function poll(id) {
    clearTimeout(timer);
    if (!dialog.open || id !== session || provider !== 'claude') return;
    try {
      const data = await send('poll', { id });
      if (id !== session || provider !== 'claude') return;
      if (data) {
        session = '';
        preview(data);
        return;
      }
    } catch (e) {
      fail(e);
    }
    if (id === session) timer = setTimeout(() => poll(id), 1100);
  }
  dialog.onclose = () => clearTimeout(timer);
  $('cancelAI').onclick = async () => {
    canceled = true;
    try {
      await send('cancelChat');
    } catch (e) {
      fail(e);
    }
  };
  $('ask').onclick = async () => {
    const text = prompt.value.trim();
    if (!text) {
      prompt.focus();
      fail('Describe la música que quieres crear.');
      return;
    }
    if (busy) return;
    error.textContent = '';
    draft = null;
    canceled = false;
    const chat = provider === 'codex';
    if (chat) {
      await check();
      if (account !== 'connected' || !dialog.open || provider !== 'codex') return;
    }
    busy = chat ? 'generate' : 'compose';
    status.textContent = chat ? 'Generando el arreglo con ChatGPT…' : 'Abriendo Claude Code…';
    update();
    try {
      const value = await send(busy, { provider, prompt: text });
      if (chat) {
        if (!canceled) {
          preview(value);
          if (!dialog.open) toast('Tu arreglo está listo en Crear con IA.');
        }
      } else {
        session = value;
        status.textContent = 'Esperando el arreglo de Claude Code…';
        poll(session);
      }
    } catch (e) {
      if (!canceled) fail(e);
      status.textContent = '';
    } finally {
      busy = '';
      if (canceled) status.textContent = 'Solicitud cancelada.';
      update();
    }
  };
  $('useSong').onclick = async () => {
    if (!draft) return;
    $('useSong').disabled = true;
    try {
      if (await open(draft)) {
        dialog.close();
        draft = null;
        status.textContent = '';
        prompt.value = '';
        update();
        toast('Proyecto creado.');
      }
    } finally {
      $('useSong').disabled = false;
    }
  };
  update();
}
if (typeof module !== 'undefined') module.exports = projectFromDraft;
