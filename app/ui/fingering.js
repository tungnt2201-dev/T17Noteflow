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

  /* The saxophone is our own 3D model (scripts/sax), delivered as two pictures: the horn, and every key as it looks when pressed, blue for the left hand and green for the right.
     Key: [place in the drawing x, y, width, height, place in the second picture, middle x, y], printed by scripts/sax/pack.py, and its label. */
  const AT = /*AT*/{"1": [66, 55, 18, 18, 0, 74.9, 63.7], "2": [66, 84, 18, 18, 19, 74.9, 92.7], "3": [66, 110, 18, 18, 38, 74.9, 118.7], "4": [62, 201, 18, 18, 57, 71.3, 209.6], "5": [62, 228, 18, 18, 76, 71.3, 236.6], "6": [62, 255, 18, 18, 95, 71.3, 263.6], "oct": [8, 58, 30, 18, 114, 23.2, 67.1], "X": [70, 37, 13, 11, 145, 76.6, 42.8], "bis": [71, 73, 9, 9, 159, 75.8, 77.8], "D": [92, 30, 25, 16, 169, 104.4, 38.0], "Eb": [110, 49, 25, 17, 195, 122.4, 57.8], "F": [93, 70, 25, 16, 221, 105.4, 78.0], "G#": [81, 123, 39, 16, 247, 100.4, 131.0], "C#": [81, 140, 19, 16, 287, 90.4, 148.0], "B": [101, 140, 19, 16, 307, 110.4, 148.0], "Bb": [81, 157, 39, 16, 327, 100.4, 165.0], "sE": [11, 153, 26, 17, 367, 24.4, 161.8], "sC": [11, 173, 26, 17, 394, 24.4, 181.8], "sBb": [11, 193, 26, 17, 421, 24.4, 201.8], "hF": [14, 215, 26, 16, 448, 27.4, 222.8], "Fs": [22, 238, 21, 15, 475, 32.6, 245.4], "Ebr": [14, 268, 30, 16, 497, 29.4, 276.0], "C": [14, 286, 30, 16, 528, 29.4, 294.0]}/*AT*/, WIDE = 559, HIGH_ROW = 18;
  const LABEL = { oct: "8va", X: "F", 1: "1", 2: "2", 3: "3", D: "D", Eb: "E♭", F: "F", "G#": "G♯", "C#": "C♯", B: "B", Bb: "B♭", 4: "1", 5: "2", 6: "3", Fs: "F♯", sE: "E", sC: "C", sBb: "B♭", hF: "F♯", Ebr: "E♭", C: "C" }, PEARL = ["1", "2", "3", "4", "5", "6", "Fs", "X"];
  /* The drawing with no key pressed; ver is added to the picture addresses. light() then marks the keys, so the pictures are loaded once. */
  function svg(ver) {
    const q = ver ? "?v=" + ver : "", key = k => { const [x, y, w, h, a, cx, cy] = AT[k]; return `<g data-k="${k}"><svg class="fkey" x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${a} 0 ${w} ${h}"><image href="ui/sax-keys.webp${q}" width="${WIDE}" height="${HIGH_ROW}"/></svg>${LABEL[k] ? `<text class="ft${PEARL.includes(k) ? " fp" : ""}${k === "X" ? " fs" : ""}" x="${cx}" y="${cy + (k === "X" ? 2.6 : 3.4)}">${LABEL[k]}</text>` : ""}</g>`; };
    return `<svg class="nf-finger" viewBox="0 0 150 344" preserveAspectRatio="xMidYMin" role="img"><image href="ui/sax.webp${q}" width="150" height="344"/>${Object.keys(AT).map(key).join("")}<text class="fh fl" x="121" y="104"></text><text class="fh fr" x="117" y="200"></text></svg>`;
  }
  /* hands: words for left and right hand */
  function light(el, keys, hands) { el.querySelectorAll("[data-k]").forEach(g => g.classList.toggle("on", keys.includes(g.dataset.k))); el.querySelectorAll(".fh").forEach((x, i) => { x.textContent = hands[i]; }); }
  return { of, svg, light, KEYS: Object.keys(AT), LOW: 58, HIGH: 90 };
});
