import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';

const bundle = await build({
  stdin: {
    contents: `export * from './src/listingQueue';export * from '../../src/shared/listingQueue'`,
    resolveDir: import.meta.dirname,
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
});
const mod = { exports: {} };
new Function('module', 'exports', bundle.outputFiles[0].text)(mod, mod.exports);
const {
  ListingQueueController,
  initialQueue,
  QUEUE_INTERVAL: I,
  QUEUE_ANCHOR: A,
  previewDates,
  reviewChecks,
} = mod.exports;

// Two controllers share a serialized transactional SQLite storage. The separate
// authority is entirely in process; the tests have no credentials or financial backend.
function rig(t) {
  const dir = mkdtempSync(join(tmpdir(), 'voltex-queue-'));
  const file = join(dir, 'local.sqlite');
  let db;
  function open() {
    db = new DatabaseSync(file);
    db.exec('CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY,v TEXT NOT NULL)');
  }
  open();
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  let lock = Promise.resolve();
  const get = async (k) => {
    const row = db.prepare('SELECT v FROM kv WHERE k=?').get(k);
    return row ? JSON.parse(row.v) : undefined;
  };
  const put = async (k, v) => {
    db.prepare('INSERT INTO kv VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(
      k,
      JSON.stringify(v),
    );
  };
  const storage = {
    get,
    transaction: (fn) => {
      const p = lock.then(async () => {
        db.exec('BEGIN IMMEDIATE');
        try {
          const v = await fn({
            get,
            put,
            setAlarm: (at) => put('alarm', at),
            deleteAlarm: async () => db.exec("DELETE FROM kv WHERE k='alarm'"),
          });
          db.exec('COMMIT');
          return v;
        } catch (e) {
          db.exec('ROLLBACK');
          throw e;
        }
      });
      lock = p.catch(() => {});
      return p;
    },
  };
  const local = {
    now: A,
    stale: false,
    real: true,
    down: false,
    loss: false,
    refusedBeforeCommit: false,
    drift: 0,
    delay: 0,
    conflict: false,
    calls: 0,
    receipts: new Map(),
    reviews: 0,
  };
  const env = {
    LISTING_QUEUE_RELEASE: 'enabled',
    VERIFIED_MARKETS: {
      async fetch(req) {
        const u = new URL(req.url);
        assert.equal(u.host, 'verified-markets.internal');
        const name = u.pathname.split('/').pop(),
          pair = name.toUpperCase() + '/USDT';
        if (req.method === 'GET' && u.pathname.startsWith('/reviews/')) {
          local.reviews++;
          if (local.down) throw Error('offline');
          return Response.json({
            market: name,
            pair,
            review: 'review-' + name,
            kind: local.real ? 'REAL' : 'MODEL',
            approved: true,
            ready: true,
            existsOnVoltex: false,
            approvedBy: 'fixture-reviewer',
            authorityTime: local.now + local.drift,
            checkedAt: local.now - 100,
            expiresAt: local.now + (local.stale ? -1 : I * 25),
            evidence: Object.fromEntries(reviewChecks.map((k) => [k, 'fixture-' + k])),
          });
        }
        if (req.method === 'GET') return Response.json(local.receipts.get(name) ?? { status: 'UNKNOWN' });
        const b = await req.json();
        local.calls++;
        assert.equal(req.method, 'POST');
        assert.equal(u.pathname, '/activations');
        local.now += local.delay;
        if (local.now < b.notBefore || local.now > b.notAfter || local.stale || local.down)
          throw Error('Authority refused');
        if (local.refusedBeforeCommit) throw Error('Lost response before execution');
        const receipt = { ...b, status: 'ACTIVE', startedAt: local.now };
        if (!local.receipts.has(b.key)) local.receipts.set(b.key, receipt);
        if (local.loss) throw Error('Confirmed by venue, reply lost');
        return Response.json(local.receipts.get(b.key));
      },
    },
  };
  const controller = () =>
    new ListingQueueController(
      storage,
      env,
      () => local.conflict,
      () => local.now,
    );
  const q = controller(),
    read = () => q.view();
  async function cmd(action, props = {}) {
    return q.command({ action, revision: (await read()).revision, ...props }, 'admin-fixture');
  }
  async function ready(n = 1) {
    for (let i = 1; i <= n; i++)
      await cmd('assign', { slot: 'LQ-' + String(i).padStart(2, '0'), market: 'qa' + i });
    await cmd('approve');
  }
  async function armed(n = 1) {
    await ready(n);
    await cmd('enable');
    local.now = A + I;
  }
  return {
    local,
    env,
    q,
    cmd,
    read,
    ready,
    armed,
    get,
    controller,
    restart() {
      db.close();
      open();
      return controller();
    },
  };
}
test('Q01 default plan is read-only, 20 unique UNASSIGNED and OFF', async (t) => {
  const h = rig(t),
    q = await h.read();
  assert.equal(new Set(q.slots.map((s) => s.id)).size, 20);
  assert.ok(q.slots.every((s) => s.status === 'UNASSIGNED'));
  assert.equal(q.enabled, false);
  assert.equal(await h.get('listing-queue:v1'), undefined);
});
test('Q02 exact proposed calendar and 19 equal UTC intervals', () => {
  const s = initialQueue().slots;
  assert.equal(new Date(s[0].at).toISOString(), '2026-12-20T13:00:00.000Z');
  assert.equal(new Date(s[19].at).toISOString(), '2028-01-04T13:00:00.000Z');
  assert.ok(s.slice(1).every((v, i) => v.at - s[i].at === I));
});
test('Q03 changed anchor produces read-only preview', async (t) => {
  const h = rig(t),
    old = await h.read(),
    p = await h.cmd('preview', { slot: 'LQ-01', at: A + I + 86400000 });
  assert.equal(p.slots[19].at, old.slots[19].at + 86400000);
  assert.deepEqual(await h.read(), old);
});
test('Q04 Kyiv DST is presentation only', () => {
  const s = initialQueue().slots;
  const hour = (at) =>
    new Intl.DateTimeFormat('en-GB', { hour: '2-digit', timeZone: 'Europe/Kyiv' }).format(at);
  assert.equal(hour(s[0].at), '15');
  assert.equal(hour(s[10].at), '16');
  assert.equal(s[10].at - s[0].at, 10 * I);
});
test('Q05 unassigned cannot be approved or started', async (t) => {
  const h = rig(t);
  h.local.now += I;
  await assert.rejects(h.cmd('approve'), /NEXT_NOT_READY/);
  await h.q.alarm();
  assert.equal(h.local.calls, 0);
});
test('Q06 review freshness and authority clock checked', async (t) => {
  const h = rig(t);
  h.local.stale = true;
  let p = await h.cmd('assign', { slot: 'LQ-01', market: 'qa1' });
  assert.equal(p.slots[0].reason, 'READINESS_EXPIRED');
  h.local.stale = false;
  await h.armed();
  h.local.drift = 120000;
  await h.q.alarm();
  assert.equal(h.local.calls, 0);
  assert.equal((await h.read()).reason, 'READINESS_EXPIRED');
});
test('Q07 separate approval, arming and release gate', async (t) => {
  const h = rig(t);
  await h.ready();
  delete h.env.LISTING_QUEUE_RELEASE;
  await assert.rejects(h.cmd('enable'), /ACTIVATION_OFF/);
  await h.q.alarm();
  assert.equal(h.local.calls, 0);
});
test('Q08 early delivery cannot activate', async (t) => {
  const h = rig(t);
  await h.armed();
  h.local.now--;
  await h.q.alarm();
  assert.equal(h.local.calls, 0);
  assert.equal((await h.read()).slots[0].startedAt, null);
});
test('Q09 all 20 nominal starts are atomic and spaced exactly 480h', async (t) => {
  const h = rig(t);
  await h.armed(20);
  for (let i = 1; i <= 20; i++) {
    h.local.now = A + i * I;
    await h.q.alarm();
  }
  const q = await h.read();
  assert.equal(h.local.calls, 20);
  assert.equal(q.enabled, false);
  assert.ok(q.slots.every((s) => s.at === s.startedAt && s.status === 'ACTIVE'));
});
test('Q10 concurrent executors share a single intent and receipt', async (t) => {
  const h = rig(t);
  await h.armed();
  await Promise.allSettled([h.q.alarm(), h.controller().alarm()]);
  assert.equal(h.local.calls, 1);
  assert.equal((await h.read()).slots[0].status, 'ACTIVE');
});
test('Q11 persisted state across reopen and duplicate delivery', async (t) => {
  const h = rig(t);
  await h.armed();
  await h.q.alarm();
  await h.restart().alarm();
  assert.equal(h.local.calls, 1);
  assert.equal((await h.read()).slots[0].status, 'ACTIVE');
});
test('Q12 uncertain acknowledgement requires authoritative read, never retries activation', async (t) => {
  const h = rig(t);
  await h.armed();
  h.local.loss = true;
  await h.q.alarm();
  assert.equal((await h.read()).slots[0].status, 'UNCERTAIN');
  await h.restart().alarm();
  await assert.rejects(h.cmd('enable'), /RECONCILIATION/);
  await h.cmd('reconcile');
  assert.equal((await h.read()).slots[0].status, 'ACTIVE');
  assert.equal(h.local.calls, 1);
});
test('Q13 missed slots cause pause with no catch-up', async (t) => {
  const h = rig(t);
  await h.armed(3);
  h.local.now += 2 * I;
  await h.q.alarm();
  assert.equal(h.local.calls, 0);
  assert.equal((await h.read()).reason, 'RESCHEDULE_REQUIRED');
});
test('Q14 slip uses actual start as earliest next opening', async (t) => {
  const h = rig(t);
  await h.armed(2);
  h.local.delay = 4000;
  await h.q.alarm();
  const q = await h.read();
  assert.equal(q.reason, 'RESCHEDULE_REQUIRED');
  await assert.rejects(h.cmd('preview', { slot: 'LQ-02', at: A + 2 * I }), /INTERVAL/);
  const p = await h.cmd('suggest', { slot: 'LQ-02' });
  assert.equal(p.slots[1].at, A + 2 * I + 4000);
  assert.equal((await h.read()).slots[1].at, A + 2 * I);
});
test('Q15 pause/resume rechecks next market, preserves active', async (t) => {
  const h = rig(t);
  await h.armed(2);
  await h.q.alarm();
  const s = (await h.read()).slots[0];
  await h.cmd('pause');
  h.local.down = true;
  await assert.rejects(h.cmd('enable'));
  h.local.down = false;
  await h.cmd('enable');
  assert.deepEqual((await h.read()).slots[0], s);
  assert.equal(await h.get('alarm'), A + 2 * I);
});
test('Q17 duplicate ID/pair and collisions with listings fail closed', async (t) => {
  const h = rig(t);
  await h.ready();
  await assert.rejects(h.cmd('assign', { slot: 'LQ-02', market: 'qa1' }), /PAIR_CONFLICT/);
  h.local.conflict = true;
  await assert.rejects(h.cmd('assign', { slot: 'LQ-02', market: 'qa2' }), /PAIR_CONFLICT/);
});
test('Q18 unavailable quotes and authority block before POST', async (t) => {
  const h = rig(t);
  await h.armed();
  h.local.down = true;
  await h.q.alarm();
  assert.equal((await h.read()).reason, 'AUTHORITY_UNAVAILABLE');
  assert.equal(h.local.calls, 0);
});
test('Q19 schedule changes use revision, preserve history and audit', async (t) => {
  const h = rig(t);
  await h.armed(2);
  await h.q.alarm();
  const q = await h.read();
  const change = { slot: 'LQ-02', at: A + 3 * I };
  const p = await h.cmd('preview', change);
  const after = await h.cmd('reschedule', change);
  assert.equal(after.approved, false);
  assert.deepEqual(after.slots, p.slots);
  assert.deepEqual(after.slots[0], q.slots[0]);
  assert.equal((await h.get('listing-queue:v1:audit:' + after.revision)).actor, 'admin-fixture');
  await assert.rejects(
    h.q.command({ action: 'reschedule', revision: q.revision, ...change }, 'admin-fixture'),
    /REVISION/,
  );
});
test('Q22 isolated execution does not access financial endpoints or external network', async (t) => {
  const h = rig(t);
  await h.armed();
  await h.q.alarm();
  assert.equal(h.local.calls, 1);
  assert.equal(h.local.receipts.size, 1);
  assert.equal((await h.read()).slots[0].startedAt, h.local.now);
});
test('Q23 disarming release switch stops pending work after restart', async (t) => {
  const h = rig(t);
  await h.armed();
  delete h.env.LISTING_QUEUE_RELEASE;
  await h.restart().alarm();
  assert.equal(h.local.calls, 0);
  assert.equal((await h.read()).enabled, false);
  assert.equal(await h.get('alarm'), undefined);
});
test('Q24 simulation evidence cannot authorize a real asset', async (t) => {
  const h = rig(t);
  h.local.real = false;
  await h.cmd('assign', { slot: 'LQ-01', market: 'qa1' });
  await assert.rejects(h.cmd('approve'));
  assert.equal((await h.read()).slots[0].status, 'UNASSIGNED');
  assert.equal((await h.read()).slots[0].market, null);
  assert.equal(h.local.calls, 0);
});

test('Q12 only definitive proof of non-start after expiry permits a new calendar', async (t) => {
  const h = rig(t);
  await h.armed();
  h.local.refusedBeforeCommit = true;
  await h.q.alarm();
  assert.equal(h.local.receipts.size, 0);
  const s = (await h.read()).slots[0];
  const negative = {
    key: s.id,
    market: s.market,
    pair: s.pair,
    review: s.review,
    status: 'NOT_STARTED',
    finalThrough: s.at + 60000,
    authorityTime: s.at + 60001,
  };
  h.local.receipts.set(s.id, { status: 'UNKNOWN' });
  await assert.rejects(h.cmd('reconcile'), /RECEIPT_UNVERIFIED/);
  h.local.receipts.set(s.id, negative);
  await assert.rejects(h.cmd('reconcile'), /RECEIPT_UNVERIFIED/);
  h.local.now = negative.authorityTime;
  const q = await h.cmd('reconcile');
  assert.equal(q.slots[0].startedAt, null);
  assert.equal(q.enabled, false);
  assert.equal(q.approved, false);
  await assert.rejects(h.cmd('enable'), /RESCHEDULE_REQUIRED/);
  assert.equal(h.local.calls, 1);
});
