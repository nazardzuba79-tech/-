import { api, getToken, onSessionChange } from './api';
import { createProfileReferral } from './profileReferral';

type SignedProfile = Awaited<ReturnType<typeof api.getMe>> & { referralCode?: string | null };

const referral = createProfileReferral(getToken);
onSessionChange(referral.clear);

// The Futures navigation and its result dialog share this existing /me read.
export function loadFuturesProfile() {
  return referral.observe((): Promise<SignedProfile> => api.getMe());
}

export function getCardReferralCode() {
  return referral.read(loadFuturesProfile, () => referral.observe(api.getReferralMe));
}
