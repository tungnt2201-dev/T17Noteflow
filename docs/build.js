const fs = require("fs");
const D = require("docx");
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType, ShadingType, BorderStyle,
  AlignmentType, LevelFormat, HeadingLevel, Footer, Header, PageNumber, TabStopType,
} = D;

const EX = JSON.parse(fs.readFileSync("./examples.json", "utf8"));
const SZ = JSON.parse(fs.readFileSync("./sizes.json", "utf8"));

const NAVY = "16265A", PINK = "2F7BE0", GREY = "5B6F9A", LIGHT = "EAF1FC", CODEBG = "F1F5FC", LINE = "C6D6F0";
const W = 9638; // content width in DXA (A4, 2 cm margins)
const FONT = "Arial", MONO = "Consolas";

// ---------- inline markup: **bold** and `code` ----------
function runs(text, base = {}) {
  const out = [];
  for (const part of text.split(/(\*\*[^*]+\*\*|`[^`]+`)/)) {
    if (!part) continue;
    if (part.startsWith("**")) out.push(new TextRun({ ...base, text: part.slice(2, -2), bold: true }));
    else if (part.startsWith("`")) out.push(new TextRun({ ...base, text: part.slice(1, -1), font: MONO, color: PINK, size: (base.size || 22) - 1 }));
    else out.push(new TextRun({ ...base, text: part }));
  }
  return out;
}
const P = (text, o = {}) => new Paragraph({ spacing: { before: 0, after: 120, line: 300 }, ...o.para, children: runs(text, o.run) });
const H1 = (t, o = {}) => new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: !!o.newPage, children: [new TextRun(t.replace(/`/g, ""))] });
const PK = (t, o = {}) => P(t, { ...o, para: { keepNext: true } });
const H2 = t => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t.replace(/`/g, ""))] });
const bullet = (t, level = 0) => new Paragraph({ numbering: { reference: "bullets", level }, spacing: { after: 60, line: 290 }, children: runs(t) });
let numRef = 0;
const numbered = items => { const ref = "num" + numRef++; NUMS.push(ref); return items.map(t => new Paragraph({ numbering: { reference: ref, level: 0 }, spacing: { after: 60, line: 290 }, children: runs(t) })); };
const NUMS = [];

function code(text) {
  const lines = text.split("\n");
  return lines.map((ln, i) => new Paragraph({
    spacing: { before: 0, after: i === lines.length - 1 ? 140 : 0, line: 260 },
    indent: { left: 140, right: 140 },
    keepNext: i < lines.length - 1,
    shading: { type: ShadingType.CLEAR, fill: CODEBG, color: "auto" },
    border: i === 0 ? { top: { style: BorderStyle.SINGLE, size: 4, color: LINE, space: 3 } } : undefined,
    children: [new TextRun({ text: ln || " ", font: MONO, size: 20 })],
  }));
}

function fig(id, caption) {
  const s = SZ[id], k = 6.4 * 96 / 899; // same staff size in every figure
  const data = fs.readFileSync(`/tmp/docbuild/img/${id}.png`);
  const out = [new Paragraph({
    keepNext: true, spacing: { before: 60, after: 40 }, alignment: AlignmentType.LEFT,
    children: [new ImageRun({ type: "png", data, transformation: { width: Math.round(s.w * k), height: Math.round(s.h * k) }, altText: { title: id, description: caption || id, name: id } })],
  })];
  if (caption) out.push(new Paragraph({ spacing: { after: 180 }, children: runs(caption, { italics: true, size: 18, color: GREY }) }));
  else out.push(new Paragraph({ spacing: { after: 120 }, children: [] }));
  return out;
}
// source text + figure of the same example, straight from examples.json
const example = (id, caption) => [...code(EX[id].text), ...fig(id, caption)];

function note(text, fill = "FFF4D6", edge = "E0A100") {
  return new Paragraph({
    spacing: { before: 60, after: 160, line: 290 }, indent: { left: 160, right: 160 },
    shading: { type: ShadingType.CLEAR, fill, color: "auto" },
    border: { left: { style: BorderStyle.SINGLE, size: 24, color: edge, space: 8 } },
    children: runs(text),
  });
}
const tip = t => note(t, "E4F6EC", "2F9E6B");

const bd = { style: BorderStyle.SINGLE, size: 4, color: LINE };
const borders = { top: bd, bottom: bd, left: bd, right: bd };
function table(widths, head, rows) {
  const total = widths.reduce((a, b) => a + b, 0);
  const cell = (t, w, hd) => new TableCell({
    width: { size: w, type: WidthType.DXA }, borders,
    shading: hd ? { type: ShadingType.CLEAR, fill: "DCE8FB", color: "auto" } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: String(t).split("\n").map(l => new Paragraph({ spacing: { after: 0, line: 270 }, children: runs(l, hd ? { bold: true, size: 20 } : { size: 20 }) })),
  });
  return [new Table({
    width: { size: total, type: WidthType.DXA }, columnWidths: widths,
    rows: [new TableRow({ tableHeader: true, children: head.map((h, i) => cell(h, widths[i], true)) }),
      ...rows.map(r => new TableRow({ cantSplit: true, children: r.map((c, i) => cell(c, widths[i], false)) }))],
  }), new Paragraph({ spacing: { after: 160 }, children: [] })];
}

// ---------- content ----------
const body = [];
const add = (...x) => x.flat().forEach(e => body.push(e));

// title block
add(
  new Paragraph({ spacing: { before: 0, after: 120 }, children: [new ImageRun({ type: "png", data: fs.readFileSync("/tmp/docbuild/img/logo.png"), transformation: { width: 72, height: 72 }, altText: { title: "T17NOTE", description: "Biểu tượng T17 NoteFlow Studio", name: "logo" } })] }),
  new Paragraph({ spacing: { before: 0, after: 80 }, children: [new TextRun({ text: "T17 NoteFlow Studio", font: FONT, size: 22, bold: true, color: PINK })] }),
  new Paragraph({ spacing: { after: 100 }, children: [new TextRun({ text: "Hướng dẫn ký âm và sử dụng", font: FONT, size: 52, bold: true, color: NAVY })] }),
  P("Gõ bản nhạc bằng chữ, app vẽ ra bản nhạc chuẩn nhạc lý để xem, in và xuất file. Tài liệu này giải thích từng ký hiệu, kèm bản nhạc thật do chính app vẽ ra từ đoạn mã ngay phía trên.", { run: { size: 24, color: GREY } }),
  P("Áp dụng cho NoteFlow Studio **phiên bản 1.5.0** trở lên. Số phiên bản luôn hiện ở **góc dưới bên trái** của app.", { run: { size: 20, color: GREY } }),
);

add(H1("1. Bắt đầu trong 1 phút"));
add(...numbered([
  "Mở app (file `NoteFlowStudio.exe`, nhấp đúp là chạy).",
  "Bấm **Mới**, rồi gõ hoặc dán đoạn dưới đây vào ô **Soạn**.",
  "Bản nhạc hiện ra bên phải sau chừng một phần tư giây. Sai chỗ nào, khung dưới ô soạn báo ngay chỗ đó.",
  "Bấm **Lưu** (hoặc Ctrl + S) để cất bài vào **Thư viện của tôi**. Bấm **Xuất bản nhạc ▾** để lấy PDF, SVG, PNG, MusicXML hoặc MIDI, bấm **Phát** để nghe.",
]));
add(example("ex_start", "Kết quả của đoạn mã trên."));
add(H2("Bốn quy tắc cần nhớ"));
add(
  bullet("**Mọi trường độ tính theo phách, nốt đen = 1 phách**, ở mọi loại nhịp, kể cả 6/8. Nốt móc đơn là `0.5`, nốt trắng là `2`."),
  bullet("**Không có khoảng trắng bên trong một nốt hoặc một nhóm.** `0.5E4-0.5F4` là đúng, `0.5E4 - 0.5F4` là sai. Các nốt cách nhau bằng khoảng trắng."),
  bullet("**Xuống dòng trong ô soạn không ảnh hưởng bản nhạc.** Muốn xuống dòng trên bản nhạc, dùng ký hiệu `//` (phần 11)."),
  bullet("**Si giáng** viết `Bb4`, còn `b4` là Si thường. Tên nốt không phân biệt hoa thường, nhưng dấu giáng luôn là chữ `b` thường đứng sau tên nốt."),
);

add(H1("2. Bảng tóm tắt", { newPage: true }));
add(...table([2300, 4538, 2800], ["Ký hiệu", "Ý nghĩa", "Ví dụ"], [
  ["`Title=` `Subtitle=` `Composer=`", "Tên bài, dòng phụ, tác giả", "`Title=Bài 1`"],
  ["`Key=`", "Hóa biểu (giọng)", "`Key=D major`"],
  ["`Time=`", "Chỉ số nhịp", "`Time=3/4`"],
  ["`Tempo=`", "Tốc độ, nốt đen = số này", "`Tempo=80`"],
  ["`Clef=bass`", "Khóa Fa (mặc định khóa Son)", "`Clef=bass`"],
  ["`D4`", "Nốt Rê quãng 4, dài 1 phách", "`D4 E4 F4`"],
  ["`0.5D4`", "Số đứng trước tên nốt là số phách", "`2G4` `1.5C5` `0.25A4`"],
  ["`F#4` `Bb4` `Cn5`", "Thăng, giáng, bình", "`F##4` `Bbb4`"],
  ["`R` `Rq` `Rh` `Rw` `Re` `Rs`", "Dấu lặng: đen, đen, trắng, tròn, móc đơn, móc kép", "`2R` `1.5R` `4R`"],
  ["`|`  `||`", "Vạch nhịp, vạch đôi", "`| C4 D4 E4 F4 |`"],
  ["`-`", "Nối đuôi các nốt móc", "`0.5C5-0.5D5-0.5E5`"],
  ["`~`", "Dấu nối (tie) giữa hai nốt cùng cao độ", "`2E4~ 2E4`"],
  ["`( )`", "Dấu luyến (slur) qua nhiều nốt", "`(C5 D5 E5)`"],
  ["`_`", "Nốt chùm ba, năm… (tuplet)", "`C5_D5_E5`"],
  ["`//`", "Xuống dòng sau ô nhịp này", "`| ... | //`"],
  ["`#`", "Dòng ghi chú, app bỏ qua", "`# đoạn A`"],
  ["`Instrument=alto sax`", "Chế độ alto sax (phần 16)", "`Pitch=concert`"],
  ["`B4.` `B4>` `B4^` `B4=`", "Staccato, accent, marcato, tenuto", "`C5. D5>`"],
  ["`B4fer` `B4tr` `B4gl`", "Fermata, trill, glissando", "`2E5fer`"],
  ["`B4/` `B4\\` `B4^/`", "Scoop, fall, doit (kiểu jazz)", "`2G5/`"],
  ["`{A4}B4`", "Nốt hoa mỹ", "`{B4}C5`"],
  ["`'`", "Dấu lấy hơi", "`C5 D5 '`"],
  ["`@mf` `@cresc(` `@)`", "Cường độ, to dần, nhỏ dần (phần 17)", "`@p ... @f`"],
  ["`@text \"...\"`", "Chữ chú thích trên khuông", "`@text \"growl\"`"],
  ["`|:` `:|` `[1` `[2`", "Lặp đoạn và ngoặc kết (phần 18)", "`|: ... :|x3`"],
  ["`@segno` `@coda` `@fine` `@dc` `@ds`", "Nhảy đoạn (phần 18)", "`@dc-fine`"],
  ["`R*4` `%`", "Nghỉ N ô nhịp, chép lại ô nhịp trước", "`R*4`"],
]));

add(H1("3. Cấu trúc một bài"));
add(P("Một bài gồm **phần đầu** (các dòng dạng `Tên=giá trị`) và **phần nhạc** (các nốt và vạch nhịp). Phần đầu có thể để ở bất kỳ chỗ nào và theo thứ tự nào, tên không phân biệt hoa thường. Dòng trống bị bỏ qua. Dòng bắt đầu bằng `#` hoặc `%` là ghi chú."));
add(...example("ex_header", "Phần đầu đầy đủ: tên bài, dòng phụ, tác giả, tốc độ, giọng, nhịp."));
add(H2("Hóa biểu `Key=`"));
add(P("Viết tên giọng và `major` (trưởng) hoặc `minor` (thứ). App tự vẽ đúng số dấu thăng hoặc giáng ở đầu khuông, và tự áp dụng cho mọi nốt cùng tên. Ví dụ trong giọng F major, `B4` đã là Si giáng, nên bạn không cần viết `Bb4` (nhưng viết cũng không sai)."));
add(...table([2000, 7638], ["Loại", "Giọng dùng được"], [
  ["Trưởng", "C, G, D, A, E, B, F#, C#, F, Bb, Eb, Ab, Db, Gb, Cb"],
  ["Thứ", "A, E, B, F#, C#, G#, D#, A#, D, G, C, F, Bb, Eb, Ab"],
]));
add(...example("ex_keys", "Key=F major: một dấu giáng ở đầu khuông, Si được đọc là Si giáng."));
add(H2("Chỉ số nhịp `Time=`"));
add(PK("Gõ `4/4`, `3/4`, `2/4`, `6/8`, `2/2`, `12/8`… hoặc `C` (như 4/4) và `C|` (như 2/2). Mẫu số phải là 1, 2, 4, 8 hoặc 16. App dùng chỉ số nhịp để kiểm tra mỗi ô nhịp có đủ phách và để nối đuôi nốt móc đúng phách."));
add(...table([2400, 2600, 4638], ["Nhịp", "Số phách (nốt đen) mỗi ô", "Ghi chú"], [
  ["2/4  ·  3/4  ·  4/4", "2  ·  3  ·  4", "Cách tính quen thuộc"],
  ["6/8", "3", "Sáu nốt móc đơn (`0.5`) hoặc hai nốt đen chấm dôi (`1.5`)"],
  ["2/2  ·  C|", "4", "Hai nốt trắng"],
  ["12/8", "6", "Bốn nhóm ba nốt móc đơn"],
]));
add(...example("ex_time", "Time=6/8: các nốt móc đơn tự nối thành từng nhóm ba, mỗi ô nhịp 3 phách."));
add(H2("Khóa Fa `Clef=bass`"));
add(...example("ex_bass", "Clef=bass: dòng kẻ dưới cùng là G2, dòng trên cùng là A3."));
add(H2("Tốc độ `Tempo=`"));
add(P("`Tempo=80` nghĩa là nốt đen = 80, in phía trên ô nhịp đầu và dùng khi bấm **Phát**. Bài không có dòng `Tempo=` sẽ lấy giá trị ở ô **Tempo** trên thanh công cụ."));

add(H1("4. Nốt và cao độ"));
add(PK("Một nốt gồm **tên nốt** (A đến G), **dấu hóa** (nếu cần) và **số quãng**. Số quãng là bắt buộc: `D4` hợp lệ, `D` thì không. `C4` là nốt Đô giữa."));
add(...table([1100, 1100, 1100, 1100, 1100, 1100, 1100], ["C", "D", "E", "F", "G", "A", "B"], [
  ["Đô", "Rê", "Mi", "Fa", "Son", "La", "Si"],
]));
add(...example("ex_pitch", "Từ Đô giữa (C4) lên Đô cao (C5). Dưới mỗi nốt là tên nốt."));
add(bullet("Khóa Son: năm dòng kẻ từ dưới lên là E4, G4, B4, D5, F5."));
add(bullet("Khóa Fa: năm dòng kẻ từ dưới lên là G2, B2, D3, F3, A3."));
add(bullet("Nốt nằm ngoài khuông được vẽ thêm dòng kẻ phụ tự động."));

add(H1("5. Trường độ"));
add(PK("Số viết ngay trước tên nốt là **số phách**. Không viết số thì nốt dài 1 phách (nốt đen). Dấu thập phân là `.` hoặc `,` đều được."));
add(...table([1300, 3000, 2300, 3038], ["Số phách", "Tên nốt", "Ví dụ", "Dấu lặng tương ứng"], [
  ["4", "Nốt tròn", "`4C5`", "`Rw`  hoặc  `4R`"],
  ["3", "Nốt trắng chấm dôi", "`3C5`", "`3R`"],
  ["2", "Nốt trắng", "`2C5`", "`Rh`  hoặc  `2R`"],
  ["1.5", "Nốt đen chấm dôi", "`1.5C5`", "`1.5R`"],
  ["1", "Nốt đen (mặc định)", "`C5`", "`Rq`  hoặc  `R`"],
  ["0.75", "Nốt móc đơn chấm dôi", "`0.75C5`", "`0.75R`"],
  ["0.5", "Nốt móc đơn", "`0.5C5`", "`Re`  hoặc  `0.5R`"],
  ["0.25", "Nốt móc kép", "`0.25C5`", "`Rs`  hoặc  `0.25R`"],
  ["0.125", "Nốt móc tam", "`0.125C5`", "`0.125R`"],
  ["0.0625", "Nốt móc tứ", "`0.0625C5`", "`0.0625R`"],
]));
add(...example("ex_dur", "Dưới mỗi nốt là đúng đoạn bạn đã gõ: nốt tròn, trắng, đen chấm dôi, móc đơn, móc kép."));
add(note("Các giá trị khác như `2.5` hoặc `5` vẫn dùng được: app tự tách thành các nốt chuẩn nối bằng dấu nối (`2.5` = nốt trắng nối nốt móc đơn). Giá trị chấm dôi kép như `3.5` và `1.75` cũng được vẽ đúng."));

add(H1("6. Dấu hóa"));
add(bullet("**Hóa biểu tự áp dụng.** Trong giọng D major, gõ `F4` thì bản nhạc là Fa thăng, và không vẽ thêm dấu vì đã có ở đầu khuông."));
add(bullet("**Dấu hóa viết ngay sau tên nốt**: `F#4` thăng, `Bb4` giáng, `Fn4` bình (n là natural), `F##4` hoặc `Fx4` thăng kép, `Bbb4` giáng kép."));
add(bullet("**Hiệu lực đến hết ô nhịp**, chỉ với đúng nốt đó ở đúng quãng đó. Sang ô nhịp mới thì trở về theo hóa biểu."));
add(bullet("**App chỉ vẽ dấu khi cần**, như quy ước trong bản nhạc chuẩn. Nốt nối qua vạch nhịp bằng `~` giữ nguyên dấu hóa."));
add(...example("ex_acc", "Hàng trên: đoạn bạn gõ. Hàng dưới: nốt thật sự vang lên. Ô 1 có F4 vang là Fa thăng nhờ hóa biểu, `Fn4` có dấu bình. Ô 2: sau `Cn5`, nốt `C5` kế tiếp vẫn là Đô bình và không cần dấu. Ô 3: `Bb4` có dấu giáng, nốt `B4` ngay sau vẫn là Si giáng."));

add(H1("7. Dấu lặng"));
add(PK("Dùng `R` kèm mã trường độ, hoặc số phách đứng trước chữ `R`. Số đứng trước luôn quyết định trường độ: `2Rq` là lặng dài 2 phách (cách viết này đã dùng trong bài cũ)."));
add(...table([2300, 3000, 4338], ["Viết", "Dấu lặng", "Số phách"], [
  ["`Rw`", "Lặng tròn", "4"], ["`Rh`", "Lặng trắng", "2"], ["`Rq` hoặc `R`", "Lặng đen", "1"],
  ["`Re`", "Lặng móc đơn", "0.5"], ["`Rs`", "Lặng móc kép", "0.25"], ["`1.5R`, `2R`…", "Lặng có số phách tùy ý", "đúng số đã gõ"],
]));
add(...example("ex_rest", "Ô 3 là một dấu lặng chiếm cả ô nhịp (`4R` trong nhịp 4/4), được vẽ ở giữa ô nhịp như bản nhạc chuẩn."));

add(H1("8. Ô nhịp"));
add(bullet("`|` kết thúc một ô nhịp. `||` là vạch đôi (hết đoạn). Cuối bài app tự vẽ vạch kết."));
add(bullet("Mỗi ô nhịp phải đủ số phách của chỉ số nhịp. App tự kiểm tra và báo trong khung vàng dưới ô soạn."));
add(H2("Nhịp lấy đà"));
add(P("Nếu **ô đầu tiên thiếu phách**, app hiểu là nhịp lấy đà (anacrusis): ô đó được vẽ ngắn và không đánh số."));
add(...example("ex_pickup", "Ô đầu chỉ có nốt Son 1 phách: nhịp lấy đà."));
add(H2("Ô thiếu hoặc thừa phách"));
add(bullet("**Thiếu** ở giữa bài: bản nhạc vẫn được vẽ, kèm cảnh báo “Ô nhịp n thiếu x phách”. Ô cuối bài thiếu phách thì bỏ qua."));
add(bullet("**Thừa**: app tự cắt ở vạch nhịp, nối hai phần bằng dấu nối và cảnh báo. Ví dụ `3F5` bắt đầu ở phách 4 của ô 1 nên được cắt thành `1F5` nối `2F5`."));
add(...example("ex_overflow", "Ô nhịp gõ thừa 2 phách: nốt Fa 3 phách bị cắt qua vạch nhịp và nối lại."));

add(H1("9. Nối đuôi nốt móc `-`"));
add(P("Nốt móc đơn trở xuống có đuôi (cờ). Khi đứng cạnh nhau, chúng được nối đuôi bằng một dây ngang. App làm việc này **tự động theo phách**: trong nhịp 4/4, hai nốt móc đơn trong cùng một phách nối với nhau, và hai cặp liền nhau nối thành nhóm bốn; trong 6/8, ba nốt móc đơn thành một nhóm."));
add(P("Muốn tự quyết định nhóm nào nối với nhau, dùng dấu `-` giữa các nốt, không có khoảng trắng."));
add(...example("ex_beam", "Ô 1: tự nối theo phách, không cần gõ `-`. Ô 2: sáu nốt móc đơn nối thành một dây dài nhờ `-`. Ô 3: bốn nốt móc kép nối thành một nhóm, hai nốt móc đơn thành nhóm kế tiếp."));
add(note("Chỉ nốt **móc đơn trở xuống** mới có đuôi để nối. Nốt đen, trắng, tròn không bao giờ nối đuôi, nên `b4-c4-d4` cho ba nốt đen rời nhau. Muốn ba nốt đen có nét cong nối với nhau, dùng dấu luyến `( )` hoặc nốt chùm `_` (phần 10). Có thể tắt tự nối đuôi bằng ô **Tự nối đuôi theo phách** trên thanh công cụ, khi đó chỉ những nhóm có `-` mới được nối."));

add(H1("10. Dấu nối, dấu luyến và nốt chùm"));
add(PK("Đây là ba ký hiệu dễ nhầm với nhau, mỗi loại có ký hiệu riêng:"));
add(...table([2000, 1500, 3500, 2638], ["Loại", "Viết", "Dùng khi", "Ví dụ"], [
  ["Dấu nối (tie)", "`~`", "Hai nốt **cùng cao độ**: cộng trường độ, nghe như một nốt dài", "`2E4~ 2E4`"],
  ["Dấu luyến (slur)", "`( )`", "**Nhiều nốt khác cao độ**, chơi hoặc hát liền hơi", "`(C5 D5 E5)`"],
  ["Nốt chùm (tuplet)", "`_`", "Chia đều một khoảng thời gian cho 3, 5… nốt, có ngoặc và số", "`C5_D5_E5`"],
]));
add(H2("Dấu nối `~`"));
add(P("Viết `~` dính ngay sau nốt đầu, không có khoảng trắng. Nốt kế tiếp phải **cùng tên và cùng quãng**, nếu không app báo cảnh báo. Dấu nối được phép qua vạch nhịp và có thể nối liên tiếp nhiều nốt."));
add(...example("ex_tie", "Ô 1: hai nốt trắng nối nhau. Ô 2 sang ô 3: dấu nối qua vạch nhịp, rồi nối tiếp một lần nữa."));
add(H2("Dấu luyến `( )`"));
add(bullet("Mở bằng `(` **dính vào đầu nốt đầu tiên** và đóng bằng `)` **dính vào cuối nốt cuối cùng**: `(C5 D5 E5)`."));
add(bullet("Có thể bắc qua vạch nhịp, và qua cả chỗ xuống dòng. App tự vẽ nét cong tiếp tục ở dòng sau."));
add(bullet("Có thể lồng nhau: `(C5 D5 (E5 F5) G5)`."));
add(bullet("Dấu luyến dùng chung được với nối đuôi và nốt chùm. Thiếu hoặc thừa ngoặc sẽ có cảnh báo."));
add(...example("ex_slur", "Ô 1 và 2: dấu luyến đơn. Ô 3: dấu luyến lồng nhau. Ô 4 sang ô 5: dấu luyến bắc qua vạch nhịp."));
add(H2("Nốt chùm `_`"));
add(P("Nối các nốt bằng `_` (không có khoảng trắng) để thành một nốt chùm. Giá trị mỗi nốt viết **theo dạng chuẩn**, app tự co lại cho vừa khoảng thời gian:"));
add(bullet("`C5_D5_E5`: ba nốt đen chiếm thời gian của hai nốt đen, tổng **2 phách**, ngoặc kèm số 3."));
add(bullet("`0.5G5_0.5A5_0.5B4`: ba nốt móc đơn trong **1 phách**, các nốt được nối đuôi."));
add(bullet("Nhóm 5 nốt thành nhóm năm, 6 nốt thành nhóm sáu, 7 nốt thành nhóm bảy. App hỗ trợ nhóm từ 2 đến 9 nốt."));
add(bullet("Có thể có dấu lặng trong nhóm, ví dụ `0.5G5_0.5A5_0.5R`."));
add(bullet("Phải gõ trọn nhóm trong **một ô nhịp**, app không cắt nhóm qua vạch nhịp."));
add(...example("ex_tuplet", "Ô 1: chùm ba nốt đen. Ô 2: chùm ba nốt móc đơn. Ô 3: hai chùm ba nốt móc kép. Ô 4: chùm năm. Ô 5: chùm ba có một dấu lặng."));
add(note("Mỗi nốt trong nhóm `_` phải là giá trị chuẩn (4, 3, 2, 1.5, 1, 0.5, 0.25…). Giá trị như `2.5` không dùng được trong nhóm."));

add(H1("11. Xuống dòng"));
add(PK("Thanh công cụ có mục **Xuống dòng** với bốn chế độ:"));
add(...table([2200, 7438], ["Chế độ", "Cách hoạt động"], [
  ["Tự động", "Verovio tự chia dòng cho vừa khổ giấy và căn đều hai bên."],
  ["Theo //", "Bạn quyết định. Chèn `//` sau một ô nhịp để xuống dòng, hoặc **bấm thẳng vào ô nhịp trên bản nhạc** để chèn hoặc bỏ `//` ở đó. Những chỗ không có `//` thì nối liền."],
  ["Số ô nhịp", "Mỗi dòng đúng N ô nhịp (gõ N vào ô **mỗi dòng**). Nhịp lấy đà không tính."],
  ["Số nốt", "Mỗi dòng chứa tối đa N nốt và dấu lặng. App **chỉ ngắt ở vạch nhịp**, nên dòng có thể ít hơn N chút, vì bản nhạc chuẩn không bao giờ ngắt giữa ô nhịp."],
]));
add(H2("Theo `//`"));
add(...example("ex_break_sl", "Dòng 1 hai ô nhịp, dòng 2 ba ô nhịp, dòng 3 một ô nhịp: đúng như các `//` đã đặt."));
add(H2("Số ô nhịp mỗi dòng"));
add(...fig("ex_break_bars", "Cùng bài nhạc ở chế độ Số ô nhịp, mỗi dòng 2 ô nhịp."));
add(H2("Số nốt mỗi dòng"));
add(...fig("ex_break_notes", "Chế độ Số nốt, tối đa 12 nốt mỗi dòng: ô 1 và 2 có 8 nốt, thêm ô 3 (8 nốt) sẽ vượt 12 nên ngắt. Các dòng sau tương tự."));
add(tip("Ở chế độ Số ô nhịp và Số nốt, các `//` bạn đã viết vẫn được tôn trọng. Nếu bấm vào một ô nhịp mà chỗ ngắt là do chế độ tự đặt, app sẽ nhắc bạn chuyển sang **Theo //** để tự đặt từng chỗ."));

add(H1("12. Ghi tên nốt dưới bản nhạc"));
add(PK("Mục **Ghi dưới nốt** trên thanh công cụ cho phép in chữ ngay dưới mỗi nốt, rất tiện cho bài tập. Có bốn nút, bật tắt riêng và kết hợp tùy ý, mỗi nút thêm một dòng chữ:"));
add(...table([2400, 3300, 3938], ["Nút", "In ra", "Ví dụ với nốt `0.5F4` trong giọng D major"], [
  ["Ký hiệu", "Đúng chữ bạn đã gõ", "`0.5F4`"],
  ["Tên nốt", "Tên nốt thực sự vang lên, kèm quãng", "`F#4`"],
  ["Đô Rê Mi", "Tên nốt theo Đô Rê Mi", "`Fa#`"],
  ["Đô Rê Mi + quãng", "Như trên, thêm số quãng", "`Fa#4`"],
]));
add(...example("ex_labels", "Ba nút Ký hiệu, Đô Rê Mi và Đô Rê Mi + quãng cùng bật."));
add(P("Các dòng chữ này nằm trong bản nhạc nên có mặt khi in và khi xuất PDF. Chỉ nốt đầu của một dấu nối mới có chữ."));

function ui(name, caption, wpx = 630) {
  const png = fs.readFileSync(`/tmp/docbuild/ui/${name}.png`), w = png.readUInt32BE(16), h = png.readUInt32BE(20);
  const out = [new Paragraph({
    keepNext: true, spacing: { before: 60, after: 40 },
    border: { top: { style: BorderStyle.SINGLE, size: 4, color: LINE, space: 2 }, bottom: { style: BorderStyle.SINGLE, size: 4, color: LINE, space: 2 }, left: { style: BorderStyle.SINGLE, size: 4, color: LINE, space: 2 }, right: { style: BorderStyle.SINGLE, size: 4, color: LINE, space: 2 } },
    children: [new ImageRun({ type: "png", data: png, transformation: { width: wpx, height: Math.round(wpx * h / w) }, altText: { title: name, description: caption || name, name } })],
  })];
  out.push(new Paragraph({ spacing: { after: 180 }, children: runs(caption || " ", { italics: true, size: 18, color: GREY }) }));
  return out;
}

add(H1("13. Làm quen với giao diện", { newPage: true }));
add(P("Màn hình chia làm ba khu: **cột trái** để soạn nhạc, **vùng giữa** hiện bản nhạc đúng như khi in, và **hai thanh công cụ** phía trên để chỉnh bố cục và điều khiển phát nhạc. Màu sắc cùng họ với các ứng dụng T17 khác (xanh navy chuyển sang xanh dương)."));
add(...ui("ui_main", "Màn hình chính: ô soạn bên trái, bản nhạc bên phải. Phiên bản nằm ở góc dưới bên trái."));
add(...table([2700, 6938], ["Khu vực", "Tác dụng"], [
  ["Thanh tiêu đề (trên cùng)", "Tên bài; các nút **Mới**, **Mở…**, **Lưu**, **Xuất bản nhạc ▾**, **In**, **Phát**."],
  ["Thanh bố cục (hàng 1 và 2)", "Cách xuống dòng, khổ giấy, cỡ khuông, khoảng cách dòng, phông khắc, ghi chữ dưới nốt, tự nối đuôi, tempo."],
  ["Thanh phát nhạc (hàng 3 và 4)", "Điểm bắt đầu và kết thúc, lặp lại, tốc độ, âm sắc, thanh tiến độ."],
  ["Cột trái, thẻ **Soạn**", "Thư viện bài của tôi, bài mẫu, ô soạn và khung thông báo lỗi nhạc lý."],
  ["Cột trái, thẻ **Cú pháp**", "Bảng tra cứu nhanh mọi ký hiệu ngay trong app."],
  ["Cột trái, thẻ **Cách hoạt động**", "Giải thích từ chữ ra bản nhạc."],
  ["Vùng giữa", "Bản nhạc. Bấm một ô nhịp để xuống dòng (chế độ Theo //), bấm chuột phải để đặt vùng phát. Nút − / + / ⤢ ở góc dưới phải để phóng to, thu nhỏ."],
  ["Chân trang", "Số phiên bản, giọng, nhịp, số ô nhịp, số trang."],
]));
add(H2("Thanh bố cục"));
add(...ui("ui_toolbar", "Hai hàng đầu: bố cục trang. Hàng ba và bốn: phát nhạc."));
add(...table([2600, 7038], ["Mục", "Tác dụng"], [
  ["Xuống dòng", "Tự động, Theo `//`, Số ô nhịp, Số nốt (phần 11)."],
  ["Khổ giấy", "A4 dọc, A4 ngang hoặc Letter."],
  ["Cỡ khuông", "Cố định, Vừa 1 trang, Vừa chiều rộng (phần 15)."],
  ["Khoảng cách dòng", "Rộng, Vừa (mặc định) hoặc Sát (phần 15)."],
  ["Phông khắc", "Leipzig (mặc định), Bravura, Leland, Petaluma, Gootville: kiểu chữ nốt nhạc."],
  ["Ghi dưới nốt", "In ký hiệu, tên nốt hoặc Đô Rê Mi dưới mỗi nốt (phần 12)."],
  ["Tự nối đuôi theo phách", "Bật: nốt móc tự nối theo phách. Tắt: chỉ những nhóm có `-` mới được nối."],
  ["Tempo", "Tốc độ dùng khi bài không có dòng `Tempo=`."],
]));
add(P("**Phiên bản** hiện ở góc dưới bên trái, ví dụ `v1.5.0 · 20/12/2026`. Nếu ô này chuyển sang màu hồng và báo “tệp lẫn phiên bản cũ”, trình duyệt đang giữ file cũ: nhấn Ctrl + F5 để tải lại."));

add(H2("Thư viện bài của tôi"));
add(P("Mọi bài bạn soạn có thể cất vào thư viện để mở lại bất cứ lúc nào, kể cả sau khi tắt app. Thư viện nằm ngay đầu thẻ **Soạn**."));
add(...ui("ui_lib", "Thư viện đã có hai bài. Chọn bài trong danh sách để mở.", 420));
add(...table([2400, 7238], ["Nút", "Tác dụng"], [
  ["**Lưu** (hoặc Ctrl + S)", "Bài đang mở từ thư viện: cập nhật ngay. Bài mới: hỏi tên rồi thêm vào thư viện."],
  ["**Lưu thành…**", "Lưu bản đang soạn thành một bài mới với tên khác, bài cũ giữ nguyên. Dùng khi muốn giữ nhiều phiên bản."],
  ["Danh sách “Thư viện của tôi”", "Chọn tên bài để mở. Số bài hiện ngay trong dòng đầu danh sách."],
  ["**Đổi tên**", "Đổi tên bài đang chọn."],
  ["**Xóa**", "Xóa bài đang chọn khỏi thư viện (có hỏi lại). Nội dung đang soạn trong ô vẫn giữ."],
]));
add(...ui("ui_lib_dialog", "Hộp thoại đặt tên khi lưu bài lần đầu. Tên mặc định lấy từ dòng `Title=`.", 520));
add(note("**Nơi lưu.** Bản `.exe` lưu thư viện trong thư mục `.storage` cạnh file exe. Khi dùng bằng trình duyệt, thư viện nằm trong bộ nhớ của chính trình duyệt đó, nên xóa dữ liệu duyệt web hoặc đổi trình duyệt sẽ mất. **Nên sao lưu định kỳ** bằng cách bấm **Xuất bản nhạc ▾ → Lưu bài nguồn ra file (.txt)**, rồi mở lại bằng nút **Mở…**.", "E8F1FB", "2F6FED"));

add(H2("Xuất bản nhạc"));
add(...ui("ui_export", "Menu xuất bản nhạc.", 420));
add(...table([2600, 7038], ["Định dạng", "Dùng để"], [
  ["PDF", "In ấn và gửi cho người khác. Đồ họa vector, nét nhạc sắc ở mọi cỡ."],
  ["SVG", "Chèn vào tài liệu hoặc chỉnh bằng phần mềm đồ họa. Bản nhạc nhiều trang được đóng gói vào một file .zip."],
  ["PNG 300 dpi", "Dán vào slide hoặc trang web. Nhiều trang cũng đóng gói .zip."],
  ["MusicXML", "Mở và chỉnh tiếp bằng MuseScore, Sibelius, Dorico hoặc Finale. Bài alto sax mang theo thông tin chuyển giọng nên các phần mềm này hiểu đúng."],
  ["MIDI", "Nghe bằng bất kỳ phần mềm âm nhạc nào. Với alto sax, MIDI là **tiếng thật** (thấp hơn nốt viết một quãng 6 trưởng)."],
  ["Trọn gói (.zip)", "PDF, SVG, MusicXML, MIDI và file nguồn .txt trong một lần."],
  ["Lưu bài nguồn ra file (.txt)", "Sao lưu nguồn bài để mang sang máy khác hoặc gửi cho bạn bè."],
]));
add(H2("Phím tắt"));
add(...table([2200, 7438], ["Phím", "Tác dụng"], [
  ["Ctrl + S", "Lưu bài vào Thư viện của tôi"],
  ["Ctrl + O", "Mở một file .txt hoặc .nfl"],
  ["Ctrl + P", "In bản nhạc"],
  ["Space", "Phát hoặc dừng (khi con trỏ không nằm trong ô soạn)"],
  ["Esc", "Đóng menu chuột phải hoặc hộp thoại"],
]));
add(note("Bản `NoteFlowStudio.exe` chạy được không cần mạng. Lần đầu mở, Windows có thể hỏi vì file chưa được ký số: bấm **More info**, rồi **Run anyway**.", "E8F1FB", "2F6FED"));

add(H1("14. Phát nhạc", { newPage: true }));
add(P("Bấm **Phát** (hoặc phím Space khi con trỏ không ở trong ô soạn) để nghe cả bài. Nốt đang phát được tô xanh trên bản nhạc, trang tự cuộn theo. Bấm **Dừng** hoặc nút ■ ở thanh phát nhạc để dừng."));
add(H2("14.1 Đặt điểm bắt đầu và kết thúc"));
add(P("Có hai cách chọn đoạn cần phát. Ô nhịp được đếm đúng như số nhỏ in đầu mỗi dòng trên bản nhạc (nhịp lấy đà là ô 0)."));
add(bullet("**Gõ số** vào ô *Phát từ ô nhịp … đến …* trên thanh phát nhạc. Để trống ô đầu là phát từ đầu bài, để trống ô cuối là phát đến hết bài."));
add(bullet("**Bấm chuột phải** vào ô nhịp trên bản nhạc, chọn *Bắt đầu phát từ ô nhịp n* hoặc *Kết thúc phát ở ô nhịp n*. Chọn *Phát cả bài* hoặc bấm nút ✕ để bỏ vùng đã đặt."));
add(...ui("ui_range", "Vùng phát từ ô 3 đến ô 7: hai cờ xanh đánh dấu điểm đầu và điểm cuối, phần ngoài vùng mờ đi. Menu chuột phải đang mở ở ô nhịp 8."));
add(P("Vùng phát được giữ khi bạn sửa nhạc (app tự cắt cho khớp số ô nhịp mới) và tự bỏ khi bạn mở một bài khác."));
add(H2("14.2 Lặp lại"));
add(...table([2200, 7438], ["Lựa chọn", "Kết quả"], [
  ["Tắt", "Phát một lần rồi dừng."],
  ["∞ Mãi mãi", "Phát vùng đã chọn liên tục cho đến khi bấm Dừng. Rất hợp để tập một đoạn khó."],
  ["N lần", "Phát đúng N lần (gõ N vào ô bên cạnh, từ 2 đến 99)."],
]));
add(P("Lặp lại ở đây là **lặp khi tập**, độc lập với dấu lặp `|: :|` viết trong bản nhạc (phần 18). Hai loại có thể dùng cùng nhau."));
add(H2("14.3 Tốc độ"));
add(P("Bốn mức 50%, 75%, 100%, 125% so với tempo của bài. Tập chậm 50% hoặc 75% rồi tăng dần là cách luyện nhanh nhất cho đoạn khó. Đổi tốc độ không làm đổi cao độ."));
add(H2("14.4 Âm sắc"));
add(...table([2800, 6838], ["Âm sắc", "Đặc điểm"], [
  ["**Sax alto C** (trầm ấm, mặc định)", "Tiếng sax alto mềm, trầm, rung nhẹ, có chút hơi thở lúc vào nốt. Dễ nghe lâu, hợp để tập."],
  ["**Sax alto B** (jazz)", "Sáng và dày hơn, vào nốt rõ hơn, hợp để nghe thử phong cách jazz."],
  ["**Piano**", "Tiếng piano tổng hợp. Hợp để kiểm tra cao độ và nhịp, không rung, nốt tắt dần tự nhiên."],
]));
add(P("Đổi âm sắc sẽ phát thử ba nốt ngắn để bạn nghe ngay. Với bài có `Instrument=alto sax`, app phát **tiếng thật** của sax, tức là thấp hơn nốt viết một quãng 6 trưởng, đúng như khi thổi alto sax thật."));
add(note("Âm sax trong app là **âm tổng hợp** (mô phỏng tiếng sax) nên chỉ gần giống chứ không thay được tiếng sax thật. Nó dành cho việc kiểm tra nốt, nhịp và hình dung giai điệu."));
add(H2("14.5 Thanh tiến độ theo độ dài phách"));
add(P("Bật **Thanh tiến độ** để thấy mỗi nốt “đầy dần” theo độ dài thật của nó trong lúc phát, giúp bạn cảm nhận nốt dài ngắn và đếm nhịp."));
add(...table([2300, 7338], ["Kiểu", "Hiển thị"], [
  ["Tắt", "Chỉ tô màu nốt đang phát."],
  ["Dưới nốt", "Mỗi nốt có một thanh nhỏ nằm dưới khuông, dài bằng đúng khoảng cách tới nốt kế tiếp. Nốt đang phát đầy dần từ trái sang phải."],
  ["Tô nền", "Nền xanh nhạt phía sau mỗi nốt, nốt đang phát được tô đậm dần kèm vạch đứng ở mép."],
]));
add(...ui("ui_prog_under", "Kiểu Dưới nốt, đang phát trong vùng ô 5 đến 7: các thanh phía trước đã đầy, thanh đang chạy đầy một phần."));
add(...ui("ui_prog_tint", "Kiểu Tô nền."));
add(H2("14.6 Thứ tự phát khi bài có lặp và nhảy đoạn"));
add(P("App phát đúng như người chơi sẽ chơi: chạy lại đoạn trong `|: :|`, chọn ngoặc kết `[1`/`[2` theo từng lần, nhảy theo D.C./D.S. và sang Coda. Chi tiết ở phần 18."));

add(H1("15. Bố cục trang", { newPage: true }));
add(H2("15.1 Khoảng cách dòng"));
add(P("Nếu các dòng nhạc cách nhau quá xa, chọn **Khoảng cách dòng** gọn hơn. Mức Vừa là mặc định."));
add(...table([2000, 3400, 4238], ["Mức", "Khoảng cách giữa các dòng", "Khi nào dùng"], [
  ["Rộng", "Như các bản trước", "Bản nhạc có nhiều chữ chú thích hoặc nhiều dòng chữ dưới nốt"],
  ["Vừa (mặc định)", "Gọn hơn Rộng khoảng 16%", "Dùng hằng ngày"],
  ["Sát", "Gọn hơn Rộng khoảng 22%", "Muốn nhét nhiều dòng vào một trang"],
]));
add(P("Con số trên đo trên bài thật (có ghi tên nốt dưới khuông). Bài ít chữ chú thích sẽ thấy khác biệt nhỏ hơn."));
add(H2("15.2 Cỡ khuông: cố định hoặc tự co giãn"));
add(...ui("ui_fit", "Chế độ Vừa 1 trang: app tự chọn cỡ lớn nhất trong khoảng 60% đến 120% mà vẫn gọn trong một trang. Chữ “→ đang dùng …%” cho biết mức đã chọn."));
add(...table([2400, 7238], ["Chế độ", "Cách hoạt động"], [
  ["Cố định", "Dùng đúng cỡ bạn chọn trong danh sách: Nhỏ, Vừa, Lớn, Rất lớn. Bài dài thì ra nhiều trang."],
  ["Vừa 1 trang", "App thử các mức từ **co tối thiểu** đến **co tối đa** (hai ô số bên cạnh, tính theo phần trăm của cỡ Vừa) và lấy mức **lớn nhất mà bài vẫn nằm trong 1 trang**. Bài ngắn thì được phóng tới mức tối đa, không kéo giãn quá đà. Nếu thu đến mức tối thiểu mà vẫn không vừa, app giữ mức tối thiểu và báo cần mấy trang, để chữ không nhỏ đến mức không đọc được."],
  ["Vừa chiều rộng", "Chọn mức **lớn nhất mà không phát sinh thêm dòng** so với số dòng bạn đã quy định bằng `//`, bằng “Số ô nhịp” hoặc bằng “Số nốt”. Cho kết quả hợp lý nhất khi bạn đã chọn cách xuống dòng riêng. Ở chế độ Xuống dòng **Tự động**, Verovio đã tự vừa chiều rộng nên chế độ này không có gì phải đổi."],
]));
add(tip("Mẹo: muốn in bài hát một trang cho đẹp, chọn **Vừa 1 trang**, đặt tối đa 120%, và để Xuống dòng ở **Số ô nhịp** (4 ô mỗi dòng là hợp lý với nhịp 4/4)."));

add(H1("16. Alto saxophone", { newPage: true }));
add(P("Alto sax là nhạc cụ **chuyển giọng** (transposing instrument): bản nhạc sax được viết cao hơn tiếng thật một quãng 6 trưởng. Khi người chơi đọc nốt Đô (C) trên bản nhạc và thổi nốt đó, tiếng vang ra là Mi giáng (Eb) thấp hơn. NoteFlow lo hết phần chuyển giọng này giúp bạn."));
add(H2("16.1 Bật chế độ alto sax"));
add(P("Thêm dòng `Instrument=alto sax` vào phần đầu của bài. Từ đó:"));
add(bullet("Những nốt bạn gõ được hiểu là **nốt viết** trên bản nhạc sax (mặc định, `Pitch=written`)."));
add(bullet("Khi phát nhạc và khi xuất MIDI, app dùng **tiếng thật**, tức là thấp hơn 9 nửa cung."));
add(bullet("Khi xuất MusicXML, thông tin chuyển giọng được ghi kèm, nên MuseScore, Sibelius… hiểu đúng đây là alto sax."));
add(bullet("App cảnh báo nếu có nốt ngoài âm vực (xem 16.3)."));
add(...example("ex_alto", "`Instrument=alto sax`: gam Đô viết trên bản nhạc sax. Khi phát, người nghe nghe tiếng Mi giáng trưởng."));
add(H2("16.2 Gõ theo tiếng thật: `Pitch=concert`"));
add(P("Nếu bạn có bản nhạc ở **cao độ thật** (concert pitch, như bản piano hoặc bản hợp âm) và muốn app đổi sang bản nhạc cho alto sax, thêm `Pitch=concert`. App sẽ đưa mọi nốt lên một quãng 6 trưởng và **đổi cả hóa biểu** (thêm 3 dấu thăng hoặc bớt 3 dấu giáng)."));
add(...example("ex_concert", "Gõ Mi giáng trưởng (tiếng thật). Bản in cho alto sax là Đô trưởng, không có dấu hóa."));
add(...table([3200, 3200, 3238], ["Giọng tiếng thật (concert)", "Giọng viết cho alto sax", "Số dấu hóa ở khuông sax"], [
  ["Eb major", "C major", "Không có"],
  ["Bb major", "G major", "1 thăng"],
  ["F major", "D major", "2 thăng"],
  ["C major", "A major", "3 thăng"],
  ["G major", "E major", "4 thăng"],
  ["D major", "B major", "5 thăng"],
  ["Ab major", "F major", "1 giáng"],
  ["Db major", "Bb major", "2 giáng"],
]));
add(note("Giọng thứ cũng đổi theo cách tương tự (ví dụ C minor tiếng thật là A minor viết cho alto sax). Giọng tiếng thật có nhiều dấu hóa như B major sẽ cho ra giọng viết có hơn 7 dấu: app đổi sang tên đồng âm và báo lưu ý."));
add(H2("16.3 Âm vực và cảnh báo"));
add(P("Âm vực alto sax (nốt viết): từ **Si giáng 3** (Bb3, nốt thấp nhất) lên **Fa thăng 6** (F#6, nốt cao thông thường). Người chơi giỏi còn chơi được các nốt cao hơn gọi là **altissimo**. App cảnh báo khi có nốt thấp hơn Bb3 hoặc cao hơn Si giáng 6, kèm danh sách các nốt đó."));
add(table([2800, 6838], ["Quãng", "Nốt viết (khóa Son)"], [
  ["Thấp nhất", "Bb3 (Si giáng quãng 3), nằm dưới khuông, ba dòng kẻ phụ"],
  ["Âm vực thoải mái cho người mới", "Khoảng D4 đến D5 (Rê quãng 4 đến Rê quãng 5)"],
  ["Cao thông thường", "Đến F6 hoặc F#6 (Fa thăng quãng 6)"],
  ["Altissimo", "Trên F#6, cần kỹ thuật riêng"],
]));
add(H2("16.4 Ký hiệu thể hiện"));
add(P("Gắn ký hiệu ngay sau nốt, **không có khoảng trắng**. Có thể kết hợp với số phách đứng trước và dấu nối, ví dụ `0.5B4>` hoặc `2E5fer~`."));
add(...table([2500, 2700, 4438], ["Viết", "Ký hiệu", "Cách chơi"], [
  ["`B4.`", "Staccato", "Ngắt, nốt ngắn và tách rời"],
  ["`B4>`", "Accent", "Nhấn mạnh nốt"],
  ["`B4^`", "Marcato", "Nhấn mạnh và ngắt, mạnh hơn accent"],
  ["`B4=`", "Tenuto", "Giữ trọn giá trị nốt, hơi nhấn"],
  ["`B4fer`", "Fermata", "Ngân dài tự do. Dùng được cho dấu lặng: `Rqfer`"],
  ["`B4tr`", "Trill (rung nốt)", "Luân phiên nhanh với nốt phía trên"],
  ["`B4/`", "Scoop", "Trượt từ thấp lên vào nốt (kiểu jazz)"],
  ["`B4\\`", "Fall", "Rơi xuống sau khi thổi nốt"],
  ["`B4^/`", "Doit", "Hất lên cao sau khi thổi nốt"],
  ["`B4gl C5`", "Glissando", "Lướt liền từ nốt này sang nốt kế tiếp"],
]));
add(...example("ex_art", "Hàng chữ dưới nốt là đoạn đã gõ. Ô 1: staccato. Ô 2: accent rồi marcato. Ô 3: tenuto. Ô 4: fermata trên nốt Mi và một dấu lặng."));
add(...example("ex_orn", "Ô 1: trill. Ô 2: nốt hoa mỹ. Ô 3: scoop và fall. Ô 4: doit và glissando."));
add(note("Scoop, fall, doit là ký hiệu jazz nhỏ do chính NoteFlow vẽ thêm lên bản nhạc, nên xuất hiện trong PDF, SVG và PNG của app. Khi mở file MusicXML bằng phần mềm khác, ký hiệu hiện ra theo cách phần mềm đó hỗ trợ."));
add(H2("16.5 Nốt hoa mỹ và dấu lấy hơi"));
add(bullet("**Nốt hoa mỹ (grace note)**: đặt trong ngoặc nhọn ngay trước nốt chính, không khoảng trắng: `{B4}C5`. Nhiều nốt hoa mỹ nối bằng `-`: `{A4-B4}C5`. Số đứng trước chọn loại móc: `{0.25A4}B4` là móc kép (mặc định là móc đơn). Nốt hoa mỹ không chiếm phách."));
add(bullet("**Dấu lấy hơi**: ký tự `'` đứng riêng, cách nốt một khoảng trắng, đặt ngay sau nốt cần lấy hơi: `C5 D5 '`. Rất tiện đánh dấu nơi thở trong câu nhạc dài."));
add(...example("ex_breath", "Dấu lấy hơi ở cuối mỗi câu."));
add(...example("ex_gl", "Glissando nối nốt Đô với nốt Son kế tiếp."));

add(H1("17. Cường độ và chữ chú thích", { newPage: true }));
add(P("Các lệnh bắt đầu bằng dấu `@` đứng **riêng, cách nốt một khoảng trắng**, và áp dụng cho nốt đứng ngay sau nó (trừ `@)` áp dụng cho nốt đứng ngay trước)."));
add(...table([3300, 6338], ["Viết", "Ý nghĩa"], [
  ["`@pp` `@p` `@mp` `@mf` `@f` `@ff`", "Cường độ từ rất nhẹ đến rất mạnh. Còn có `@ppp`, `@fff`, `@sfz` (nhấn đột ngột) và `@fp`."],
  ["`@cresc(` … `@)`", "To dần (hairpin mở ra). Dấu `@)` đứng ngay sau nốt cuối của đoạn to dần."],
  ["`@dim(` … `@)`", "Nhỏ dần (hairpin khép lại)."],
  ["`@text \"subtone\"`", "Chữ chú thích in phía trên khuông, đặt trong dấu nháy kép. Dùng cho subtone, growl, flutter, slap tongue…"],
  ["`@rit`", "Chữ rit. (chậm dần)."],
  ["`@atempo`", "Chữ a tempo (trở lại tốc độ cũ)."],
]));
add(...example("ex_dyn", "Ô 1: bắt đầu nhẹ (p). Ô 2: to dần bằng cresc. Ô 3: mạnh (f) rồi nhỏ dần. Ô 4: chữ subtone trên nốt cuối, cường độ pp."));
add(note("Dấu to dần, nhỏ dần chỉ thay đổi hình vẽ trên bản nhạc, còn khi phát nhạc, âm lượng các nốt giữ nguyên."));

add(H1("18. Lặp đoạn và nhảy đoạn", { newPage: true }));
add(P("Phần này là các quy ước chuẩn của bản nhạc in. Đọc chậm một lần, bạn sẽ hiểu được mọi bản nhạc sax in sẵn."));
add(H2("18.1 Dấu lặp `|: … :|`"));
add(P("`|:` mở đoạn lặp, `:|` đóng. Người chơi chơi đoạn ở giữa, đến `:|` thì quay lại `|:` và chơi lại **một lần nữa** (tổng cộng 2 lần). Nếu không có `|:` thì quay về đầu bài."));
add(...example("ex_rep", "Hai ô nhịp ở giữa được chơi hai lần, rồi chơi tiếp ô cuối."));
add(P("Muốn chơi nhiều hơn hai lần, thêm `x` và tổng số lần vào `:|`:"));
add(...example("ex_rep3", "`:|x3`: chơi đoạn ở giữa tổng cộng 3 lần."));
add(H2("18.2 Ngoặc kết 1 và 2 (volta)"));
add(P("Lần chơi thứ nhất kết thúc một kiểu, lần thứ hai kết thúc kiểu khác. Viết `[1` trước các ô nhịp của lần đầu và `[2` trước các ô của lần hai. Lần đầu **phải** kết thúc bằng `:|`."));
add(...example("ex_volta", "Lần 1 chơi ô có ngoặc 1 rồi quay lại. Lần 2 bỏ qua ngoặc 1, chơi ngoặc 2 rồi đi tiếp."));
add(bullet("`[1,2` dùng chung cho lần 1 và lần 2, hữu ích khi dùng `:|x3`."));
add(bullet("Ngoặc `[2` kéo dài cho đến vạch kép `||`, đến `|:` kế tiếp hoặc hết bài."));
add(H2("18.3 Nhảy đoạn: D.C., D.S., Fine, Coda"));
add(table([2800, 6838], ["Viết", "Ý nghĩa và cách chơi"], [
  ["`@fine`", "Dấu Fine (kết thúc). Đặt trong ô nhịp sẽ kết thúc bài, chỉ có tác dụng khi đã nhảy về bằng D.C. hoặc D.S."],
  ["`@dc`", "D.C. (Da Capo): quay về **đầu bài**. Đặt ở cuối ô nhịp."],
  ["`@dc-fine`", "D.C. al Fine: quay về đầu bài, chơi đến chỗ có `@fine` thì dừng."],
  ["`@dc-coda`", "D.C. al Coda: quay về đầu bài, đến `@tocoda` thì nhảy sang đoạn Coda."],
  ["`@segno`", "Đặt dấu Segno 𝄋 ở **đầu** ô nhịp chứa nó. Là nơi D.S. quay về."],
  ["`@ds` `@ds-fine` `@ds-coda`", "D.S. (Dal Segno): quay về chỗ có `@segno`, rồi giống như D.C."],
  ["`@tocoda`", "“To Coda”: sau khi đã nhảy về bằng D.C. hoặc D.S., đến đây thì nhảy sang ô nhịp có `@coda`."],
  ["`@coda`", "Đặt dấu Coda ⊕ ở đầu ô nhịp: nơi đoạn kết bắt đầu."],
]));
add(...example("ex_dcfine", "Chơi từ đầu đến hết, quay lại đầu, rồi dừng ở Fine (ô nhịp 2)."));
add(...example("ex_dscoda", "Chơi hết ô 4, quay về dấu Segno ở ô 2, đến To Coda ở ô 3 thì nhảy xuống Coda ở dòng dưới."));
add(H2("18.4 Nghỉ nhiều ô nhịp và chép ô nhịp"));
add(bullet("`R*3`: ba ô nhịp nghỉ nguyên (mỗi ô một dấu lặng tròn). Dùng khi các nhạc cụ khác chơi, sax chờ."));
add(bullet("`%`: chép lại nguyên ô nhịp ngay trước. Tiện cho các ô lặp giống hệt nhau. (Dòng chỉ gồm `%` được hiểu là dấu chép, còn dòng `% kèm chữ` là ghi chú.)"));
add(...example("ex_mrest", "Ô 1 có nốt, ba ô nghỉ, ô 5 là câu nhạc, ô 6 là chép lại ô 5."));
add(H2("18.5 App phát đúng thứ tự"));
add(P("Khi bấm Phát, NoteFlow đi đúng theo các dấu trên: chạy lại đoạn lặp, chọn ngoặc kết đúng lần, nhảy D.C./D.S., sang Coda. Vùng phát (phần 14.1) cũng áp dụng cho đoạn đã chọn, và cắt cả những cú nhảy vượt ra ngoài vùng."));
add(note("Sau khi nhảy về bằng D.C. hoặc D.S., các dấu lặp không được lặp lại nữa (đúng quy ước), và ngoặc kết dùng lần sau cùng."));

add(H1("19. Lỗi thường gặp", { newPage: true }));
add(...table([2900, 3300, 3438], ["Hiện tượng hoặc thông báo", "Nguyên nhân", "Cách sửa"], [
  ["“Ký hiệu không hợp lệ: D”", "Nốt thiếu số quãng", "Viết `D4`"],
  ["Gõ `-` mà nốt không nối đuôi", "Nốt đen, trắng, tròn không có đuôi để nối", "Dùng `0.5` hoặc nhỏ hơn, hoặc dùng `( )` nếu muốn nét cong"],
  ["“Ô nhịp n có x phách”", "Tổng phách khác chỉ số nhịp", "Sửa số phách, hoặc thêm `|` đúng chỗ"],
  ["“Ô nhịp n thiếu x phách”", "Ô giữa bài thiếu phách", "Thêm nốt hoặc dấu lặng cho đủ"],
  ["“Dấu nối ~ … không có nốt cùng cao độ”", "Nốt sau `~` khác tên hoặc quãng", "Sửa nốt sau, hoặc dùng `( )` để luyến"],
  ["“Có dấu ( mở … chưa được đóng”", "Thiếu `)`, hoặc ngoặc cách nốt bằng khoảng trắng", "Dán `(` và `)` sát vào nốt"],
  ["“Nhóm … chỉ hỗ trợ nhóm 2 đến 9 nốt”", "Nhóm `_` quá ít hoặc quá nhiều nốt", "Chia thành các nhóm nhỏ hơn"],
  ["“Trường độ … trong nhóm _ phải là nốt chuẩn”", "Giá trị lạ như `2.5` trong nhóm `_`", "Dùng giá trị chuẩn như 1, 0.5, 0.25"],
  ["Si giáng thành Si thường", "Viết `b4`", "Viết `Bb4`"],
  ["Nhóm `-` hoặc `_` bị tách rời", "Có khoảng trắng quanh `-` hoặc `_`", "Viết liền, không khoảng trắng"],
  ["Bản nhạc xuống dòng không như ý", "Đang ở chế độ Số ô nhịp hoặc Số nốt", "Chọn **Theo //** để tự đặt từng chỗ"],
  ["“Instrument=… chưa hỗ trợ”", "Tên nhạc cụ khác alto sax", "Dùng `Instrument=alto sax`"],
  ["“Ngoài âm vực alto sax: …”", "Có nốt thấp hơn Bb3 hoặc cao hơn Bb6 (nốt viết)", "Kiểm tra quãng tám. Nếu dùng `Pitch=concert`, nốt hiển thị đã là nốt viết (cao hơn nốt bạn gõ)"],
  ["“Lệnh @… chưa được hỗ trợ”", "Gõ sai tên lệnh", "Xem bảng ở phần 17 và 18"],
  ["“@text cần chữ đặt trong dấu nháy kép”", "Quên dấu nháy", "Viết `@text \"growl\"`"],
  ["Ngoặc `[1` vẫn chơi cả hai lần", "Ô cuối ngoặc 1 thiếu `:|`", "Kết thúc ngoặc 1 bằng `:|`"],
  ["“Dấu :| đứng trước mọi ô nhịp”", "Gõ `:|` ở đầu bài", "Bỏ đi hoặc đặt sau một ô nhịp"],
  ["Mất bài sau khi dùng trình duyệt", "Dữ liệu trình duyệt bị xóa", "Dùng bản .exe, và sao lưu .txt định kỳ (phần 13)"],
]));

add(H1("20. Hai bài mẫu tổng hợp"));
add(H2("Bài piano nhẹ: dùng đủ các ký hiệu cơ bản"));
add(P("Nhịp lấy đà, dấu luyến, nối đuôi, dấu nối qua vạch nhịp, nốt chùm, dấu bình và xuống dòng."));
add(...example("ex_full", "Dán đoạn mã vào app để thử và sửa."));
add(H2("Giai điệu cho alto sax"));
add(P("Dùng chế độ alto sax, dấu lặp với hai ngoặc kết, cường độ, to dần và fermata."));
add(...example("ex_full_alto", "Lần 1 chơi ô 1 đến 4 (ngoặc 1). Quay lại, lần 2 chơi ô 1 và 2, bỏ ngoặc 1 và chơi ngoặc 2 (ô 5 đến 7) rồi kết thúc."));
add(note("Mọi ví dụ trong tài liệu đều dán thẳng vào ô **Soạn** là chạy. Nếu muốn nghe, bấm **Phát** và chọn **Sax alto C**.", "E4F6EC", "2F9E6B"));

// ---------- document ----------
const doc = new Document({
  creator: "T17 NoteFlow Studio",
  title: "Hướng dẫn ký âm và sử dụng T17 NoteFlow Studio",
  styles: {
    default: { document: { run: { font: FONT, size: 22 } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 34, bold: true, color: NAVY },
        paragraph: { spacing: { before: 420, after: 160 }, keepNext: true, outlineLevel: 0,
          border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: "2F7BE0", space: 4 } } } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 26, bold: true, color: NAVY },
        paragraph: { spacing: { before: 260, after: 100 }, keepNext: true, outlineLevel: 1 } },
    ],
  },
  numbering: {
    config: [
      { reference: "bullets", levels: [
        { level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 280 } } } },
        { level: 1, format: LevelFormat.BULLET, text: "–", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 1000, hanging: 280 } } } },
      ] },
      ...NUMS.map(ref => ({ reference: ref, levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 360 } } } }] })),
    ],
  },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
    headers: { default: new Header({ children: [new Paragraph({ children: [new TextRun({ text: "T17 NoteFlow Studio · Hướng dẫn ký âm và sử dụng · v1.5.0", size: 18, color: GREY })] })] }) },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: "Trang ", size: 18, color: GREY }), new TextRun({ children: [PageNumber.CURRENT], size: 18, color: GREY })] })] }) },
    children: body,
  }],
});
Packer.toBuffer(doc).then(buf => { fs.writeFileSync("./NoteFlow-Huong-dan-ky-am.docx", buf); console.log("ok", buf.length); });
