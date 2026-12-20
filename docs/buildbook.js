const fs = require("fs");
const D = require("docx");
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType, ShadingType, BorderStyle,
  AlignmentType, LevelFormat, HeadingLevel, Footer, Header, PageNumber, TabStopType,
} = D;

const EX = Object.assign(JSON.parse(fs.readFileSync("./examples.json","utf8")), JSON.parse(fs.readFileSync("./book_examples.json","utf8")));
const H3x = t => new Paragraph({ children: [new TextRun({ text: t, bold: true, size: 24, color: NAVY, font: FONT })], keepNext: true, spacing: { before: 200, after: 80 } });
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

const body = [];
const add = (...x) => x.flat().forEach(e => body.push(e));
// ---------- helper for simple 2-3 column facts ----------
const kv = (rows) => table([2800, 6838], ["Mục", "Nội dung"], rows);

// ---------- cover ----------
add(
  new Paragraph({ spacing: { before: 0, after: 120 }, children: [new ImageRun({ type: "png", data: fs.readFileSync("/tmp/docbuild/img/logo.png"), transformation: { width: 72, height: 72 }, altText: { title: "T17NOTE", description: "Biểu tượng T17", name: "logo" } })] }),
  new Paragraph({ spacing: { after: 80 }, children: [new TextRun({ text: "T17 NoteFlow Studio · Sách học", font: FONT, size: 22, bold: true, color: PINK })] }),
  new Paragraph({ spacing: { after: 100 }, children: [new TextRun({ text: "Nhạc lý cơ bản cho người mới học Alto Saxophone", font: FONT, size: 52, bold: true, color: NAVY })] }),
  P("Từ cầm kèn lần đầu, đọc nốt, hợp âm, đến hiểu thế giới saxophone: các nghệ sĩ, thể loại, cách hòa tấu cùng nhạc cụ khác. Mọi bài tập đều có sẵn đoạn mã NoteFlow để bạn dán vào app, xem bản nhạc và nghe thử.", { run: { size: 24, color: GREY } }),
  P("Dành cho người **chưa biết gì về nhạc**. Không cần đọc hết một lần: đi theo thứ tự các phần, mỗi tuần một ít.", { run: { size: 20, color: GREY } }),
);
add(H1("Cách dùng cuốn sách này"));
add(bullet("**Phần 1** giúp bạn làm quen với cây kèn: cấu tạo, tư thế, hơi thở, âm đầu tiên."));
add(bullet("**Phần 2** là nhạc lý nhập môn: đọc nốt, nhịp, gam, quãng, hợp âm, và chuyện chuyển giọng của alto sax."));
add(bullet("**Phần 3** là bài tập và bài hát, xếp từ dễ đến khó, kèm kế hoạch 12 tuần."));
add(bullet("**Phần 4** là kiến thức phổ thông về saxophone: lịch sử, người và sự kiện, nhạc cổ điển, jazz, pop, các hình thức song tấu và hòa tấu."));
add(bullet("**Phụ lục** có cách chọn kèn, bảng thuật ngữ, danh sách nên nghe và bảng tra cú pháp NoteFlow."));
add(tip("**Dùng cùng NoteFlow Studio.** Mỗi bản nhạc trong sách có đoạn mã ngay phía trên. Bấm **Mới** trong app, dán đoạn mã vào ô **Soạn**, bấm **Phát** để nghe bằng âm **Sax alto**. Các bài có dòng `Instrument=alto sax` được viết theo **nốt viết** (nốt trên bản nhạc sax), app tự phát đúng tiếng thật thấp hơn một quãng 6 trưởng."));
add(note("Sách là tài liệu tự học nhập môn. Với kỹ thuật thổi, tư thế và bấm nốt, **một giáo viên trực tiếp** luôn tốt hơn sách: họ sửa được những lỗi bạn không tự thấy. Nếu bị đau môi, đau răng, chóng mặt khi thổi, hãy dừng lại và nghỉ."));

// ===================== PART 1 =====================
add(H1("Phần 1. Làm quen với cây kèn", { newPage: true }));
add(H2("1. Alto saxophone là gì"));
add(P("Saxophone (thường gọi là sax) là nhạc cụ **hơi, thuộc nhóm kèn gỗ** (woodwind) dù thân kèn làm bằng đồng thau. Lý do xếp vào kèn gỗ: âm thanh phát ra nhờ **một lưỡi gà đơn** (single reed) rung trên miệng kèn, giống kèn clarinet, chứ không phải nhờ môi người chơi rung như kèn đồng (trumpet, trombone)."));
add(P("Saxophone do người Bỉ **Adolphe Sax** (1814 đến 1894) phát minh và đăng ký bằng sáng chế năm **1846** ở Paris. Ông muốn có một nhạc cụ vừa to khỏe như kèn đồng, vừa linh hoạt như kèn gỗ."));
add(...table([2000, 2400, 5238], ["Loại sax", "Giọng kèn", "Đặc điểm"], [
  ["Soprano", "Si giáng (Bb)", "Nhỏ nhất thường gặp, âm sáng, cao. Thường thẳng như kèn clarinet, cũng có loại cong."],
  ["**Alto**", "**Mi giáng (Eb)**", "**Cỡ vừa, âm ấm và rõ, dễ học nhất. Đây là cây kèn của cuốn sách này.**"],
  ["Tenor", "Si giáng (Bb)", "To hơn, âm dày và trầm, rất được ưa chuộng trong jazz và rock."],
  ["Baritone", "Mi giáng (Eb)", "Rất to, âm trầm, thường làm nền cho cả nhóm."],
]));
add(P("Người mới thường chọn **alto** vì kèn vừa tay, hơi thổi vừa phải, nhiều tài liệu và bản nhạc dễ tìm, và chuyển sang tenor hoặc soprano sau này rất thuận lợi vì cách bấm nốt giống nhau."));
add(H2("Alto đứng ở đâu trong âm nhạc"));
add(bullet("**Nhạc cổ điển**: các bản concerto, nhạc thính phòng và những đoạn solo nổi tiếng trong dàn nhạc (phần 17)."));
add(bullet("**Jazz**: alto là một trong những giọng nói chính của bebop, hard bop và jazz hiện đại (phần 18)."));
add(bullet("**Pop, rock, soul, funk**: các đoạn solo sax làm nên dấu ấn nhiều bài hát (phần 19)."));
add(bullet("**Ban nhạc trường học, dàn kèn (concert band, marching band) và big band**: gần như luôn có alto."));

add(H2("2. Cấu tạo và chuẩn bị kèn"));
add(...table([2400, 7238], ["Bộ phận", "Chức năng và lưu ý"], [
  ["Miệng kèn (mouthpiece)", "Nơi bạn ngậm. Phần đầu mỏng gọi là **tip**. Người mới nên dùng miệng kèn cho học viên (loại có độ mở nhỏ đến vừa)."],
  ["Lưỡi gà (reed)", "Miếng nứa mỏng gắn vào miệng kèn, rung khi bạn thổi và tạo ra âm thanh. Người mới nên dùng **độ cứng 2 hoặc 2,5**. Lưỡi gà là vật tiêu hao, cần thay khi sứt hoặc mất độ đàn hồi."],
  ["Vòng siết (ligature)", "Giữ lưỡi gà áp vào miệng kèn. Vặn vừa chặt, không quá mạnh."],
  ["Cổ kèn (neck)", "Ống cong nối miệng kèn với thân. Phải lắp chắc, nhưng xoay nhẹ nhàng, **không nắm vào các phím** khi lắp."],
  ["Thân kèn (body)", "Chứa các lỗ và phím. Bạn bấm phím bằng ngón tay để thay đổi độ dài cột không khí, từ đó đổi nốt."],
  ["Phím cái (octave key)", "Phím ở mặt sau, bấm bằng ngón cái trái, để chuyển sang quãng tám cao."],
  ["Loa kèn (bell)", "Phần loe ở đầu dưới. Hướng về phía bạn lúc ngồi, hướng ra phía trước khi đứng."],
  ["Dây đeo (neck strap)", "Dây đeo cổ, **rất quan trọng**: cây alto nặng hơn bạn nghĩ, và dây đeo giúp tay thả lỏng."],
]));
add(H2("Lắp kèn, từng bước"));
add(...numbered([
  "Ngâm đầu lưỡi gà vào nước hoặc ngậm trong miệng khoảng 30 giây cho mềm.",
  "Lắp **vòng siết** lên miệng kèn (chưa siết), rồi đặt lưỡi gà lên mặt phẳng của miệng kèn, **mặt phẳng của lưỡi gà úp vào miệng kèn**.",
  "Căn đầu lưỡi gà **bằng với đầu miệng kèn** (mép lưỡi gà và mép miệng kèn thẳng hàng), rồi vặn nhẹ vòng siết vừa đủ giữ.",
  "Bôi một chút mỡ nút bần (cork grease) lên nút bần ở đầu cổ kèn, rồi **xoay nhẹ** miệng kèn vào đến khoảng giữa nút bần.",
  "Lắp cổ kèn vào thân, xoay cho phím cái ở cổ kèn khớp, rồi siết ốc cổ kèn.",
  "Đeo dây đeo, móc kèn vào, điều chỉnh độ dài để miệng kèn chạm miệng bạn mà **không phải cúi cổ hay nâng cằm**.",
]));
add(H2("Cất kèn, sau mỗi buổi tập"));
add(bullet("Tháo lưỡi gà, lau nhẹ, cất vào hộp lưỡi gà (reed case), **không để lưỡi gà dính trên miệng kèn**."));
add(bullet("Lau miệng kèn và **luồn khăn lau (swab)** qua thân kèn và cổ kèn để hút hơi ẩm."));
add(bullet("Không xịt chất tẩy lên pad (miếng đệm da dưới phím). Không để kèn trong xe nóng hoặc nơi ẩm."));

add(H2("3. Tư thế, hơi thở và ngậm kèn"));
add(H3x("Tư thế"));
add(bullet("Ngồi thẳng ở nửa trước của ghế, hoặc đứng thẳng, **hai vai thả lỏng**. Kèn nằm bên phải thân bạn, **hơi chếch**."));
add(bullet("**Tay trái ở trên, tay phải ở dưới**. Ngón cái tay phải đỡ phần móc của thân kèn, ngón cái tay trái chạm phím cái."));
add(bullet("Ngón tay **cong tự nhiên, đặt nhẹ trên phím** như đang cầm một quả cầu nhỏ. Đừng ấn mạnh."));
add(H3x("Hơi thở"));
add(P("Âm sax khỏe hay yếu phần lớn do hơi thở. Bạn thở bằng **bụng** (cơ hoành): hít vào thì **bụng và hai bên sườn nở ra**, vai không nhún lên. Thổi ra là **luồng hơi đều, ấm, như đang thổi hơi vào kính để làm mờ kính**, không phải thổi tắt nến."));
add(...numbered([
  "Đứng thẳng, đặt một tay lên bụng.",
  "Hít vào qua miệng trong **4 nhịp**, thấy bụng phồng ra.",
  "Thổi ra thật đều trong **8 nhịp**, như thổi lên kính.",
  "Lặp lại 5 lần trước mỗi buổi tập, không cần kèn.",
]));
add(H3x("Ngậm kèn (embouchure)"));
add(...numbered([
  "Đặt **răng trên** lên mặt trên của miệng kèn, cách đầu miệng kèn khoảng 1,5 đến 2 cm.",
  "**Môi dưới cuộn nhẹ che răng dưới**, đóng vai trò đệm mềm cho lưỡi gà. Đừng cắn.",
  "**Hai khóe môi khép lại** quanh miệng kèn, như đang nói chữ “u”, để không rò hơi.",
  "Cằm hơi căng về phía trước, má **không phồng lên**.",
  "Hơi thổi vào miệng kèn **đều và ấm**.",
]));
add(note("Tập ngậm kèn ngắn thôi, mỗi lần 10 đến 15 phút trong tuần đầu. Cơ môi cũng cần luyện như cơ tay. Nếu môi đau rát, dừng lại và nghỉ."));

add(H2("4. Âm đầu tiên và bài tập nốt dài"));
add(P("Bắt đầu chỉ với **miệng kèn và cổ kèn**: ngậm, thổi một hơi đều. Một âm sạch sẽ, không rít (tiếng ré), là nốt **La viết (A5)** trên miệng kèn kèm cổ kèn, nếu đúng thì nghe gần như nốt “Đô thăng cao” (khoảng C#6 đúng tiếng thật). Khi đã ổn, lắp vào thân kèn và thổi nốt đầu tiên."));
add(P("**Nốt dài** (long tones) là bài tập quan trọng nhất của mọi người chơi kèn, dù mới học hay đã nhiều năm. Mục tiêu là nốt **đều, tròn, không rung, không ngắt**."));
add(...example("p_long", "Nốt dài: mỗi nốt 4 nhịp, tempo 60. Thổi hết hơi đều, nốt không to lên cũng không nhỏ đi."));
add(bullet("Bắt đầu với **B4, A4, G4** (ba nốt bấm bằng tay trái, dễ nhất)."));
add(bullet("Mỗi nốt giữ **4 đến 8 nhịp**, nghỉ 4 nhịp để thở, rồi tiếp."));
add(bullet("Nghe âm thanh của mình: **sạch** hay **rè**? **đều** hay **dao động**? Nếu rè hoặc rít, kiểm tra lại cách ngậm và lưỡi gà."));
add(bullet("Tập trước gương để kiểm tra vai và má."));

add(H2("5. Bấm nốt: bảng bấm cơ bản"));
add(P("Alto sax có **sáu ngón chính**: ba ngón tay trái (trỏ 1, giữa 2, áp út 3) bấm các phím phía trên, ba ngón tay phải (trỏ 4, giữa 5, áp út 6) bấm các phím phía dưới. Ngón cái trái giữ phím cái (**O**). Ngón út hai tay dành cho các phím nốt thấp và nốt cao."));
add(...table([1500, 1500, 3300, 3338], ["Nốt viết", "Tên Đô Rê Mi", "Ngón bấm", "Ghi chú"], [
  ["B4", "Si", "1", "Nốt đầu tiên nên học"],
  ["A4", "La", "1 2", ""],
  ["G4", "Son", "1 2 3", "Cả ba ngón tay trái"],
  ["F#4", "Fa thăng", "1 2 3 + 5", "Thêm ngón giữa phải"],
  ["F4", "Fa", "1 2 3 + 4", "Thêm ngón trỏ phải"],
  ["E4", "Mi", "1 2 3 + 4 5", ""],
  ["D4", "Rê", "1 2 3 + 4 5 6", "Cả sáu ngón: nốt thấp thường dùng"],
  ["C5", "Đô", "2", "Ngón giữa tay trái"],
  ["C#5", "Đô thăng", "(không bấm phím nào)", "Nốt “trống”"],
  ["D5", "Rê", "O + 1 2 3 + 4 5 6", "Như D4 và thêm phím cái"],
  ["E5", "Mi", "O + 1 2 3 + 4 5", "Quy tắc: nốt cao hơn một quãng tám = nốt thấp + O"],
  ["F5", "Fa", "O + 1 2 3 + 4", ""],
  ["F#5", "Fa thăng", "O + 1 2 3 + 5", "Nốt dùng để so âm (xem dưới)"],
  ["G5", "Son", "O + 1 2 3", ""],
  ["A5", "La", "O + 1 2", ""],
  ["B5", "Si", "O + 1", ""],
  ["C6", "Đô", "O + 2", ""],
]));
add(note("Bảng này là **cách bấm tiêu chuẩn** cho các nốt hay dùng của người mới. Bấm kèn còn nhiều nốt khác (nốt thấp dưới D4, nốt thăng giáng, nốt rất cao, cách bấm thay thế). Hãy đối chiếu với **bảng bấm in kèm kèn** hoặc nhờ giáo viên kiểm tra, vì một số loại kèn có thêm phím."));
add(tip("**So âm với nốt F#5.** Trên alto sax, nốt **Fa thăng viết (F#5)** phát ra tiếng thật **La 440 Hz** (A4), nốt chuẩn dùng để so âm khi hòa tấu. Bạn có thể dùng máy so âm (tuner) hoặc app đàn piano để thổi nốt này và chỉnh vị trí miệng kèn trên cổ kèn: đẩy vào thì âm cao lên, kéo ra thì âm thấp xuống."));

// ===================== PART 2 =====================
add(H1("Phần 2. Nhạc lý nhập môn", { newPage: true }));
add(P("Phần này không đòi bạn phải biết gì từ trước. Mỗi mục có một bản nhạc minh họa để bạn **nhìn, nghe và thổi**. Các bản nhạc đều là **nốt viết** trên khóa Son, đúng với bản nhạc sax bạn sẽ gặp."));

add(H2("6. Khuông nhạc, khóa Son và tên nốt"));
add(P("Nhạc được viết trên **khuông nhạc** gồm **5 dòng kẻ** và 4 khe. Các nốt nằm trên dòng hoặc trong khe: nốt càng **cao** (về âm thanh) thì nằm càng **cao** trên khuông. Ký hiệu ở đầu khuông là **khóa Son**: nó cho biết dòng thứ hai (từ dưới lên) là nốt **Son (G4)**."));
add(P("Có **bảy tên nốt**, lặp đi lặp lại, ở Việt Nam thường gọi là Đô Rê Mi Fa Son La Si, ở nước ngoài gọi bằng chữ cái:"));
add(...table([1100, 1100, 1100, 1100, 1100, 1100, 1100], ["C", "D", "E", "F", "G", "A", "B"], [["Đô", "Rê", "Mi", "Fa", "Son", "La", "Si"]]));
add(...example("b_stave", "Từ Đô giữa (C4) lên Đô cao hơn (C5). Số 4, 5 là **quãng tám** (octave): C5 cao hơn C4 đúng một quãng tám."));
add(P("**Âm vực** (range) là phạm vi từ nốt thấp nhất đến cao nhất của nhạc cụ. Alto sax có âm vực viết từ **Si giáng 3 (Bb3)** đến **Fa thăng 6 (F#6)**, rộng hơn hai quãng tám."));
add(...example("b_range", "Âm vực alto sax (nốt viết): từ Bb3 đến F#6. Các nốt nằm dưới hoặc trên khuông được thêm **dòng kẻ phụ**."));
add(bullet("Người mới thường chơi thoải mái trong khoảng **D4 đến D5**."));
add(bullet("Nốt trên F#6 gọi là **altissimo**, cần kỹ thuật riêng."));

add(H2("7. Trường độ, dấu lặng và nhịp"));
add(P("Mỗi nốt có **trường độ** (độ dài). Tính bằng **phách**; tạm hiểu một phách là một lần bạn gõ chân. Nốt **đen** dài 1 phách. Các nốt khác tính theo nốt đen:"));
add(...table([2400, 1600, 5638], ["Nốt", "Số phách", "Gợi ý đếm"], [
  ["Nốt tròn", "4", "Một... hai... ba... bốn..."],
  ["Nốt trắng", "2", "Một... hai..."],
  ["Nốt đen", "1", "Một"],
  ["Nốt móc đơn", "0,5", "Chia mỗi phách làm hai: “một và”, “hai và”"],
  ["Nốt móc kép", "0,25", "Chia mỗi phách làm bốn: “một-e-và-a”"],
]));
add(...example("b_dur", "Nốt tròn, hai nốt trắng, bốn nốt đen, rồi móc đơn trộn nốt đen. Mỗi ô nhịp đủ **4 phách**."));
add(P("**Dấu lặng** là khoảng im lặng có độ dài tương ứng với nốt. Im lặng cũng là âm nhạc, và đếm đúng dấu lặng quan trọng như thổi đúng nốt."));
add(...example("b_rests", "Lặng đen, lặng trắng, lặng móc đơn, và ô nhịp lặng nguyên."));
add(bullet("**Dấu chấm dôi** sau nốt cộng thêm **một nửa** trường độ: nốt đen chấm dôi = 1 + 0,5 = 1,5 phách."));
add(bullet("**Dấu nối** (nét cong giữa hai nốt cùng cao độ) cộng hai trường độ lại, chơi như **một nốt dài**."));
add(...example("b_dot", "Nốt đen chấm dôi nối nốt móc, nốt trắng chấm dôi, và hai nốt trắng nối nhau."));
add(H3x("Nhịp (time signature)"));
add(P("Hai con số ở đầu bài cho biết **mỗi ô nhịp có bao nhiêu phách** và phách tính bằng nốt gì. Ô nhịp được ngăn bằng **vạch nhịp**."));
add(...table([1800, 3400, 4438], ["Nhịp", "Cách đếm", "Cảm giác"], [
  ["4/4", "**1** 2 3 4 (nhấn phách 1, nhấn nhẹ phách 3)", "Phổ biến nhất: pop, rock, jazz, hành khúc"],
  ["3/4", "**1** 2 3", "Điệu valse, nhẹ nhàng, xoay tròn"],
  ["2/4", "**1** 2", "Hành khúc, điệu polka"],
  ["6/8", "**1** 2 3 **4** 5 6 (hai nhóm ba)", "Rung rinh như ru, hay dùng trong ballad và blues chậm"],
  ["5/4", "**1** 2 3 **4** 5 (3 + 2)", "Hiếm, nổi tiếng với “Take Five”"],
]));
add(...example("b_t34", "Nhịp 3/4: mỗi ô nhịp ba phách."));
add(...example("b_t68", "Nhịp 6/8: sáu nốt móc đơn thành hai nhóm ba, ô sau là hai nốt đen chấm dôi."));
add(tip("**Dùng máy đếm nhịp (metronome).** Luyện mọi bài với metronome, bắt đầu **chậm** (60 đến 70 phách mỗi phút), tăng 5 đến 10 chỉ khi bạn chơi đúng ba lần liên tiếp. Trong NoteFlow, `Tempo=` đặt tốc độ gốc và nút **Tốc độ** (50%, 75%, 100%) giúp bạn tập chậm."));

add(H2("8. Cung, nửa cung và dấu hóa"));
add(P("Khoảng cách giữa hai nốt gần nhau nhất trên đàn piano (phím trắng sang phím đen kề bên) là **nửa cung** (bán cung, semitone). **Một cung** (tone) bằng hai nửa cung. Trong bảy nốt tự nhiên, chỉ có hai chỗ là nửa cung: **Mi đến Fa** và **Si đến Đô**; các chỗ còn lại là một cung."));
add(...table([2400, 1500, 5738], ["Dấu hóa", "Ký hiệu", "Tác dụng"], [
  ["Dấu thăng", "#", "Nâng nốt lên **nửa cung** (Fa thăng = F#)"],
  ["Dấu giáng", "b", "Hạ nốt xuống **nửa cung** (Si giáng = Bb)"],
  ["Dấu bình", "n", "Hủy dấu thăng hoặc giáng trước đó"],
  ["Thăng kép, giáng kép", "## , bb", "Nâng hoặc hạ **một cung**"],
]));
add(bullet("Dấu hóa viết **ngay trước nốt** và có hiệu lực **đến hết ô nhịp** (cho đúng nốt đó, đúng quãng đó)."));
add(bullet("Dấu hóa ở **đầu khuông** (sau khóa Son) gọi là **hóa biểu**: áp dụng cho **cả bài**."));

add(H2("9. Gam, giọng và hóa biểu"));
add(P("**Gam** (scale) là dãy nốt đi lên hoặc xuống liền bậc trong một giọng. Gam **trưởng** (major) nghe sáng, vui, vững vàng. Công thức luôn là:"));
add(P("**Cung · Cung · Nửa cung · Cung · Cung · Cung · Nửa cung** (viết tắt: C C N C C C N)."));
add(...example("b_gamC", "Gam Đô trưởng (C major): chỉ toàn nốt trắng trên đàn piano, nên không cần dấu hóa."));
add(P("Bắt đầu gam từ nốt khác thì công thức đó **tự sinh ra dấu hóa**. Ví dụ gam Son trưởng cần **Fa thăng** để giữ đúng công thức; gam Fa trưởng cần **Si giáng**."));
add(...example("b_gamG", "Gam Son trưởng (G major): một dấu thăng (F#) ở hóa biểu."));
add(...example("b_gamF", "Gam Fa trưởng (F major): một dấu giáng (Bb) ở hóa biểu."));
add(H3x("Vòng quãng năm: bảng hóa biểu"));
add(...table([1800, 3600, 4238], ["Số dấu", "Giọng trưởng", "Các dấu hóa (theo thứ tự)"], [
  ["0", "C", "(không có)"],
  ["1 thăng", "G", "F#"],
  ["2 thăng", "D", "F# C#"],
  ["3 thăng", "A", "F# C# G#"],
  ["4 thăng", "E", "F# C# G# D#"],
  ["1 giáng", "F", "Bb"],
  ["2 giáng", "Bb", "Bb Eb"],
  ["3 giáng", "Eb", "Bb Eb Ab"],
  ["4 giáng", "Ab", "Bb Eb Ab Db"],
]));
add(tip("Mẹo nhớ thứ tự dấu thăng: **F C G D A E B** (Fa Đô Son Rê La Mi Si). Dấu giáng đọc ngược lại: **B E A D G C F**."));
add(H3x("Gam thứ"));
add(P("Gam **thứ** (minor) nghe buồn, sâu lắng hơn. Mỗi giọng trưởng có một giọng thứ **cùng hóa biểu**, gọi là giọng thứ **song song**: Đô trưởng song song với **La thứ**; Son trưởng với **Mi thứ**. Gam thứ có ba dạng thường gặp:"));
add(bullet("**Thứ tự nhiên** (natural): chỉ dùng nốt trong hóa biểu."));
add(bullet("**Thứ hòa thanh** (harmonic): nâng bậc 7 nửa cung, tạo âm “Trung Đông” đặc trưng."));
add(bullet("**Thứ giai điệu** (melodic): đi lên nâng bậc 6 và 7, đi xuống như thứ tự nhiên."));
add(...example("b_minorA", "La thứ: dòng 1 là tự nhiên, dòng 2 là hòa thanh (G#), dòng 3 là giai điệu đi lên (F# và G#)."));

add(H2("10. Quãng"));
add(P("**Quãng** là khoảng cách giữa hai nốt. Gọi tên bằng **số bậc** đếm cả hai nốt đầu và cuối: Đô lên Mi là quãng **3** (Đô, Rê, Mi). Cùng số bậc nhưng có thể khác độ lớn nên có thêm chữ trưởng, thứ, đúng."));
add(...example("b_int", "Các quãng từ Đô: quãng 2, 3, 4, 5, 6, 7 và quãng tám."));
add(...table([2400, 2200, 5038], ["Quãng", "Số nửa cung", "Nghe giống"], [
  ["Quãng 2 thứ", "1", "Nhạc phim “Jaws” (hai nốt sát nhau, căng thẳng)"],
  ["Quãng 2 trưởng", "2", "Mở đầu “Happy Birthday”"],
  ["Quãng 3 thứ", "3", "Mở đầu “Greensleeves”"],
  ["Quãng 3 trưởng", "4", "Mở đầu “When the Saints Go Marching In”"],
  ["Quãng 4 đúng", "5", "Mở đầu “Here Comes the Bride” (hôn lễ)"],
  ["Quãng 5 đúng", "7", "Mở đầu “Twinkle, Twinkle, Little Star”"],
  ["Quãng tám", "12", "Hai chữ “Some-where” trong “Over the Rainbow”"],
]));
add(P("**Vì sao quãng quan trọng với sax?** Mỗi quãng cho tay bạn một “cử động” nhất định. Luyện quãng giúp bạn đọc nhạc nhanh, tai bắt được giai điệu, và về sau **tự chơi ứng tác** (improvisation) trong jazz."));

add(H2("11. Hợp âm"));
add(P("**Hợp âm** là ba nốt trở lên vang lên cùng lúc. Nhạc cụ chỉ chơi một nốt một lần như sax thì chơi các nốt của hợp âm **lần lượt**, gọi là **rải âm** (arpeggio). Hiểu hợp âm giúp bạn biết **nốt nào “nằm đúng chỗ”** trong một đoạn nhạc."));
add(H3x("Tam âm (triad): ba nốt xếp chồng quãng 3"));
add(...table([2000, 3000, 4638], ["Loại", "Cấu tạo (từ nốt gốc)", "Ví dụ Đô"], [
  ["Trưởng", "3 trưởng + 3 thứ (nghe sáng)", "C: Đô Mi Son"],
  ["Thứ", "3 thứ + 3 trưởng (nghe buồn)", "Cm: Đô Mi giáng Son"],
  ["Giảm", "3 thứ + 3 thứ (căng thẳng)", "Cdim: Đô Mi giáng Son giáng"],
  ["Tăng", "3 trưởng + 3 trưởng (mơ hồ, treo)", "Caug: Đô Mi Son thăng"],
]));
add(...example("b_triads", "Rải âm của bốn loại tam âm trên nốt Đô. Chữ phía trên khuông là tên hợp âm."));
add(H3x("Hợp âm bảy (seventh chord)"));
add(P("Thêm nốt thứ tư cách nốt thứ ba một quãng 3. Hợp âm bảy là “màu” đặc trưng của **jazz**."));
add(...table([2200, 3200, 4238], ["Ký hiệu", "Tên", "Cảm giác"], [
  ["Cmaj7", "Bảy trưởng", "Mơ màng, êm, “jazz” kinh điển"],
  ["C7", "Bảy át (dominant)", "Có xu hướng “đi tiếp”, rất dùng trong blues"],
  ["Cm7", "Thứ bảy", "Ấm, mềm"],
  ["Cm7b5", "Thứ bảy giáng năm (nửa giảm)", "Căng, hay dùng làm ii của giọng thứ"],
]));
add(...example("b_7th", "Rải âm các hợp âm bảy trên nốt Đô."));
add(H3x("Tiến trình hợp âm ii, V, I"));
add(P("Tiến trình quan trọng nhất của jazz: **ii, V, I**. Trong giọng Đô trưởng: **Dm7** (bậc II) đến **G7** (bậc V) đến **Cmaj7** (bậc I). Nghe nó như chuỗi “căng, căng hơn, giải tỏa”."));
add(...example("b_251", "Tiến trình ii, V, I trong giọng Đô trưởng, mỗi hợp âm là một rải âm."));
add(P("Hãy tập **rải âm** của mọi hợp âm trong bài trước khi chơi giai điệu: tay bạn sẽ nhớ chúng. Phần 13 có bài tập từng bước."));

add(H2("12. Alto sax là nhạc cụ chuyển giọng"));
add(P("Đây là điều khiến người mới hay bối rối nhất. **Alto sax ở giọng Mi giáng (Eb)**. Khi bạn thổi nốt Đô **viết** trên bản nhạc, kèn lại phát ra **Mi giáng** thấp hơn (đúng một quãng 6 trưởng, 9 nửa cung). Bản nhạc cho sax được viết **cao hơn tiếng thật** như vậy để người chơi bấm giống nhau trên mọi cây kèn trong họ sax."));
add(...table([3400, 3000, 3238], ["Nốt viết (sax đọc)", "Tiếng thật (concert)", "Ghi chú"], [
  ["C5", "Eb4", "Thấp hơn 9 nửa cung"],
  ["G4", "Bb3", ""],
  ["B4", "D4", ""],
  ["F#5", "A4 (440 Hz)", "Nốt so âm"],
]));
add(P("Khi chơi cùng piano hoặc guitar, **họ đọc nhạc ở giọng tiếng thật (concert pitch)**, còn bạn đọc nhạc ở giọng viết. Bảng chuyển giọng giữa hai bên:"));
add(...table([3200, 3200, 3238], ["Giọng tiếng thật (piano)", "Giọng viết cho alto sax", "Dấu hóa của bạn"], [
  ["Eb major", "C major", "Không có"],
  ["Bb major", "G major", "1 thăng"],
  ["F major", "D major", "2 thăng"],
  ["C major", "A major", "3 thăng"],
  ["G major", "E major", "4 thăng"],
  ["Ab major", "F major", "1 giáng"],
]));
add(P("Cùng một giai điệu, hai bản nhạc khác nhau. Dưới đây là “Ode to Joy” của Beethoven: bản **tiếng thật** (piano) và bản **viết cho alto sax**."));
add(...example("b_ode_c", "Bản tiếng thật (concert) trong giọng Si giáng trưởng, dành cho piano hoặc nhạc cụ không chuyển giọng."));
add(...example("b_ode_a", "Bản viết cho alto sax (Giọng Son trưởng). Gõ đúng nốt tiếng thật nhưng thêm `Instrument=alto sax` và `Pitch=concert`, NoteFlow tự chuyển giọng. Nghe thử sẽ được **cùng tiếng thật** với bản trên."));
add(tip("**Trong NoteFlow:** `Instrument=alto sax` nghĩa là bạn gõ nốt viết (cách thông thường). Thêm `Pitch=concert` nếu bạn đang có bản nhạc tiếng thật và muốn app đổi sang bản cho alto sax."));

// ===================== PART 3 =====================
add(H1("Phần 3. Luyện tập", { newPage: true }));
add(P("Bài tập xếp từ dễ đến khó. **Mỗi bài tập chơi 3 đến 5 lần, rồi chuyển sang bài kế**, đừng ép một bài cho đến khi hoàn hảo. Luôn khởi động bằng nốt dài."));
add(H2("13. Bài tập từng bước"));
add(H3x("Bước 1: ba nốt đầu tiên (B, A, G)"));
add(P("Chỉ dùng **tay trái** (ngón 1, 2, 3). Đọc tên nốt dưới khuông, bấm đúng ngón và thổi."));
add(...example("p_l1", "Bài 1: Si, La, Son. Tempo 70. Nhìn dưới nốt để biết tên."));
add(H3x("Bước 2: thêm nốt Đô"));
add(...example("p_l2", "Bài 2: thêm C5 (ngón giữa tay trái). Chú ý nốt Đô bấm bằng **một ngón**, khác với B và A."));
add(H3x("Bước 3: các nốt thấp (D, E, F, G)"));
add(P("Thêm **tay phải**. Giữ cả ba ngón tay trái đặt sẵn trên phím, chỉ thêm ngón phải."));
add(...example("p_l3", "Bài 3: Rê, Mi, Fa, Son, La, Si, Đô, rồi xuống. Mỗi nốt thêm một ngón tay phải."));
add(H3x("Bước 4: quãng tám cao (dùng phím cái)"));
add(...example("p_l4", "Bài 4: D5 đến A5. Giữ phím cái bằng ngón cái trái, bấm như quãng tám thấp."));
add(H3x("Bước 5: gam Son trưởng"));
add(...example("p_gamG", "Gam Son trưởng đi lên rồi xuống (một quãng tám). Nhớ Fa thăng."));
add(bullet("Tập **chậm**, tay thả lỏng, mỗi nốt đều như nhau."));
add(bullet("Khi đã quen, tập **không nhìn tên nốt**: tắt nút **Ghi dưới nốt** trong app."));
add(H3x("Bước 6: nhịp điệu"));
add(...example("p_rhythm", "Một nốt, đổi nhịp điệu: đen, trắng, móc đơn, chấm dôi. Vỗ tay hoặc đếm to trước rồi mới thổi."));
add(H3x("Bước 7: ngắt, luyến và nhấn (articulation)"));
add(P("**Cách bắt đầu nốt** bằng lưỡi: chạm **đầu lưỡi** nhẹ vào đầu lưỡi gà như đang nói “ta” hoặc “tu”, rồi thả ra để hơi chạy tiếp. Đây là **tonguing**."));
add(...table([2400, 2000, 5238], ["Ký hiệu", "Tên", "Cách thổi"], [
  ["Chấm trên nốt (`.`)", "Staccato", "Ngắt, chạm lưỡi nhanh và dừng hơi sớm"],
  ["Dấu nhấn (`>`)", "Accent", "Nốt có tiếng “nhấn” rõ ở đầu"],
  ["Nét cong nối nốt", "Legato", "Chỉ chạm lưỡi ở nốt đầu, các nốt sau **chỉ đổi ngón**, hơi chạy liền"],
]));
add(...example("p_tongue", "Ô 1: staccato. Ô 2: một nét legato qua bốn nốt. Ô 3: accent. Ô 4: kết hợp."));
add(H3x("Bước 8: rải âm và hợp âm"));
add(P("Rải âm giúp ngón tay và tai quen với hợp âm."));
add(...example("p_arp", "Rải âm các hợp âm C, F, G trong tiến trình I, IV, V, rồi kết ở C."));
add(...example("p_arp2", "Tiến trình I, vi, IV, V trong giọng Son trưởng: G, Em, C, D, rồi về G. Đây là tiến trình có mặt trong rất nhiều bài pop."));

add(H2("14. Bài hát quen thuộc"));
add(P("Những giai điệu sau là **dân ca hoặc nhạc cổ điển đã hết bản quyền**, đã đặt sẵn ở giọng dễ cho alto sax (nốt viết). Tập từng ô, rồi ghép lại."));
add(...example("s_hcb", "Hot Cross Buns: ba nốt B, A, G."));
add(...example("s_mary", "Mary Had a Little Lamb: thêm nốt D5 (dùng phím cái). Dùng `//` để chia hai dòng."));
add(...example("s_clair", "Au clair de la lune: dân ca Pháp, rất hợp để tập thổi liền hơi."));
add(...example("s_twinkle", "Twinkle, Twinkle, Little Star: bốn ô đầu. Nhảy quãng 5 ở hai nốt đầu."));
add(...example("s_ode", "Ode to Joy (Beethoven): một trong những giai điệu dễ hát nhất của nhạc cổ điển. Chú ý nốt đen chấm dôi."));

add(H2("15. Kế hoạch luyện tập 12 tuần"));
add(P("Mỗi buổi **20 đến 30 phút**, **5 ngày mỗi tuần** tốt hơn 2 giờ một lần mỗi tuần. Chia thời gian: **5 phút** khởi động (thở, nốt dài), **10 phút** kỹ thuật (gam, rải âm), **10 phút** bài hát, **5 phút** chơi lại bài yêu thích."));
add(...table([1200, 4100, 4338], ["Tuần", "Mục tiêu", "Bài tập"], [
  ["1", "Lắp kèn, ngậm kèn, âm đầu tiên", "Thở bụng, âm trên miệng kèn, nốt dài B A G"],
  ["2", "Đọc nốt khuông Son, tay trái", "Bài 1, Hot Cross Buns"],
  ["3", "Thêm nốt C5, nhịp 4/4", "Bài 2, Mary Had a Little Lamb"],
  ["4", "Nốt thấp, tay phải", "Bài 3, Au clair de la lune"],
  ["5", "Phím cái, quãng tám", "Bài 4, Twinkle Twinkle"],
  ["6", "Gam Son trưởng, đếm nhịp", "Gam, Ode to Joy"],
  ["7", "Nhịp điệu: móc đơn, chấm dôi", "Bài nhịp điệu, metronome 70"],
  ["8", "Tonguing, legato", "Bài ngắt luyến, tăng tempo dần"],
  ["9", "Gam Đô, Fa trưởng", "Gam, 2 bài hát mới"],
  ["10", "Rải âm tam âm", "Bài rải âm C, F, G"],
  ["11", "Hợp âm bảy, ii V I", "Rải âm Dm7, G7, Cmaj7"],
  ["12", "Tổng kết, chơi một bài hoàn chỉnh", "Chọn bài bạn thích, ghi âm chính mình nghe lại"],
]));
add(tip("**Ghi âm chính bạn.** Điện thoại là đủ. Nghe lại sau một ngày: bạn sẽ nghe ra những điều lúc đang thổi không nhận thấy, như nhịp lỡ hay nốt hơi lệch."));

// ===================== PART 4 =====================
add(H1("Phần 4. Thế giới saxophone", { newPage: true }));
add(P("Hiểu sax trong bối cảnh lớn giúp bạn nghe nhạc có chiều sâu hơn, biết nên tìm nghe ai, học từ ai, và chơi chung với ai."));
add(H2("16. Câu chuyện của Adolphe Sax và dòng thời gian"));
add(...table([1600, 8038], ["Năm", "Sự kiện"], [
  ["1814", "Adolphe Sax sinh ở Dinant, Bỉ, trong một gia đình làm nhạc cụ."],
  ["1842", "Sax đến Paris. Nhà soạn nhạc Hector Berlioz viết khen ngợi các nhạc cụ mới của ông."],
  ["1846", "Sax đăng ký bằng sáng chế saxophone ở Pháp. Ông thiết kế cả một họ nhạc cụ cỡ khác nhau."],
  ["Cuối thế kỷ 19", "Sax được đưa vào dàn nhạc quân đội Pháp và nhiều nước, rồi vào các ban kèn."],
  ["1900 đến 1920", "Sax vào nhạc thính phòng, dàn nhạc giao hưởng. Debussy nhận lời đặt hàng một bản rhapsody cho sax (Elise Hall)."],
  ["1920 đến 1930", "Thời đại jazz: sax trở thành tiếng nói chính của nhạc jazz. Sidney Bechet (soprano), Coleman Hawkins (tenor) tạo nên phong cách sax jazz đầu tiên."],
  ["1928", "Marcel Mule thành lập tứ tấu sax đầu tiên ở Pháp (Quatuor de Saxophones de Paris)."],
  ["1934", "Glazunov viết concerto cho alto sax, dành cho Sigurd Rascher."],
  ["Thập niên 1940", "**Bebop** ra đời ở New York, Charlie Parker (alto) cùng Dizzy Gillespie (kèn trumpet) làm thay đổi cách chơi jazz."],
  ["1954", "Newport Jazz Festival lần đầu tổ chức tại Mỹ."],
  ["1959", "Năm của nhiều album lịch sử: “Kind of Blue” (Miles Davis, có Cannonball Adderley và John Coltrane), “Time Out” (Dave Brubeck, Paul Desmond), “The Shape of Jazz to Come” (Ornette Coleman)."],
  ["1960 đến 1965", "Coltrane ra “Giant Steps” (1960) và “A Love Supreme” (1965). Getz và Gilberto đưa bossa nova ra thế giới (1964)."],
  ["1967", "Montreux Jazz Festival bắt đầu ở Thụy Sĩ."],
  ["1970 đến 1980", "Sax xuất hiện mạnh trong pop và rock, ví dụ “Baker Street” (1978)."],
  ["Hiện nay", "Sax có mặt trong mọi thể loại: giáo dục, đường phố, nhạc phim, quảng cáo, mạng xã hội."],
]));
add(P("Sax từng bị xem là quá “ồn ào” hoặc quá “mới” bởi một số nhà soạn nhạc cổ điển, nhưng chính vì **âm sắc linh hoạt** (có thể ngọt ngào, gắt, thì thầm hoặc gào) mà sax trở thành nhạc cụ thích hợp nhất để **kể chuyện** trong jazz và nhạc phổ thông."));

add(H2("17. Sax trong nhạc cổ điển"));
add(P("Sax là nhạc cụ trẻ hơn nhiều so với violin hay piano nên ít có mặt trong dàn nhạc giao hưởng truyền thống, nhưng nhiều nhà soạn nhạc đã dành cho sax những đoạn **solo nổi tiếng**:"));
add(...table([3000, 6638], ["Tác phẩm", "Điểm nên nghe"], [
  ["Bizet, L’Arlésienne, Suite số 1 (1872)", "Đoạn solo alto sax trong Menuet, một trong những solo sax đầu tiên trong dàn nhạc."],
  ["Ravel, Boléro (1928)", "Có cả sax sopranino, sax soprano và sax tenor chơi các đoạn giai điệu nổi bật."],
  ["Ravel, “Il vecchio castello” (Pictures at an Exhibition, bản phối 1922)", "Alto sax solo thơ mộng cho cả đoạn dài."],
  ["Debussy, Rhapsodie cho sax và dàn nhạc", "Đặt hàng từ năm 1901, hoàn thiện sau đó. Tác phẩm kinh điển cho alto sax."],
  ["Glazunov, Concerto cho alto sax giọng Mi giáng (1934)", "Một concerto cho alto sax được chơi nhiều nhất."],
  ["Ibert, Concertino da camera (1935)", "Nhanh, rộn ràng, đầy kỹ thuật."],
]));
add(P("Các nghệ sĩ đóng góp cho sax cổ điển: **Marcel Mule** (Pháp, 1901 đến 2001), **Sigurd Rascher** (1907 đến 2001), **Jean-Marie Londeix**. Mule đặt nền cho kỹ thuật và giảng dạy sax cổ điển hiện đại."));
add(tip("Nghe sax cổ điển để học **âm thanh tròn, gọn, giữ nốt đều và không rung quá mức**, tức là thứ nền tảng nhất khi bạn tập nốt dài."));

add(H2("18. Sax trong jazz: các nhân vật nên biết"));
add(P("Không ở đâu sax tỏa sáng hơn jazz. Dưới đây là những cái tên bạn gặp đi gặp lại. Đừng cố nhớ hết: chọn **một người** có âm sắc bạn thích, nghe nhiều lần, và bắt đầu từ đó."));
add(...table([2400, 1500, 5738], ["Nghệ sĩ", "Kèn", "Ghi chú và nên nghe"], [
  ["Sidney Bechet (1897 đến 1959)", "Soprano", "Một trong những nhạc sĩ jazz đầu tiên, âm sắc rung mạnh mẽ."],
  ["Coleman Hawkins (1904 đến 1969)", "Tenor", "“Body and Soul” (1939): đưa tenor thành nhạc cụ solo jazz."],
  ["Lester Young (1909 đến 1959)", "Tenor", "Phong cách nhẹ nhàng, thoải mái, ảnh hưởng nhiều thế hệ."],
  ["Johnny Hodges (1907 đến 1970)", "Alto", "Giọng alto ngọt ngào trong dàn nhạc của Duke Ellington."],
  ["**Charlie Parker** (1920 đến 1955)", "**Alto**", "Biệt danh “Bird”. Cha đẻ của bebop. Nghe “Ko-Ko”, “Now’s the Time”, “Donna Lee”."],
  ["**Cannonball Adderley** (1928 đến 1975)", "**Alto**", "Âm sắc ấm, vui, đậm chất blues. “Kind of Blue” (1959), “Mercy, Mercy, Mercy” (1966)."],
  ["**Paul Desmond** (1924 đến 1977)", "**Alto**", "Âm sắc khô, nhẹ, tinh tế. Soạn “Take Five” trong album “Time Out” (1959, nhịp 5/4)."],
  ["John Coltrane (1926 đến 1967)", "Tenor, soprano", "“Giant Steps” (1960), “A Love Supreme” (1965)."],
  ["Sonny Rollins (sinh 1930)", "Tenor", "“Saxophone Colossus” (1956)."],
  ["Stan Getz (1927 đến 1991)", "Tenor", "Đưa bossa nova ra thế giới trong “Getz/Gilberto” (1964)."],
  ["Ornette Coleman (1930 đến 2015)", "Alto", "Mở đầu free jazz với “The Shape of Jazz to Come” (1959)."],
  ["Phil Woods (1931 đến 2015)", "Alto", "Nối tiếp phong cách Parker, kỹ thuật cực tốt."],
  ["Gerry Mulligan (1927 đến 1996)", "Baritone", "Tiếng sax baritone nhẹ nhàng của nhạc jazz “cool”."],
]));
add(H3x("Cách các nghệ sĩ alto khác nhau"));
add(bullet("**Parker**: nhanh, sắc, đầy ý tưởng, nghe hơi “lao đi”."));
add(bullet("**Adderley**: ấm, vui, đậm cảm xúc blues và gospel."));
add(bullet("**Desmond**: nhẹ, khô, như đang thì thầm, gần với giọng người nói."));
add(bullet("**Hodges**: ngọt, trượt (portamento), rất “hát”."));

add(H2("19. Sax trong pop, rock, soul và funk"));
add(P("Một đoạn sax solo có thể khiến một bài hát đi vào lịch sử. Dưới đây là vài ví dụ nổi tiếng (bạn có thể tìm nghe):"));
add(...table([3400, 6238], ["Bài hát hoặc nghệ sĩ", "Ghi chú"], [
  ["“Baker Street” (Gerry Rafferty, 1978)", "Đoạn sax alto mở đầu nổi tiếng do Raphael Ravenscroft chơi."],
  ["“Careless Whisper” (George Michael, 1984)", "Giai điệu sax alto (Steve Gregory) đã trở thành biểu tượng của thập niên 80."],
  ["“Born to Run” (Bruce Springsteen, 1975)", "Sax tenor của Clarence Clemons, linh hồn của E Street Band."],
  ["“Money” và “Us and Them” (Pink Floyd, 1973)", "Sax của Dick Parry."],
  ["James Brown và Maceo Parker", "Maceo Parker (alto) là gương mặt của funk: nhịp ngắt, gọn, rất “groove”."],
  ["“Lily Was Here” (Candy Dulfer, 1989)", "Alto sax trong một bản nhạc pop jazz nổi tiếng."],
  ["David Sanborn", "Alto sax cho nhiều nghệ sĩ pop và rock, âm sắc giàu cảm xúc."],
  ["Kenny G", "Sax soprano, nhạc smooth jazz, rất phổ biến trên thế giới."],
]));
add(P("Bạn cũng có thể gặp sax trong **mạng xã hội, phim hoạt hình và đời sống**: ví dụ cựu tổng thống Mỹ Bill Clinton chơi sax tenor trên truyền hình năm 1992, hay Lisa Simpson trong phim hoạt hình “The Simpsons” chơi sax baritone."));
add(P("Với khán giả Việt Nam, bạn có thể tìm nghe nghệ sĩ saxophone **Trần Mạnh Tuấn**, một tên tuổi quen thuộc của sax trong nhạc nhẹ và nhạc jazz ở Việt Nam."));

add(H2("20. Sax cùng nhạc cụ khác: song tấu, tam tấu, hòa tấu"));
add(P("Sax hiếm khi chơi một mình. Mỗi cách kết hợp tạo nên một **màu** và một **vai trò** khác nhau cho sax:"));
add(...table([2600, 7038], ["Hình thức", "Cách kết hợp và vai trò của sax"], [
  ["**Solo** (một người)", "Sax chơi một mình hoặc có nền ghi âm. Thử thách về hơi thở và sự tự tin."],
  ["**Song tấu** (duo) sax + piano", "Piano chơi hợp âm và nền, sax hát giai điệu. Hình thức phổ biến nhất khi học."],
  ["Song tấu sax + guitar", "Guitar nhẹ nhàng, hợp bossa nova, ballad, acoustic."],
  ["Song tấu sax + double bass", "Rất “trần”, đòi hỏi nhịp rất chắc. Thường thấy trong jazz thính phòng."],
  ["Song tấu hai sax", "Hai cây alto hoặc alto + tenor, đối đáp nhau, hợp âm hai bè."],
  ["**Tam tấu, tứ tấu jazz** (trio, quartet)", "Sax + piano + bass + trống: nhóm cơ bản của jazz. Sax làm giai điệu và solo."],
  ["**Tứ tấu sax** (soprano, alto, tenor, baritone)", "Bốn loại sax hòa vào nhau như một “dàn hợp xướng” bốn bè. Kho nhạc cổ điển và jazz rất phong phú."],
  ["**Dàn kèn (horn section)**", "Sax cùng trumpet và trombone chơi các đoạn “hit” ngắn, dày trong nhạc soul, funk, pop."],
  ["**Big band**", "Khoảng 16 nhạc công: **5 sax** (thường 2 alto, 2 tenor, 1 baritone), 4 trumpet, 4 trombone, và nhóm nhịp điệu (piano, guitar, bass, trống). Sax chơi các đoạn hòa âm dày và solo."],
  ["**Dàn kèn (concert band) và marching band**", "Dàn nhạc trường học, quân đội. Sax là nhạc cụ nền tảng, thường là alto và tenor."],
  ["**Dàn nhạc giao hưởng**", "Sax chỉ xuất hiện ở những tác phẩm riêng, thường là một người chơi sax được mời cho đoạn solo."],
]));
add(H3x("Sax làm việc với từng nhạc cụ"));
add(bullet("**Piano và guitar**: chơi hợp âm và “đệm”. Nếu cả hai cùng chơi hợp âm, sax chọn khoảng trống để solo."));
add(bullet("**Bass và trống (nhóm nhịp)**: giữ nhịp điệu và nền hòa âm. **Nhìn và nghe bass** là cách tốt nhất để không lạc nhịp."));
add(bullet("**Trumpet và trombone**: “anh em” trong dàn kèn. Trumpet sáng và cao, trombone trầm và tròn, sax nằm giữa, ấm và linh hoạt."));
add(bullet("**Clarinet và flute**: cùng nhóm kèn gỗ. Nhiều nghệ sĩ sax chuyên nghiệp chơi thêm clarinet và flute (gọi là “doubling”)."));
add(bullet("**Giọng hát**: sax thường được chọn để “hát” cùng ca sĩ, chen vào chỗ ca sĩ ngừng."));
add(tip("**Khi chơi cùng nhóm, nhớ chuyển giọng.** Nếu piano chơi hợp âm C, sax alto phải đọc nhạc ở giọng A (viết) để ra cùng tiếng thật. Luôn kiểm tra **bản nhạc là tiếng thật hay viết cho sax**."));

add(H2("21. Các phong cách và cách tiếp cận"));
add(...table([2200, 7438], ["Phong cách", "Đặc điểm"], [
  ["Cổ điển", "Âm sắc tròn, gọn. Đọc đúng từng nốt. Ít dùng kỹ thuật “bẻ nốt”."],
  ["Swing (thập niên 1930, 1940)", "Nhịp “nhảy”, hai nốt móc đơn liền nhau được đọc **không đều** (nốt đầu dài hơn, nốt sau ngắn). Big band, Duke Ellington, Count Basie."],
  ["Blues", "Gam blues, nốt “buồn” (blue note), hỏi đáp giữa các câu nhạc. Hợp âm đơn giản, cảm xúc mạnh."],
  ["Bebop", "Nhanh, nhiều nốt, hòa âm phức tạp. Charlie Parker, Dizzy Gillespie."],
  ["Cool jazz và hard bop", "Cool: êm, nhẹ (Stan Getz, Paul Desmond). Hard bop: mạnh, đậm blues và gospel (Cannonball Adderley)."],
  ["Bossa nova và Latin", "Nhịp điệu Brazil nhẹ nhàng, sax tenor hoặc alto hát giai điệu êm."],
  ["Funk và soul", "Nhịp ngắt, gọn, lặp (groove). Sax chơi các câu ngắn nhịp nhàng cùng dàn kèn."],
  ["Free jazz", "Không ràng buộc hợp âm hay nhịp truyền thống (Ornette Coleman, Coltrane giai đoạn muộn)."],
  ["Smooth jazz", "Nhẹ, mượt, dễ nghe, giai điệu hát. Rất phổ biến trên đài radio."],
]));
add(H3x("Thử một chút blues và jazz"));
add(P("**Gam blues** thêm một nốt “blue” vào gam thứ năm âm: nghe là “blues” ngay. Trong giọng viết Đô (tiếng thật Mi giáng):"));
add(...example("j_blues", "Gam blues trên nốt Son (G, Si giáng, Đô, Rê giáng, Rê, Fa, Son). Nốt Rê giáng là “blue note”."));
add(P("**Swing**: trong jazz, hai nốt móc đơn viết đều nhau như dưới đây, nhưng nhạc sĩ đọc chúng như **chùm ba** (nốt đầu dài gấp đôi nốt sau). Bạn không cần viết chi tiết, chỉ cần nghe nhiều và bắt chước."));
add(...example("j_swing", "Cùng bốn nốt móc đơn: viết thẳng (bên trái) và dạng nốt chùm ba (bên phải), cho cảm giác gần giống swing."));
add(P("**Một câu nhạc (lick) đơn giản**: ghép các nốt trong hợp âm Dm7, G7 và Cmaj7. Hãy thử thay đổi vài nốt để làm câu của riêng bạn:"));
add(...example("j_lick", "Câu nhạc ii, V, I bằng nốt móc đơn. Mỗi ô nhịp là rải âm lên rồi xuống của hợp âm."));
add(note("**Ứng tác (improvisation)** là kỹ năng đến sau. Trước hết hãy chơi tốt giai điệu, gam và rải âm. Khi đã quen, bạn sẽ thấy ứng tác chỉ là “kể chuyện” bằng các nốt trong hợp âm và gam."));

add(H2("22. Cách nghe và cách học từ bản thu"));
add(...numbered([
  "**Nghe có chủ đích**: nghe cùng một bản ba lần. Lần 1: nghe cảm xúc. Lần 2: nghe riêng sax. Lần 3: nghe sax đối đáp với nhạc cụ khác.",
  "**Hát lại** giai điệu trước khi thổi. Nếu hát được thì thổi được.",
  "**Chép nhạc bằng tai (transcribe)**: nghe một câu ngắn (2 ô nhịp), tìm nốt trên kèn, rồi gõ vào NoteFlow để so sánh bằng mắt và tai.",
  "**Chơi cùng bản thu** (play along): tập cùng một bản nhạc ở tốc độ chậm, rồi tăng dần.",
  "**Ghi âm chính bạn**, so với bản gốc. Nghe sự khác biệt về âm sắc, nhịp và cảm xúc.",
]));
add(P("Một thói quen đơn giản: **mỗi tuần chọn một bài**, nghe 10 lần, hát được giai điệu, rồi tập thổi. Sau một năm bạn có thể chơi 40 đến 50 giai điệu."));

// ===================== APPENDIX =====================
add(H1("Phụ lục", { newPage: true }));
add(H2("A. Chọn mua kèn và phụ kiện"));
add(...table([2600, 7038], ["Mục", "Gợi ý"], [
  ["Kèn học viên", "Chọn kèn alto **dành cho học viên** của các hãng uy tín (ví dụ dòng Yamaha YAS-280 là một mẫu học viên phổ biến). Cần kèn kín hơi, các phím đều, không móp. Nếu mua cũ, nhờ người biết kèn đi cùng."],
  ["Thuê kèn", "Nhiều cửa hàng cho thuê theo tháng, thích hợp 3 đến 6 tháng đầu trước khi bạn chắc chắn muốn tiếp tục."],
  ["Miệng kèn", "Loại học viên kèm kèn là đủ. Chưa cần đổi trong năm đầu."],
  ["Lưỡi gà", "Mua hộp 10 lưỡi gà **độ cứng 2 hoặc 2,5** (hãng phổ biến: Vandoren, D’Addario/Rico). Quay vòng 3 đến 4 lưỡi gà để đều mòn."],
  ["Dây đeo", "Dây đeo cổ có đệm êm, tốt hơn dây trơn."],
  ["Phụ kiện bảo dưỡng", "Khăn lau (swab), mỡ nút bần, hộp lưỡi gà, hộp kèn tốt."],
  ["Máy đếm nhịp, máy so âm", "Có thể dùng app điện thoại. Giữ âm lượng đủ nghe rõ."],
]));
add(H2("B. Bảng thuật ngữ"));
add(...table([2600, 2400, 4638], ["Thuật ngữ", "Tiếng Anh", "Ý nghĩa"], [
  ["Phách", "Beat", "Nhịp đều mà bạn gõ chân theo"],
  ["Nhịp", "Time signature", "Số phách mỗi ô nhịp, ví dụ 4/4"],
  ["Ô nhịp", "Measure, bar", "Đoạn nhạc giữa hai vạch nhịp"],
  ["Hóa biểu", "Key signature", "Các dấu thăng giáng ở đầu khuông"],
  ["Gam", "Scale", "Dãy nốt liền bậc"],
  ["Quãng", "Interval", "Khoảng cách giữa hai nốt"],
  ["Hợp âm", "Chord", "Ba nốt trở lên vang cùng lúc"],
  ["Rải âm", "Arpeggio", "Chơi từng nốt của hợp âm lần lượt"],
  ["Nốt viết", "Written pitch", "Nốt trên bản nhạc sax"],
  ["Tiếng thật", "Concert pitch", "Nốt thực sự vang lên (piano, guitar đọc)"],
  ["Ứng tác", "Improvisation", "Sáng tác tại chỗ khi chơi"],
  ["Lưỡi gà", "Reed", "Miếng rung trên miệng kèn"],
  ["Ngậm kèn", "Embouchure", "Cách đặt môi, răng và miệng quanh miệng kèn"],
  ["Nốt dài", "Long tone", "Bài tập giữ một nốt đều"],
  ["Altissimo", "Altissimo", "Nốt rất cao, trên âm vực thường"],
  ["Largo, Adagio", "", "Rất chậm, chậm (khoảng 40 đến 76 phách mỗi phút)"],
  ["Andante, Moderato", "", "Vừa phải, đi bộ (khoảng 76 đến 120)"],
  ["Allegro, Presto", "", "Nhanh, rất nhanh (khoảng 120 trở lên)"],
  ["p, mp, mf, f", "Piano, mezzo piano, mezzo forte, forte", "Nhẹ, hơi nhẹ, hơi mạnh, mạnh"],
  ["Cresc., dim.", "Crescendo, diminuendo", "To dần, nhỏ dần"],
]));
add(H2("C. Danh sách nghe gợi ý"));
add(P("Để bạn **nghe từng bước**, mỗi mục nên nghe ít nhất ba lần. (Có thể tìm trên các dịch vụ nhạc trực tuyến.)"));
add(...table([3400, 6238], ["Tác phẩm", "Vì sao nên nghe"], [
  ["Charlie Parker, “Ko-Ko” (1945)", "Bebop nhanh, ví dụ điển hình của alto sax kỹ thuật cao."],
  ["Cannonball Adderley, “Somethin’ Else” (1958)", "Alto sax cùng Miles Davis, ấm và đầy cảm xúc."],
  ["Miles Davis, “Kind of Blue” (1959)", "Album jazz nổi tiếng nhất, có Adderley (alto) và Coltrane (tenor)."],
  ["Dave Brubeck Quartet, “Time Out” (1959)", "Paul Desmond (alto), “Take Five” nhịp 5/4."],
  ["Duke Ellington và Johnny Hodges, “Side by Side” (1959)", "Giọng alto ngọt ngào của Hodges."],
  ["John Coltrane, “Giant Steps” (1960)", "Hòa âm phức tạp, kỹ thuật điêu luyện."],
  ["Stan Getz và João Gilberto, “Getz/Gilberto” (1964)", "Bossa nova êm ái."],
  ["Glazunov, Concerto cho alto sax (1934)", "Chuẩn mực của sax cổ điển."],
  ["Ravel, Boléro (1928)", "Nghe các đoạn sax solo trong dàn nhạc."],
  ["Gerry Rafferty, “Baker Street” (1978)", "Alto sax trong nhạc pop."],
]));
add(H2("D. Bảng tra nhanh cú pháp NoteFlow"));
add(P("Phần đầy đủ có trong cuốn **Hướng dẫn ký âm và sử dụng**. Dưới đây là những gì dùng nhiều nhất trong sách này:"));
add(...table([3000, 6638], ["Viết", "Ý nghĩa"], [
  ["`Instrument=alto sax`", "Bật chế độ alto sax: nốt gõ là nốt viết, tiếng phát ra là tiếng thật"],
  ["`Pitch=concert`", "Gõ nốt tiếng thật, app tự đổi sang bản nhạc cho sax"],
  ["`Key=G major` `Time=4/4` `Tempo=80`", "Giọng, nhịp, tốc độ"],
  ["`B4` `0.5B4` `2B4` `1.5B4`", "Nốt Si quãng 4: đen, móc đơn, trắng, đen chấm dôi"],
  ["`F#4` `Bb4` `Cn5`", "Thăng, giáng, bình"],
  ["`R` `2R` `Rh` `Rw`", "Dấu lặng"],
  ["`2E5~ 2E5`", "Dấu nối"],
  ["`(C5 D5 E5)`", "Dấu luyến (legato)"],
  ["`C5. C5>`", "Staccato, accent"],
  ["`@text \"Cmaj7\"`", "Chữ chú thích, dùng để ghi tên hợp âm"],
  ["`@mf` `@cresc( ... @)`", "Cường độ, to dần"],
  ["`|: ... :|` `[1` `[2`", "Lặp đoạn, ngoặc kết"],
  ["`//`", "Xuống dòng"],
]));
add(H2("E. Hỏi đáp nhanh"));
add(...table([3800, 5838], ["Vấn đề", "Thử cách này"], [
  ["Âm thanh rít, ré", "Kiểm tra lưỡi gà (có sứt không), siết vòng siết đều, giảm lực cắn, thổi hơi ấm và đều."],
  ["Nốt thấp không ra tiếng", "Kiểm tra pad có kín không (nhờ thợ sửa), bấm đủ ngón, thổi hơi đầy và chậm hơn."],
  ["Môi đau, mỏi", "Bình thường ở tuần đầu. Giảm thời gian tập mỗi buổi. Đảm bảo không **cắn** miệng kèn."],
  ["Chóng mặt", "Bạn thổi hơi quá mức hoặc nín thở. Thở đều, dừng nghỉ khi cần."],
  ["Đọc nốt chậm", "Đọc **ít nốt, nhiều lần mỗi ngày**. Đoán tên nốt trên khuông với flashcard hoặc app."],
  ["Chơi lệch nhịp", "Dùng metronome và **vỗ nhịp bằng chân**. Giảm tempo xuống mức chơi hoàn toàn đúng."],
  ["Không biết chơi khi chơi cùng người khác", "Nghe tiếng bass và trống, nhìn nhạc công khác, đừng vội vàng."],
  ["Ngón tay lúng túng", "Tập chậm, thả lỏng. Mỗi lần tập một câu 4 ô nhịp, lặp 10 lần."],
]));
add(note("Chúc bạn có những buổi tập vui. Âm nhạc là một hành trình dài: **kiên nhẫn, đều đặn và biết nghe** là ba điều quan trọng hơn mọi thứ khác.", "E4F6EC", "2F9E6B"));
// ---------- document ----------
const doc = new Document({
  creator: "T17 NoteFlow Studio",
  title: "Nhạc lý cơ bản cho người mới học Alto Saxophone",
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
    headers: { default: new Header({ children: [new Paragraph({ children: [new TextRun({ text: "T17 NoteFlow Studio · Nhạc lý cơ bản Alto Saxophone", size: 18, color: GREY })] })] }) },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: "Trang ", size: 18, color: GREY }), new TextRun({ children: [PageNumber.CURRENT], size: 18, color: GREY })] })] }) },
    children: body,
  }],
});
Packer.toBuffer(doc).then(buf => { fs.writeFileSync("./NoteFlow-Nhac-ly-Alto-Sax.docx", buf); console.log("ok", buf.length); });
