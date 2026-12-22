import { expect, test } from '@playwright/test';
import { deflateRawSync } from 'node:zlib';
import { COLUMNS, excelDay, leadTemplate, rowsFromGrid } from '../../src/lib/leadImport';
import { readCsv, readXlsx } from '../../src/lib/xlsx';

const buf = (b: Uint8Array) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;

/** A deflated zip, as Excel writes them (the panel's own writer only stores). */
function deflatedZip(files: [string, string][]): Uint8Array {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const local: Buffer[] = [], central: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of files) {
    const data = Buffer.from(text), packed = deflateRawSync(data), n = Buffer.from(name);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(crc(data), 14);
    h.writeUInt32LE(packed.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(crc(data), 16);
    c.writeUInt32LE(packed.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(offset, 42);
    local.push(h, n, packed); central.push(c, n);
    offset += 30 + n.length + packed.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...local, dir, end]));
}

test('reads an Excel-style file: deflated, shared strings, rich text, numbers, gaps, and the first sheet by workbook order', async () => {
  const file = deflatedZip([
    ['xl/workbook.xml', '<workbook xmlns:r="r"><sheets><sheet name="Leads" sheetId="2" r:id="rId7"/><sheet name="Other" sheetId="1" r:id="rId1"/></sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId7" Target="/xl/worksheets/sheet2.xml"/></Relationships>'],
    ['xl/sharedStrings.xml', '<sst><si><t>Name</t></si><si><t>What to do</t></si><si><t>Phone</t></si><si><t>Do by</t></si>'
      + '<si><r><rPr><b/></rPr><t>Café </t></r><r><t xml:space="preserve">Mocha &amp; Co</t></r></si><si><t>Visit</t></si></sst>'],
    ['xl/worksheets/sheet1.xml', '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>wrong sheet</t></is></c></row></sheetData></worksheet>'],
    ['xl/worksheets/sheet2.xml', '<worksheet><sheetData>'
      + '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="E1" t="s"><v>3</v></c></row>'
      + '<row r="2"><c r="A2" t="s"><v>4</v></c><c r="B2" t="s"><v>5</v></c><c r="C2"><v>919876543210</v></c><c r="D2" s="3"/><c r="E2" s="4"><v>46380</v></c></row>'
      + '<row r="3"/>'
      + '</sheetData></worksheet>'],
  ]);
  const grid = await readXlsx(buf(file));
  expect(grid).toEqual([['Name', 'What to do', 'Phone', '', 'Do by'], ['Café Mocha & Co', 'Visit', '919876543210', '', '46380']]);
  expect(rowsFromGrid(grid).rows).toEqual([{ row: 2, name: 'Café Mocha & Co', action: 'Visit', phone: '919876543210', dueDate: '2026-12-24' }]);
});

test('the template reads back: its header row, and the help sheet second', async () => {
  const bytes = leadTemplate([{ name: 'Ravi <R&D>', code: 'SC-7K4Q2M' }]);
  const grid = await readXlsx(buf(bytes));
  expect(grid).toEqual([COLUMNS.map((c) => c.header)]);
  const parsed = rowsFromGrid(grid);
  expect(parsed.problems).toEqual(['There are no rows under the header']);
  expect(parsed.ignored).toEqual([]);
});

test('headers match loosely, unknown ones are listed, and a maps link fills the pin', () => {
  const parsed = rowsFromGrid([
    ['Leads for December'],
    ['Brand Name', 'Action', 'Mobile', 'Locality', 'Google Maps', 'Assigned to', 'Budget'],
    ['Blue Tokai', 'call', '98765 00001', 'Indiranagar', 'https://www.google.com/maps/place/Blue+Tokai/@12.97,77.64,17z/data=!3d12.9784!4d77.6408', 'sc-7k4q2m', '5000'],
    ['', '', '', '', '', '', ''],
  ]);
  expect(parsed.problems).toEqual([]);
  expect(parsed.ignored).toEqual(['Budget']);
  expect(parsed.rows).toEqual([{ row: 3, name: 'Blue Tokai', action: 'call', phone: '98765 00001', area: 'Indiranagar', lat: '12.9784', lng: '77.6408', scout: 'sc-7k4q2m' }]);
});

test('a sheet without the required columns, or with one twice, is refused before sending', () => {
  expect(rowsFromGrid([['Name', 'City'], ['Blue Tokai', 'Pune']]).problems).toEqual(['The "What to do" column is missing']);
  expect(rowsFromGrid([['Name', 'What to do', 'Phone', 'Mobile'], ['A', 'Visit', '1', '2']]).problems).toEqual(['Two columns mean "Phone". Keep one.']);
  expect(rowsFromGrid([['Shop list'], ['x']]).problems[0]).toMatch(/No header row found/);
  const many = [['Name', 'What to do'], ...Array.from({ length: 1001 }, (_, i) => [`Cafe ${i}`, 'Visit'])];
  expect(rowsFromGrid(many).problems).toEqual(['This file has 1001 rows. Import up to 1000 at a time: split the file.']);
});

test('row numbers are the sheet\'s own, past blank and missing rows', async () => {
  // Title in row 1, row 2 left out (Excel skips empty rows), header in row 3, data in rows 4 and 6.
  const inline = (ref: string, t: string) => `<c r="${ref}" t="inlineStr"><is><t>${t}</t></is></c>`;
  const file = deflatedZip([['xl/worksheets/sheet1.xml', '<worksheet><sheetData>'
    + `<row r="1">${inline('A1', 'December leads')}</row>`
    + `<row r="3">${inline('A3', 'Name')}${inline('B3', 'What to do')}</row>`
    + `<row r="4">${inline('A4', 'Blue Tokai')}${inline('B4', 'Visit')}</row>`
    + '<row r="5"><c r="A5" t="inlineStr"><is><t> </t></is></c></row>'
    + `<row r="6">${inline('A6', 'Third Wave')}${inline('B6', 'Call')}</row>`
    + '<row r="7"/></sheetData></worksheet>']]);
  const grid = await readXlsx(buf(file));
  expect(grid).toHaveLength(6);
  expect(rowsFromGrid(grid).rows.map((r) => [r.row, r.name])).toEqual([[4, 'Blue Tokai'], [6, 'Third Wave']]);

  const csv = readCsv('Leads\n\nName,What to do\nBlue Tokai,Visit\n,\nThird Wave,Call\n\n');
  expect(rowsFromGrid(csv).rows.map((r) => [r.row, r.name])).toEqual([[4, 'Blue Tokai'], [6, 'Third Wave']]);
});

test('excelDay reads date numbers only', () => {
  expect(excelDay('46380')).toBe('2026-12-24');
  expect(excelDay('46380.5')).toBe('2026-12-24');
  expect(excelDay('24-12-2026')).toBeNull();
  expect(excelDay('9876543210')).toBeNull();
});

test('readCsv: quotes, doubled quotes, line breaks in a cell, semicolons, and a BOM', () => {
  expect(readCsv('\uFEFFName,Notes\r\n"Cafe, Ltd","Say ""hi""\nthen leave"\r\n\r\nB,\n')).toEqual([['Name', 'Notes'], ['Cafe, Ltd', 'Say "hi"\nthen leave'], [], ['B', '']]);
  expect(readCsv('Name;What to do\nA;Visit')).toEqual([['Name', 'What to do'], ['A', 'Visit']]);
});
