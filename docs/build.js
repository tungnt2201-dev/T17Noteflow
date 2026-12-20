const fs = require("fs");
const D = require("docx");
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType, ShadingType, BorderStyle,
  AlignmentType, LevelFormat, HeadingLevel, Footer, Header, PageNumber, TabStopType,
} = D;

const EX = JSON.parse(fs.readFileSync("./examples.json", "utf8"));
const SZ = JSON.parse(fs.readFileSync("./sizes.json", "utf8"));

const NAVY = "06222E", PINK = "E0206B", GREY = "5A6B75", LIGHT = "EAF4F8", CODEBG = "F1F5F7", LINE = "B9D9E4";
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
    shading: hd ? { type: ShadingType.CLEAR, fill: "D5E8F0", color: "auto" } : undefined,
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
  new Paragraph({ spacing: { before: 0, after: 80 }, children: [new TextRun({ text: "T17 NoteFlow Studio", font: FONT, size: 22, bold: true, color: PINK })] }),
  new Paragraph({ spacing: { after: 100 }, children: [new TextRun({ text: "Hướng dẫn ký âm", font: FONT, size: 60, bold: true, color: NAVY })] }),
  P("Gõ bản nhạc bằng chữ, app vẽ ra bản nhạc chuẩn nhạc lý để xem, in và xuất file. Tài liệu này giải thích từng ký hiệu, kèm bản nhạc thật do chính app vẽ ra từ đoạn mã ngay phía trên.", { run: { size: 24, color: GREY } }),
  P("Áp dụng cho NoteFlow Studio **phiên bản 1.4.0** trở lên. Số phiên bản luôn hiện ở **góc dưới bên trái** của app.", { run: { size: 20, color: GREY } }),
);

add(H1("1. Bắt đầu trong 1 phút"));
add(...numbered([
  "Mở app (file `NoteFlowStudio.exe`, nhấp đúp là chạy).",
  "Bấm **Mới**, rồi gõ hoặc dán đoạn dưới đây vào ô **Soạn**.",
  "Bản nhạc hiện ra bên phải sau chừng một phần tư giây. Sai chỗ nào, khung dưới ô soạn báo ngay chỗ đó.",
  "Bấm **Xuất bản nhạc ▾** và chọn PDF, SVG, PNG, MusicXML hoặc MIDI. Bấm **Phát** để nghe.",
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

add(H1("13. Giao diện và xuất file"));
add(H2("Thanh công cụ"));
add(...table([2400, 7238], ["Mục", "Tác dụng"], [
  ["Khổ giấy", "A4 dọc, A4 ngang hoặc Letter."],
  ["Cỡ khuông", "Nhỏ, Vừa, Lớn, Rất lớn: chỉnh cỡ nốt và khoảng cách dòng."],
  ["Phông khắc", "Leipzig (mặc định), Bravura, Leland, Petaluma, Gootville: kiểu chữ nốt nhạc."],
  ["Tempo", "Tốc độ dùng khi bài không có dòng `Tempo=`."],
  ["− / + / ⤢", "Thu nhỏ, phóng to, vừa chiều rộng ô xem."],
]));
add(P("**Phiên bản** hiện ở góc dưới bên trái, ví dụ `v1.4.0 · 20/12/2026`. Nếu ô này chuyển sang màu hồng và báo “tệp lẫn phiên bản cũ”, trình duyệt đang giữ file cũ: nhấn Ctrl + F5 để tải lại."));
add(H2("Xuất bản nhạc"));
add(...table([2600, 7038], ["Định dạng", "Dùng để"], [
  ["PDF", "In ấn và gửi cho người khác. Đồ họa vector, nét nhạc sắc ở mọi cỡ."],
  ["SVG", "Chèn vào tài liệu hoặc chỉnh bằng phần mềm đồ họa. Bản nhạc nhiều trang được đóng gói vào một file .zip."],
  ["PNG 300 dpi", "Dán vào slide hoặc trang web. Nhiều trang cũng đóng gói .zip."],
  ["MusicXML", "Mở và chỉnh tiếp bằng MuseScore, Sibelius, Dorico hoặc Finale."],
  ["MIDI", "Nghe bằng bất kỳ phần mềm âm nhạc nào."],
  ["Trọn gói (.zip)", "PDF, SVG, MusicXML, MIDI và file nguồn .txt trong một lần."],
]));
add(H2("Phím tắt và phát nhạc"));
add(...table([2200, 7438], ["Phím", "Tác dụng"], [
  ["Ctrl + S", "Lưu bài đang soạn thành file .txt"],
  ["Ctrl + O", "Mở một file .txt hoặc .nfl"],
  ["Ctrl + P", "In bản nhạc"],
  ["Space", "Phát hoặc dừng (khi con trỏ không nằm trong ô soạn). Nốt đang phát được tô màu hồng."],
]));
add(note("Bản `NoteFlowStudio.exe` chạy được không cần mạng. Lần đầu mở, Windows có thể hỏi vì file chưa được ký số: bấm **More info**, rồi **Run anyway**. Bài đang soạn và các tùy chọn được nhớ trong thư mục `.storage` nằm cạnh file exe, nên chép cả hai sang máy khác là giữ nguyên.", "E8F1FB", "2F6FED"));

add(H1("14. Lỗi thường gặp"));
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
]));

add(H1("15. Bài mẫu tổng hợp"));
add(P("Một bài ngắn dùng đủ các ký hiệu: nhịp lấy đà, dấu luyến, nối đuôi, dấu nối qua vạch nhịp, nốt chùm, dấu bình và xuống dòng."));
add(...example("ex_full", "Bài mẫu hoàn chỉnh. Bạn có thể dán đoạn mã vào app để thử và sửa."));

// ---------- document ----------
const doc = new Document({
  creator: "T17 NoteFlow Studio",
  title: "Hướng dẫn ký âm T17 NoteFlow Studio",
  styles: {
    default: { document: { run: { font: FONT, size: 22 } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 34, bold: true, color: NAVY },
        paragraph: { spacing: { before: 420, after: 160 }, keepNext: true, outlineLevel: 0,
          border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: "FF2E7E", space: 4 } } } },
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
    headers: { default: new Header({ children: [new Paragraph({ children: [new TextRun({ text: "T17 NoteFlow Studio · Hướng dẫn ký âm", size: 18, color: GREY })] })] }) },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: "Trang ", size: 18, color: GREY }), new TextRun({ children: [PageNumber.CURRENT], size: 18, color: GREY })] })] }) },
    children: body,
  }],
});
Packer.toBuffer(doc).then(buf => { fs.writeFileSync("./NoteFlow-Huong-dan-ky-am.docx", buf); console.log("ok", buf.length); });
