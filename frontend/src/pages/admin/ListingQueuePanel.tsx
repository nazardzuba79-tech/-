import './listingQueue.css';
import { useEffect, useState } from 'react';
import { adminListingsApi, type ListingQueueView } from './adminListingsApi';

const statusNames: Record<string, string> = {
  UNASSIGNED: 'Не назначен',
  REVIEW_REQUIRED: 'Нужна проверка',
  READY: 'Проверен',
  STARTING: 'Запуск подтверждается',
  UNCERTAIN: 'Нужна сверка',
  ACTIVE: 'Открыт',
};
const reasons: Record<string, string> = {
  AUTHORITY_UNAVAILABLE: 'Нет связи с источником проверки рынков',
  AUTHORITY_REFUSED: 'Источник отклонил запрос',
  ASSET_REVIEW_REQUIRED: 'Требуется подтверждённая карточка актива',
  READINESS_EXPIRED: 'Данные проверки устарели',
  NEXT_NOT_READY: 'Следующий слот не готов',
  ACTIVATION_OFF: 'Активация выключена',
  ADMIN_PAUSE: 'Приостановлено администратором',
  RESCHEDULE_REQUIRED: 'Требуется согласовать новый календарь',
  INTERVAL_TOO_SHORT: 'Интервал меньше 480 часов',
  RECEIPT_UNVERIFIED: 'Фактический старт не подтверждён',
  REVIEW_CHANGED: 'Карточка актива изменилась',
  REVISION_CONFLICT: 'Очередь изменилась. Обновите данные',
  INVALID_FUTURE_SLOT: 'Можно менять только будущие слоты',
  PAIR_CONFLICT: 'Актив или пара уже заняты',
  RECONCILIATION_REQUIRED: 'Требуется сверка с рынком',
  COMPLETE: 'Все слоты запущены',
  QUEUE_STORE_UNAVAILABLE: 'Хранилище очереди недоступно',
};
const reasonText = (code: string) => reasons[code] ?? code;
const dateFormat = (zone: string) =>
  new Intl.DateTimeFormat('ru-RU', {
    timeZone: zone,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
const utc = dateFormat('UTC'),
  kyiv = dateFormat('Europe/Kyiv');
function Contents() {
  const [data, setData] = useState<ListingQueueView | null>(null),
    [preview, setPreview] = useState<ListingQueueView | null>(null);
  const [id, setId] = useState('LQ-01'),
    [time, setTime] = useState(''),
    [market, setMarket] = useState('');
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [reload, setReload] = useState(0);
  const slot = data?.slots.find((v) => v.id === id),
    next = data?.slots.find((v) => v.status !== 'ACTIVE');
  useEffect(() => {
    const ctrl = new AbortController();
    setBusy(true);
    adminListingsApi
      .queue(ctrl.signal)
      .then((v) => {
        if (!ctrl.signal.aborted) {
          setData(v);
          setError('');
          setPreview(null);
        }
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setBusy(false);
      });
    return () => ctrl.abort();
  }, [reload]);
  useEffect(() => {
    setTime(slot ? new Date(slot.at).toISOString().slice(0, 19) : '');
    setMarket(slot?.market ?? slot?.candidate ?? '');
    setPreview(null);
  }, [slot]);
  const at = Date.parse(time + 'Z');
  async function act(action: string) {
    if (!data || busy) return;
    const targeting = ['preview', 'suggest', 'reschedule', 'assign', 'clear'].includes(action);
    setBusy(true);
    setError('');
    try {
      const result = await adminListingsApi.queueAction({
        action,
        revision: data.revision,
        ...(targeting && { slot: id }),
        ...(action === 'assign' && { market: market.trim() }),
        ...(action === 'preview' && { at }),
        ...(action === 'reschedule' && { at: preview?.slots.find((v) => v.id === id)?.at }),
      });
      if (action === 'preview' || action === 'suggest') setPreview(result);
      else {
        setData(result);
        setPreview(null);
      }
    } catch (e) {
      setError(reasonText(e instanceof Error ? e.message : String(e)));
      setPreview(null);
    } finally {
      setBusy(false);
    }
  }
  const editable =
    !!slot && !['ACTIVE', 'STARTING', 'UNCERTAIN'].includes(slot.status) && slot.at > Date.now();
  return (
    <div className="listing-queue-content">
      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={() => setReload((v) => v + 1)} disabled={busy}>
        Обновить очередь
      </button>
      {data && (
        <>
          <p>
            <strong>{data.slots.length} слотов</strong> ·{' '}
            {data.enabled ? 'Автозапуск включён' : 'Автозапуск выключен'} ·{' '}
            {data.approved ? 'Календарь согласован' : 'Календарь не согласован'}
          </p>
          {next && (
            <p>
              Следующий запуск: {next.id} · {utc.format(next.at)} UTC
            </p>
          )}
          {data.reason && <p role="status">{reasonText(data.reason)}</p>}
          <div className="listing-queue-actions">
            <button disabled={busy || data.approved} onClick={() => void act('approve')}>
              Согласовать очередь
            </button>
            <button disabled={busy || !data.approved || data.enabled} onClick={() => void act('enable')}>
              Включить автозапуск
            </button>
            <button disabled={busy || !data.enabled} onClick={() => void act('pause')}>
              Приостановить
            </button>
            {next?.status === 'UNCERTAIN' && (
              <button disabled={busy} onClick={() => void act('reconcile')}>
                Сверить фактический старт
              </button>
            )}
          </div>
          <fieldset disabled={busy} className="listing-queue-controls">
            <legend>Управление слотом</legend>
            <label>
              Слот
              <select value={id} onChange={(e) => setId(e.target.value)}>
                {data.slots.map((v) => (
                  <option key={v.id}>{v.id}</option>
                ))}
              </select>
            </label>
            <label>
              ID актива в реестре
              <input
                value={market}
                maxLength={80}
                disabled={!editable}
                onChange={(e) => setMarket(e.target.value)}
              />
            </label>
            <button disabled={!editable || !market.trim()} onClick={() => void act('assign')}>
              Проверить и назначить
            </button>
            <button
              disabled={!editable || !(slot?.market || slot?.candidate)}
              onClick={() => void act('clear')}
            >
              Снять назначение
            </button>
            <label>
              Плановый старт (UTC)
              <input
                type="datetime-local"
                step="1"
                value={time}
                onChange={(e) => {
                  setTime(e.target.value);
                  setPreview(null);
                }}
              />
            </label>
            <button
              disabled={
                !Number.isFinite(at) || !slot || ['STARTING', 'UNCERTAIN', 'ACTIVE'].includes(slot.status)
              }
              onClick={() => void act('preview')}
            >
              Предпросмотр переноса
            </button>
            {slot?.id === next?.id && data.reason === 'RESCHEDULE_REQUIRED' && (
              <button onClick={() => void act('suggest')}>Рассчитать календарь от фактического старта</button>
            )}
            {preview && <button onClick={() => void act('reschedule')}>Сохранить новый календарь</button>}
          </fieldset>
          {preview && <p role="status">Предпросмотр. Изменённые даты показаны рядом с текущими.</p>}
          <ol className="listing-queue-list">
            {data.slots.map((v, i) => (
              <li key={v.id}>
                <div>
                  <strong>{v.id}</strong> · {v.pair ?? v.market ?? 'Актив не назначен'}
                  <small>
                    {v.status === 'READY' && v.validUntil && v.validUntil <= Date.now()
                      ? 'Проверка истекла'
                      : (statusNames[v.status] ?? v.status)}
                    {v.reason ? ' · ' + reasonText(v.reason) : ''}
                  </small>
                </div>
                <div>
                  <time dateTime={new Date(v.at).toISOString()}>{utc.format(v.at)} UTC</time>
                  <small>{kyiv.format(v.at)} · Киев</small>
                </div>
                <div>
                  <small>
                    {v.startedAt
                      ? 'Фактический старт: ' + utc.format(v.startedAt) + ' UTC'
                      : v.validUntil
                        ? 'Проверка до ' + utc.format(v.validUntil) + ' UTC'
                        : 'Готовность не подтверждена'}
                  </small>
                  {preview && preview.slots[i].at !== v.at && (
                    <strong>→ {utc.format(preview.slots[i].at)} UTC</strong>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
export function ListingQueuePanel() {
  const [open, setOpen] = useState(false);
  return (
    <details className="listing-queue" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Очередь листингов</summary>
      {open && <Contents />}
    </details>
  );
}
