// 考卷的文字檔格式與 Word 版型。index.html 使用。
(function (root) {
const TYPES = ['填空', '問答', '選詞', '單選題', '多選題', '造句', '改錯', '選字填空', '對照', '選擇題(單選)', '選擇題(多選)', '是非題', '連連看', '改寫句子', '單字重組', '看圖作答'];
// **字** 是粗體。算寬度、打亂字母、看句尾標點時要先拿掉記號
const BOLD = /\*\*(.+?)\*\*/;
const plain = s => s.split(BOLD).join('');
// 圖片直接放在題目字串裡：{{圖:寬x高:data:image/jpeg;base64,...}}
const PICTURE = /\{\{圖:(\d+)x(\d+):(data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/=]+)\}\}/g;
const takePics = s => ({
  text: s.replace(PICTURE, '').trim(),
  pics: [...s.matchAll(PICTURE)].map(m => ({ token: m[0], w: Number(m[1]), h: Number(m[2]), src: m[3] })),
});
const PIC_HEIGHT = { 小: 80, 中: 120, 大: 180 };
const picHeight = part => PIC_HEIGHT[part.picSize] || PIC_HEIGHT.中;
const perRowOf = part => Number(part.perRow) || 3;
// 依高度縮放；同一題的多張圖並排，太寬時等比縮小 (單位 px)
const fitPics = (pics, height, maxWidth) => pics.map(p => {
  const room = Math.floor(maxWidth / pics.length) - (pics.length > 1 ? 40 : 0);
  const scale = Math.min(height / p.h, room / p.w);
  return { ...p, width: Math.round(p.w * scale), height: Math.round(p.h * scale) };
});
// 連連看：左欄只留到最寬的那一題，圓點才會緊跟著圖片或文字 (單位 twips)
const textWidth = s => [...plain(s)].reduce((w, c) => w + (c > '\u2e80' ? 240 : /[A-Zmw]/.test(c) ? 180 : c === ' ' ? 70 : 130), 0);
const matchColumn = (pairs, height, cap) => Math.min(cap, Math.max(600, ...pairs.map(({ pics, a }) =>
  fitPics(pics, height, Math.floor((cap - 200) / 15)).reduce((w, p) => w + p.width * 15, 0) + textWidth(a) + 250)));
// 表格：一行一列，格子用 | 分開。
// widths 是各欄佔整張表的比例 (加起來是 1)，依那一欄最長的字分配
const tableOf = note => {
  const rows = note.split('\n').map(s => s.split('|').map(x => x.trim().replace(/_{2,}/g, BLANK)));
  const cols = Math.max(0, ...rows.map(r => r.length));
  for (const r of rows) while (r.length < cols) r.push('');
  const need = Array.from({ length: cols }, (_, c) => Math.max(...rows.map(r => textWidth(r[c]))) + 300);
  const least = Math.max(...need) / 4;   // 短欄至少是最寬欄的四分之一，才寫得下
  const weights = need.map(w => Math.max(w, least));
  const total = weights.reduce((a, b) => a + b, 0);
  return { rows, widths: weights.map(w => w / total) };
};
// 看圖作答：圖下面的作答線有幾格底線
const gridLine = cellPx => '→ ' + '_'.repeat(Math.max(6, Math.min(20, Math.floor((cellPx - 40) / 10))));
// 單選題、多選題的一題：「題目 || 選項 | 選項」，沒有題目就只有「選項 | 選項」
const splitCheck = s => {
  const at = s.indexOf('||');
  return { stem: at < 0 ? '' : s.slice(0, at).trim(), options: (at < 0 ? s : s.slice(at + 2)).split('|').map(x => x.trim()) };
};
const joinCheck = (stem, options) => (stem ? `${stem} || ` : '') + options.join(' | ');
// 打亂順序 (連連看右欄、單字字母)。同樣的內容永遠排出同樣結果，預覽和 Word 才會一致
const shuffle = list => {
  const key = text => {
    let h = [...text].reduce((h, c) => Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0, 2166136261);
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return (h ^ (h >>> 16)) >>> 0;
  };
  const order = list.map((value, i) => ({ value, k: key(`${list.join('|')}#${i}`) })).sort((a, b) => a.k - b.k).map(x => x.value);
  if (order.every((v, i) => v === list[i])) order.push(order.shift());
  return order;
};
const scramble = word => shuffle([...plain(word).replace(/\s/g, '')]).join(' / ');
const isChoice = type => type.startsWith('選擇題');
// 作答括號；多選的比較寬
const bracketOf = type => type === '選擇題(多選)' ? '(            )' : '(      )';
// 「對照」左右兩欄上方的欄名
const headsOf = part => (part.heads ?? 'Positive | Negative').split('|').map(s => s.trim());
// 舊版題目檔的「二選一」「多選一」就是現在的「單選題」
const typeName = type => type === '二選一' || type === '多選一' ? '單選題' : type;
// 在句子前打勾的題型：單選用圓圈，多選用方框
const isCheck = type => type === '單選題' || type === '多選題';
const markOf = type => type === '多選題' ? '☐' : '❍';
const INFO_KEYS = ['學校', '學期', '考試', '科目', '班級', '日期'];
// 紙張 (twips)。B5、B4 為 JIS 尺寸；B4 橫式兩欄 = 兩張 B5 併排
const PAPERS = {
  B5: { label: 'B5 直式（單欄）', width: 10318, height: 14570, cols: 1 },
  B4: { label: 'B4 橫式（兩欄）', width: 20636, height: 14570, cols: 2 },
  A4: { label: 'A4 橫式（兩欄）', width: 16838, height: 11906, cols: 2 },
};
const paperOf = data => PAPERS[data.paper] || PAPERS.B4;

// ---------- 每頁左右欄比例 ----------
const MARGIN = 500, GUTTER = 500;
// 內文行距 (倍)。小三學生要手寫，預設 1.5
const spacingOf = data => Number(data.spacing) || 1.5;
// 只要圈、勾、寫代號或連線的大題用另一個行距。每個大題可以用 part.write 改掉自動判斷
const plainSpacingOf = data => Number(data.spacingPlain) || 1.25;
const WRITE_TYPES = ['填空', '造句', '改錯', '選字填空', '對照', '改寫句子', '單字重組', '看圖作答'];
const needsWriting = part => part.write ?? WRITE_TYPES.includes(part.type);
const lineOf = (data, part) => needsWriting(part) ? spacingOf(data) : plainSpacingOf(data);
const ratioOf = (data, page) => (data.ratios && data.ratios[page]) || 50;
// 回傳 [左欄寬, 右欄寬] (twips)；單欄紙張只有一個
function columnWidths(sheet, ratio) {
  const W = sheet.width - MARGIN * 2;
  if (sheet.cols === 1) return [W];
  const left = Math.round((W - GUTTER) * ratio / 100);
  return [left, W - GUTTER - left];
}
// 作答線長度跟著欄寬縮短，窄欄才不會斷行
const answerLine = (width, narrow) => {
  const max = narrow ? 20 : 45;
  return '→ ' + '_'.repeat(Math.min(max, Math.floor(max * width / 8400)));
};
const BLANK = '__________';

// part.items 依序放題目 (字串) 和說明 ({ note, box })；表格是 table: true 的說明
const isNote = x => typeof x === 'object' && x !== null;
const hasText = x => Boolean(x.table) || (isNote(x) ? x.note + (x.pics || '') : x.replace(/\|/g, '')).trim() !== '';
// 舊版題目檔的「框」「說明」欄位，轉成清單最前面的說明
function upgrade(part) {
  part.type = typeName(part.type);
  if (part.type === '翻譯') {   // 翻譯併入造句：不加框、不印句尾標點
    Object.assign(part, { type: '造句', boxed: false, ending: false });
    part.items = part.items.map(x => isNote(x) ? x : x.replace(/\s*\|\s*(.*)$/, (_, hint) => hint ? ` (${hint})` : ''));
  }
  const notes = [[part.bank, true], [part.example, false]]
    .filter(([s]) => (s || '').trim()).map(([note, box]) => ({ note, box }));
  part.items.unshift(...notes);
  delete part.bank;
  delete part.example;
  return part;
}
// 說明要不要置中：沒選過的話，加框的短文字置中，其他靠左
const isCentered = entry => entry.center ?? Boolean(entry.box && entry.note.length <= 150);
const cleanItem = s => s.trim().replace(/｜/g, '|').replace(/^\d+\s*[.、)]\s*/, '').replace(/_{2,}/g, BLANK);

// ---------- 文字檔 -> 資料 ----------
function parse(text) {
  const info = Object.fromEntries(INFO_KEYS.map(k => [k, '']));
  const parts = [];
  let cur = null, breakNext = false;
  text.replace(/^\uFEFF/, '').split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim().replace(/｜/g, '|');
    const fail = msg => { throw new Error(`第 ${i + 1} 行：${msg}\n　→ ${raw}`); };
    if (!line || line.startsWith('//')) return;
    if (line === '換欄') { breakNext = true; return; }
    if (line.startsWith('#')) {
      const [title, score, rawType, ...options] = line.slice(1).split('|').map(s => s.trim());
      const type = typeName(rawType);
      if (!title || !/^\d+$/.test(score || '')) fail('大題要寫成「# 題目說明 | 配分 | 題型」');
      if (!TYPES.includes(type) && type !== '翻譯') fail(`題型只能是：${TYPES.join('、')}`);
      if (options.some(o => o && !/^(雙欄|不分開|同一行|不加框|無句尾|每列[234]|[小中大]圖)$/.test(o))) fail('題型後面只能寫「雙欄」「不分開」「同一行」「每列2～4」「小圖／中圖／大圖」');
      cur = { title, score: Number(score), type, twoCol: options.includes('雙欄'), allowSplit: !options.includes('不分開'), inline: options.includes('同一行'), breakBefore: breakNext, items: [] };
      for (const o of options) {
        if (o === '不加框') cur.boxed = false;
        if (o === '無句尾') cur.ending = false;
        if (/^每列/.test(o)) cur.perRow = Number(o.slice(2));
        if (/圖$/.test(o)) cur.picSize = o[0];
      }
      breakNext = false;
      parts.push(cur);
      return;
    }
    if (!cur) {
      const paper = line.match(/^紙張\s*[:：]\s*(B5|B4|A4)$/i);
      if (paper) { parts.paper = paper[1].toUpperCase(); return; }
      const m = line.match(/^(學校|學期|考試|科目|班級|日期)\s*[:：]\s*(.*)$/);
      if (!m) fail('看不懂這一行（大題要用 # 開頭）');
      info[m[1]] = m[2];
      return;
    }
    const heads = line.match(/^欄名\s*[:：]\s*(.*)$/);
    if (heads) { cur.heads = heads[1]; return; }
    // 說明可以放在題目之間的任何位置
    const note = line.match(/^(說明|框|字庫)\s*[:：]\s*(.*)$/);
    if (note) { cur.items.push({ note: note[2], box: note[1] !== '說明' }); return; }
    if (/^ex\s*[:：]/i.test(line)) { cur.items.push({ note: line, box: false }); return; }
    const item = cleanItem(line);
    if (cur.type === '問答' && item.split('|').length !== 2) fail('「問答」每一題要用 | 分成兩段');
    if (isCheck(cur.type) && splitCheck(item).options.length < 2) fail(`「${cur.type}」的選項要用 | 分開`);
    if (cur.type === '連連看' && item.split('|').filter(x => x.trim()).length !== 2) fail('「連連看」每一題要用 | 分成左右兩邊');
    if (cur.type === '對照' && item.split('|').length !== 2) fail('「對照」每一題要用 | 分成左右兩句');
    if (isChoice(cur.type) && item.split('|').length < 3) fail('「選擇題」要寫成「題目 | 選項1 | 選項2 …」');
    cur.items.push(item);
  });
  if (!parts.length) throw new Error('沒有任何大題（大題要用 # 開頭）');
  parts.forEach(upgrade);
  return { info, paper: parts.paper || 'B4', ratios: [], parts };
}

// 從 AI 或別處貼上的大題：去掉聊天文字和 Markdown 符號。沒有「#」標題行就補上 header
function tidyPaste(text, header) {
  const fenced = [...text.matchAll(/```[^\n]*\n([\s\S]*?)```/g)].map(m => m[1]);
  const lines = (fenced.length ? fenced.join('\n') : text).split(/\r?\n/)
    .map(s => s.trim().replace(/\\([_|#*])/g, '$1').replace(/\*\*/g, '').replace(/^[-*•]\s+/, '').replace(/^#{2,}/, '#'))
    .filter(s => s && !/^(```|---+$|===+$)/.test(s))
    .map(s => s.startsWith('#') ? s.replace(/｜/g, '|').replace(/\|\s*(\d+)\s*(分|%|points?)/i, '| $1') : s);
  const first = lines.findIndex(s => s.startsWith('#'));
  return (first < 0 ? [header, ...lines] : lines.slice(first)).join('\n');
}

// ---------- 資料 -> Word ----------
// plan (由網頁預覽算出)：[[左欄區塊編號], [右欄區塊編號]] 每頁一組。不給就由 Word 自己排
function makeDocument(d, data, plan) {
  const { info, parts } = data, sheet = paperOf(data);
  const { Document, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, BorderStyle, Tab,
    TabStopType, HeightRule, VerticalAlign, SectionType, ColumnBreak, Column, PageOrientation, ImageRun, ImportedXmlComponent } = d;
  const FONT = { ascii: 'Comic Sans MS', hAnsi: 'Comic Sans MS', cs: 'Comic Sans MS', eastAsia: '標楷體' };
  const SIZE = 24, SMALL = 24, TITLE = 32;   // 內文與雙欄 12pt、大題標題 16pt
  const W = sheet.width - MARGIN * 2;

  const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const solid = { style: BorderStyle.SINGLE, size: 12, color: '000000' };
  const NONE = { top: none, bottom: none, left: none, right: none };
  const BOX = { top: solid, bottom: solid, left: solid, right: solid };

  // 一段字依 **粗體** 記號切成好幾個 run；回傳陣列，P 會攤平
  const t = (text, { break: br, ...o } = {}) => {
    const pieces = text.split(BOLD).map((s, i) => ({ s, bold: i % 2 === 1 })).filter(x => x.s);
    return (pieces.length ? pieces : [{ s: '' }]).map((x, i) =>
      new TextRun({ text: x.s, ...o, ...(x.bold ? { bold: true } : {}), ...(br && !i ? { break: br } : {}) }));
  };
  const runs = (s, o = {}) => s.split('\t').flatMap((x, i) =>
    [...(i ? [new TextRun({ children: [new Tab()], ...o })] : []), ...t(x, o)]);
  let lineNow = null;   // 正在排的大題的行距；段落自己有指定就用自己的
  const P = (content, o = {}) => new Paragraph({ children: typeof content === 'string' ? runs(content) : content.flat(), ...o,
    ...(lineNow ? { spacing: { line: lineNow, lineRule: 'auto', ...o.spacing } } : {}) });
  const hang = { indent: { left: 420, hanging: 420 }, tabStops: [{ type: TabStopType.LEFT, position: 420 }] };
  const item = (n, s, o = {}, size = SIZE) => P(runs(`${n}.\t${s}`, { size }), { ...hang, ...o });

  const table = (widths, rows) => new Table({
    width: { size: widths.reduce((a, b) => a + b, 0), type: WidthType.DXA }, columnWidths: widths,
    borders: { ...NONE, insideHorizontal: none, insideVertical: none },
    margins: { left: 0, right: 0, top: 0, bottom: 0 }, rows });
  const cell = (width, children, o = {}) => new TableCell({
    width: { size: width, type: WidthType.DXA }, borders: NONE, children, ...o });

  const image = pic => new ImageRun({
    type: pic.src.startsWith('data:image/png') ? 'png' : 'jpg',
    data: Uint8Array.from(atob(pic.src.split(',')[1]), c => c.charCodeAt(0)),
    transformation: { width: pic.width, height: pic.height },
  });
  // 一段並排的圖片；兩張以上加 (A)(B)(C)。行距固定單行，圖片高度才不會被放大
  const picturePara = (pics, height, maxWidth, o = {}) => {
    const fitted = fitPics(pics, height, maxWidth);
    return P(fitted.flatMap((pic, i) => [
      ...(fitted.length > 1 ? [t(`${i ? '　' : ''}(${String.fromCharCode(65 + i)}) `)] : []), image(pic)]),
    { keepLines: true, ...o, spacing: { before: 40, after: 80, line: 240, lineRule: 'auto', ...o.spacing } });
  };

  // Word 的框線沒有圓角，所以框是「圓角矩形」圖案，文字放在裡面，仍可在 Word 裡修改
  let shapeId = 10000;
  const x = (name, attrs, ...children) => {
    const node = new ImportedXmlComponent(name, attrs);
    children.forEach(c => node.push(c));
    return node;
  };
  const LINE = 335;   // 12pt Comic Sans 單行高 (twips)
  const textLines = (s, width) => s.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(textWidth(l) * 1.05 / width)), 0);
  // width、height 是 twips；position (半點) 負數代表往下移，讓框裡的字和同一行的字對齊
  const roundBox = (width, height, children, position = 0) => {
    const cx = Math.round(width * 635), cy = Math.round(height * 635), id = shapeId++;
    const radius = 5 * 12700;   // 圓角 5pt
    const size = { cx: String(cx), cy: String(cy) };
    const shape = x('wps:wsp', undefined,
      x('wps:cNvSpPr'),
      x('wps:spPr', undefined,
        x('a:xfrm', undefined, x('a:off', { x: '0', y: '0' }), x('a:ext', size)),
        x('a:prstGeom', { prst: 'roundRect' }, x('a:avLst', undefined,
          x('a:gd', { name: 'adj', fmla: `val ${Math.min(50000, Math.round(radius / Math.min(cx, cy) * 100000))}` }))),
        x('a:noFill'),
        x('a:ln', { w: '9525' }, x('a:solidFill', undefined, x('a:srgbClr', { val: '000000' })))),
      x('wps:txbx', undefined, x('w:txbxContent', undefined, ...children)),
      x('wps:bodyPr', { rot: '0', wrap: 'square', lIns: '63500', tIns: '0', rIns: '63500', bIns: '0', anchor: 'ctr', anchorCtr: '0' }));
    const drawing = x('w:drawing', undefined, x('wp:inline', { distT: '0', distB: '0', distL: '0', distR: '0' },
      x('wp:extent', size),
      x('wp:effectExtent', { l: '6350', t: '6350', r: '6350', b: '6350' }),
      x('wp:docPr', { id: String(id), name: `box ${id}` }),
      x('wp:cNvGraphicFramePr'),
      x('a:graphic', { 'xmlns:a': 'http://schemas.openxmlformats.org/drawingml/2006/main' },
        x('a:graphicData', { uri: 'http://schemas.microsoft.com/office/word/2010/wordprocessingShape' }, shape))));
    return x('w:r', undefined, ...(position ? [x('w:rPr', undefined, x('w:position', { 'w:val': String(position) }))] : []), drawing);
  };

  function header() {
    const H = (content, o = {}) => P(content, { ...o, spacing: { line: 240, lineRule: 'auto', ...o.spacing } });
    const wide = [8700, 350, 2250, 200, 2000, 200, 2138].map(x => Math.round(x * W / 15838));
    const box = (w, children) => cell(w, children, { borders: BOX, margins: { left: 140, right: 140, top: 60, bottom: 60 } });
    const gap = w => cell(w, [H('')]);
    const infoCell = (w, o = {}) => cell(w, [
        H([t(info.學校, { bold: true, size: 28 }), t(`   ${info.學期}    ${info.考試}    (${info.科目})`, { size: 28 })], { spacing: { after: 40 } }),
        H([t(`Class: ${info.班級}  Name: __________  Number: ______  Date: ${info.日期 || '________'}`, { size: 26 })]),
    ], { borders: BOX, margins: { left: 200, right: 100, top: 60, bottom: 60 }, verticalAlign: VerticalAlign.CENTER, ...o });
    const boxes = w => [
      box(w[0], [H([t('Score', { size: 26 })]), H([t('/ 100', { size: 26 })], { alignment: 'right', spacing: { before: 220 } })]),
      gap(w[1]),
      box(w[2], [H([t('Average ', { size: 26 }), t('全學年平均', { size: 22 })])]),
      gap(w[3]),
      box(w[4], [H([t('Parent 家長簽名', { size: 26 })])]),
    ];
    const row = (children, height) => new TableRow({ height: { value: height, rule: HeightRule.ATLEAST }, children });
    if (sheet.cols === 2)
      return table(wide, [row([infoCell(wide[0]), gap(wide[1]), ...boxes(wide.slice(2))], 940)]);
    // 單欄紙張太窄：基本資料一列，三個框放下一列
    const side = Math.floor((W - 400) / 3), narrow = [side, 200, side, 200, W - 400 - side * 2];
    const spacer = new TableRow({ height: { value: 100, rule: HeightRule.EXACT },
      children: [cell(W, [H('', { spacing: { line: 20, lineRule: 'exact' } })], { columnSpan: 5 })] });
    return table(narrow, [row([infoCell(W, { columnSpan: 5 })], 800), spacer, row(boxes(narrow), 800)]);
  }

  // 一大題 -> 區塊清單。每個區塊 (colWidth) => { before: 段落[], row?, widths? }
  // 區塊的切法要和網頁預覽的 blocks() 一致
  function section(source, letter) {
    const part = upgrade({ ...source, items: [...source.items] });
    const { type, twoCol } = part;
    const entries = part.items.map(x => (isNote(x) ? x : cleanItem(x))).filter(hasText);
    const whole = part.allowSplit === false;   // 整大題不分開：每一段都和下一段黏在一起
    const lineSpacing = lineOf(data, part), lineTwips = Math.round(240 * lineSpacing);

    // keep：題目和作答線不分開。表格裡不能用，否則整張表會被黏在一起、無法跨頁
    const draw = (source, n, size, colWidth, keep = true, glue = false) => {
      const { text, pics } = takePics(source);
      const out = drawText(text, n, size, colWidth, keep, glue, pics.length > 0);
      if (!pics.length) return out;
      // 圖片放在題目那一行的下面
      const left = type === '是非題' ? 1220 : type === '選擇題(多選)' ? 1570 : type === '選擇題(單選)' ? 1220 : 420;
      const avail = twoCol && !keep ? colWidth * 0.48 : colWidth;
      const more = out.length > 1;
      out.splice(1, 0, picturePara(pics, picHeight(part), Math.floor((avail - left - 100) / 15),
        { indent: { left }, keepNext: more ? keep || glue : glue }));
      return out;
    };
    const drawText = (s, n, size, colWidth, keep, glue, pictured) => {
      const [a, b = ''] = s.split('|').map(x => x.trim());
      const answer = answerLine(colWidth, !keep);
      if (isChoice(type)) {
        const choices = s.split('|').slice(1).map(x => x.trim()).filter(Boolean).map((c, i) => `(${String.fromCharCode(65 + i)}) ${c}`);
        const numberAt = type === '選擇題(多選)' ? 1150 : 800, textAt = numberAt + 420;
        const stem = P(runs(`${bracketOf(type)}\t${n}.\t${a}`, { size }), { indent: { left: textAt, hanging: textAt },
          tabStops: [{ type: TabStopType.LEFT, position: numberAt }, { type: TabStopType.LEFT, position: textAt }],
          keepNext: true, keepLines: true });
        if (part.inline) {
          const room = (twoCol ? colWidth / 2 : colWidth) - textAt;
          return [stem, P(runs(choices.join('\t'), { size }), { indent: { left: textAt }, keepNext: glue, keepLines: true, spacing: { after: 70 },
            tabStops: choices.map((_, i) => ({ type: TabStopType.LEFT, position: Math.round(textAt + room * i / choices.length) })) })];
        }
        return [stem, ...choices.map((c, i) => {
          const end = i === choices.length - 1;
          return P(runs(c, { size }), { indent: { left: textAt }, keepNext: end ? glue : keep || glue, spacing: { after: end ? 70 : 0 } });
        })];
      }
      switch (type) {
        case '問答':
          return [item(n, a, { keepNext: keep || glue }, size), P(b, { keepNext: glue, indent: { left: 420 }, spacing: { after: 70 } })];
        case '單選題':
        case '多選題': {
          const { stem, options } = splitCheck(s);
          const choices = options.filter(Boolean).map(c => `${markOf(type)} ${c}`);
          // 有題目時，題號跟著題目，選項縮排在下面
          const titled = stem !== '' || pictured;
          const head = titled ? [item(n, stem, { keepNext: true }, size)] : [];
          if (part.inline) {
            // 同一行：選項平均分配定位點，放不下時 Word 自動換行
            const room = (twoCol ? colWidth / 2 : colWidth) - 420;
            const line = choices.join('\t');
            return [...head, P(runs(titled ? line : `${n}.\t${line}`, { size }), {
              indent: titled ? { left: 420 } : { left: 420, hanging: 420 }, keepNext: glue, keepLines: true, spacing: { after: 70 },
              tabStops: choices.map((_, i) => ({ type: TabStopType.LEFT, position: Math.round(420 + room * i / choices.length) })) })];
          }
          return [...head, ...choices.map((c, i) => {
            const last = i === choices.length - 1, o = { keepNext: last ? glue : keep || glue, spacing: { after: last ? 70 : 0 } };
            return i || titled ? P(runs(c, { size }), { ...o, indent: { left: 420 } }) : item(n, c, o, size);
          })];
        }
        case '是非題':
          return [P(runs(`(      )\t${n}.\t${s}`, { size }), { indent: { left: 1220, hanging: 1220 },
            tabStops: [{ type: TabStopType.LEFT, position: 800 }, { type: TabStopType.LEFT, position: 1220 }],
            keepNext: glue, keepLines: true, spacing: { after: 70 } })];
        case '改寫句子':
          return [item(n, b ? `${a} (${b})` : a, { keepNext: keep || glue, spacing: { after: 100 } }, size),
            P(answer, { keepNext: glue, indent: { left: 420 }, spacing: { after: 100 } })];
        case '單字重組':
          return [item(n, `${scramble(a)}${b ? ` (${b})` : ''}  ${BLANK}`, { keepNext: glue, spacing: { after: 70 } }, size)];
        case '造句':
        {
          const end = part.ending === false ? '' : ` ${b || '.'}`;
          if (part.boxed === false) return [item(n, a, { keepNext: keep || glue, spacing: { after: 100 } }, size),
            P(answer + end, { keepNext: glue, indent: { left: 420 }, spacing: { after: 100 } })];
          const avail = Math.round((keep ? colWidth : colWidth * 0.48) - 540);
          const boxWidth = Math.min(avail, Math.round(textWidth(a) * 1.05) + 400), lines = textLines(a, boxWidth - 200);
          return [
            P([...runs(`${n}.\t`), ...(a ? [roundBox(boxWidth, lines * LINE + 100,
              [P(a, { alignment: 'center', spacing: { line: 240, lineRule: 'auto' } })], lines > 1 ? 0 : -11)] : [])],
              { ...hang, keepNext: keep || glue, spacing: { before: 60, after: 130, line: 240, lineRule: 'auto' } }),
            P(answer + end, { keepNext: glue, indent: { left: 420 }, spacing: { after: 100 } })];
        }
        case '改錯':
          return [item(n, a, { keepNext: keep || glue, spacing: { after: 100 } }, size),
            P(`${answer} ${/[?？]$/.test(plain(a)) ? '?' : '.'}`, { keepNext: glue, indent: { left: 420 }, spacing: { after: 100 } })];
        default: // 填空、選詞、選字填空
          return [item(n, s, { keepNext: glue, spacing: { after: 40 } }, size)];
      }
    };

    const drawTable = (note, last, width) => {
      const { rows, widths: share } = tableOf(note);
      const widths = share.map(s => Math.floor((width - 620) * s));
      const edge = { style: BorderStyle.SINGLE, size: 6, color: '000000' };
      // 表格前後各墊一小段，Word 才不會把相鄰的兩張表黏成一張
      const gap = keepNext => P('', { keepNext, spacing: { line: 100, lineRule: 'exact' } });
      const grid = new Table({
        width: { size: widths.reduce((a, b) => a + b, 0), type: WidthType.DXA }, columnWidths: widths,
        indent: { size: 420, type: WidthType.DXA }, margins: { left: 100, right: 100, top: 0, bottom: 0 },
        rows: rows.map((r, i) => new TableRow({ cantSplit: true, children: r.map((s, c) => cell(widths[c],
          [P(s, { alignment: 'center', keepNext: !last || i < rows.length - 1 })],
          { borders: { top: edge, bottom: edge, left: edge, right: edge }, verticalAlign: VerticalAlign.CENTER })) })),
      });
      return [gap(true), grid, gap(!last)];
    };

    const drawNote = (entry, last, width) => {
      const { note, box, pics } = entry;
      if (entry.table) return drawTable(note, last, width);
      const align = isCentered(entry) ? 'center' : 'left';
      const text = note.trim(), pictures = takePics(pics || '').pics;
      const edge = { style: BorderStyle.SINGLE, size: 6, space: 4, color: '000000' };
      const style = box
        ? { indent: { left: 420, right: 200 }, border: { top: edge, bottom: edge, left: edge, right: edge } }
        : { indent: { left: 420 } };
      const out = [];
      // 圓角框是一整個圖案，不能跨欄跨頁；太長的文章仍用一般方框，才不會被切掉
      if (box) {
        const boxWidth = width - 620, lines = text ? textLines(text, boxWidth - 300) : 0;
        const fitted = pictures.length ? fitPics(pictures, picHeight(part) * 1.6, Math.floor((width - 820) / 15)) : [];
        const spacing = lines > 1 ? lineTwips : 240;
        const height = Math.round(lines * LINE * spacing / 240 + (fitted.length ? Math.max(...fitted.map(p => p.height)) * 15 + 200 : 0) + 240);
        if (height < sheet.height * 0.5) {
          const inside = [];
          if (text) inside.push(P(text.split('\n').map((s, i) => t(s, i ? { break: 1 } : {})),
            { alignment: align, spacing: { line: spacing, lineRule: 'auto' } }));
          if (pictures.length) inside.push(picturePara(pictures, picHeight(part) * 1.6, Math.floor((width - 820) / 15), { alignment: align }));
          return [P([roundBox(boxWidth, height, inside)], { indent: { left: 420 }, keepNext: !last, keepLines: true,
            spacing: { before: 60, after: 120, line: 240, lineRule: 'auto' } })];
        }
      }
      if (text) {
        const children = text.split('\n').map((s, i) => t(s, i ? { break: 1 } : {}));
        out.push(P(children, { ...style, alignment: align, keepLines: true,
          keepNext: pictures.length > 0 || !last, spacing: box ? { before: 60, after: pictures.length ? 0 : 120 } : { after: 80 } }));
      }
      if (pictures.length) out.push(picturePara(pictures, picHeight(part) * 1.6, Math.floor((width - 820) / 15),
        { ...style, alignment: align, keepNext: !last, spacing: { after: 120 } }));
      return out;
    };

    const units = [];
    // 標題和說明併到下一個區塊
    let pending = [() => P([t(`${letter}. ${part.title} (${part.score}%)`, { bold: true, underline: {}, size: TITLE })],
      { keepNext: true, keepLines: true, spacing: { before: 280, after: 120, line: Math.round(240 * spacingOf(data)), lineRule: 'auto' } })];
    const push = make => {
      const head = pending;
      pending = [];
      units.push(width => {
        lineNow = lineTwips;
        const unit = make(width);
        const before = [...head.flatMap(f => f(width)), ...unit.before];
        lineNow = null;
        return { ...unit, before };
      });
    };

    let n = 0, group = [];
    // 把兩段說明之間的題目排出來
    const flush = last => {
      if (!group.length) return;
      const list = group, first = n + 1;
      n += list.length;
      if (type === '對照') {
        // 一題一列：左右兩句對齊；第一列前面加欄名框
        const names = first === 1 ? headsOf(part) : [];
        list.forEach((s, i) => {
          const glue = whole && !(last && i === list.length - 1);
          push(width => {
            const half = Math.round(width / 2), widths = [half, width - half];
            const { text, pics } = takePics(s);
            const [a = '', b = ''] = text.split('|').map(x => x.trim());
            const picture = pics.length ? [picturePara(pics, picHeight(part), Math.floor((half - 620) / 15), { indent: { left: 420 }, keepNext: glue })] : [];
            const rows = [new TableRow({ cantSplit: true, children: [
              cell(widths[0], [item(first + i, a, { keepNext: glue, indent: { left: 420, hanging: 420, right: 150 }, spacing: { after: 70 } }), ...picture]),
              cell(widths[1], [P(b, { keepNext: glue, spacing: { after: 70 } })]),
            ] })];
            if (!i && names.some(x => x)) {
              rows.unshift(new TableRow({ cantSplit: true, children: widths.map((w, c) => {
                const left = c ? 200 : 520;
                return cell(w, [P([roundBox(Math.min(2000, w - left - 200), 460,
                  [P(names[c] || '', { alignment: 'center', spacing: { line: 240, lineRule: 'auto' } })])],
                { indent: { left }, keepNext: true, spacing: { before: 100, after: 180, line: 240, lineRule: 'auto' } })]);
              }) }));
            }
            return { before: [], widths, row: rows };
          });
        });
      } else if (type === '看圖作答') {
        // 一列放幾張圖，每張下面是文字或作答線
        const per = perRowOf(part);
        for (let start = 0; start < list.length; start += per) {
          const glue = whole && !(last && start + per >= list.length);
          push(width => {
            const each = Math.floor(width / per), widths = Array(per).fill(each), cellPx = Math.floor(each / 15);
            const cells = widths.map((w, c) => {
              const s = list[start + c];
              if (s === undefined) return cell(w, [P('', { keepNext: glue })]);
              const { text, pics } = takePics(s);
              const lines = [...(text ? [text] : []), ...(text.includes(BLANK) ? [] : [text ? gridLine(cellPx) : BLANK])];
              return cell(w, [
                P(`${first + start + c}.`, { keepNext: true }),
                ...(pics.length ? [picturePara(pics, picHeight(part), cellPx - 16, { alignment: 'center', keepNext: true })] : []),
                ...lines.map((line, i) => P(line, { alignment: 'center', keepNext: i < lines.length - 1 || glue, spacing: { after: i < lines.length - 1 ? 40 : 160 } })),
              ]);
            });
            return { before: [], widths, row: new TableRow({ cantSplit: true, children: cells }) };
          });
        }
      } else if (type === '連連看') {
        // 左右各一個圓點讓學生連線；右邊的順序打亂
        const pairs = list.map(s => { const { text, pics } = takePics(s); return { pics, sides: text.split('|').map(x => x.trim()) }; });
        const right = shuffle(pairs.map(p => p.sides[1] || ''));
        pairs.forEach(({ pics, sides: [a] }, i) => {
          const glue = whole && !(last && i === pairs.length - 1);
          push(width => {
            // 右邊的圓點固定在欄寬 45% 再往右一點；左邊的圓點跟著內容走
            const left = Math.round(width * 0.45), height = picHeight(part) * 0.75;
            const content = matchColumn(pairs.map(p => ({ pics: p.pics, a: p.sides[0] })), height, left - 420);
            const widths = [420, content, 400, width - 820 - content];
            const gap = { keepNext: glue, spacing: { before: 0, after: 160, line: 240, lineRule: 'auto' } };
            const middle = (w, children, o) => cell(w, [P(children, { ...gap, ...o })], { verticalAlign: VerticalAlign.CENTER });
            const pictures = fitPics(pics, height, Math.floor((left - 620) / 15)).map(image);
            return { before: [], widths, row: new TableRow({ cantSplit: true, children: [
              middle(widths[0], [t(`${first + i}.`)]),
              middle(widths[1], [...pictures, t(a ? `${pictures.length ? ' ' : ''}${a}` : '')]),
              middle(widths[2], [t('●', { size: 32 })], { alignment: 'center' }),
              middle(widths[3], [t('●', { size: 32 }), t(`　${right[i]}`)], { indent: { left: left + 900 - 820 - content } }),
            ] }) };
          });
        });
      } else if (!twoCol || list.length < 2) {
        list.forEach((s, i) => push(width => ({ before: draw(s, first + i, SIZE, width, true, whole && !(last && i === list.length - 1)) })));
      } else {
        // 雙欄：前一半在左、後一半在右；一列放左右各一題，Word 才能換欄、換頁
        const half = Math.ceil(list.length / 2);
        for (let i = 0; i < half; i++) {
          const glue = whole && !(last && i === half - 1);
          push(width => {
            const left = Math.round(width * 0.52), widths = [left, width - left];
            const at = (j, w) => cell(w, j < list.length ? draw(list[j], first + j, SMALL, width, false, glue) : [P('', { keepNext: glue })]);
            return { before: [], widths, row: new TableRow({ cantSplit: true, children: [at(i, widths[0]), at(i + half, widths[1])] }) };
          });
        }
      }
      group = [];
    };
    entries.forEach((entry, i) => {
      if (!isNote(entry)) { group.push(entry); return; }
      flush(false);
      pending.push(width => drawNote(entry, i === entries.length - 1, width));
    });
    flush(true);
    if (pending.length) push(() => ({ before: [] }));
    return units;
  }

  const sections = parts.map((p, i) => ({ units: section(p, String.fromCharCode(65 + i)), breakBefore: p.breakBefore && i }));
  const columnBreak = () => P([new ColumnBreak()], { spacing: { line: 20, lineRule: 'exact' } });

  // 把區塊接成 Word 內容；連續的雙欄列要放在同一張表
  function assemble(list) {
    const out = [];
    let rows = [], widths = null;
    const close = () => { if (rows.length) out.push(table(widths, rows)); rows = []; };
    for (const entry of list) {
      if (entry === 'break') { close(); out.push(columnBreak()); continue; }
      const unit = entry.unit(entry.width);
      if (unit.before.length || (rows.length && String(widths) !== String(unit.widths))) close();
      out.push(...unit.before);
      if (unit.row) { rows.push(...[].concat(unit.row)); widths = unit.widths; }
    }
    close();
    return out;
  }

  let pages;   // 每頁 { ratio, children }
  if (plan) {
    const byId = {};
    sections.forEach((s, pi) => s.units.forEach((unit, bi) => { byId[`${pi}-${bi}`] = unit; }));
    pages = plan.map((columns, page) => {
      const widths = columnWidths(sheet, ratioOf(data, page));
      const list = columns.flatMap((ids, c) => [...(c && ids.length ? ['break'] : []), ...ids.map(id => ({ unit: byId[id], width: widths[c] }))]);
      return { widths, children: assemble(list) };
    });
  } else {
    const widths = columnWidths(sheet, ratioOf(data, 0));
    const list = sections.flatMap(s => [...(s.breakBefore ? ['break'] : []), ...s.units.map(unit => ({ unit, width: widths[0] }))]);
    pages = [{ widths, children: assemble(list) }];
  }

  const landscape = sheet.width > sheet.height;
  const page = { size: { width: Math.min(sheet.width, sheet.height), height: Math.max(sheet.width, sheet.height),
    orientation: landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT },
    margin: { top: MARGIN, bottom: 400, left: MARGIN, right: MARGIN, header: 200, footer: 200 } };
  return new Document({
    styles: { default: { document: { run: { font: FONT, size: SIZE },
      paragraph: { spacing: { after: 0, line: Math.round(240 * spacingOf(data)), lineRule: 'auto' } } } } },
    sections: [
      { properties: { page }, children: [header()] },
      ...pages.map(({ widths, children }, i) => ({
        properties: {
          page, type: i ? SectionType.NEXT_PAGE : SectionType.CONTINUOUS,
          column: sheet.cols === 1 ? { count: 1 } : { count: 2, space: GUTTER, equalWidth: false,
            children: [new Column({ width: widths[0], space: GUTTER }), new Column({ width: widths[1] })] },
        },
        children,
      })),
    ],
  });
}

const api = { TYPES, isCentered, BOLD, plain, headsOf, isChoice, bracketOf, isCheck, markOf, splitCheck, joinCheck, shuffle, scramble, takePics, tableOf, matchColumn, picHeight, perRowOf, fitPics, gridLine, typeName, isNote, hasText, PAPERS, paperOf, spacingOf, plainSpacingOf, needsWriting, lineOf, ratioOf, columnWidths, answerLine, upgrade, INFO_KEYS, parse, tidyPaste, cleanItem, makeDocument };
if (typeof module !== 'undefined') module.exports = api; else root.Exam = api;
})(this);
