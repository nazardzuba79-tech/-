import { settledCardHistory } from '../cardHistory';

test('rejects incomplete ledgers and coalesces simultaneous settlements exactly', () => {
  const entries = [{ time: 2, amount: '0.3' }, { time: 1, amount: '-0.2' }, { time: 2, amount: '0.4' }];
  expect(settledCardHistory(entries, '0.5')).toEqual([{ time: 1, pnl: '-0.2' }, { time: 2, pnl: '0.5' }]);
  expect(settledCardHistory(entries, '0.51')).toEqual([]);
  expect(settledCardHistory([{time: 2, amount: 'bad'}, ...entries], '0.5')).toEqual([]);
  expect(settledCardHistory(entries.slice(0, 1), '0.3')).toEqual([]);
});

test('a large ledger returns at most 96 real observations including both endpoints', () => {
  const points = settledCardHistory(Array.from({length: 200}, (_, time) => ({ time, amount: '1' })), '200');
  expect(points).toHaveLength(96);
  expect(points[0]).toEqual({time: 0, pnl: '1'});
  expect(points.at(-1)).toEqual({time: 199, pnl: '200'});
  expect(points.every(p => p.pnl === String(p.time + 1))).toBe(true);
});
