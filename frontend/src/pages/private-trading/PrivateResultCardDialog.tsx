import { repeatsCardOpening, type CardOpeningGesture } from '../../lib/cardGesture';
import './privateResultCard.css';
import { useEffect, useRef, useState } from 'react';
import { Download, ExternalLink, X } from 'lucide-react';
import { getToken } from '../../lib/api';
import { privateTradingApi, privateErrorText, privateCardPnl } from '../../lib/privateTradingApi';
import { privateResultCardPng, privateResultCardDataUrl, privateResultCardPreviewUrl, type ResultCard } from '../../lib/privateResultCard';
import { useResultCardExtras } from '../../lib/useResultCardExtras';
import { useReferralRegion } from '../../lib/useReferralRegion';

interface Props {
  snapshot: ResultCard | null;
  opening?: CardOpeningGesture;
  pendingSymbol?: string;
  onClose: () => void;
  onError: (error: unknown) => void;
  loadSnapshot?: (id: string) => Promise<ResultCard>;
  openHref?: string;
}

export function PrivateResultCardDialog({ snapshot, onClose, onError, opening, pendingSymbol, loadSnapshot = privateTradingApi.getCard, openHref }: Props) {
  const [image, setImage] = useState<{snapshot:ResultCard;url:string} | null>(null);
  const url = image?.snapshot === snapshot ? image?.url : undefined;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const alive = useRef(true);
  const { owner, revoked, extras } = useResultCardExtras(snapshot?.symbol ?? pendingSymbol ?? '');
  const [region] = useReferralRegion();

  useEffect(() => {
    alive.current = true;
    const node = dialog.current;
    node?.showModal();
    return () => { alive.current = false; node?.close(); };
  }, []);

  useEffect(() => {
    if (!snapshot || revoked || !owner) { setImage(null); return; }
    try {
      const preview = privateResultCardPreviewUrl(snapshot, { ...extras, region, referralLoading: !extras });
      setImage({snapshot,url:preview.url});
      return preview.revoke;
    } catch (cause) {
      setImage(null);
      setError(privateErrorText(cause));
    }
  }, [snapshot, extras, region, revoked, owner]);

  async function exportCard() {
    if (!snapshot || busy || revoked || !extras || !owner || getToken() !== owner) return;
    setBusy(true);
    setError('');
    try {
      const authorized = await loadSnapshot(snapshot.id);
      if (authorized.id !== snapshot.id || getToken() !== owner) return;
      const blob = await privateResultCardPng(authorized, { ...extras, region });
      const pngUrl = await privateResultCardDataUrl(blob);
      if (!alive.current) return;
      // Authorization may expire mid-render. Recheck immediately before delivery.
      await loadSnapshot(snapshot.id);
      if (!alive.current || getToken() !== owner) return;
      const anchor = document.createElement('a');
      anchor.href = pngUrl;
      anchor.download = `VOLTEX-${authorized.symbol.replace(/[^A-Za-z0-9]/g,'')}-${authorized.mode==='HISTORICAL_REPLAY'?'historical':'pnl'}.png`;
      anchor.hidden = true;
      document.body.append(anchor);
      try { anchor.click(); } finally { anchor.remove(); }
    } catch (cause) {
      if (alive.current) { setError(privateErrorText(cause)); onError(cause); }
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  return <dialog ref={dialog} className="private-card-dialog" aria-label="Карточка результата VOLTEX" onCancel={onClose}
    onClick={event => {
      if (event.target !== event.currentTarget || repeatsCardOpening(opening,event)) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
    }}>
    <header><strong>Карточка результата</strong><button type="button" aria-label="Закрыть" onClick={event => { if (!repeatsCardOpening(opening,event)) onClose(); }}><X size={20}/></button></header>
    {revoked || !owner ? <p role="alert">Сессия завершена</p> : !snapshot ? <p role="status">Подготовка карточки…</p> : <>
      {url ? <img src={url} alt={`${snapshot.symbol} · P&L ${(snapshot.mode === 'ACCOUNT_POSITION' ? snapshot.pnl : privateCardPnl(snapshot)) ?? '—'} USDT`}/>
        : <p role="status">Подготовка карточки…</p>}
      {error && <p role="alert">{error}</p>}
      <footer>
        <a href={openHref ?? (snapshot.mode === 'ACCOUNT_POSITION' ? url ?? undefined : `/futures?card=${encodeURIComponent(snapshot.id)}`)} target="_blank" rel="noopener noreferrer"><ExternalLink size={16}/>Открыть</a>
        <button type="button" className="primary" onClick={() => void exportCard()} disabled={!url || !extras || busy}><Download size={16}/>Сохранить PNG</button>
      </footer>
    </>}
  </dialog>;
}
