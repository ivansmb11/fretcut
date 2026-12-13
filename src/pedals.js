// The panel edits the same engine settings used by preview and export.
function pedalBoard(onChange) {
  const presets = [
    Score.clean,
    { drive: 32, chorus: 0, delay: 0, reverb: 14 },
    Score.preset(3).pedals,
    { drive: 6, chorus: 48, delay: 46, reverb: 55 },
  ];
  const rigs = document.getElementById('rigs').children;
  let levels = { ...Score.clean };
  const panel = document.getElementById('pedals');
  const controls = [];
  const update = (next) => {
    show(next);
    onChange({ ...levels });
  };
  [...rigs].forEach((b, i) => (b.onclick = () => update(presets[i])));
  for (const [name, label, color] of [
    ['drive', 'Overdrive', '#ffaa4e'],
    ['chorus', 'Chorus', '#7edadd'],
    ['delay', 'Delay', '#b3a3ff'],
    ['reverb', 'Reverb', '#ff89a6'],
  ]) {
    const card = document.createElement('div');
    card.className = 'pedal';
    card.style.setProperty('--paint', color);
    card.innerHTML =
      '<label for="' +
      name +
      '">' +
      label +
      '<output></output></label><input id="' +
      name +
      '" type="range" min="0" max="100" step="1"><button aria-label="Activar o desactivar ' +
      label +
      '"></button>';
    panel.append(card);
    const input = card.querySelector('input'),
      out = card.querySelector('output'),
      button = card.querySelector('button');
    let last = 30;
    function display(amount) {
      out.textContent = amount + '%';
      input.style.setProperty('--amount', out.textContent);
      card.dataset.on = amount > 0;
      button.textContent = amount > 0 ? 'Activo' : 'Inactivo';
      button.setAttribute('aria-pressed', amount > 0);
      if (amount > 0) last = amount;
    }
    input.oninput = () => display(+input.value);
    input.onchange = () => update({ ...levels, [name]: +input.value });
    button.onclick = () => update({ ...levels, [name]: levels[name] ? 0 : last });
    controls.push(() => {
      input.value = levels[name];
      display(levels[name]);
    });
  }
  function show(values) {
    levels = { ...values };
    controls.forEach((update) => update());
    [...rigs].forEach((b, i) =>
      b.setAttribute(
        'aria-pressed',
        Object.keys(levels).every((k) => presets[i][k] === levels[k]),
      ),
    );
  }
  return show;
}
