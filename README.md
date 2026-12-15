# Fastest Nested JSON Flattener to Dotted CSV

![make.fun bounty](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce.svg)
![rank](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/jepijepi44-star/json-flattener-csv/rank.svg)
![reward](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/jepijepi44-star/json-flattener-csv/reward.svg)

Entry for the make.fun bounty
[Fastest Nested JSON Flattener to Dotted CSV](https://make.fun/c/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce).

`main.ts` (Node.js 22, standard library only) reads a JSON array of objects
from the only file in `/input/` and writes a CSV table to the matching file
in `/output/`. Nested plain objects are flattened into dotted column names
(`user.address.city`); arrays stay whole as compact JSON text; null and
missing fields are empty cells. Columns are every name any row has, sorted
in JavaScript's default string order; rows keep input order. A field is
quoted exactly when it holds a comma, a double quote, LF or CR, with inner
quotes doubled, and every line ends with one LF.

## Approach

One `JSON.parse`, then a single walk over the rows. Key paths live in a
trie — each node maps one raw key to the next node and remembers its full
dotted name — so a field's column is found by following single keys instead
of rebuilding and rehashing the whole dotted name for every row. Column ids
are handed out in first-seen order and each leaf is stored as an
(id, finished cell) pair, with CSV quoting decided on the spot. A dotted
key such as `"a.b"` and the nested path `a` → `b` share one column, since
ids are keyed by the full name; both maps are prototype-free, so keys like
`__proto__` and `constructor` behave as plain entries.

After the walk, the column names are sorted once and each id is remapped
to its header position. Dense tables scatter each row into a full-width
cell array and let `join` lay down the commas; sparse tables sort each
row's few filled positions (insertion sort for short rows) and emit runs
of commas between them, never touching the empty columns. The whole table
is joined once and written in a single write.

## License

MIT — see [LICENSE](LICENSE).
