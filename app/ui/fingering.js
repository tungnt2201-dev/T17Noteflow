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

  // our own drawing: [x, y, shape, label]
  const K = { oct: [22, 62, "o", "8va"], X: [62, 34, "s", ""], 1: [62, 58, "p", "1"], bis: [80, 72, "t", ""], 2: [62, 86, "p", "2"], 3: [62, 114, "p", "3"], D: [98, 36, "w", "D"], Eb: [112, 56, "w", "Eb"], F: [98, 76, "w", "F"],
    "G#": [92, 134, "w", "G♯"], "C#": [78, 152, "w", "C♯"], B: [104, 152, "w", "B"], Bb: [91, 170, "w", "B♭"], 4: [62, 206, "p", "1"], 5: [62, 234, "p", "2"], 6: [62, 262, "p", "3"], Fs: [84, 250, "t", "F♯"],
    sE: [24, 186, "w", "E"], sC: [24, 206, "w", "C"], sBb: [24, 226, "w", "B♭"], hF: [24, 166, "w", "F♯"], Ebr: [50, 288, "w", "E♭"], C: [76, 288, "w", "C"] };
  /* flat: the sax lying down, for a narrow strip under the score. hands: words for left and right hand */
  function svg(keys, flat, hands) {
    const on = new Set(keys), shape = (k, [x0, y0, s, l]) => {
      const x = flat ? y0 - 10 : x0, y = flat ? 124 - x0 : y0, c = on.has(k) ? "fon" : "foff", t = l ? `<text x="${x}" y="${y + 3.4}" class="${on.has(k) ? "fton" : "ft"}">${l}</text>` : "", w = flat && s === "w" ? 9 : s === "o" ? 13 : 12;
      if (s === "p") return `<circle class="${c}" cx="${x}" cy="${y}" r="11.5"/>${t}`; if (s === "t") return `<circle class="${c}" cx="${x}" cy="${y}" r="${l ? 8 : 5}"/>${t}`; if (s === "s") return `<ellipse class="${c}" cx="${x}" cy="${y}" rx="7" ry="6"/>`;
      return `<rect class="${c}" x="${x - w}" y="${y - 8}" width="${w * 2}" height="16" rx="${s === "o" ? 8 : 6}"/>${t}`;
    };
    const body = flat ? '<path class="fbody" d="M14 62H286"/><path class="fsep" d="M173 6V118"/>' : '<path class="fbody" d="M62 20V292"/><path class="fsep" d="M12 183H118"/>';
    const side = hands ? flat ? `<text class="fh" x="106" y="122">${hands[0]}</text><text class="fh" x="238" y="122">${hands[1]}</text>` : `<text class="fh" x="96" y="14">${hands[0]}</text><text class="fh" x="96" y="200">${hands[1]}</text>` : "";
    return `<svg class="nf-finger${flat ? " flat" : ""}" viewBox="${flat ? "0 0 300 126" : "0 0 132 304"}" role="img">${body}${Object.entries(K).map(([k, v]) => shape(k, v)).join("")}${side}</svg>`;
  }
  return { of, svg, KEYS: Object.keys(K), LOW: 58, HIGH: 90 };
});
