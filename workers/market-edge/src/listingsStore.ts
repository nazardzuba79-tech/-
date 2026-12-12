/**
 * Managed listings store — one SQLite Durable Object (its own namespace and
 * its own secret; nothing shared with the deposit catalogue).
 *
 * Holds, per listing: the current draft (with a revision for optimistic
 * concurrency), the ordered published versions (append-only), and which
 * version is active. A publish is one synchronous SQLite transaction:
 * compare the draft revision, validate against the active version at server
 * time, append the version, switch the active pointer, bump the catalogue
 * revision. A repeated publish with the same key returns the first result.
 *
 * Written as a plain class (no `cloudflare:workers` import) so the Worker
 * bundle still builds for the edge-isolation tests.
 */
import {
  ListingValidationError, LISTING_COUNTDOWN_ACTIONS, LISTING_ID_PATTERN, MIN_LEAD_FLOOR_MS, MIN_LEAD_MS, checkPublishable, listingCountdownArmed,
  listingOpened, nextListingCountdown, parseListingConfig, withStableProfile, withStableSeed,
  type ListingConfig, type ListingCountdown, type ListingCountdownAction, type PublishedListing,
} from '../../../src/services/listings/listingConfig';
import { isLaunchedModelSymbol } from '../../../src/shared/launchedModelListing';
import { aithReplacementConfig } from '../../../src/services/listings/aithReplacement';
import { ListingQueueController, type QueueEnv, type QueueStorage } from './listingQueue';
import { queueCommand, QueueError } from '../../../src/shared/listingQueue';
import { RESERVED_LISTING_SYMBOLS } from '../../../src/services/listings/listingConfig';
import { isHistory20PrivateSymbol } from '../../../src/shared/history20PrivateSymbol';
import { shiftListingDate } from '../../../src/shared/listingSchedule';
import { AITH_READ_LEASE_MS, AITH_LEASE_SAFETY_MS, AITH_PUBLICATION_PROTOCOL, isAith, validAithLease } from '../../../src/shared/aithPublication';

const MAX_BODY_BYTES = 160 * 1024;
const OBJECT_NAME = 'voltex-managed-listings-v1';
const ACTOR = /^[A-Za-z0-9_-]{1,64}$/;
const PUBLISH_KEY = /^[A-Za-z0-9-]{16,64}$/;

interface SqlStorage { exec(query: string, ...bindings: unknown[]): { toArray(): Record<string, unknown>[] } }
interface DurableState { storage: QueueStorage & { sql: SqlStorage; transactionSync<T>(fn: () => T): T } }
interface Namespace { idFromName(name: string): unknown; get(id: unknown): { fetch(request: Request): Promise<Response> } }
export interface ListingsEnv extends QueueEnv {
  LISTINGS?: Namespace;
  LISTING_DISPLAY?: Namespace;
  LISTING_CATALOGUE_ARCHIVE?: string;
  LISTINGS_STORE_TOKEN?: string;
  /** Test environments only: a shorter minimum lead before a first listing (floor 5 s). Unset in production = 60 s. */
  LISTINGS_MIN_LEAD_MS?: string;
  /** Test environments only: the public catalogue cache window. Unset in production = 15 s. */
  LISTINGS_PUBLIC_CACHE_MS?: string;
  /** History20 private tests may be started (published privately) only when exactly `enabled`. Unset = off. */
  HISTORY20_PRIVATE_TEST?: string;
}

function envMs(value: string | undefined, fallback: number, floor: number): number {
  const parsed = Number(value);
  return value !== undefined && Number.isFinite(parsed) ? Math.max(floor, Math.floor(parsed)) : fallback;
}

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
});

/** Backend-only: a Bearer secret compared in constant time; any browser Origin is refused. */
export async function authorizeListingsAdmin(request: Request, env: ListingsEnv): Promise<Response | null> {
  const secret = env.LISTINGS_STORE_TOKEN;
  // Not configured is not an outage: Render reports it as STORE_NOT_CONFIGURED.
  if (typeof secret !== 'string' || secret.length < 32) return reply({ error: 'store_not_configured' }, 503);
  if (request.headers.has('Origin')) return reply({ error: 'forbidden' }, 403);
  const auth = request.headers.get('Authorization') || '';
  if (auth.length > 4096) return reply({ error: 'unauthorized' }, 401);
  const digest = (value: string) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  const [a, b] = await Promise.all([digest(auth), digest(`Bearer ${secret}`)]);
  const left = new Uint8Array(a), right = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left[i] ^ right[i];
  return diff === 0 ? null : reply({ error: 'unauthorized' }, 401);
}

async function readJson(request: Request): Promise<{ value?: any; error?: Response }> {
  if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) return { error: reply({ error: 'expected_json' }, 415) };
  const reader = request.body?.getReader();
  if (!reader) return { error: reply({ error: 'invalid_body' }, 400) };
  let bytes = 0, text = '';
  const decoder = new TextDecoder('utf-8', { fatal: true });
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BODY_BYTES) { await reader.cancel(); return { error: reply({ error: 'body_too_large' }, 413) }; }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return { value: JSON.parse(text) };
  } catch { return { error: reply({ error: 'invalid_body' }, 400) }; }
}

const validationReply = (error: unknown) => error instanceof ListingValidationError
  ? reply({ error: error.code, message: error.message }, 422)
  : reply({ error: 'store_unavailable' }, 503);

export class ManagedListingsDO {
  private readonly sql: SqlStorage;

  constructor(private readonly state: DurableState, private readonly env: ListingsEnv) {
    this.sql = state.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS listing (
      id TEXT PRIMARY KEY, symbol TEXT NOT NULL UNIQUE,
      draft TEXT NOT NULL, draft_revision INTEGER NOT NULL, draft_updated_at INTEGER NOT NULL, draft_updated_by TEXT NOT NULL,
      active_version INTEGER, created_at INTEGER NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS listing_version (
      listing_id TEXT NOT NULL, version INTEGER NOT NULL, config TEXT NOT NULL,
      publish_key TEXT NOT NULL, published_at INTEGER NOT NULL, published_by TEXT NOT NULL,
      PRIMARY KEY (listing_id, version), UNIQUE (listing_id, publish_key))`);
    this.sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
  }

  private queue() {
    return new ListingQueueController(this.state.storage, this.env,
      pair => {
        const [base, quote] = pair.split('/');
        return RESERVED_LISTING_SYMBOLS.has(base) || isHistory20PrivateSymbol(base) || quote !== 'SIMUSDT'
          || this.sql.exec('SELECT id FROM listing WHERE symbol = ?', base).toArray().length > 0;
      });
  }

  async alarm() { await this.queue().alarm(); }

  private catalogueRevision(): string {
    return String(this.sql.exec("SELECT v FROM meta WHERE k = 'catalogue_revision'").toArray()[0]?.v ?? '0');
  }

  /** How many listings have been created with a simulation profile: the next one's ordinal. */
  private profileOrdinal(): number {
    return Number(this.sql.exec("SELECT v FROM meta WHERE k = 'simulation_profile_ordinal'").toArray()[0]?.v ?? '0');
  }

  private version(id: string, version: number) {
    return this.sql.exec('SELECT version, config, published_at, published_by FROM listing_version WHERE listing_id = ? AND version = ?', id, version).toArray()[0];
  }

  private replacement(): Record<string, unknown> | null {
    const row = this.sql.exec("SELECT v FROM meta WHERE k = 'aith_replacement_pending'").toArray()[0];
    return row ? JSON.parse(String(row.v)) : null;
  }

  private setMeta(key: string, value: string): void {
    this.sql.exec('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', key, value);
  }

  private bumpCatalogueRevision(): string {
    const revision = String(BigInt(this.catalogueRevision()) + 1n);
    this.setMeta('catalogue_revision', revision);
    return revision;
  }

  /** The pre-listing timer of a published listing (listingConfig.ListingCountdown); absent before the timer existed. */
  private countdownOf(id: string): ListingCountdown | null {
    const row = this.sql.exec('SELECT v FROM meta WHERE k = ?', `countdown:${id}`).toArray()[0];
    return row ? JSON.parse(String(row.v)) as ListingCountdown : null;
  }

  /**
   * Start, pause or stop the public timer of a published listing. Operational
   * state only: no new version, the listing time never moves. Idempotent: the
   * same action twice answers the same state and bumps nothing.
   */
  private countdown(id: string, input: Record<string, unknown> | undefined, actor: string, now: number): Response {
    const action = input?.action;
    if (typeof action !== 'string' || !LISTING_COUNTDOWN_ACTIONS.includes(action as ListingCountdownAction)) return reply({ error: 'invalid_countdown_request' }, 400);
    if (this.replacement()?.id === id) return reply({ error: 'replacement_in_progress' }, 409);
    return this.state.storage.transactionSync(() => {
      const row = this.sql.exec('SELECT * FROM listing WHERE id = ?', id).toArray()[0];
      if (!row) return reply({ error: 'not_found' }, 404);
      if (row.active_version === null) return reply({ error: 'NOT_PUBLISHED', message: 'Publish the listing before starting its timer' }, 422);
      const config = JSON.parse(String(this.version(id, Number(row.active_version))!.config)) as ListingConfig;
      const current = this.countdownOf(id);
      let state: ListingCountdown['state'];
      try { state = nextListingCountdown({ config, countdown: current ?? undefined }, action as ListingCountdownAction, now); }
      catch (error) { return validationReply(error); }
      if (current?.state === state) return reply({ id, countdown: current, changed: false });
      const next: ListingCountdown = { state, updatedAt: now, updatedBy: actor,
        ...(state === 'running' ? { startedAt: now } : current?.startedAt !== undefined ? { startedAt: current.startedAt } : {}) };
      this.setMeta(`countdown:${id}`, JSON.stringify(next));
      this.bumpCatalogueRevision();
      return reply({ id, countdown: next, changed: true });
    });
  }


  private archiveListing(id: string, input: Record<string, unknown> | undefined, actor: string, now: number): Response {
    const { symbol, draftRevision, activeVersion } = input ?? {};
    if (typeof symbol !== 'string' || !/^[A-Z0-9]{2,10}$/.test(symbol)
      || !Number.isSafeInteger(draftRevision) || Number(draftRevision) < 1
      || !Number.isSafeInteger(activeVersion) || Number(activeVersion) < 1)
      return reply({ error: 'invalid_archive_request' }, 400);

    return this.state.storage.transactionSync(() => {
      const row = this.sql.exec('SELECT symbol, draft_revision, active_version FROM listing WHERE id = ?', id).toArray()[0];
      if (!row) return reply({ error: 'not_found' }, 404);
      if (row.symbol !== symbol || Number(row.draft_revision) !== draftRevision || Number(row.active_version) !== activeVersion)
        return reply({ error: 'LISTING_CHANGED' }, 409);
      if (this.replacement()?.id === id) return reply({ error: 'replacement_in_progress' }, 409);

      const version = this.version(id, Number(activeVersion));
      if (!version) return reply({ error: 'LISTING_CHANGED' }, 409);
      const config = JSON.parse(String(version.config)) as ListingConfig;
      if (config.tradable) return reply({ error: 'LISTING_ARCHIVE_REQUIRES_DISPLAY_ONLY' }, 422);

      const previous = this.archivedAt(id);
      if (previous) return reply({ id, symbol, archivedAt: previous, catalogueRevision: this.catalogueRevision() });
      const archivedAt = new Date(now).toISOString();
      this.setMeta(`archive:${id}`, JSON.stringify({ archivedAt, archivedBy: actor }));
      return reply({ id, symbol, archivedAt, catalogueRevision: this.bumpCatalogueRevision() });
    });
  }

  private archivedAt(id: string): string | null {
    const row = this.sql.exec('SELECT v FROM meta WHERE k = ?', `archive:${id}`).toArray()[0];
    return row ? JSON.parse(String(row.v)).archivedAt : null;
  }

  /** Atomic exact-target removal; no public DELETE endpoint. */
  private deleteListing(id: string, input: Record<string, unknown> | undefined): Response {
    const symbol = input?.symbol, revision = input?.draftRevision, activeVersion = input?.activeVersion;
    if (typeof symbol !== 'string' || !/^[A-Z0-9]{2,10}$/.test(symbol)
      || !Number.isSafeInteger(revision) || Number(revision) < 1
      || (activeVersion !== null && (!Number.isSafeInteger(activeVersion) || Number(activeVersion) < 1))
      || input?.confirmation !== `УДАЛИТЬ ${symbol}`)
      return reply({ error: 'DELETE_CONFIRMATION_REQUIRED' }, 400);
    if (this.replacement()?.id === id) return reply({ error: 'replacement_in_progress' }, 409);
    return this.state.storage.transactionSync(() => {
      const row = this.sql.exec('SELECT id, symbol, draft_revision, draft, active_version FROM listing WHERE id = ?', id).toArray()[0];
      if (!row) return reply({ error: 'not_found' }, 404);
      if (row.symbol !== symbol || Number(row.draft_revision) !== revision ||
        (row.active_version === null ? null : Number(row.active_version)) !== activeVersion)
        return reply({ error: 'LISTING_CHANGED', message: 'Reload the listing before deleting it' }, 409);
      const draft = JSON.parse(String(row.draft)) as ListingConfig;
      const version = activeVersion === null ? null : this.version(id, Number(activeVersion));
      if (activeVersion !== null && !version) return reply({ error: 'LISTING_CHANGED' }, 409);
      const active = version ? JSON.parse(String(version.config)) as ListingConfig : null;
      if (draft.tradable || active?.tradable)
        return reply({ error: 'LISTING_TRADABLE', message: 'Disable actual trading before deletion' }, 422);
      this.sql.exec('DELETE FROM listing_version WHERE listing_id = ?', id);
      this.sql.exec('DELETE FROM meta WHERE k = ?', `countdown:${id}`);
      this.sql.exec('DELETE FROM listing WHERE id = ? AND symbol = ?', id, symbol);
      return reply({ id, symbol, deleted: true, catalogueRevision: this.bumpCatalogueRevision() });
    });
  }

  private replaceAith(id: string, input: Record<string, unknown> | undefined, actor: string, now: number): Response {
    const key = input?.operationKey;
    if (!input || typeof key !== 'string' || !PUBLISH_KEY.test(key) || !['prepare', 'commit', 'cancel'].includes(String(input.phase))) return reply({ error: 'invalid_replacement_request' }, 400);
    return this.state.storage.transactionSync(() => {
      const receiptKey = `aith_replacement_receipt:${key}`;
      const receipt = this.sql.exec('SELECT v FROM meta WHERE k = ?', receiptKey).toArray()[0];
      if (receipt) {
        const result = JSON.parse(String(receipt.v));
        return result.id === id ? reply({ ...result, replayed: true }) : reply({ error: 'replacement_key_conflict' }, 409);
      }
      const row = this.sql.exec('SELECT * FROM listing WHERE id = ?', id).toArray()[0];
      if (!row || row.active_version === null || !isAith(row.symbol)) return reply({ error: 'replacement_not_supported' }, 422);
      const active = JSON.parse(String(this.version(id, Number(row.active_version))!.config)) as ListingConfig;
      const pending = this.replacement();
      if (pending && (pending.id !== id || pending.operationKey !== key)) return reply({ error: 'replacement_in_progress' }, 409);
      if (input.phase === 'cancel') {
        if (!pending) return reply({ error: 'replacement_not_prepared' }, 409);
        const result = { id, operationKey: key, phase: 'CANCELLED', version: Number(row.active_version), requestedAt: pending.requestedAt, requestedBy: pending.requestedBy, cancelledAt: now, cancelledBy: actor };
        this.setMeta(receiptKey, JSON.stringify(result));
        this.sql.exec("DELETE FROM meta WHERE k = 'aith_replacement_pending'");
        this.setMeta('catalogue_revision', String(BigInt(this.catalogueRevision()) + 1n));
        return reply(result);
      }
      if (this.sql.exec("SELECT v FROM meta WHERE k = 'aith_public_history_started'").toArray().length) return reply({ error: 'HISTORY_LOCKED' }, 422);
      if (input?.phase === 'prepare') {
        if (pending) return reply(pending);
        if (input.expectedVersion !== Number(row.active_version) || input.draftRevision !== Number(row.draft_revision)) return reply({ error: 'revision_conflict' }, 409);
        let next: ListingConfig;
        try { next = aithReplacementConfig(active, input.config, now); } catch (error) { return validationReply(error); }
        if (JSON.stringify(next) === JSON.stringify(active)) return reply({ error: 'replacement_already_active' }, 409);
        const lastLease = Number(this.sql.exec("SELECT v FROM meta WHERE k = 'aith_last_read_lease'").toArray()[0]?.v ?? 0);
        const prepared = { id, operationKey: key, phase: 'PREPARED', expectedVersion: Number(row.active_version), draftRevision: Number(row.draft_revision),
          config: next, requestedAt: now, requestedBy: actor, notBefore: Math.max(now + AITH_READ_LEASE_MS, lastLease) + AITH_LEASE_SAFETY_MS };
        // Stop issuing old-generation leases before waiting for every outstanding read to expire.
        this.setMeta('aith_replacement_pending', JSON.stringify(prepared));
        this.setMeta('catalogue_revision', String(BigInt(this.catalogueRevision()) + 1n));
        return reply(prepared);
      }
      if (!pending) return reply({ error: 'replacement_not_prepared' }, 409);
      if (now < Number(pending.notBefore)) return reply({ error: 'replacement_leases_active', notBefore: pending.notBefore }, 409);
      if (Number(row.active_version) !== pending.expectedVersion || Number(row.draft_revision) !== pending.draftRevision) return reply({ error: 'revision_conflict' }, 409);
      let next: ListingConfig;
      try { next = aithReplacementConfig(active, pending.config, now); } catch (error) { return validationReply(error); }
      const version = Number(this.sql.exec('SELECT MAX(version) AS v FROM listing_version WHERE listing_id = ?', id).toArray()[0].v) + 1;
      this.sql.exec('INSERT INTO listing_version (listing_id, version, config, publish_key, published_at, published_by) VALUES (?, ?, ?, ?, ?, ?)', id, version, JSON.stringify(next), key, now, actor);
      this.sql.exec('UPDATE listing SET active_version = ?, draft = ?, draft_revision = draft_revision + 1, draft_updated_at = ?, draft_updated_by = ? WHERE id = ?', version, JSON.stringify(next), now, actor, id);
      const result = { id, operationKey: key, phase: 'COMMITTED', version, replacedVersion: pending.expectedVersion, requestedAt: pending.requestedAt, requestedBy: pending.requestedBy, publishedAt: new Date(now).toISOString(), publishedBy: actor };
      this.setMeta(receiptKey, JSON.stringify(result));
      this.sql.exec("DELETE FROM meta WHERE k = 'aith_replacement_pending'");
      this.setMeta('catalogue_revision', String(BigInt(this.catalogueRevision()) + 1n));
      return reply(result);
    });
  }

  /**
   * Every active version, as the public catalogue and Render's trading
   * registry read it. A staged listing (timer never started, or stopped) is
   * not public: only Render learns it, with the timer state, so its ticker
   * stays restricted everywhere.
   */
  published(includeRestricted = false): PublishedSnapshot {
    const rows = this.sql.exec(`SELECT l.id, v.version, v.config, v.published_at FROM listing l
      JOIN listing_version v ON v.listing_id = l.id AND v.version = l.active_version ORDER BY v.published_at, l.id`).toArray();
    const now = Date.now();
    const pending = this.replacement();
    const listings: PublishedListing[] = [];
    const archivedSymbols: string[] = [];
    for (const row of rows) {
      const config = JSON.parse(String(row.config)) as ListingConfig;
      if (this.archivedAt(String(row.id))) {
        if (!config.privateTest) archivedSymbols.push(config.symbol);
        continue;
      }
      if (config.privateTest && !includeRestricted) continue;
      const countdown = this.countdownOf(String(row.id));
      if (countdown?.state === 'staged' && !includeRestricted) continue;
      const listing: PublishedListing = { id: String(row.id), version: Number(row.version), publishedAt: new Date(Number(row.published_at)).toISOString(), config,
        ...(countdown ? { countdown } : {}) };
      if (isAith(config.symbol)) {
        if (pending) continue;
        if (now >= Date.parse(config.listingAt) && listingCountdownArmed(listing)) this.setMeta('aith_public_history_started', String(now));
        const expiresAt = now + AITH_READ_LEASE_MS;
        this.setMeta('aith_last_read_lease', String(Math.max(expiresAt, Number(this.sql.exec("SELECT v FROM meta WHERE k = 'aith_last_read_lease'").toArray()[0]?.v ?? 0))));
        listing.readLease = { protocol: AITH_PUBLICATION_PROTOCOL, generation: listing.version, issuedAt: now, expiresAt };
      }
      listings.push(listing);
    }
    return {
      revision: this.catalogueRevision(),
      listings,
      ...(archivedSymbols.length ? { archivedSymbols } : {}),
    };
  }

  /** The admin view: drafts, active configuration and version history. */
  private adminList() {
    const listings = this.sql.exec('SELECT * FROM listing ORDER BY created_at, id').toArray().map((row) => {
      const id = String(row.id);
      const active = row.active_version === null ? null : this.version(id, Number(row.active_version));
      const versions = this.sql.exec('SELECT version, published_at, published_by FROM listing_version WHERE listing_id = ? ORDER BY version DESC', id).toArray()
        .map((v) => ({ version: Number(v.version), publishedAt: new Date(Number(v.published_at)).toISOString(), publishedBy: String(v.published_by) }));
      return {
        id, symbol: String(row.symbol),
        draft: JSON.parse(String(row.draft)) as ListingConfig,
        draftRevision: Number(row.draft_revision),
        draftUpdatedAt: new Date(Number(row.draft_updated_at)).toISOString(),
        draftUpdatedBy: String(row.draft_updated_by),
        activeVersion: row.active_version === null ? null : Number(row.active_version),
        active: active ? JSON.parse(String(active.config)) as ListingConfig : null,
        versions,
        countdown: this.countdownOf(id),
        archivedAt: this.archivedAt(id),
      };
    });
    return { revision: this.catalogueRevision(), serverTime: Date.now(), listings };
  }

  private saveDraft(id: string, ifMatch: string, input: unknown, actor: string, now: number): Response {
    if (this.replacement()?.id === id) return reply({ error: 'replacement_in_progress' }, 409);
    let config: ListingConfig;
    try { config = parseListingConfig(input); } catch (error) { return validationReply(error); }
    return this.state.storage.transactionSync(() => {
      const row = this.sql.exec('SELECT * FROM listing WHERE id = ?', id).toArray()[0];
      const current = row ? String(row.draft_revision) : '0';
      if (current !== ifMatch) return reply({ error: 'revision_conflict', draftRevision: Number(current) }, 409);
      const previous = row ? JSON.parse(String(row.draft)) as ListingConfig : null;
      const active = row && row.active_version !== null ? JSON.parse(String(this.version(id, Number(row.active_version))!.config)) as ListingConfig : null;
      // A new listing takes the next profile in the rotation; an existing one keeps what it has.
      const ordinal = row ? null : this.profileOrdinal();
      let next: ListingConfig;
      try {
        next = withStableProfile(withStableSeed(config, previous), previous, ordinal);
      } catch (error) {
        return validationReply(error);
      }
      // Editable v2 programs are pinned only at publication, not at the first
      // draft save. Reject a rewrite here as well as on publish: a draft must
      // never pretend that an already-published history can be replaced.
      if (active && (next.simulationProgram?.kind === 'scenario-controls-v2' || active.simulationProgram?.kind === 'scenario-controls-v2')) {
        try { checkPublishable(next, active, now); } catch (error) { return validationReply(error); }
      }
      if (active && (next.symbol !== active.symbol || next.seed !== active.seed || next.initialPrice !== active.initialPrice)) {
        return reply({ error: 'HISTORY_LOCKED', message: 'The ticker, seed and initial price of a published listing cannot change' }, 422);
      }
      const clash = this.sql.exec('SELECT id FROM listing WHERE symbol = ? AND id <> ?', next.symbol, id).toArray()[0];
      if (clash) return reply({ error: 'DUPLICATE_TICKER', message: `Ticker ${next.symbol} is already used by another listing` }, 409);
      const revision = Number(current) + 1;
      if (row) {
        this.sql.exec('UPDATE listing SET symbol = ?, draft = ?, draft_revision = ?, draft_updated_at = ?, draft_updated_by = ? WHERE id = ?',
          next.symbol, JSON.stringify(next), revision, now, actor, id);
      } else {
        this.sql.exec('INSERT INTO listing (id, symbol, draft, draft_revision, draft_updated_at, draft_updated_by, active_version, created_at) VALUES (?, ?, ?, ?, ?, ?, NULL, ?)',
          id, next.symbol, JSON.stringify(next), revision, now, actor, now);
        // Same transaction as the insert: an ordinal is spent only by a listing that exists.
        this.sql.exec("INSERT INTO meta (k, v) VALUES ('simulation_profile_ordinal', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", String((ordinal as number) + 1));
      }
      return reply({ id, draftRevision: revision, draft: next });
    });
  }

  /**
   * `countdown: 'staged'` on a FIRST publication keeps the listing off the
   * public edge until the admin starts its timer; omitted (or `'running'`),
   * the countdown is public at once, as before the timer existed.
   */
  private publish(id: string, draftRevision: unknown, publishKey: unknown, countdown: unknown, actor: string, now: number): Response {
    if (this.replacement()?.id === id) return reply({ error: 'replacement_in_progress' }, 409);
    if (!Number.isSafeInteger(draftRevision) || typeof publishKey !== 'string' || !PUBLISH_KEY.test(publishKey)) return reply({ error: 'invalid_publish_request' }, 400);
    if (countdown !== undefined && countdown !== 'staged' && countdown !== 'running') return reply({ error: 'invalid_publish_request' }, 400);
    return this.state.storage.transactionSync(() => {
      const row = this.sql.exec('SELECT * FROM listing WHERE id = ?', id).toArray()[0];
      if (!row) return reply({ error: 'not_found' }, 404);
      const receipt = (version: number, publishedAt: number) => reply({ id, version, replayed: true, publishedAt: new Date(publishedAt).toISOString(), countdown: this.countdownOf(id) });
      const replay = this.sql.exec('SELECT version, published_at FROM listing_version WHERE listing_id = ? AND publish_key = ?', id, publishKey).toArray()[0];
      if (replay) return receipt(Number(replay.version), Number(replay.published_at));
      if (Number(row.draft_revision) !== draftRevision) return reply({ error: 'revision_conflict', draftRevision: Number(row.draft_revision) }, 409);
      let config: ListingConfig;
      try {
        config = parseListingConfig(JSON.parse(String(row.draft)));
        const active = row.active_version === null ? null : JSON.parse(String(this.version(id, Number(row.active_version))!.config)) as ListingConfig;
        // Publishing what is already live (a second confirmation, another admin's tab) is a replay, not a new version.
        if (active && JSON.stringify(config) === JSON.stringify(active)) {
          const current = this.version(id, Number(row.active_version))!;
          return receipt(Number(row.active_version), Number(current.published_at));
        }
        // A market whose timer never ran past its date did not open: its time may still move.
        const opened = active !== null && listingOpened({ config: active, countdown: this.countdownOf(id) ?? undefined }, now);
        checkPublishable(config, active, now, envMs(this.env.LISTINGS_MIN_LEAD_MS, MIN_LEAD_MS, MIN_LEAD_FLOOR_MS), opened);
        // Default off: a private test also needs the explicit switch on this Worker.
        if (config.privateTest && this.env.HISTORY20_PRIVATE_TEST !== 'enabled')
          throw new ListingValidationError('PRIVATE_TEST_DISABLED', 'Приватный тест History20 выключен на этом сервере');
      } catch (error) { return validationReply(error); }
      const version = (row.active_version === null ? 0 : Number(this.sql.exec('SELECT MAX(version) AS v FROM listing_version WHERE listing_id = ?', id).toArray()[0].v)) + 1;
      this.sql.exec('INSERT INTO listing_version (listing_id, version, config, publish_key, published_at, published_by) VALUES (?, ?, ?, ?, ?, ?)',
        id, version, JSON.stringify(config), publishKey, now, actor);
      this.sql.exec('UPDATE listing SET active_version = ? WHERE id = ?', version, id);
      if (row.active_version === null && countdown === 'staged') this.setMeta(`countdown:${id}`, JSON.stringify({ state: 'staged', updatedAt: now, updatedBy: actor } satisfies ListingCountdown));
      const revision = this.bumpCatalogueRevision();
      return reply({ id, version, replayed: false, publishedAt: new Date(now).toISOString(), catalogueRevision: revision, countdown: this.countdownOf(id) });
    });
  }

  /** Only a future, unallocated DEMO may move. Immutable versions remain append-only. */
  private reschedule(id: string, body: Record<string, unknown> | undefined, actor: string, now: number): Response {
    if (!body || Object.keys(body).sort().join(',') !== 'activeVersion,days,draftRevision,operationKey'
      || ![1, 2, 3].includes(Number(body.days)) || typeof body.days !== 'number'
      || !Number.isSafeInteger(body.draftRevision) || Number(body.draftRevision) < 1
      || !(body.activeVersion === null || (Number.isSafeInteger(body.activeVersion) && Number(body.activeVersion) > 0))
      || typeof body.operationKey !== 'string' || !PUBLISH_KEY.test(body.operationKey)) return reply({ error: 'INVALID_RESCHEDULE_REQUEST' }, 400);
    if (this.replacement()?.id === id) return reply({ error: 'replacement_in_progress' }, 409);
    return this.state.storage.transactionSync(() => {
      const receiptKey = `reschedule:${id}:${body.operationKey}`;
      const previous = this.sql.exec('SELECT v FROM meta WHERE k = ?', receiptKey).toArray()[0];
      const signature = JSON.stringify([body.days, body.draftRevision, body.activeVersion, actor]);
      if (previous) {
        const saved = JSON.parse(String(previous.v));
        return saved.signature === signature ? reply({ ...saved.receipt, replayed: true }) : reply({ error: 'OPERATION_KEY_CONFLICT' }, 409);
      }
      const row = this.sql.exec('SELECT * FROM listing WHERE id = ?', id).toArray()[0];
      if (!row) return reply({ error: 'not_found' }, 404);
      const activeVersion = row.active_version === null ? null : Number(row.active_version);
      if (Number(row.draft_revision) !== body.draftRevision || activeVersion !== body.activeVersion)
        return reply({ error: 'revision_conflict', draftRevision: Number(row.draft_revision) }, 409);
      const draft = parseListingConfig(JSON.parse(String(row.draft)));
      const active = activeVersion === null ? null : parseListingConfig(JSON.parse(String(this.version(id, activeVersion)!.config)));
      if (active && JSON.stringify(active) !== JSON.stringify(draft)) return reply({ error: 'DRAFT_DIFFERS_FROM_ACTIVE' }, 409);
      const source = active ?? draft;
      if (source.tradable || Number(source.ownerAllocation) !== 0 || source.privateTest || isAith(source.symbol))
        return reply({ error: 'RESCHEDULE_DEMO_ONLY' }, 422);
      // The old timestamp must still be future, even for a paused/staged timer.
      // 60 seconds also drains all existing bounded public/config caches before the old opening.
      if (Date.parse(source.listingAt) <= now + MIN_LEAD_MS) return reply({ error: 'HISTORY_LOCKED' }, 422);
      const listingAt = shiftListingDate(source.listingAt, source.displayTimeZone, body.days as number);
      if (!listingAt) return reply({ error: 'AMBIGUOUS_LISTING_TIME' }, 422);
      const next = parseListingConfig({ ...source, listingAt });
      try { checkPublishable(next, active, now); } catch (error) { return validationReply(error); }
      let version = activeVersion;
      if (version !== null) {
        version = Number(this.sql.exec('SELECT MAX(version) AS v FROM listing_version WHERE listing_id = ?', id).toArray()[0].v) + 1;
        this.sql.exec('INSERT INTO listing_version (listing_id, version, config, publish_key, published_at, published_by) VALUES (?, ?, ?, ?, ?, ?)',
          id, version, JSON.stringify(next), `reschedule-${body.operationKey}`, now, actor);
      }
      const draftRevision = Number(row.draft_revision) + 1;
      this.sql.exec('UPDATE listing SET draft = ?, draft_revision = ?, draft_updated_at = ?, draft_updated_by = ?, active_version = ? WHERE id = ?',
        JSON.stringify(next), draftRevision, now, actor, version, id);
      this.bumpCatalogueRevision();
      const receipt = { id, draftRevision, activeVersion: version, previousListingAt: source.listingAt, listingAt,
        operationKey: body.operationKey, replayed: false, countdown: this.countdownOf(id) };
      this.setMeta(receiptKey, JSON.stringify({ signature, receipt, changedAt: now, changedBy: actor }));
      return reply(receipt);
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    try {
      // Published configurations are public data; the Worker adds its own read cache.
      if (url.pathname === '/published' && request.method === 'GET') return reply(this.published());
      const denied = await authorizeListingsAdmin(request, this.env);
      if (denied) return denied;
      const actor = request.headers.get('X-Voltex-Admin-Id') ?? '';
      if (url.pathname === '/internal/listings/queue') {
        if (!ACTOR.test(actor)) return reply({ error: 'actor_required' }, 403);
        if (request.method === 'GET') return reply(await this.queue().view());
        if (request.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405);
        const body = await readJson(request);
        if (body.error) return body.error;
        const command = queueCommand.safeParse(body.value);
        if (!command.success) return reply({error:'invalid_queue_command'},422);
        try { return reply(await this.queue().command(command.data, actor)); }
        catch (error) {
          if (error instanceof QueueError) return reply({error:error.code}, error.status);
          throw error;
        }
      }
      if (url.pathname === '/internal/listings' && request.method === 'GET') return reply(this.adminList());
      // Render's trading registry: published configurations INCLUDING the seed (never served publicly) and staged listings.
      if (url.pathname === '/internal/listings/published' && request.method === 'GET') return reply(this.published(true));
      // Authenticated, read-only audit of an immutable publication; never exposed by public catalogue paths.
      const history = /^\/internal\/listings\/([^/]+)\/versions\/([1-9]\d{0,8})$/.exec(url.pathname);
      if (history && request.method === 'GET' && LISTING_ID_PATTERN.test(history[1])) {
        const row = this.version(history[1], Number(history[2]));
        return row ? reply({ id: history[1], version: Number(row.version), config: JSON.parse(String(row.config)),
          publishedAt: new Date(Number(row.published_at)).toISOString(), publishedBy: String(row.published_by) }) : reply({ error: 'not_found' }, 404);
      }
      const match = /^\/internal\/listings\/([^/]+)\/(draft|publish|replace-prelisting|countdown|delete|reschedule|archive)$/.exec(url.pathname);
      if (!match || !LISTING_ID_PATTERN.test(match[1])) return reply({ error: 'not_found' }, 404);
      if (!ACTOR.test(actor)) return reply({ error: 'actor_required' }, 400);
      const body = await readJson(request);
      if (body.error) return body.error;
      if (match[2] === 'reschedule' && request.method === 'POST') return this.reschedule(match[1], body.value, actor, Date.now());
      if (match[2] === 'archive' && request.method === 'POST') return this.archiveListing(match[1], body.value, actor, Date.now());
      if (this.archivedAt(match[1]) && ['publish', 'replace-prelisting', 'countdown', 'delete', 'reschedule'].includes(match[2]))
        return reply({ error: 'market_retired' }, 410);
      if (match[2] === 'delete' && request.method === 'POST') return this.deleteListing(match[1], body.value);
      if (match[2] === 'replace-prelisting' && request.method === 'POST') {
        if (request.headers.get('X-Voltex-Listing-Protocol') !== AITH_PUBLICATION_PROTOCOL) return reply({ error: 'replacement_protocol_required' }, 428);
        return this.replaceAith(match[1], body.value, actor, Date.now());
      }
      if (match[2] === 'draft' && request.method === 'PUT') {
        const ifMatch = request.headers.get('If-Match');
        if (!ifMatch) return reply({ error: 'if_match_required' }, 428);
        if (!/^(0|[1-9]\d{0,15})$/.test(ifMatch)) return reply({ error: 'invalid_revision' }, 400);
        return this.saveDraft(match[1], ifMatch, body.value?.originalRegimeConfig ?? body.value?.config, actor, Date.now());
      }
      if (match[2] === 'publish' && request.method === 'POST') {
        return this.publish(match[1], body.value?.draftRevision, body.value?.publishKey, body.value?.countdown, actor, Date.now());
      }
      if (match[2] === 'countdown' && request.method === 'POST') {
        return this.countdown(match[1], body.value, actor, Date.now());
      }
      return reply({ error: 'method_not_allowed' }, 405);
    } catch {
      return reply({ error: 'store_unavailable' }, 503);
    }
  }
}

/** The single store object (one namespace per Worker environment). */
export function listingsStub(env: ListingsEnv) {
  if (!env.LISTINGS) return null;
  return env.LISTINGS.get(env.LISTINGS.idFromName(OBJECT_NAME));
}

/**
 * Published configurations for public reads, cached per isolate for
 * PUBLISHED_CACHE_MS. The rule: a publish is visible on the public edge
 * within that window; a store outage keeps serving the last good catalogue
 * rather than dropping listed markets.
 */
export const PUBLISHED_CACHE_MS = 15_000;
type PublishedSnapshot = { revision: string; listings: PublishedListing[]; archivedSymbols?: string[] };
let cache: (PublishedSnapshot & { at: number }) | null = null;
let inFlight: Promise<PublishedSnapshot | null> | null = null;

function usablePublished(snapshot: PublishedSnapshot | null, now: number) {
  return snapshot && { ...snapshot, listings: snapshot.listings.filter(item => !isAith(item.config.symbol) || validAithLease(item.readLease, item.version, now)) };
}

// Only AITH has an authority-issued lease valid beyond the local cache window.
// An expired fallback cannot authorize a generation for the other launched charts.
function onAuthorityFailure() {
  return cache && { ...cache, listings: cache.listings.filter(item =>
    !isLaunchedModelSymbol(item.config.symbol) || isAith(item.config.symbol)) };
}

export async function publishedListings(env: ListingsEnv, now = Date.now()): Promise<PublishedSnapshot | null> {
  if (cache && now - cache.at < envMs(env.LISTINGS_PUBLIC_CACHE_MS, PUBLISHED_CACHE_MS, 0)) return usablePublished(cache, now);
  const stub = listingsStub(env);
  if (!stub) return usablePublished(onAuthorityFailure(), now);
  if (!inFlight) {
    // Bound the whole authority read, including its response body. A stuck
    // request must release the single-flight slot for the next reader.
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => { controller.abort(); reject(new Error('listing authority timeout')); }, 4000);
    });
    const read = Promise.resolve().then(async () => {
      const response = await stub.fetch(new Request('https://listings.internal/published', { signal: controller.signal }));
      if (!response.ok) throw new Error(`store ${response.status}`);
      const body = await response.json() as PublishedSnapshot;
      // Validate before serving: a malformed row is dropped, never shown.
      const listings = body.listings.filter((item) => { try { parseListingConfig(item.config, item.id === 'eclv-7a4cc6fe' && item.version === 1); return true; } catch { return false; } });
      const archivedSymbols = Array.isArray(body.archivedSymbols)
        ? body.archivedSymbols.filter(symbol => typeof symbol === 'string' && /^[A-Z0-9]{2,10}$/.test(symbol)) : [];
      return { at: Date.now(), revision: String(body.revision), listings, ...(archivedSymbols.length ? { archivedSymbols } : {}) };
    });
    inFlight = Promise.race([read, deadline])
      .then(snapshot => { cache = snapshot; return snapshot; })
      .catch(onAuthorityFailure)
      .finally(() => { clearTimeout(timer); inFlight = null; });
  }
  return usablePublished(await inFlight, Date.now());
}

/** Test hook: forget the isolate cache. */
export function resetPublishedCache() { cache = null; inFlight = null; }
