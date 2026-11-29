/** Immutable listing identities from the owner-approved November 2026 catalogue retirement. */
export const CATALOGUE_ARCHIVE_VERSION = 'vta-qvtr-20261129';
export interface CatalogueArchiveEntry {
  id: string;
  pair: string;
  name: string;
  listingAt: string;
}
const fixed: CatalogueArchiveEntry = {
  id: 'VTA/USDT', pair: 'VTA/USDT', name: 'VOLTORA', listingAt: '2026-09-28T15:00:00.000Z',
};
const managed: CatalogueArchiveEntry = {
  id: 'qvtr-19568743', pair: 'QVTR/USDT', name: 'QAVENTRA', listingAt: '2026-10-28T13:00:00.000Z',
};
interface CatalogueAsset { pair: string; name: string; listingAt: string; listingId?: string }
function matches(row: CatalogueAsset, record: CatalogueArchiveEntry) {
  return (row.listingId ?? row.pair) === record.id && row.pair === record.pair &&
    row.name === record.name && Date.parse(row.listingAt) === Date.parse(record.listingAt);
}
export function cataloguePartition<T extends CatalogueAsset>(rows: T[], version?: string) {
  if (version !== CATALOGUE_ARCHIVE_VERSION) return { assets: rows };
  const assets: T[] = [], archivedAssets: T[] = [];
  for (const row of rows) {
    if (matches(row, fixed) || matches(row, managed)) archivedAssets.push(row);
    else assets.push(row);
  }
  return archivedAssets.length ? { assets, archivedAssets } : { assets };
}
export function catalogueArchiveForAdmin(rows: readonly {
  id: string; active: { symbol: string; name: string; listingAt: string } | null;
}[], version?: string) {
  if (version !== CATALOGUE_ARCHIVE_VERSION) return {};
  const catalogueArchive = [fixed];
  if (rows.some(({ id, active }) => active && matches({
    listingId: id, name: active.name, pair: active.symbol + '/USDT', listingAt: active.listingAt,
  }, managed))) catalogueArchive.push(managed);
  return { catalogueArchive };
}
