interface ReferralField { referralCode?: string | null }
interface ReferralSession {
  owner: string;
  code?: string;
  validUntil: number;
  version: number;
  observed?: Promise<ReferralField>;
  read?: Promise<string>;
}

// The canonical code belongs to the signed-in account. Its display region is a
// separate preference and is read by the dialog each time it renders.
export function createProfileReferral(getOwner: () => string | null, now = Date.now) {
  let current: ReferralSession | undefined;
  const maxAge = 5 * 60_000;

  function session() {
    const owner = getOwner();
    if (current?.owner !== owner) current = owner ? { owner, validUntil: 0, version: 0 } : undefined;
    return current;
  }

  function observe<T extends ReferralField>(load: () => Promise<T>): Promise<T> {
    const state = session();
    if (!state) return load();
    const version = ++state.version;
    const pending = load().then(data => {
      if (state === session() && version === state.version && data.referralCode !== undefined) {
        state.code = data.referralCode || undefined;
        state.validUntil = now() + maxAge;
      }
      return data;
    });
    state.observed = pending;
    const done = () => { if (state.observed === pending) state.observed = undefined; };
    void pending.then(done, done);
    return pending;
  }

  function read(profile: () => Promise<ReferralField>, referral: () => Promise<ReferralField>): Promise<string> {
    const state = session();
    const requireOwner = () => {
      if (!state || session() !== state) throw new DOMException('Session changed', 'AbortError');
    };
    if (!state) return Promise.reject(new DOMException('Signed out', 'AbortError'));
    if (state.code && now() < state.validUntil) return Promise.resolve(state.code);
    if (state.read) return state.read;

    // Join the profile request already made by the terminal navigation. During
    // a rolling API update an older /me can omit the new optional field.
    const first = state.observed ?? profile();
    const pending = first.then(async data => {
      requireOwner();
      let source = first;
      while (state.observed && state.observed !== source) {
        source = state.observed;
        data = await source;
        requireOwner();
      }
      const code = state.code && now() < state.validUntil ? state.code : data.referralCode || (await referral()).referralCode;
      requireOwner();
      if (!code) throw new Error('Referral code unavailable');
      return code;
    });
    state.read = pending;
    const done = () => { if (state.read === pending) state.read = undefined; };
    void pending.then(done, done);
    return pending;
  }

  return { observe, read, clear: () => { current = undefined; } };
}
