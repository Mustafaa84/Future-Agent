// Every number on this page comes from one run log, and it lives here rather
// than in the prose so a change is visible in one place and carries the record
// that backs it.
//
// Nothing checks these figures yet: /free/* is outside every guard (see
// data/README.md). This object is not a check, it is the smallest thing that
// makes an edit deliberate instead of a number typed into a sentence.
export const SESSION = {
  source: 'our own run log, 1 January 2027',
  ranOn: '1 January 2027',
  n8nVersion: '1.123.113',
  scheduleTime: '08:00',
  runs: [
    { run: '1', previous: 'none stored yet', value: '216,177', changed: 'no', time: '502 ms' },
    { run: '2', previous: '216,177', value: '216,177', changed: 'no', time: '121 ms' },
    { run: '3', previous: '216,177', value: '216,177', changed: 'no', time: '195 ms' },
    { run: '4, stored value set to 1', previous: '1', value: '216,177', changed: 'yes', time: '459 ms' },
  ],
  appendError: 'Extra data: line 1 column 49',
} as const
