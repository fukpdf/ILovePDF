// Conditional formats: which look a cell gets from the sheet's rules.
import { range } from './excel2pdf-read.js';
import { shift } from './excel2pdf-calc.js';

const inArea = (a, r, c) => r >= a.r1 && r <= a.r2 && c >= a.c1 && c <= a.c2;
const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.substr(i, 2), 16) * (1 - t) + parseInt(b.substr(i, 2), 16) * t).toString(16).padStart(2, '0')).join('');

// Icon sets are drawn as coloured arrows or dots, worst first.
function icon(set, index, count) {
  const colours = /Gray/.test(set) ? ['#7F7F7F'] : count === 3 ? ['#E0483E', '#E9B10A', '#3A9E4B'] : ['#E0483E', '#E9832A', '#E9B10A', '#8BBF3F', '#3A9E4B'].filter((_, i) => count === 5 || i !== 2);
  const color = colours[Math.min(index, colours.length - 1)], turn = count === 1 ? 0 : index / (count - 1);
  return (x, y, size) => {
    const r = size / 2, cx = x + r;
    let pts;
    if (/Arrow/.test(set)) {
      const a = Math.PI * (0.5 - turn), c = Math.cos(a), s = Math.sin(a);
      pts = [[r, 0], [0, -r], [0, -r * 0.4], [-r, -r * 0.4], [-r, r * 0.4], [0, r * 0.4], [0, r]].map(([px, py]) => [cx + px * c - py * s, y + px * s + py * c]);
    } else pts = Array.from({ length: 16 }, (_, i) => [cx + r * Math.cos(i * Math.PI / 8), y + r * Math.sin(i * Math.PI / 8)]);
    const d = [...pts, pts[0]].map(p => [...p]); d[0].first = true;
    return { k: 'path', d, fill: color };
  };
}

export function conditional(sheet, calc) {
  const rules = [...sheet.rules].sort((a, b) => b.priority - a.priority);
  for (const rule of rules) {
    if (!/^(colorScale|dataBar|iconSet|top10|aboveAverage|duplicateValues|uniqueValues)$/.test(rule.type)) continue;
    const values = [];
    for (const cell of sheet.cells.values()) if (cell.value !== null && cell.value !== '' && rule.areas.some(a => inArea(a, cell.r, cell.c))) values.push(cell.value);
    const numbers = values.filter(v => typeof v === 'number').sort((a, b) => a - b);
    rule.sorted = numbers; rule.min = numbers[0]; rule.max = numbers[numbers.length - 1];
    rule.mean = numbers.reduce((a, b) => a + b, 0) / (numbers.length || 1);
    rule.count = new Map(); for (const v of values) rule.count.set(String(v).toLowerCase(), (rule.count.get(String(v).toLowerCase()) || 0) + 1);
  }
  const literal = a => /^".*"$/.test(a) ? a.slice(1, -1) : a !== '' && !isNaN(a) ? +a : (g => g ? sheet.cells.get(g.r1 + ':' + g.c1)?.value : undefined)(range(a));

  return (style, cell, r, c) => {
    let s = style;
    const v = cell?.value ?? '', blank = v === '', text = String(v).toLowerCase();
    for (const rule of rules) {
      const area = rule.areas.find(a => inArea(a, r, c)); if (!area) continue;
      const part = (rule.text || '').toLowerCase(), number = typeof v === 'number';
      if (rule.type === 'colorScale') {
        if (number) { const p = (v - rule.min) / (rule.max - rule.min || 1), n = rule.colors.length - 1, k = Math.min(n - 1, Math.floor(p * n)); s = { ...s, fill: mix(rule.colors[k], rule.colors[k + 1], p * n - k) }; }
        continue;
      }
      if (rule.type === 'dataBar') { if (number) { const low = Math.min(0, rule.min); s = { ...s, bar: { share: (v - low) / (rule.max - low || 1), color: mix(rule.color, '#FFFFFF', 0.35) } }; } continue; }
      if (rule.type === 'iconSet') {
        if (!number) continue;
        let index = 0;
        rule.steps.forEach((step, i) => {
          const at = step.type === 'num' ? step.val : step.type === 'percentile' ? rule.sorted[Math.floor((rule.sorted.length - 1) * step.val / 100)] : rule.min + (rule.max - rule.min) * step.val / 100;
          if (i && v >= at) index = i;
        });
        s = { ...s, icon: icon(rule.set, rule.reverse ? rule.steps.length - 1 - index : index, rule.steps.length) };
        continue;
      }
      let hit = false;
      if (rule.type === 'expression') {
        if (calc) { const first = rule.areas[0]; try { const got = calc.evaluate(shift(rule.args[0], r - first.r1, c - first.c1), sheet, r, c); hit = got === true || (typeof got === 'number' && got !== 0); } catch { } }
      } else if (rule.type === 'containsBlanks') hit = blank;
      else if (rule.type === 'notContainsBlanks') hit = !blank;
      else if (rule.type === 'containsErrors') hit = cell?.type === 'e';
      else if (rule.type === 'notContainsErrors') hit = cell?.type !== 'e';
      else if (blank) continue;
      else if (rule.type === 'containsText') hit = text.includes(part);
      else if (rule.type === 'notContainsText') hit = !text.includes(part);
      else if (rule.type === 'beginsWith') hit = text.startsWith(part);
      else if (rule.type === 'endsWith') hit = text.endsWith(part);
      else if (rule.type === 'duplicateValues') hit = rule.count.get(text) > 1;
      else if (rule.type === 'uniqueValues') hit = rule.count.get(text) === 1;
      else if (rule.type === 'aboveAverage') hit = number && (rule.equal && v === rule.mean || (rule.below ? v < rule.mean : v > rule.mean));
      else if (rule.type === 'top10') { const n = rule.sorted.length, k = Math.max(1, rule.percent ? Math.floor(n * rule.rank / 100) : rule.rank); hit = number && (rule.bottom ? v <= rule.sorted[Math.min(n, k) - 1] : v >= rule.sorted[Math.max(0, n - k)]); }
      else {
        const [a, b] = rule.args.map(literal);
        hit = !!{ greaterThan: v > a, lessThan: v < a, equal: v == a, notEqual: v != a, greaterThanOrEqual: v >= a, lessThanOrEqual: v <= a, between: v >= a && v <= b, notBetween: v < a || v > b }[rule.op];
      }
      const d = rule.style;
      if (hit && d) s = { ...s, fill: d.fill || s.fill, font: { ...s.font, color: d.color || s.font.color, b: d.b || s.font.b, i: d.i || s.font.i } };
    }
    return s;
  };
}
