import { useMemo, useState } from 'react';
import { useEffect, useRef } from 'react';
import { Toaster } from 'sonner';
import { Nav } from '../components/Nav';
import { Footer } from '../components/Footer';
import './copy-trading-bolt/CopyTradingBolt.css';
import './copy-trading-bolt/CopyTradingRefinement.css';
import './copy-trading-bolt/KseniaReview.css';
import { type Trader, allTraders, nazarTrader } from './copy-trading-bolt/traders';
import { Marketplace, Profile } from './copy-trading-bolt/components';
import { FeaturedAvatarProvider } from './copy-trading-bolt/FeaturedAvatarContext';
import { syntheticNazaraTrader } from '../lib/syntheticCopyTrading';
import { kseniaTrader, KSENIA_TRADER_ID, withStrategyIdentityVerification } from '../lib/kseniaCopyTrading';
import { projectNataModelRoi } from '../lib/nataModelRoi';
import { useCopyMarketplace } from '../lib/useCopyMarketplace';
import { DemoRoiProvider } from './copy-trading-bolt/DemoRoiContext';
import { StrategySocialProvider } from './copy-trading-bolt/StrategySocials';
import { currentView, pushView } from '../lib/viewHistory';

// Integration of the approved Bolt.new Copy Trading / Marketplace archive
// (see copy-trading-bolt/) — same Marketplace/Profile views, same trader
// roster and math, same CSS, ported as closely as the stack difference
// (Next.js -> this Vite/react-router app) allows. Real site chrome (Nav,
// with the site's own unchanged VOLTEX logo, and Footer) wraps it instead
// of the archive's own placeholder topbar/footer; view/selectedTrader/tick
// state is the same machine the archive's own App() component ran. The
// archive also drifted every ROI upward on a 30s timer; that is gone,
// because the drifted figures disagreed with the chart and the earnings
// panel within minutes. Figures still move — once a UTC day, seeded, from
// one place (see traders.ts) so every surface moves together.
export function CopyTradingPage() {
  const [view, setView] = useState<'marketplace' | 'profile'>('marketplace');
  const [selectedTrader, setSelectedTrader] = useState<Trader>(nazarTrader);
  const marketplace = useCopyMarketplace();
  const { nazar: synthetic, ksenia: rawKsenia, identities } = marketplace;
  const ksenia = useMemo(() => projectNataModelRoi(rawKsenia), [rawKsenia]);

  const liveNazara = useMemo(() => withStrategyIdentityVerification(
    syntheticNazaraTrader(synthetic), identities.find(i => i.traderId === nazarTrader.id),
  ), [synthetic, identities]);
  const liveKsenia = useMemo(() => kseniaTrader(ksenia, identities.find(i => i.traderId === KSENIA_TRADER_ID)), [ksenia, identities]);

  const visibleTrader = selectedTrader.id === nazarTrader.id ? liveNazara : selectedTrader.id === KSENIA_TRADER_ID ? liveKsenia : selectedTrader;

  // A profile is one step in the browser's history: Back returns to the trader list instead of leaving
  // Copy Trading, Forward opens the profile again, and «Назад к копитрейдингу» is that same step back.
  // The same holds after a reload or a return from another page: the entry still names its trader.
  const opened = useRef(new Map<string, Trader>());
  const kseniaNow = useRef(liveKsenia);
  kseniaNow.current = liveKsenia;
  useEffect(() => {
    const sync = () => {
      const id = currentView()?.replace(/^copy-profile:/, '');
      const trader = id ? opened.current.get(id) ?? allTraders.find(t => t.id === id) ?? (id === KSENIA_TRADER_ID ? kseniaNow.current : undefined) : undefined;
      if (trader) { setSelectedTrader(trader); setView('profile'); } else setView('marketplace');
    };
    sync();
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  function openProfile(trader: Trader) {
    opened.current.set(trader.id, trader);
    pushView('copy-profile:' + trader.id);
    setSelectedTrader(trader);
    setView('profile');
    window.scrollTo(0, 0);
  }

  function backToMarketplace() {
    if (currentView()?.startsWith('copy-profile:')) { window.history.back(); return; }
    setView('marketplace');
    window.scrollTo(0, 0);
  }

  // The profile itself renders its identity/header immediately and defers
  // the heavier charts/tables until after the first browser paint.
  return (
    <div className={`copytrading-bolt-root ${view === 'profile' ? 'profile-view' : ''}`}>
      <Nav active="/copy-trading" />
      <div className="app">
        <div className="content-wrap">
            <DemoRoiProvider nazar={synthetic} ksenia={ksenia}>
            <StrategySocialProvider identities={identities}>
            <FeaturedAvatarProvider ownerAvatar={identities.find(i => i.traderId === nazarTrader.id)?.avatarUrl ?? null}>
              {view === 'marketplace'
                ? <Marketplace onOpen={openProfile} nazara={liveNazara} synthetic={synthetic} ksenia={liveKsenia} kseniaSynthetic={ksenia} availability={marketplace} />
                : <Profile trader={visibleTrader} onBack={backToMarketplace} synthetic={visibleTrader.id === KSENIA_TRADER_ID ? ksenia : synthetic} />}
            </FeaturedAvatarProvider>
            </StrategySocialProvider>
            </DemoRoiProvider>
        </div>
      </div>
      <Footer />
      {/* Copying a trader confirms with a toast, so this page needs its own
          Toaster — sonner only renders toasts where one is mounted, and the
          app mounts it per page rather than globally. Without it the Copy
          button would act with no feedback at all. */}
      <Toaster position="top-right" richColors />
    </div>
  );
}
