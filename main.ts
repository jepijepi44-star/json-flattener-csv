// Nested JSON rows in, dotted-column CSV out.
// Reads the single file in /input and writes the matching file in /output.
//
// Shape of the run: one JSON.parse, one walk over the rows collecting
// (column id, finished cell) pairs through a trie of key paths, one sort
// of the column names, then each row is laid out either by scattering into
// a full-width array (dense tables) or by emitting comma runs between its
// few filled cells (sparse tables). The whole table is joined once and
// written in a single write. No dependencies beyond node:fs.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const inName = readdirSync('/input')[0];
const rows = JSON.parse(readFileSync('/input/' + inName, 'utf8'));

// A field needs CSV quotes exactly when it holds a comma, a quote, LF or CR.
const NEEDS_QUOTES = /[",\n\r]/;
function quoted(s) {
  if (!NEEDS_QUOTES.test(s)) return s;
  return '"' + (s.indexOf('"') < 0 ? s : s.replace(/"/g, '""')) + '"';
}

// One leaf value as its final CSV cell text. Nested plain objects never
// reach here; arrays stay whole as compact JSON, null is an empty cell.
function cellText(v) {
  const t = typeof v;
  if (t === 'string') return quoted(v);
  if (t === 'number') return '' + v;
  if (t === 'boolean') return v ? 'true' : 'false';
  if (v === null) return '';
  return quoted(JSON.stringify(v));
}

// Walk every row once, remembering each leaf as a (column id, cell) pair.
// Column ids are handed out in first-seen order; sorting happens later.
//
// The key paths form a trie: each node is [children, full dotted name, id]
// where children maps one raw key to the next node. Following single keys
// avoids rebuilding and rehashing the whole dotted name for every field of
// every row — a name is built once, when its path is first seen. A dotted
// key such as "a.b" and the nested path a -> b land on different nodes but
// share one column, because ids are keyed by the full name in colId. Both
// maps have no prototype, so keys like __proto__ or constructor are plain
// entries. A node first met as a branch can still gain an id later if some
// row holds a leaf there, and the other way round.
const colId = Object.create(null);
const colNames = [];
const rowPairs = new Array(rows.length);
let leafTotal = 0;

function walk(obj, node, pairs) {
  const children = node[0];
  for (const key in obj) {
    const value = obj[key];
    let child = children[key];
    if (child === undefined) {
      child = [Object.create(null), node[1] === '' ? key : node[1] + '.' + key, -1];
      children[key] = child;
    }
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      walk(value, child, pairs);
    } else {
      let id = child[2];
      if (id < 0) {
        id = colId[child[1]];
        if (id === undefined) {
          id = colNames.length;
          colId[child[1]] = id;
          colNames.push(child[1]);
        }
        child[2] = id;
      }
      pairs.push(id, cellText(value));
    }
  }
}

const root = [Object.create(null), '', -1];
for (let i = 0; i < rows.length; i++) {
  const pairs = [];
  walk(rows[i], root, pairs);
  rowPairs[i] = pairs;
  leafTotal += pairs.length / 2;
}

// Header order is JavaScript's default string sort (UTF-16 code units).
// remap turns a first-seen column id into its header position.
const headerNames = colNames.slice().sort();
const remap = new Array(colNames.length);
for (let i = 0; i < headerNames.length; i++) remap[colId[headerNames[i]]] = i;
const width = headerNames.length;

const out = [headerNames.map(quoted).join(',') + '\n'];
const leavesPerRow = rows.length === 0 ? 0 : leafTotal / rows.length;

if (width <= leavesPerRow * 8) {
  // Fairly dense table: scatter each row into a full-width cell array and
  // let join lay down the commas.
  const cells = new Array(width);
  for (const pairs of rowPairs) {
    cells.fill('');
    for (let i = 0; i < pairs.length; i += 2) cells[remap[pairs[i]]] = pairs[i + 1];
    out.push(cells.join(','), '\n');
  }
} else {
  // Sparse table: most cells are empty, so sort each row's few filled
  // positions and emit runs of commas between them instead of touching
  // every column. Insertion sort suits the short rows; longer ones fall
  // back to the built-in sort over an index array.
  for (const pairs of rowPairs) {
    const m = pairs.length / 2;
    if (m === 0) {
      out.push(','.repeat(width - 1), '\n');
      continue;
    }
    const at = new Array(m);
    const val = new Array(m);
    for (let i = 0; i < m; i++) {
      at[i] = remap[pairs[i * 2]];
      val[i] = pairs[i * 2 + 1];
    }
    if (m <= 40) {
      for (let i = 1; i < m; i++) {
        const a = at[i];
        const v = val[i];
        let j = i - 1;
        while (j >= 0 && at[j] > a) {
          at[j + 1] = at[j];
          val[j + 1] = val[j];
          j--;
        }
        at[j + 1] = a;
        val[j + 1] = v;
      }
    } else {
      const order = Array.from({ length: m }, (_, i) => i).sort((x, y) => at[x] - at[y]);
      const sortedAt = order.map((o) => at[o]);
      const sortedVal = order.map((o) => val[o]);
      for (let i = 0; i < m; i++) {
        at[i] = sortedAt[i];
        val[i] = sortedVal[i];
      }
    }
    let line = ','.repeat(at[0]) + val[0];
    for (let j = 1; j < m; j++) line += ','.repeat(at[j] - at[j - 1]) + val[j];
    line += ','.repeat(width - 1 - at[m - 1]) + '\n';
    out.push(line);
  }
}

writeFileSync('/output/' + inName.replace(/\.in$/, '.out'), out.join(''));
