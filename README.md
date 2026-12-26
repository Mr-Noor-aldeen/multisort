# Sort by several columns

> Part of a set of small tools for spreadsheet files: https://mr-noor-aldeen.github.io/csv-tools/

Sorting by one column is easy and sorting by three is where spreadsheets start lying. The second and third keys get lost, a column of amounts sorts as text so 980 comes before 1,240, and blank cells float to the top of a "largest first" list as if they were the biggest numbers in the file.

https://mr-noor-aldeen.github.io/multisort/

## What it does

- Add as many sort keys as you need, in order. The first decides the order, the rest break ties.
- Each key has a direction: smallest or A first, largest or Z first.
- Each key has a comparison: whatever the cell is, numbers, or text.
- Numbers compare as numbers, including `1,240.50`, `1.240,50`, `(500)` and `500-`.
- Text compares case-insensitively, and `item 2` comes before `item 10` because the comparison reads numbers inside text as numbers.
- Blank cells stay at the bottom whichever direction you pick, unless you turn that off.
- The sort is stable: rows with equal keys keep the order they had in the file.
- The header row stays first, and the download is the whole file in the new order.

## Why the comparison matters

A spreadsheet sorts `980` before `1,240.50` because it decided the column is text: the comma made it so. Here a cell is compared as a number when both cells in the pair can be read as numbers, so a column with a few odd entries still sorts correctly and the odd ones are compared as text against each other rather than dragging the whole column into alphabetical order.

## Runs offline

One page, two scripts, no dependencies, no network calls. Open `index.html` from disk and it works.

## Checks

```
node test.js
```

Twenty-two checks: numeric ascending and descending, blanks kept at the bottom in both directions and moved to the top on request, two keys, three keys, the header staying first, case-insensitive text, text with numbers inside, European amounts, text mode versus number mode, stability, no keys leaving the file untouched, the moved count, column type guessing, the number reader, CSV quoting in and out, and Arabic-Indic digits sorted as numbers.
