import './listingQueue.css';
import { Link } from 'react-router-dom';
import { formatListingMoment } from '../../lib/testMarkets';
import { useEffect, useState } from 'react';
import { TrainingListingChart } from './TrainingListingChart';
import { adminListingsApi, type ListingQueueView } from './adminListingsApi';

const statusNames: Record<string, string> = { READY: 'Готов к тренировке', ACTIVE: 'Запущен' };
const reasons: Record<string, string> = {
  NEXT_NOT_READY: 'Тренировочный слот не готов',
  ACTIVATION_OFF: 'Автозапуск разрешён только в изолированной среде',
  ADMIN_PAUSE: 'Приостановлено администратором',
  RESCHEDULE_REQUIRED: 'Требуется согласовать новый календарь',
  INTERVAL_TOO_SHORT: 'Интервал меньше 480 часов',
  REVISION_CONFLICT: 'Очередь изменилась. Обновите данные',
  INVALID_FUTURE_SLOT: 'Можно менять только будущие слоты',
  PAIR_CONFLICT: 'Тикер уже занят',
  READINESS_CHANGED: 'Условия старта изменились',
  COMPLETE: 'Все тренировочные эпизоды запущены',
  QUEUE_STORE_UNAVAILABLE: 'Хранилище очереди недоступно',
};
const reasonText = (code: string) => reasons[code] ?? code;
const queueTime = (at: number) => formatListingMoment(at, 'ru-RU');

function Contents() {
  const [data, setData] = useState<ListingQueueView | null>(null),
    [preview, setPreview] = useState<ListingQueueView | null>(null);
  const [id, setId] = useState('LQ-01'),
    [time, setTime] = useState(''),
    [showChart, setShowChart] = useState(false);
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
    setPreview(null);
  }, [slot]);
  const at = Date.parse(time + 'Z');
  async function act(action: string) {
    if (!data || busy) return;
    const targeting = ['preview', 'suggest', 'reschedule'].includes(action);
    setBusy(true);
    setError('');
    try {
      const result = await adminListingsApi.queueAction({
        action,
        revision: data.revision,
        ...(targeting && { slot: id }),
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
  return (
    <div className="listing-queue-content">
      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={() => setReload((v) => v + 1)} disabled={busy}>
        Обновить очередь
      </button>
      {data && (
        <>
          <p>
            <strong>{data.slots.length} тренировочных слотов</strong> ·{' '}
            {data.enabled ? 'Автозапуск включён' : 'Автозапуск выключен'} ·{' '}
            {data.approved ? 'Календарь согласован' : 'Календарь не согласован'}
          </p>
          {next && (
            <p>
              Следующий запуск: {next.id} · {queueTime(next.at)}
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
          </div>
          <fieldset disabled={busy} className="listing-queue-controls">
            <legend>Управление слотом</legend>
            <label>
              Слот
              <select aria-label="Слот" value={id} onChange={(e) => setId(e.target.value)}>
                {data.slots.map((v) => (
                  <option key={v.id}>{v.id}</option>
                ))}
              </select>
            </label>
            <button type="button" onClick={() => setShowChart((v) => !v)}>
              {showChart ? 'Закрыть график' : 'Открыть график'}
            </button>
            <label>
              <span id="listing-queue-start-label">Плановый старт (UTC)</span>
              <input
                aria-labelledby="listing-queue-start-label"
                aria-describedby={Number.isFinite(at) ? 'listing-queue-start-time' : undefined}
                type="datetime-local"
                step="1"
                value={time}
                onChange={(e) => {
                  setTime(e.target.value);
                  setPreview(null);
                }}
              />
              {Number.isFinite(at) && <small id="listing-queue-start-time">{queueTime(at)}</small>}
            </label>
            <button
              disabled={!Number.isFinite(at) || !slot || slot.status === 'ACTIVE'}
              onClick={() => void act('preview')}
            >
              Предпросмотр переноса
            </button>
            {slot?.id === next?.id && data.reason === 'RESCHEDULE_REQUIRED' && (
              <button onClick={() => void act('suggest')}>Рассчитать календарь от фактического старта</button>
            )}
            {preview && <button onClick={() => void act('reschedule')}>Сохранить новый календарь</button>}
          </fieldset>
          {showChart && slot && <TrainingListingChart key={slot.id + ':' + slot.at} slot={slot} />}
          {preview && <p role="status">Предпросмотр. Изменённые даты показаны рядом с текущими.</p>}
          <ol className="listing-queue-list">
            {data.slots.map((v, i) => (
              <li key={v.id}>
                <div>
                  <img className="training-row-logo" src={v.training.logo} alt="" width="32" height="32" />
                  <strong>
                    <Link to={'/markets?listing=' + v.id}>{v.id} · {v.training.name}</Link>
                  </strong>{' '}
                  · {v.pair}
                  <small>
                    {statusNames[v.status] ?? v.status}
                    {v.reason ? ' · ' + reasonText(v.reason) : ''}
                  </small>
                </div>
                <div>
                  <time dateTime={new Date(v.at).toISOString()}>{queueTime(v.at)}</time>
                </div>
                <div>
                  <small>
                    {v.startedAt
                      ? 'Старт модели: ' + queueTime(v.startedAt)
                      : v.training.regime + ' · ' + v.training.title + ' · ' + v.training.hours + ' ч'}
                  </small>
                  {preview && preview.slots[i].at !== v.at && (
                    <strong>→ {queueTime(preview.slots[i].at)}</strong>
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
