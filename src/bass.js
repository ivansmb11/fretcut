// Model coordinates are millimetres. x runs across the strings, y goes from
// nut to bridge, and z measures height above the fingerboard.
const Bass = (() => {
  const scale = 864;
  const wire = (n) => scale * (1 - 2 ** (-n / 12));
  const fret = (n) => (n ? (wire(n) + wire(n - 1)) / 2 : 2);
  const spread = (y) => 10 + (9 * y) / scale;
  const stringX = (s, y, count = 4) => (1.5 - (3 * s) / (count - 1)) * spread(y);
  // Piecewise straight sections meet at the finger and are anchored to the
  // nut and bridge. The displacement points toward the middle of the neck.
  function stringPosition(s, y, count, bend) {
    const base = stringX(s, y, count);
    if (!bend || bend.string !== s) return base;
    const ratio = y < bend.y ? y / bend.y : (scale - y) / (scale - bend.y);
    return base + ratio * bend.amount * (s < count / 2 ? -1 : 1) * (count === 6 ? 1.96 : 3.1);
  }
  const width = (y) => 20 + y * 0.021;
  const looks = {
    cherry: {
      paint: '#d51427',
      edge: '#61051b',
      guard: '#fff6da',
      board: '#412422',
      side: '#d8a263',
      dot: '#fff1cc',
    },
    guitar: {
      paint: '#287c83',
      edge: '#0c313a',
      guard: '#f5ede2',
      board: '#40221c',
      side: '#ce995c',
      dot: '#fff2d6',
    },
    jazz: {
      paint: '#f8e6e0',
      edge: '#bc9c9c',
      guard: '#501918',
      board: '#482718',
      side: '#c09454',
      dot: '#ffedce',
    },
    precision: {
      paint: '#262629',
      edge: '#0a0a0d',
      guard: '#171719',
      board: '#f0ca8a',
      side: '#be8948',
      dot: '#342117',
    },
    rick: {
      paint: '#ad2518',
      edge: '#57150e',
      guard: '#f4eada',
      board: '#673421',
      side: '#eee0c4',
      dot: '#f5ebd1',
    },
  };
  const jazzBody =
    'M-80 415 C-103 409 -143 466 -142 523 C-141 566 -102 597 -106 642 C-110 687 -160 740 -155 807 C-150 895 -61 923 0 923 C87 923 156 923 164 849 C173 768 98 740 101 683 C105 638 147 602 146 558 C146 520 121 491 99 496 C74 503 100 565 54 561 C19 558 30 518 10 513 L-27 513 C-73 519 -53 423 -80 415Z';
  const precisionBody =
    'M-87 403 C-119 401 -142 475 -141 522 C-140 567 -108 593 -109 652 C-109 692 -162 751 -160 808 C-158 897 -94 928 0 928 C96 928 159 897 158 807 C157 749 104 711 104 665 C104 612 139 571 131 527 C127 505 110 487 96 493 C76 502 98 558 58 563 C31 565 27 524 21 510 L-26 510 C-74 511 -54 399 -87 403Z';
  const rickBody =
    'M-57 423 Q-138 442 -137 546 C-141 579 -109 605 -108 655 C-106 690 -154 750 -151 805 C-147 888 -86 927 0 927 C85 927 158 900 159 810 C161 731 108 718 109 650 Q112 606 152 562 Q105 511 96 515 C98 550 75 572 50 570 L25 565 L-25 565 C-84 557 -80 486 -57 423Z';
  const stratBody =
    'M-87 404 C-114 398 -157 462 -153 517 C-149 566 -115 595 -114 642 C-113 687 -170 746 -169 809 C-168 893 -88 939 0 939 C108 939 168 887 166 812 C163 750 109 708 110 665 C111 612 157 559 131 509 C119 487 102 473 89 483 C75 492 110 546 67 559 C39 567 30 538 26 518 L-31 518 C-84 515 -52 412 -87 404Z';
  const stratGuard =
    'M-33 525 C-88 522 -60 424 -88 420 C-118 420 -157 511 -124 558 C-90 608 -62 618 -59 703 L-53 787 Q-52 806 -38 820 L39 820 Q50 821 64 834 C110 884 145 839 131 796 L87 688 C75 654 133 572 119 525 Q112 504 104 511 C118 583 42 593 30 550 L-31 550Z';
  const jazzGuard =
    'M-25 530 L-36 534 C-24 595 -77 642 -69 708 Q-65 743 -29 744 L77 728 Q84 711 99 696 C84 621 142 576 117 525 Q109 513 104 519 C98 561 80 593 26 574 L-25 574Z';
  const precisionGuard =
    'M-25 515 C-89 515 -58 428 -88 419 C-145 483 -125 548 -110 589 C-59 686 -81 749 -29 759 Q21 752 69 799 Q136 861 140 820 C134 759 75 705 88 654 C98 610 134 554 114 520 C99 502 107 588 24 578 L-25 560Z';
  const rickGuard =
    'M-25 578 Q-80 591 -73 651 L59 651 Q72 670 65 725 C91 768 101 842 145 813 Q151 783 111 721 Q63 621 113 573 Q81 597 29 577Z';
  const headShape =
    'M-20 0 Q-24 -13 -42 -19 Q-50 -24 -44 -41 L-14 -173 Q-16 -208 14 -211 C57 -216 61 -168 30 -150 C19 -138 49 -66 41 -50 Q29 -39 30 -23 Q24 -17 20 0Z';
  const rickHead = 'M-20 0 C-27 -69 -51 -103 -37 -174 Q-6 -161 38 -192 C29 -132 47 -74 20 0Z';
  const bodyCache = new Map();
  function gradient(ctx, coords, colors) {
    const g = ctx.createLinearGradient(...coords);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }
  function disc(c, x, y, r, fill) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
  }
  function chrome(c, x, y, r) {
    const g = c.createRadialGradient(x - r * 0.32, y - r * 0.4, 0, x, y, r);
    ['#fff', '#c9c8cf', '#7b7880', '#343337'].forEach((s, i) => g.addColorStop(i / 3, s));
    disc(c, x, y, r, g);
  }
  function hardware(c, x, y, w, h, r = 2) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fillStyle = gradient(
      c,
      [x, y, x + w, y + h],
      ['#787780', '#eeeffc', '#aba9b1', '#ffffff', '#96939c'],
    );
    c.fill();
    c.lineWidth = 0.9;
    c.strokeStyle = '#46414b';
    c.stroke();
  }
  function pickup(c, x, y, w, h, count = 4) {
    c.beginPath();
    c.roundRect(x - w / 2, y - h / 2, w, h, 3);
    c.fillStyle = '#100e13';
    c.fill();
    c.strokeStyle = '#565057';
    c.lineWidth = 1;
    c.stroke();
    for (let i = 0; i < count; i++) {
      const sx = stringX(i, y, count);
      if (Math.abs(sx - x) < w / 2 - 3) for (let dx of [-3, 3]) chrome(c, sx + dx, y, 2.5);
    }
    for (let side of [-1, 1]) chrome(c, x + (w / 2 - 5) * side, y, 2);
  }
  // The lacquer and fittings are fixed to the body. Cache that surface at
  // high resolution and project it with the same camera as the moving neck.
  function stratHardware(c) {
    for (const y of [643, 715, 790]) {
      c.save();
      c.translate(0, y);
      if (y === 790) c.rotate(0.205);
      c.beginPath();
      c.roundRect(-38, -10, 76, 20, 10);
      c.fillStyle = gradient(c, [0, -9, 0, 11], ['#fffdf3', '#f5eccf', '#d5c6ab']);
      c.fill();
      c.lineWidth = 1.3;
      c.strokeStyle = '#9b866d';
      c.stroke();
      for (let s = 0; s < 6; s++) chrome(c, stringX(s, y, 6), 0, 3.15);
      for (const x of [-44, 44]) chrome(c, x, 0, 2.6);
      c.restore();
    }
    for (const [x, y] of [
      [62, 727],
      [83, 771],
      [101, 814],
    ]) {
      disc(c, x + 1, y + 3, 15, '#46372465');
      disc(c, x, y, 14, '#caba9e');
      disc(c, x, y, 13, '#fff7e2');
      for (let k = 0; k < 10; k++)
        disc(c, x + 11 * Math.cos(k * 0.54), y + 11 * Math.sin(k * 0.54), 0.9, '#9b7749');
      disc(c, x, y, 8, '#ede0c4');
    }
    c.save();
    c.translate(106, 764);
    c.rotate(-0.42);
    c.fillStyle = '#443839';
    c.fillRect(-1.5, -25, 3, 50);
    disc(c, 0, 14, 5, '#a59782');
    disc(c, -1, 12, 4, '#fff9eb');
    c.restore();
    c.save();
    c.translate(76, 877);
    c.rotate(-0.62);
    c.beginPath();
    c.ellipse(0, 0, 15, 37, 0, 0, Math.PI * 2);
    c.fillStyle = gradient(c, [-14, 0, 14, 0], ['#665a62', '#f5f4ed', '#79707a', '#ffffff']);
    c.fill();
    chrome(c, 0, 7, 10);
    disc(c, 0, 7, 5, '#332932');
    c.restore();
    for (const [x, y] of [
      [-86, 440],
      [-118, 501],
      [-87, 592],
      [-54, 666],
      [-47, 762],
      [66, 583],
      [109, 552],
      [81, 665],
      [117, 822],
      [62, 818],
    ])
      chrome(c, x, y, 2.2);
  }
  function bodySurface(kind, body) {
    if (bodyCache.has(kind)) return bodyCache.get(kind);
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1680;
    const c = canvas.getContext('2d'),
      look = looks[kind];
    c.setTransform(3, 0, 0, 3, 540, -1155);
    c.save();
    c.clip(body);
    c.fillStyle = gradient(
      c,
      [-160, 475, 175, 830],
      [
        look.edge,
        look.paint,
        kind === 'precision'
          ? '#414143'
          : kind === 'cherry'
            ? '#ff3840'
            : kind === 'rick'
              ? '#ed8d45'
              : kind === 'guitar'
                ? '#65c2b4'
                : '#fff3ea',
        look.paint,
        look.edge,
      ],
    );
    c.fillRect(-180, 380, 360, 560);
    if (kind === 'cherry') {
      c.strokeStyle = '#50021559';
      c.lineWidth = 20;
      c.stroke(body);
      c.strokeStyle = '#ffdad659';
      c.lineWidth = 4;
      c.stroke(body);
      c.fillStyle = gradient(c, [-140, 725, -60, 802], ['#ffebdd7a', '#ff847133', '#fe445500']);
      c.fill(new Path2D('M-162 831 Q-181 765 -101 681 L-44 763 Q-90 818 -162 831'));
    }
    c.strokeStyle = kind === 'rick' ? '#ffe9c6' : '#ffffff45';
    c.lineWidth = 8;
    c.stroke(body);
    c.restore();
    if (kind === 'jazz') {
      c.fillStyle = '#d1a368';
      c.fill(
        new Path2D(
          'M-147 807 Q-153 775 -120 706 L-111 729 L-118 742 L-114 751 L-123 767 L-125 790Z M-80 487 Q-63 532 -29 517 Q-64 540 -80 487Z',
        ),
      );
    }
    const guard = new Path2D(
      kind === 'cherry'
        ? stratGuard
        : kind === 'jazz'
          ? jazzGuard
          : kind === 'rick'
            ? rickGuard
            : precisionGuard,
    );
    if (kind === 'cherry') {
      c.strokeStyle = '#3c2533';
      c.lineWidth = 4;
      c.stroke(guard);
    }
    c.fillStyle = look.guard;
    c.fill(guard);
    c.lineWidth = 2;
    c.strokeStyle = '#eee4dba8';
    c.stroke(guard);
    if (kind === 'jazz') {
      c.save();
      c.clip(guard);
      let seed = 1;
      const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 1800; i++)
        disc(
          c,
          rand() * 200 - 75,
          510 + rand() * 235,
          rand() ** 2 * 3,
          i % 3 ? '#16040b40' : '#dd803641',
        );
      c.restore();
      const plate = new Path2D('M77 730 Q86 704 99 696 Q117 755 149 810 C165 851 118 841 106 790Z');
      c.fillStyle = gradient(
        c,
        [80, 712, 127, 843],
        ['#a19fa4', '#fff', '#c5c3c6', '#eceef0', '#99979d'],
      );
      c.fill(plate);
      c.strokeStyle = '#646167';
      c.lineWidth = 1;
      c.stroke(plate);
    }
    if (kind === 'cherry') stratHardware(c);
    else if (kind === 'guitar') {
      for (const y of [638, 705, 787]) pickup(c, 0, y, 85, 19, 6);
    } else if (kind === 'precision') {
      pickup(c, -17, 690, 50, 24);
      pickup(c, 17, 713, 50, 24);
    } else if (kind === 'rick') {
      pickup(c, 0, 626, 79, 23);
      hardware(c, -49, 722, 98, 48);
      pickup(c, 0, 746, 88, 28);
    } else {
      pickup(c, 0, 688, 92, 17);
      pickup(c, 0, 776, 95, 20);
    }
    if (kind !== 'cherry') {
      for (const [x, y] of [
        [-50, 710],
        [-32, 619],
        [83, 602],
        [78, 682],
        [95, 711],
        [10, 732],
      ])
        chrome(c, x, y, 1.8);
      for (const [x, y] of [
        [89, 738],
        [107, 784],
        ...(kind === 'rick'
          ? [
              [123, 797],
              [80, 783],
            ]
          : []),
      ])
        chrome(c, x, y, 11);
      chrome(c, 133, 818, 6);
      disc(c, 133, 818, 3, '#17151a');
    }
    hardware(c, -43, 844, 86, 42);
    const count = Score.isGuitar(kind) ? 6 : 4;
    for (let s = 0; s < count; s++) {
      const x = stringX(s, scale, count),
        w = count === 6 ? 10 : 16;
      hardware(c, x - w / 2, 850 + s * 1.1, w, 16);
      hardware(c, x - 2, 865, 4, 17);
      chrome(c, x, 882, 2);
    }
    bodyCache.set(kind, canvas);
    return canvas;
  }
  function draw(c, kind, cam, bend) {
    const count = Score.isGuitar(kind) ? 6 : 4;
    const { a, b, d, e, zx, zy, x, y } = cam;
    const look = looks[kind],
      rick = kind === 'rick';
    // One pinhole projection for the entire model. Perspective also applies
    // to the clearance of the strings and the height of each metal crown.
    const { focal = 0, depth = 0 } = cam;
    const factor = (v) => 1 / (1 - depth * (v - focal));
    const project = (u, v, z = 0) => {
      const k = factor(v);
      return [
        x + d * focal + (a * u + d * (v - focal) + zx * z) * k,
        y + e * focal + (b * u + e * (v - focal) + zy * z) * k,
      ];
    };
    // Canvas only accepts affine transforms. Split the headstock and body
    // into short spans, matching both ends of each span to the projection.
    let part = [380, 960];
    const face = (z, fn) => {
      const [lo, hi] = part;
      const step = depth ? 32 : hi - lo;
      for (let v = lo; v < hi; v += step) {
        const end = Math.min(v + step, hi);
        if (depth && (project(195, v, z)[1] > 970 || project(-195, v, z)[0] > 550)) break;
        const [x0, y0] = project(0, v, z),
          [x1, y1] = project(0, end, z);
        const k = factor((v + end) / 2);
        const dx = (x1 - x0) / (end - v),
          dy = (y1 - y0) / (end - v);
        c.save();
        c.transform(a * k, b * k, dx, dy, x0 - dx * v, y0 - dy * v);
        if (depth) {
          c.beginPath();
          c.rect(-200, v - 0.45, 400, end - v + 0.9);
          c.clip();
        }
        fn();
        c.restore();
      }
    };
    const body = new Path2D(
      kind === 'cherry' ? stratBody : kind === 'jazz' ? jazzBody : rick ? rickBody : precisionBody,
    );
    const head = new Path2D(rick ? rickHead : headShape);

    const extrude = (path, from, to, color, bevel) => {
      for (let h = from; h <= to; h += depth ? 2 : 1) {
        face(h, () => {
          c.fillStyle = h < from + 4 ? bevel : color;
          c.fill(path);
        });
      }
    };
    if (project(165, 400, 0)[1] < 980) {
      extrude(body, -57, -16, look.edge, kind === 'precision' ? '#050509' : '#8b6560');
      face(-15, () => c.drawImage(bodySurface(kind, body), -180, 385, 360, 560));
      face(-12, () => {
        hardware(c, -86, 405, 11, 14);
        chrome(c, -81, 409, 5);
        hardware(c, -7, kind === 'cherry' ? 936 : 919, 14, 11);
      });
    }
    if (project(40, 0)[0] > -65 && project(0, 0)[1] > -10) {
      part = [-222, 4];
      extrude(head, -20, -4, rick ? look.edge : '#b68a4f', '#8e642e');
      face(-3, () => {
        c.fillStyle = gradient(
          c,
          [-31, -161, 27, -22],
          rick ? ['#ad301a', '#e06532', '#8e210a'] : ['#eec17c', '#ffe1aa', '#dca85c'],
        );
        c.fill(head);
        c.strokeStyle = '#fff7df8a';
        c.lineWidth = 2;
        c.stroke(head);
        for (let s = 0; s < count; s++) {
          const dir = rick && s < 2 ? 1 : -1;
          const v = rick ? -55 - (s % 2) * 75 : -166 + (135 * s) / (count - 1);
          const u = rick ? dir * 18 : 8 - (29.1 * s) / (count - 1);
          if (kind === 'cherry') {
            hardware(c, u - 38, v - 3, 38, 6);
            hardware(c, u - 43, v - 10, 9, 20, 4);
          } else {
            hardware(c, dir === 1 ? u : u - 45, v - 3, 45, 6);
            for (let i = 0; i < 3; i++) {
              const angle = (i * 2 * Math.PI) / 3 + v;
              chrome(c, u + dir * 54 + 7 * Math.cos(angle), v + 7 * Math.sin(angle), 8);
            }
          }
          chrome(c, u, v, count === 6 ? 8 : 11);
          c.strokeStyle = '#a39883';
          c.lineWidth = 1.8;
          c.beginPath();
          c.moveTo(u, v);
          c.lineTo(stringX(s, 0, count), 0);
          c.stroke();
          chrome(c, u, v, 6);
        }
        chrome(c, 11, -79, 4);
      });
    }
    function polygon(points, fill) {
      c.beginPath();
      c.moveTo(...points[0]);
      for (let i = 1; i < points.length; i++) c.lineTo(...points[i]);
      c.closePath();
      c.fillStyle = fill;
      c.fill();
    }
    const w = width(606);
    const board = [project(-20, 0), project(20, 0), project(w, 606), project(-w, 606)];
    const maple = kind === 'precision';
    const bound = rick || count === 6;
    // Rounded heel and exposed edge, including the side-position dots.
    const edge = (u, h) => project(u * width(h), h, -14);
    polygon([board[3], board[2], edge(1, 606), edge(-1, 606)], look.side);
    polygon(
      [board[0], board[3], edge(-1, 606), edge(-1, 0)],
      gradient(c, [...edge(-1, 0), ...edge(-1, 606)], ['#976d4d', look.side, '#f2d09a', '#956646']),
    );
    polygon(
      [board[0], board[3], project(-w, 606, -6), project(-20, 0, -6)],
      bound ? '#f7e9cf' : '#634032',
    );
    const markers = [3, 5, 7, 9, 12, 15, 17, 19];
    for (const n of markers) {
      for (const v of n === 12 ? [fret(n) - 5, fret(n) + 5] : [fret(n)]) {
        const p = project(-width(v), v, -4);
        c.beginPath();
        c.ellipse(
          ...p,
          Math.hypot(a, b) * factor(v) * 0.55,
          Math.hypot(d, e) * factor(v) * 1.18,
          -0.67,
          0,
          Math.PI * 2,
        );
        c.fillStyle = '#291a15';
        c.fill();
      }
    }
    function crossGradient(v, u, colors) {
      // A gradient normal to the neck, following its direction on screen.
      const len = Math.hypot(d, e),
        span = ((a * e - b * d) * u * factor(v)) / (len * len);
      const [px, py] = project(0, v);
      return gradient(c, [px - span * e, py + span * d, px + span * e, py - span * d], colors);
    }
    polygon(
      board,
      crossGradient(
        focal || 300,
        29,
        maple
          ? ['#bd8644', '#f5d899', '#e5b675', '#ffdea1', '#cca469']
          : ['#271d19', look.board, '#503936', '#382824', '#241b1b'],
      ),
    );
    c.save();
    c.clip();
    for (let i = 0; i < 165; i++) {
      const u = i * 0.4 - 33;
      c.beginPath();
      c.moveTo(...project(u, 0));
      c.bezierCurveTo(
        ...project(u + Math.sin(i * 13) * 0.8, 170),
        ...project(u - 1, 405),
        ...project(u - 0.4, 606),
      );
      c.strokeStyle = i % 4 ? '#16090626' : '#efca9e20';
      c.lineWidth = Math.hypot(a, b) * (0.13 + 0.07 * Math.sin(i * 15));
      c.stroke();
    }
    c.restore();
    const rim = bound ? 1.2 : 0.45;
    polygon(
      [board[0], project(-20 + rim, 0), project(-w + rim, 606), board[3]],
      bound ? '#fff8e2' : '#fff4cb66',
    );
    polygon(
      [board[1], board[2], project(w - rim, 606), project(20 - rim, 0)],
      bound ? '#f4e3c9' : '#f8d19455',
    );
    for (const n of markers) {
      const v = fret(n),
        radius = width(v) - 4;
      const half = (wire(n) - wire(n - 1)) * 0.205;
      if (rick || count === 6) {
        const pearl = crossGradient(v, radius, [
          '#c6bcb0',
          '#fbfaf1',
          '#ddd5cd',
          '#fffdf5',
          '#d6c8b9',
        ]);
        if (rick)
          polygon(
            [project(-radius, v - half), project(radius, v - half), project(radius, v + half)],
            pearl,
          );
        else
          for (const side of [-1, 1]) {
            polygon(
              [
                project(side * 1, v - half),
                project(side * radius, v - half),
                project(side * (radius - 3), v + half),
                project(side * (n === 12 ? 1 : 4), v + half),
              ],
              pearl,
            );
          }
      } else
        for (const u of n === 12 ? [-12, 12] : [0]) {
          c.beginPath();
          c.ellipse(
            ...project(u, v),
            Math.hypot(a, b) * factor(v) * 2.4,
            Math.hypot(d, e) * factor(v) * 2.4,
            Math.atan2(b, a),
            0,
            Math.PI * 2,
          );
          c.fillStyle = look.dot;
          c.fill();
        }
    }
    // Rounded fret wire with separate cast shadow and specular highlight.
    for (let n = 0; n <= 20; n++) {
      const v = wire(n),
        r = width(v),
        h = n ? 1.28 : 2.8;
      const bar = (start, end, z, fill) =>
        polygon(
          [project(-r, start, z), project(r, start, z), project(r, end, z), project(-r, end, z)],
          fill,
        );
      bar(v - h, v + h + 1, 0, '#10090994');
      const [cx, cy] = project(0, v, 1);
      const spread = (h * factor(v) ** 2 * (a * e - b * d)) / (a * a + b * b);
      bar(
        v - h,
        v + h,
        1,
        gradient(
          c,
          [cx + b * spread, cy - a * spread, cx - b * spread, cy + a * spread],
          n
            ? ['#51484a', '#f0f0f1', '#fff', '#908783', '#332e2e', '#625d5c']
            : ['#d1b78a', '#fff7e2', '#b7a889'],
        ),
      );
    }
    for (let s = 0; s < count; s++) {
      const size =
        count === 6 ? [0.54, 0.68, 0.86, 1.04, 1.24, 1.48][s] : [0.84, 1.14, 1.48, 1.9][s];
      const stops = bend?.string === s ? [0, bend.y, scale] : [0, scale];
      for (let i = 1; i < stops.length; i++) {
        const start = stops[i - 1],
          end = stops[i];
        const u = stringPosition(s, start, count, bend),
          v = stringPosition(s, end, count, bend);
        function strand(l, r, z, fill) {
          polygon(
            [
              project(u + l, start, z),
              project(u + r, start, z),
              project(v + r, end, z),
              project(v + l, end, z),
            ],
            fill,
          );
        }
        strand(-size - 0.32, 0.15, 0, '#12090978');
        strand(-size * 0.5, size * 0.5, 1.8, '#665e5b');
        strand(-size * 0.32, size * 0.44, 1.8, s >= count - 3 ? '#c1b4a1' : '#dad5d3');
        strand(-size * 0.06, size * 0.23, 1.8, '#fffdf5');
      }
    }
    return project;
  }
  return { draw, looks, stringPosition, stringX, wire, fret, width, spread };
})();
