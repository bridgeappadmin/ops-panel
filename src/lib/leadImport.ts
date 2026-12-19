import { parseMapsLink } from './mapsLink';
import { readCsv, readXlsx, writeXlsx, type Grid } from './xlsx';
import type { ImportRow } from './types';

export const MAX_ROWS = 1000;
// The server takes JSON bodies up to 1 MB; leave room for the envelope.
const MAX_BODY = 900_000;

type Key = Exclude<keyof ImportRow, 'row'> | 'mapsLink';
interface Column { key: Key; header: string; help: string; example: string; width: number; aliases: string[] }

/** The template's columns, in order. `aliases` are other headers people write for the same thing. */
export const COLUMNS: Column[] = [
  { key: 'name', header: 'Name', help: 'Required. The brand or the place.', example: 'Third Wave Coffee', width: 28, aliases: ['brand', 'brandname', 'leadname', 'business', 'businessname', 'shop', 'outlet', 'venue'] },
  { key: 'action', header: 'What to do', help: 'Required. Visit or Call.', example: 'Visit', width: 12, aliases: ['action', 'todo', 'type', 'visitorcall', 'mode'] },
  { key: 'kind', header: 'Kind', help: 'Brand or Place. Empty means Brand.', example: 'Brand', width: 10, aliases: ['category'] },
  { key: 'priority', header: 'Priority', help: 'Normal or High. Empty means Normal.', example: 'High', width: 10, aliases: [] },
  { key: 'contactName', header: 'Contact person', help: 'Who to ask for.', example: 'Priya', width: 18, aliases: ['contact', 'contactname', 'owner', 'person', 'manager', 'pointofcontact', 'poc'] },
  { key: 'phone', header: 'Phone', help: 'Mobile or landline, any format.', example: '+91 98765 43210', width: 18, aliases: ['mobile', 'phonenumber', 'contactnumber', 'number', 'mobilenumber', 'whatsapp'] },
  { key: 'email', header: 'Email', help: '', example: 'hello@example.com', width: 24, aliases: ['emailid', 'mail'] },
  { key: 'address', header: 'Address', help: 'Street address.', example: '12th Main, HAL 2nd Stage', width: 30, aliases: ['street', 'fulladdress'] },
  { key: 'area', header: 'Area', help: 'Neighbourhood.', example: 'Indiranagar', width: 16, aliases: ['locality', 'neighbourhood', 'neighborhood', 'zone'] },
  { key: 'city', header: 'City', help: '', example: 'Bengaluru', width: 14, aliases: ['town'] },
  { key: 'mapsLink', header: 'Google Maps link', help: 'Optional. A full Google Maps place link; short maps.app.goo.gl links can\'t be read in a file.', example: '', width: 30, aliases: ['maps', 'map', 'mapslink', 'googlemaps', 'location', 'link'] },
  { key: 'lat', header: 'Latitude', help: 'Optional, with Longitude, instead of a maps link.', example: '12.9784', width: 11, aliases: ['lat'] },
  { key: 'lng', header: 'Longitude', help: 'Optional, with Latitude.', example: '77.6408', width: 11, aliases: ['lng', 'long', 'lon'] },
  { key: 'dueDate', header: 'Do by', help: 'Optional. A date, DD-MM-YYYY.', example: '24-12-2026', width: 12, aliases: ['due', 'duedate', 'deadline', 'by', 'date'] },
  { key: 'notes', header: 'Notes for the scout', help: 'What to pitch, when to go, anything useful.', example: 'Ask for the manager after 4 PM', width: 34, aliases: ['notes', 'note', 'remarks', 'comments', 'instructions'] },
  { key: 'scout', header: 'Scout code', help: 'Optional. The scout\'s code, like SC-7K4Q2M. Empty means not assigned (or the scout you pick when importing).', example: 'SC-7K4Q2M', width: 13, aliases: ['scout', 'assignto', 'assignedto', 'code'] },
];

const norm = (h: string) => h.toLowerCase().replace(/[^a-z]/g, '');
const BY_HEADER = new Map<string, Key>(COLUMNS.flatMap((c) => [[norm(c.header), c.key], ...c.aliases.map((a) => [a, c.key] as [string, Key])]));

/** Excel keeps dates as days since 30 Dec 1899. A plausible one (1955-2119) becomes 'YYYY-MM-DD'. */
export function excelDay(text: string): string | null {
  if (!/^\d{5}(\.\d+)?$/.test(text)) return null;
  const n = Math.floor(Number(text));
  if (n < 20_000 || n > 80_000) return null;
  return new Date(Date.UTC(1899, 11, 30) + n * 86_400_000).toISOString().slice(0, 10);
}

export interface ParsedSheet {
  rows: ImportRow[];
  /** Headers the template doesn't know; their columns are left out. */
  ignored: string[];
  /** Problems with the sheet as a whole. Nothing is sent while there are any. */
  problems: string[];
}

/**
 * The header row (the first row naming at least Name or What to do) and the rows under it, as the server wants
 * them: text cells under the template's keys, with the sheet row number. Excel dates become 'YYYY-MM-DD'; a full
 * Google Maps link fills an empty Latitude and Longitude.
 */
export function rowsFromGrid(grid: Grid): ParsedSheet {
  const headerAt = grid.findIndex((r) => r.some((h) => ['name', 'action'].includes(BY_HEADER.get(norm(h)) ?? '')));
  if (headerAt < 0) return { rows: [], ignored: [], problems: ['No header row found. Use the template, or name the first row\'s columns (Name, What to do, …).'] };
  const header = grid[headerAt].map((h) => BY_HEADER.get(norm(h)) ?? null);
  const ignored = grid[headerAt].filter((h, i) => h.trim() && !header[i]);
  const problems: string[] = [];
  for (const need of ['name', 'action'] as const) if (!header.includes(need)) problems.push(`The "${COLUMNS.find((c) => c.key === need)?.header}" column is missing`);
  const dupes = [...new Set(header.filter((k, i) => k && header.indexOf(k) !== i))];
  for (const k of dupes) problems.push(`Two columns mean "${COLUMNS.find((c) => c.key === k)?.header}". Keep one.`);

  const rows: ImportRow[] = [];
  grid.slice(headerAt + 1).forEach((cells, i) => {
    const row: ImportRow = { row: headerAt + i + 2 };
    let link = '';
    header.forEach((k, c) => {
      const v = (cells[c] ?? '').trim();
      if (!k || !v) return;
      if (k === 'mapsLink') link = v;
      else row[k] = v;
    });
    if (row.dueDate) row.dueDate = excelDay(row.dueDate) ?? row.dueDate;
    if (link && !row.lat && !row.lng) {
      const place = parseMapsLink(link);
      if (place) { row.lat = String(place.lat); row.lng = String(place.lng); }
    }
    if (Object.keys(row).length > 1) rows.push(row);
  });
  if (!problems.length && !rows.length) problems.push('There are no rows under the header');
  if (rows.length > MAX_ROWS) problems.push(`This file has ${rows.length} rows. Import up to ${MAX_ROWS} at a time: split the file.`);
  else if (JSON.stringify(rows).length > MAX_BODY) problems.push('This file is too big to send in one go. Split it into two files.');
  return { rows, ignored, problems };
}

/** An .xlsx, .xls-free reader: .xlsx and .csv only. */
export async function readLeadFile(file: File): Promise<ParsedSheet> {
  const name = file.name.toLowerCase();
  let grid: Grid;
  try {
    if (name.endsWith('.csv')) grid = readCsv(await file.text());
    else if (name.endsWith('.xlsx')) grid = await readXlsx(await file.arrayBuffer());
    else return { rows: [], ignored: [], problems: ['Pick an Excel (.xlsx) or CSV file. For an old .xls file, open it in Excel and Save As .xlsx.'] };
  } catch {
    return { rows: [], ignored: [], problems: ['This file couldn\'t be read. Open it in Excel, Save As .xlsx, and try again.'] };
  }
  return rowsFromGrid(grid);
}

/** The template: a header-only Leads sheet (so no sample row is imported by mistake), and a help sheet with an example and the scout codes. */
export function leadTemplate(scouts: { name: string; code: string }[]): Uint8Array {
  return writeXlsx([
    { name: 'Leads', header: true, rows: [COLUMNS.map((c) => c.header)], widths: COLUMNS.map((c) => c.width), textColumns: [COLUMNS.findIndex((c) => c.key === 'phone')] },
    {
      name: 'How to fill', header: true, widths: [22, 70, 30],
      rows: [
        ['Column', 'What to put', 'Example'],
        ...COLUMNS.map((c) => [c.header, c.help, c.example]),
        [],
        ['One row per lead. Only Name and What to do are required.'],
        ['Rows with a problem are shown before anything is imported, so you can fix them.'],
        ...(scouts.length ? [[], ['Scout', 'Scout code'], ...scouts.map((s) => [s.name, s.code])] : []),
      ],
    },
  ]);
}
