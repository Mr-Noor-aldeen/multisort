/* Sorting a spreadsheet by several columns at once, with numbers compared as numbers. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MULTISORT = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Arabic-locale Excel writes digits as U+0660..U+0669, Persian as U+06F0..U+06F9, and uses
  // U+066B, U+066C and U+066A for the decimal point, thousands mark and percent sign.
  // Read them as the ordinary characters so a file straight out of an Arabic spreadsheet works.
  function asciiDigits(text) {
    return String(text == null ? '' : text)
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06f0-\u06f9]/g, function (d) { return String(d.charCodeAt(0) - 0x06f0); })
      .replace(/\u066b/g, '.')
      .replace(/\u066c/g, ',')
      .replace(/\u066a/g, '%');
  }


  function parseCsv(text) {
    var source = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    var firstLine = source.split(/\r?\n/)[0] || '';
    var delimiter = ',';
    var best = 0;
    [',', ';', '\t'].forEach(function (candidate) {
      var count = firstLine.split(candidate).length - 1;
      if (count > best) { best = count; delimiter = candidate; }
    });

    var rows = [], row = [], field = '', inQuotes = false, i = 0;
    while (i < source.length) {
      var ch = source[i];
      if (inQuotes) {
        if (ch === '"') {
          if (source[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        field += ch; i++; continue;
      }
      if (ch === '"' && field === '') { inQuotes = true; i++; continue; }
      if (ch === delimiter) { row.push(field); field = ''; i++; continue; }
      if (ch === '\r') { i++; continue; }
      if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      field += ch; i++;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows.filter(function (r) {
      return r.length > 1 || (r.length === 1 && String(r[0]).trim() !== '');
    });
  }

  function toCsv(rows) {
    return rows.map(function (row) {
      return row.map(function (cell) {
        var text = cell == null ? '' : String(cell);
        return /[",\n\r]/.test(text) || /^\s|\s$/.test(text)
          ? '"' + text.replace(/"/g, '""') + '"'
          : text;
      }).join(',');
    }).join('\n');
  }

  function parseNumber(value) {
    if (value == null) return null;
    var text = asciiDigits(String(value).trim());
    if (text === '') return null;
    if (text.indexOf('%') > -1) return null;
    var negative = false;
    if (/^\(.*\)$/.test(text)) { negative = true; text = text.slice(1, -1).trim(); }
    if (/-\s*$/.test(text)) { negative = true; text = text.replace(/-\s*$/, '').trim(); }
    text = text.replace(/[^\d.,\-]/g, '');
    if (text === '' || text === '-') return null;
    var lastComma = text.lastIndexOf(',');
    var lastDot = text.lastIndexOf('.');
    if (lastComma > -1 && lastDot > -1) {
      if (lastComma > lastDot) text = text.replace(/\./g, '').replace(',', '.');
      else text = text.replace(/,/g, '');
    } else if (lastComma > -1) {
      var after = text.length - lastComma - 1;
      var commas = (text.match(/,/g) || []).length;
      text = (commas > 1 || after === 3) ? text.replace(/,/g, '') : text.replace(',', '.');
    }
    var number = Number(text);
    if (!isFinite(number)) return null;
    return negative ? -number : number;
  }

  function headerNames(rows) {
    return (rows && rows[0] ? rows[0] : []).map(function (name, i) {
      return String(name == null || name === '' ? 'column ' + (i + 1) : name);
    });
  }

  // Guesses which columns hold numbers, by looking at the data rows only.
  function columnKinds(rows) {
    var width = headerNames(rows).length;
    var kinds = [];
    for (var c = 0; c < width; c++) {
      var numbers = 0, texts = 0;
      for (var r = 1; r < rows.length; r++) {
        var cell = rows[r][c];
        var text = cell == null ? '' : String(cell).trim();
        if (text === '') continue;
        if (parseNumber(text) === null) texts++;
        else numbers++;
      }
      kinds.push(numbers > 0 && texts === 0 ? 'number' : 'text');
    }
    return kinds;
  }

  function compareValues(left, right, mode) {
    var leftNumber = parseNumber(left);
    var rightNumber = parseNumber(right);
    var useNumbers = mode === 'number' || (mode !== 'text' && leftNumber !== null && rightNumber !== null);
    if (useNumbers) {
      if (leftNumber === null && rightNumber === null) return 0;
      if (leftNumber === null) return 1;
      if (rightNumber === null) return -1;
      if (leftNumber === rightNumber) return 0;
      return leftNumber < rightNumber ? -1 : 1;
    }
    var leftText = String(left == null ? '' : left).trim();
    var rightText = String(right == null ? '' : right).trim();
    // Text mode keeps digits as text, so "10" comes before "9" the way a dictionary would.
    return leftText.localeCompare(rightText, undefined, { sensitivity: 'base', numeric: mode !== 'text' });
  }

  function sortRows(rows, keys, options) {
    options = options || {};
    var head = rows[0] || [];
    var body = rows.slice(1).map(function (row, index) { return { row: row, index: index }; });
    var active = (keys || []).filter(function (key) {
      return key && key.column !== null && key.column !== undefined && !isNaN(Number(key.column));
    });

    if (!active.length) {
      return { rows: rows.slice(), keys: [], moved: 0 };
    }

    body.sort(function (a, b) {
      for (var k = 0; k < active.length; k++) {
        var key = active[k];
        var column = Number(key.column);
        var left = a.row[column];
        var right = b.row[column];
        var leftEmpty = left == null || String(left).trim() === '';
        var rightEmpty = right == null || String(right).trim() === '';
        // Blanks stay at the bottom whichever way the column is sorted.
        if (leftEmpty && rightEmpty) continue;
        if (options.emptyFirst !== true) {
          if (leftEmpty) return 1;
          if (rightEmpty) return -1;
        } else {
          if (leftEmpty) return -1;
          if (rightEmpty) return 1;
        }
        var result = compareValues(left, right, key.mode);
        if (result !== 0) return key.desc ? -result : result;
      }
      return a.index - b.index;
    });

    var out = [head].concat(body.map(function (item) { return item.row; }));
    var moved = 0;
    for (var i = 0; i < body.length; i++) {
      if (body[i].index !== i) moved++;
    }
    return { rows: out, keys: active, moved: moved };
  }

    // Reading the bytes of a file the person dropped in. UTF-8 first, then the two byte order
  // marks that mean UTF-16 - which is what Excel's "Unicode Text" export writes, and the export
  // Arabic speakers reach for because it is the one that keeps Arabic intact. Without this the
  // UTF-16 file falls through to the code-page guess and every character arrives as garbage.
  // Scores a decoding: Arabic letters and ordinary printable text count in its favour,
  // control characters and replacement characters count hard against it.
  function badness(text) {
    var bad = 0, good = 0, n = text.length;
    for (var i = 0; i < n; i++) {
      var c = text.charCodeAt(i);
      if (c === 0 || (c < 0x20 && c !== 9 && c !== 10 && c !== 13) || c === 0xFFFD) { bad++; continue; }
      if (c < 0x7F) { good++; continue; }
      if ((c >= 0x0600 && c <= 0x06FF) || (c >= 0xFB50 && c <= 0xFEFF)) { good += 2; continue; }
      if ((c >= 0x00A0 && c <= 0x024F) || (c >= 0x2000 && c <= 0x206F) || (c >= 0x0600 && c <= 0x065F)) { good++; continue; }
      if (c === 0x20AC || c === 0x2018 || c === 0x2019 || c === 0x201C || c === 0x201D || c === 0x2013 || c === 0x2014) { good++; continue; }
      // Anything else - CJK, Hangul, private use, symbols - is what a single-byte Arabic file
      // turns into when it is read as UTF-16, so it counts against the reading.
      bad += 2;
    }
    return { bad: bad, score: good - bad * 4 };
  }

  function decodeBytes(bytes) {
    var b = bytes || new Uint8Array(0);
    if (!b.length) return { text: '', encoding: 'utf-8' };
    if (b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE) {
      return { text: new TextDecoder('utf-16le').decode(b.subarray(2)), encoding: 'utf-16le' };
    }
    if (b.length >= 2 && b[0] === 0xFE && b[1] === 0xFF) {
      return { text: new TextDecoder('utf-16be').decode(b.subarray(2)), encoding: 'utf-16be' };
    }
    // No byte order mark. Excel and several ERP exports write UTF-16 without one, and an
    // Arabic file in that shape is mostly ASCII bytes in the low position plus 0x06 in the
    // high one, so a NUL count alone does not catch it and UTF-8 "succeeds" on the noise.
    // Decode every plausible way and keep the one with the fewest control characters.
    var evenNul = 0, oddNul = 0, pairs = 0;
    for (var i = 0; i + 1 < b.length; i += 2) {
      pairs++;
      if (b[i] === 0) evenNul++;
      if (b[i + 1] === 0) oddNul++;
    }
    if (pairs > 4 && oddNul > pairs * 0.6) return { text: new TextDecoder('utf-16le').decode(b), encoding: 'utf-16le' };
    if (pairs > 4 && evenNul > pairs * 0.6) return { text: new TextDecoder('utf-16be').decode(b), encoding: 'utf-16be' };

    var candidates = [];
    if (pairs > 4 && b.length % 2 === 0) {
      try {
        var le = new TextDecoder('utf-16le').decode(b);
        var sl = badness(le);
        candidates.push({ encoding: 'utf-16le', text: le, bad: sl.bad, score: sl.score });
      } catch (error) { /* ignore */ }
      try {
        var be = new TextDecoder('utf-16be').decode(b);
        var sb = badness(be);
        candidates.push({ encoding: 'utf-16be', text: be, bad: sb.bad, score: sb.score });
      } catch (error) { /* ignore */ }
    }
    var utf8 = null;
    try {
      var u = new TextDecoder('utf-8', { fatal: true }).decode(b);
      var su = badness(u);
      utf8 = { encoding: 'utf-8', text: u, bad: su.bad, score: su.score };
    } catch (error) { /* not UTF-8 */ }
    if (utf8) candidates.push(utf8);

    if (candidates.length) {
      var best = candidates[0];
      for (var k = 1; k < candidates.length; k++) {
        // A UTF-16 reading wins only if it scores strictly better, so ordinary UTF-8 text
        // that happens to be even-length is never pulled into UTF-16 by a tie.
        if (candidates[k].score > best.score) best = candidates[k];
      }
      if (best.bad === 0 || best.encoding === 'utf-8') return { text: best.text, encoding: best.encoding };
      // every reading has control characters: fall through to the legacy single-byte path
    }
    var high = 0, run = 0, longestRun = 0;
    for (var j = 0; j < b.length; j++) {
      if (b[j] < 0x80) { run = 0; continue; }
      high++;
      run++;
      if (run > longestRun) longestRun = run;
    }
    var encoding = high && longestRun >= 2 ? 'windows-1256' : 'windows-1252';
    return { text: new TextDecoder(encoding).decode(b), encoding: encoding };
  }

return {
    parseCsv: parseCsv,
    toCsv: toCsv,
    parseNumber: parseNumber,
    headerNames: headerNames,
    columnKinds: columnKinds,
    compareValues: compareValues,
    sortRows: sortRows,
    decodeBytes: decodeBytes
  };
});
