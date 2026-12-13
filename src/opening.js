// "Luz de cobre", an original eight-bar piece. Positions count sixteenths.
function openingSong(score) {
  const steps = Array(128).fill(null);
  const phrase = [
    [0, 1, 10, 5, { vibrato: true }],
    [6, 1, 8, 2],
    [8, 2, 10, 3],
    [11, 2, 9, 1],
    [12, 2, 7, 3, { slideFrom: 9 }],
    [16, 1, 6, 6, { pair: [{ string: 2, fret: 7 }] }],
    [23, 2, 7, 1],
    [24, 1, 8, 3],
    [27, 1, 10, 2],
    [30, 0, 8, 2],
    [32, 0, 10, 6, { bend: 2, release: true }],
    [39, 0, 8, 1],
    [40, 1, 10, 4, { vibrato: true }],
    [46, 2, 10, 2],
    [48, 2, 9, 4],
    [54, 3, 10, 2],
    [56, 2, 9, 2],
    [58, 1, 8, 2],
    [60, 0, 8, 3, { slideFrom: 5 }],
  ];
  for (const [i, string, fret, hold, expression] of phrase) {
    const n = { string, fret, hold, tech: '', ...expression };
    steps[i] = n;
    if (i < 48) steps[i + 64] = { ...n };
  }
  for (const [i, string, fret, hold] of [
    [112, 1, 11, 3],
    [115, 1, 10, 1],
    [116, 2, 12, 2],
    [118, 2, 10, 2],
    [120, 2, 7, 8],
  ])
    steps[i] = { string, fret, hold, tech: '', vibrato: i === 120 };
  const accompaniment = steps.map((_, i) => {
    const chord = ['Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'F', 'Dm'][i >> 4];
    const shape = score.shapes[chord],
      stroke = score.rhythm(i, i < 64 ? 'verse' : 'intro');
    if (!stroke || i > 120) return null;
    return { chord, string: shape.first, fret: shape.frets[0], tech: '', ...stroke };
  });
  return score.validate({
    ...score.preset(3),
    title: 'Luz de cobre',
    tempo: 112,
    steps,
    accompaniment,
    band: true,
    bass: 'cherry',
    theme: 'stage',
    intro: false,
    pedals: { drive: 14, chorus: 8, delay: 15, reverb: 20 },
  });
}
if (typeof module !== 'undefined') module.exports = openingSong;
