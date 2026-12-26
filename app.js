(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var SAMPLE = [
    'name,city,amount,joined',
    'Ana,Lisbon,"1,240.50",2024-03-02',
    'Ben,Lisbon,980,2023-11-15',
    'Cara,Berlin,"2.010,00",2024-03-02',
    'Dan,Berlin,,2022-01-05',
    'Ella,Amsterdam,750,2023-11-15',
    'Femi,Berlin,(500),2024-03-02'
  ].join('\n');

  var state = { rows: null, keys: [], output: null, fileName: 'data.csv' };

  function toCSV(rows) {
    return '\uFEFF' + rows.map(function (row) {
      return row.map(function (cell) {
        var s = String(cell == null ? '' : cell);
        return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    }).join('\r\n') + '\r\n';
  }

  function load(text, name) {
    var rows = MULTISORT.parseCsv(text);
    if (!rows.length) { alert('That file is empty.'); return; }
    state.rows = rows;
    state.keys = [];
    if (name) state.fileName = name;
    buildControls();
    $('workspace').classList.remove('hidden');
    $('result').classList.remove('hidden');
    render();
    $('workspace').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function buildControls() {
    var head = MULTISORT.headerNames(state.rows);
    var kinds = MULTISORT.columnKinds(state.rows);
    var select = $('sort-column');
    select.innerHTML = '';
    head.forEach(function (name, index) {
      var option = document.createElement('option');
      option.value = String(index);
      option.textContent = name + (kinds[index] === 'number' ? ' (numbers)' : '');
      select.appendChild(option);
    });
    renderKeys();
  }

  function renderKeys() {
    var box = $('key-list');
    box.innerHTML = '';
    var head = MULTISORT.headerNames(state.rows);
    if (!state.keys.length) {
      box.innerHTML = '<p class="note" style="margin:0">No sort key yet. Add one below; the first one is the main order and the rest break ties.</p>';
      return;
    }
    state.keys.forEach(function (key, index) {
      var row = document.createElement('div');
      row.className = 'condition';
      var label = document.createElement('span');
      label.textContent = (index + 1) + '. ' + head[key.column] + ' - ' +
        (key.desc ? 'largest or Z first' : 'smallest or A first') +
        (key.mode === 'auto' ? '' : ' (' + key.mode + ')');
      var remove = document.createElement('button');
      remove.className = 'link';
      remove.textContent = 'Remove';
      remove.addEventListener('click', function () {
        state.keys.splice(index, 1);
        renderKeys();
        render();
      });
      row.appendChild(label);
      row.appendChild(remove);
      box.appendChild(row);
    });
  }

  function render() {
    if (!state.rows) return;
    if (!state.keys.length) {
      var count = Math.max(0, state.rows.length - 1);
      $('summary').innerHTML = 'Add a sort key. The file has <span class="count">' + count + '</span> ' + (count === 1 ? 'row' : 'rows') + '.';
      $('preview').innerHTML = '';
      state.output = null;
      $('download').disabled = true;
      return;
    }

    var result = MULTISORT.sortRows(state.rows, state.keys);
    $('summary').innerHTML = 'Sorted <span class="count">' + (result.rows.length - 1) + '</span> rows by ' +
      state.keys.length + ' column' + (state.keys.length === 1 ? '' : 's') + '. ' +
      result.moved + ' row' + (result.moved === 1 ? '' : 's') + ' changed place.';

    var html = '<tr>' + result.rows[0].map(function (name) { return '<th>' + escapeHtml(name) + '</th>'; }).join('') + '</tr>';
    var limit = Math.min(result.rows.length, 12);
    for (var r = 1; r < limit; r++) {
      html += '<tr>' + result.rows[r].map(function (cell) { return '<td class="mono">' + escapeHtml(cell) + '</td>'; }).join('') + '</tr>';
    }
    $('preview').innerHTML = html;
    $('more').textContent = result.rows.length > limit
      ? 'Showing the first ' + (limit - 1) + ' of ' + (result.rows.length - 1) + ' rows. The download has all of them.'
      : '';
    state.output = toCSV(result.rows);
    $('download').disabled = false;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  $('add-key').addEventListener('click', function () {
    if (!state.rows) return;
    var column = Number($('sort-column').value);
    var exists = state.keys.some(function (key) { return key.column === column; });
    if (exists) {
      alert('That column is already a sort key. Remove it first if you want to change the direction.');
      return;
    }
    state.keys.push({
      column: column,
      desc: $('sort-direction').value === 'desc',
      mode: $('sort-mode').value
    });
    renderKeys();
    render();
  });

  // Reads a file as text. UTF-8 first, and only when the bytes are not valid UTF-8 does it
  // fall back: Windows-1256 when the high bytes look Arabic, Windows-1252 otherwise.
  // Reads a file as text. The sniffing lives in core.js so it can be tested: UTF-8
  // first, then the UTF-16 byte order marks Excel writes, then the code-page guess.
  function readFileText(file, done) {
    var reader = new FileReader();
    reader.onload = function () {
      var result = MULTISORT.decodeBytes(new Uint8Array(reader.result));
      done(result.text, result.encoding);
    };
    reader.readAsArrayBuffer(file);
  }

  function showEncoding(encoding) {
    var note = $('encoding-note');
    if (!note) return;
    if (encoding === 'utf-8') {
      note.textContent = '';
      note.classList.add('hidden');
      return;
    }
    note.textContent = 'Read as ' + encoding + '. If the text looks wrong, save the file as CSV UTF-8 and load it again.';
    note.classList.remove('hidden');
  }

  $('drop').addEventListener('click', function () { $('file').click(); });
  $('drop').addEventListener('dragover', function (e) { e.preventDefault(); $('drop').classList.add('hot'); });
  $('drop').addEventListener('dragleave', function () { $('drop').classList.remove('hot'); });
  $('drop').addEventListener('drop', function (e) {
    e.preventDefault();
    $('drop').classList.remove('hot');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      var file = e.dataTransfer.files[0];
      readFileText(file, function (text, encoding) { showEncoding(encoding); load(text, file.name); });
    }
  });
  $('file').addEventListener('change', function () {
    if (!this.files || !this.files[0]) return;
    var file = this.files[0];
    readFileText(file, function (text, encoding) { showEncoding(encoding); load(text, file.name); });
  });
  $('sample').addEventListener('click', function () {
    load(SAMPLE, 'sample-people.csv');
    // The sample shows the page working: largest amount first, ready to change.
    var head = MULTISORT.headerNames(state.rows);
    var at = head.indexOf('amount');
    $('sort-column').value = String(at > -1 ? at : 0);
    $('sort-direction').value = 'desc';
    $('add-key').click();
  });
  $('paste-toggle').addEventListener('click', function () { $('paste-wrap').classList.toggle('hidden'); });
  $('paste-go').addEventListener('click', function () {
    if (!$('paste').value.trim()) return;
    load($('paste').value, 'pasted.csv');
  });

  $('download').addEventListener('click', function () {
    if (!state.output) return;
    var blob = new Blob([state.output], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = state.fileName.replace(/\.(csv|txt)$/i, '') + '-sorted.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  });

  $('reset').addEventListener('click', function () {
    state.rows = null;
    state.keys = [];
    state.output = null;
    $('workspace').classList.add('hidden');
    $('result').classList.add('hidden');
    $('paste').value = '';
    $('file').value = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
})();
