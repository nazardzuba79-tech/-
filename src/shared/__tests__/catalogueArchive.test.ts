import { cataloguePartition, catalogueArchiveForAdmin, CATALOGUE_ARCHIVE_VERSION as active } from '../catalogueArchive';

const vta = { pair: 'VTA/USDT', name: 'VOLTORA', listingAt: '2026-09-28T15:00:00Z' };
const qvtr = { pair: 'QVTR/USDT', name: 'QAVENTRA', listingAt: '2026-10-28T13:00:00Z', listingId: 'qvtr-19568743' };
const aith = { pair: 'AITH/USDT', name: 'Aitheron AI', listingAt: '2026-10-13T15:00:00Z', listingId: 'aith-b923339a' };
const row = { id: qvtr.listingId, active: { symbol: 'QVTR', name: qvtr.name, listingAt: qvtr.listingAt } };

test('catalogue retirement is opt-in and retains complete original archive rows', () => {
  const all = [vta, aith, qvtr];
  expect(cataloguePartition(all)).toEqual({ assets: all });
  const grouped = cataloguePartition(all, active);
  expect(grouped.assets).toEqual([aith]);
  expect(grouped.archivedAssets).toEqual([vta, qvtr]);
  expect(grouped.archivedAssets?.[1]).toBe(qvtr);
  expect(all).toEqual([vta, aith, qvtr]);
});
test('a different publication with the same ticker is not archived', () => {
  for (const alternative of [{ ...qvtr, listingId: 'another' }, { ...qvtr, listingAt: vta.listingAt }, { ...vta, listingId: 'another' }])
    expect(cataloguePartition([alternative], active)).toEqual({ assets: [alternative] });
});
test('admin archive records the static key and only the confirmed managed identity', () => {
  expect(catalogueArchiveForAdmin([row])).toEqual({});
  expect(catalogueArchiveForAdmin([row], active).catalogueArchive?.map(x => x.id)).toEqual(['VTA/USDT', qvtr.listingId]);
  expect(catalogueArchiveForAdmin([{ ...row, active: null }], active).catalogueArchive?.map(x => x.id)).toEqual(['VTA/USDT']);
});
