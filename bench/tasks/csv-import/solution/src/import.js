import { addContact } from './contacts.js';

function rows(text) {
  const out = []; let row = []; let cell = ''; let quoted = false; let line = 1; let start = 1;
  const endRow = () => { row.push(cell); out.push({ line: start, cells: row }); row = []; cell = ''; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\n') line++;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { endRow(); start = line; }
    else cell += c;
  }
  if (cell || row.length) endRow();
  return out.filter((r) => r.cells.length > 1 || r.cells[0].trim());
}

export function importContacts(csvText, contacts) {
  const [header, ...body] = rows(csvText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'));
  const result = { added: 0, skipped: 0, errors: [] };
  const names = (header?.cells || []).map((c) => c.trim().toLowerCase());
  const name = names.indexOf('name'); const email = names.indexOf('email');
  if (name < 0 || email < 0) return { ...result, errors: [{ line: 1, message: 'The header needs name and email.' }] };
  for (const { line, cells } of body) {
    try {
      if (cells[name] === undefined || cells[email] === undefined) throw new Error('The row has too few cells.');
      if (addContact(contacts, { name: cells[name], email: cells[email] })) result.added++; else result.skipped++;
    } catch (error) { result.errors.push({ line, message: error.message }); }
  }
  return result;
}
