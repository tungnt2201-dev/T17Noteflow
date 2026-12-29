/* Alto sax fingerings, by written pitch. The data follows the standard fingerings, checked against the Woodwind Fingering Guide
   (wfg.woodwind.org, first and second octave, basic and alternate). The drawing below is our own. */
(function (root, make) { if (typeof module !== "undefined" && module.exports) module.exports = make(); else root.NFFingering = make(); })(typeof self !== "undefined" ? self : globalThis, function () {
  "use strict";
  /* Keys. Left hand: 1 2 3, bis, X (front F), G# C# B Bb (little finger table), D Eb F (palm). oct: thumb.
     Right hand: 4 5 6, Fs (F# trill), Ebr and C (little finger), sBb sC sE (side), hF (high F#). */
  const G = {
    58: [["1 2 3 Bb 4 5 6 C"]], 59: [["1 2 3 B 4 5 6 C"]], 60: [["1 2 3 4 5 6 C"]], 61: [["1 2 3 C# 4 5 6 C"]], 62: [["1 2 3 4 5 6"]], 63: [["1 2 3 4 5 6 Ebr"]], 64: [["1 2 3 4 5"]], 65: [["1 2 3 4"]],
    66: [["1 2 3 5"], ["1 2 3 4 Fs", "chromatic"]], 67: [["1 2 3"]], 68: [["1 2 3 G#"]], 69: [["1 2"]], 70: [["1 bis", "bis"], ["1 2 sBb", "side"], ["1 4", "one-one"]], 71: [["1"]], 72: [["2"], ["1 sC", "side"]], 73: [[""]],
    86: [["oct D"]], 87: [["oct D Eb"]], 88: [["oct D Eb sE"], ["oct X 2 3", "front"]], 89: [["oct D Eb F sE"], ["oct X 2", "front"]], 90: [["oct D Eb F sE hF", "high-f#"], ["oct X 2 sBb", "front"]]
  };
  for (let m = 74; m <= 85; m++) G[m] = G[m - 12].map(([k, n]) => [("oct " + k).trim(), n]);
  const of = midi => (G[midi] || []).map(([k, note]) => ({ keys: k ? k.split(" ") : [], note: note || null }));

  // our own drawing, the sax upright as it is held: [x, y, shape, label]
  const K = { oct: [22, 66, "o", "8va"], X: [62, 36, "s", ""], 1: [62, 62, "p", "1"], bis: [81, 75, "t", ""], 2: [62, 89, "p", "2"], 3: [62, 116, "p", "3"], D: [98, 34, "w", "D"], Eb: [114, 54, "w", "E♭"], F: [98, 74, "w", "F"],
    "G#": [94, 134, "w", "G♯"], "C#": [81, 153, "w", "C♯"], B: [107, 153, "w", "B"], Bb: [94, 172, "w", "B♭"], 4: [62, 206, "p", "1"], 5: [62, 233, "p", "2"], 6: [62, 260, "p", "3"], Fs: [85, 247, "t", "F♯"],
    sE: [22, 184, "w", "E"], sC: [22, 204, "w", "C"], sBb: [22, 224, "w", "B♭"], hF: [22, 164, "w", "F♯"], Ebr: [44, 292, "w", "E♭"], C: [71, 292, "w", "C"] };
  const BODY = '<path class="fneck" d="M16 32Q20 13 42 13Q62 13 62 30"/><path class="fmouth" d="M7 44L16 32"/><path class="fbody" d="M56 24L49 292Q49 338 90 338Q126 338 129 300L146 224Q126 230 106 224L104 294Q102 310 90 310Q78 310 77 294L68 24Z"/>';
  /* hands: words for left and right hand */
  function svg(keys, hands) {
    const on = new Set(keys), shape = (k, [x, y, s, l]) => {
      const c = on.has(k) ? "fon" : "foff", t = l ? `<text x="${x}" y="${y + 3.4}" class="${on.has(k) ? "fton" : "ft"}">${l}</text>` : "", w = s === "o" ? 14 : 12;
      if (s === "p") return `<circle class="${c}" cx="${x}" cy="${y}" r="12"/>${t}`; if (s === "t") return `<circle class="${c}" cx="${x}" cy="${y}" r="${l ? 8 : 5}"/>${t}`; if (s === "s") return `<ellipse class="${c}" cx="${x}" cy="${y}" rx="7" ry="6"/>`;
      return `<rect class="${c}" x="${x - w}" y="${y - 8}" width="${w * 2}" height="16" rx="${s === "o" ? 8 : 6}"/>${t}`;
    };
    return `<svg class="nf-finger" viewBox="0 0 150 344" preserveAspectRatio="xMidYMin" role="img">${BODY}${Object.entries(K).map(([k, v]) => shape(k, v)).join("")}<text class="fh" x="118" y="108">${hands[0]}</text><text class="fh" x="118" y="208">${hands[1]}</text></svg>`;
  }
  return { of, svg, KEYS: Object.keys(K), LOW: 58, HIGH: 90 };
});
