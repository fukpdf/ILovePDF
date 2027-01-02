// Formulas saved without a result are worked out here (fast-formula-parser, MIT).
// Anything it cannot work out stays blank and is reported, never guessed.

// Move the relative references of a formula, for shared formulas and conditional formats.
export function shift(formula, dr, dc) {
  const name = n => { let s = ''; for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
  return formula.replace(/("[^"]*"|'[^']*')|(?<![A-Za-z0-9_.])(\$?)([A-Z]{1,3})(\$?)(\d+)(?![A-Za-z0-9_(!])/g, (m, quoted, fc, col, fr, row) =>
    quoted ? m : fc + (fc ? col : name([...col].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) + dc)) + fr + (fr ? row : +row + dr));
}

export function calculator(book, names) {
  const Parser = window.FormulaParser, byName = new Map(book.sheets.concat(book.others).map(s => [s.name.toLowerCase(), s]));
  const find = n => byName.get(String(n).toLowerCase());
  const read = (sheet, r, c) => { const cell = sheet?.cells.get(r + ':' + c); if (cell?.pending) throw Error('not calculated'); if (!cell || cell.value === null) return null; return cell.type === 'b' ? cell.value === 'TRUE' : cell.value; };
  const parser = new Parser({
    onCell: ref => read(find(ref.sheet), ref.row, ref.col),
    onRange: ref => {
      const sheet = find(ref.sheet), out = [], lastRow = Math.min(ref.to.row, sheet?.maxRow || 0), lastCol = Math.min(ref.to.col, sheet?.maxCol || 0);
      for (let r = ref.from.row; r <= lastRow; r++) { const row = []; for (let c = ref.from.col; c <= lastCol; c++) row.push(read(sheet, r, c)); out.push(row); }
      return out.length ? out : [[null]];
    },
    onVariable: (name, sheet) => names.get(name.toLowerCase()) || null
  });
  const deps = new Parser.DepParser({ onVariable: name => names.get(name.toLowerCase()) || null });
  const evaluate = (formula, sheet, r, c) => {
    let v = parser.parse(formula, { sheet: sheet.name, row: r, col: c });
    while (Array.isArray(v)) v = v[0];
    return v;
  };
  // Work through what each formula needs first, without recursion (long running totals).
  function run(limit = 100000) {
    let done = 0, failed = 0; const until = Date.now() + 20000; // a hostile workbook must not freeze the page
    for (const sheet of book.sheets.concat(book.others)) for (const start of sheet.cells.values()) {
      if (!start.pending) continue;
      const stack = [[sheet, start]], open = new Set();
      while (stack.length) {
        const [s, cell] = stack[stack.length - 1];
        if (!cell.pending || cell.failed) { stack.pop(); continue; }
        if (!open.has(cell) && Date.now() <= until) {
          open.add(cell);
          let refs = []; try { refs = deps.parse(cell.formula, { sheet: s.name, row: cell.r, col: cell.c }); } catch { }
          for (const ref of refs) {
            const other = find(ref.sheet); if (!other) continue;
            const from = ref.from || ref, to = ref.to || ref;
            for (let r = from.row; r <= Math.min(to.row, other.maxRow); r++) for (let c = from.col; c <= Math.min(to.col, other.maxCol); c++) { const need = other.cells.get(r + ':' + c); if (need?.pending && !need.failed && !open.has(need)) stack.push([other, need]); }
          }
          continue;
        }
        stack.pop();
        try {
          if (done++ > limit || Date.now() > until) throw Error('too many');
          const v = evaluate(cell.formula, s, cell.r, cell.c);
          if (v && typeof v === 'object') { cell.value = String(v._error || v.name || '#VALUE!'); cell.type = 'e'; if (cell.value === '#NAME?') throw Error('unknown'); }
          else { cell.value = typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : v ?? 0; cell.type = typeof v === 'boolean' ? 'b' : typeof v === 'number' ? 'n' : 'str'; }
          cell.pending = false;
        } catch { cell.failed = true; cell.value = null; failed++; }
      }
    }
    return failed;
  }
  return { run, evaluate };
}
