/* Run with: node test.js */
const assert = require('assert');
const M = require('./core.js');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('ok   ' + name);
  } catch (err) {
    console.error('FAIL ' + name);
    console.error('     ' + err.message);
    process.exitCode = 1;
  }
}

const PEOPLE = [
  ['name', 'city', 'amount', 'joined'],
  ['Ana', 'Lisbon', '1,240.50', '2024-03-02'],
  ['Ben', 'Lisbon', '980', '2023-11-15'],
  ['Cara', 'Berlin', '2.010,00', '2024-03-02'],
  ['Dan', 'Berlin', '', '2022-01-05'],
  ['Ella', 'Amsterdam', '750', '2023-11-15'],
  ['Femi', 'Berlin', '(500)', '2024-03-02']
];

test('sorts one numeric column ascending, as numbers', () => {
  const out = M.sortRows(PEOPLE, [{ column: 2 }]);
  assert.deepStrictEqual(out.rows.slice(1).map((r) => r[0]), ['Femi', 'Ella', 'Ben', 'Ana', 'Cara', 'Dan']);
});

test('sorts one numeric column descending', () => {
  const out = M.sortRows(PEOPLE, [{ column: 2, desc: true }]);
  assert.deepStrictEqual(out.rows.slice(1).map((r) => r[0]), ['Cara', 'Ana', 'Ben', 'Ella', 'Femi', 'Dan']);
});

test('blank cells stay at the bottom in both directions', () => {
  const up = M.sortRows(PEOPLE, [{ column: 2 }]);
  const down = M.sortRows(PEOPLE, [{ column: 2, desc: true }]);
  assert.strictEqual(up.rows[up.rows.length - 1][0], 'Dan');
  assert.strictEqual(down.rows[down.rows.length - 1][0], 'Dan');
});

test('blank cells can be put first on request', () => {
  const out = M.sortRows(PEOPLE, [{ column: 2 }], { emptyFirst: true });
  assert.strictEqual(out.rows[1][0], 'Dan');
});

test('two keys: city, then amount descending inside the city', () => {
  const out = M.sortRows(PEOPLE, [{ column: 1 }, { column: 2, desc: true }]);
  assert.deepStrictEqual(out.rows.slice(1).map((r) => r[0]), ['Ella', 'Cara', 'Femi', 'Dan', 'Ana', 'Ben']);
});

test('a third key breaks the remaining ties', () => {
  const rows = [
    ['a', 'b'],
    ['x', '2'],
    ['x', '2'],
    ['x', '1']
  ];
  const out = M.sortRows(rows, [{ column: 0 }, { column: 1 }]);
  assert.deepStrictEqual(out.rows.slice(1).map((r) => r[1]), ['1', '2', '2']);
});

test('the header row stays first', () => {
  const out = M.sortRows(PEOPLE, [{ column: 0, desc: true }]);
  assert.deepStrictEqual(out.rows[0], PEOPLE[0]);
});

test('text sorts case-insensitively', () => {
  const rows = [['n'], ['beta'], ['Alpha'], ['gamma']];
  const out = M.sortRows(rows, [{ column: 0 }]);
  assert.deepStrictEqual(out.rows.slice(1).map((r) => r[0]), ['Alpha', 'beta', 'gamma']);
});

test('text with numbers inside sorts the way a person reads it', () => {
  const rows = [['id'], ['item 10'], ['item 2'], ['item 1']];
  const out = M.sortRows(rows, [{ column: 0 }]);
  assert.deepStrictEqual(out.rows.slice(1).map((r) => r[0]), ['item 1', 'item 2', 'item 10']);
});

test('numbers written the European way sort correctly', () => {
  const rows = [['v'], ['1.000,50'], ['999,99'], ['2.500,00']];
  const out = M.sortRows(rows, [{ column: 0 }]);
  assert.deepStrictEqual(out.rows.slice(1).map((r) => r[0]), ['999,99', '1.000,50', '2.500,00']);
});

test('mode text keeps digits as text', () => {
  const rows = [['v'], ['10'], ['9']];
  const out = M.sortRows(rows, [{ column: 0, mode: 'text' }]);
  assert.deepStrictEqual(out.rows.slice(1).map((r) => r[0]), ['10', '9']);
});

test('mode number forces numbers even when the column is text', () => {
  const rows = [['v'], ['10'], ['9']];
  const out = M.sortRows(rows, [{ column: 0, mode: 'number' }]);
  assert.deepStrictEqual(out.rows.slice(1).map((r) => r[0]), ['9', '10']);
});

test('the sort is stable for equal keys', () => {
  const rows = [['k', 'tag'], ['a', 'first'], ['a', 'second'], ['a', 'third']];
  const out = M.sortRows(rows, [{ column: 0 }]);
  assert.deepStrictEqual(out.rows.slice(1).map((r) => r[1]), ['first', 'second', 'third']);
});

test('no keys returns the file untouched', () => {
  const out = M.sortRows(PEOPLE, []);
  assert.deepStrictEqual(out.rows, PEOPLE);
  assert.strictEqual(out.moved, 0);
});

test('counts the rows that moved', () => {
  const out = M.sortRows(PEOPLE, [{ column: 0, desc: true }]);
  assert.strictEqual(out.moved, 6);
});

test('guesses which columns hold numbers', () => {
  assert.deepStrictEqual(M.columnKinds(PEOPLE), ['text', 'text', 'number', 'text']);
});

test('reads a thousands separator and brackets', () => {
  assert.strictEqual(M.parseNumber('1,240.50'), 1240.5);
  assert.strictEqual(M.parseNumber('(500)'), -500);
  assert.strictEqual(M.parseNumber('12%'), null);
});

test('parses quoted CSV and writes it back', () => {
  const rows = M.parseCsv('a,b\n"Ruiz, Ana","said ""hi"""\n');
  assert.deepStrictEqual(rows, [['a', 'b'], ['Ruiz, Ana', 'said "hi"']]);
  assert.strictEqual(M.toCsv(rows), 'a,b\n"Ruiz, Ana","said ""hi"""');
});

test('keeps semicolon files working', () => {
  assert.deepStrictEqual(M.parseCsv('a;b\n1;2\n'), [['a', 'b'], ['1', '2']]);
});

test('sorts Arabic-Indic digits as numbers', () => {
  assert.strictEqual(M.parseNumber('\u0661\u0662\u0663\u0664'), 1234);
});

test('reads a UTF-16 file the way Excel writes one for Arabic', () => {
  const text = '\u0627\u0644\u0627\u0633\u0645';
  const bytes = new Uint8Array(2 + text.length * 2);
  bytes[0] = 0xFF; bytes[1] = 0xFE;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    bytes[2 + i * 2] = code & 0xFF;
    bytes[3 + i * 2] = code >> 8;
  }
  const out = M.decodeBytes(bytes);
  assert.strictEqual(out.encoding, 'utf-16le');
  assert.strictEqual(out.text, text);
});

test('still guesses Windows-1256 for a page of Arabic bytes', () => {
  const out = M.decodeBytes(new Uint8Array([0xE3, 0xCD, 0xE3, 0xCF]));
  assert.strictEqual(out.encoding, 'windows-1256');
  assert.strictEqual(out.text, '\u0645\u062D\u0645\u062F');
});

console.log('\n' + passed + ' checks passed');
