import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useLang } from '../i18n/index.jsx';
import Shell from '../components/Shell.jsx';
import Status from '../components/Status.jsx';
import Button from '../components/Button.jsx';
import RoomHeading from '../components/RoomHeading.jsx';
import SuggestionList from '../components/SuggestionList.jsx';
import ErrorView from './ErrorView.jsx';
import StartedView, { savedTimer } from './StartedView.jsx';
import GoToView from './GoToView.jsx';
import { useRoom } from './useRoom.js';
import Icon from '../components/Icon.jsx';

const POLL_MS = 800;
const REFRESH_MS = 20_000;

// Which of the agreed screens applies to this room right now.
export function screenFor(v) {
  if (!v.building.open) return 'closed';
  if (v.lecture.current) return 'lectureNow';
  if (v.lecture.soon) return 'lectureSoon';
  if (v.ac.state === 'on') return 'acOn';
  return v.suggestions.length ? 'emptySuggest' : 'emptyAlone';
}

export default function RoomPage() {
  const { roomId } = useParams();
  const { t, fmt } = useLang();
  const { status, data, error, reload } = useRoom(roomId);
  const [phase, setPhase] = useState('view'); // view | starting | started | joined | failed | goto
  const [selected, setSelected] = useState(null);
  const [actionError, setActionError] = useState(null);
  const pollRef = useRef(null);

  useEffect(() => () => clearTimeout(pollRef.current), []);
  // Other phones can change this room (shared server): refresh it quietly while the student is looking.
  useEffect(() => {
    if (phase !== 'view') return undefined;
    const id = setInterval(() => reload(true), REFRESH_MS);
    return () => clearInterval(id);
  }, [phase, reload]);
  // A student who already set a timer here (and reloaded, or scanned again) goes straight back to it.
  useEffect(() => {
    if (phase !== 'view' || !data) return;
    if (data.ac.state === 'on' && savedTimer(roomId)) setPhase('joined');
    else if (data.ac.state !== 'on' && savedTimer(roomId)) localStorage.removeItem(`hawak.timer.${roomId}`);
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // Keep the student's pick when the page refreshes, if that room is still suggested.
    setSelected((cur) => (data?.suggestions.some((x) => x.id === cur) ? cur : data?.suggestions[0]?.id ?? null));
  }, [data]);

  const footer = (
    <Link to={`/r/${roomId}/report`} className="link">{t('actions.report')}</Link>
  );

  async function turnOn() {
    setActionError(null);
    setPhase('starting');
    try {
      const { command } = await api.turnOn(roomId);
      const poll = async () => {
        try {
          const { command: c } = await api.getCommand(command.id);
          if (c.status === 'pending') pollRef.current = setTimeout(poll, POLL_MS);
          else if (c.status === 'confirmed') {
            await reload();
            setPhase('started');
          } else setPhase('failed');
        } catch {
          setPhase('failed');
        }
      };
      pollRef.current = setTimeout(poll, POLL_MS);
    } catch (e) {
      setActionError(e);
      setPhase('view');
    }
  }

  function goTo() {
    api.logRedirect(roomId, selected).catch(() => {});
    setPhase('goto');
  }

  if (status === 'loading' && !data) {
    return <Shell><div className="skeleton" aria-busy="true" aria-label="…" /></Shell>;
  }
  if (status === 'error') {
    return <Shell><ErrorView error={error} onRetry={reload} /></Shell>;
  }

  const v = data;
  const target = v.suggestions.find((s) => s.id === selected);

  if (phase === 'starting') {
    return (
      <Shell>
        <div className="center" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          <h1 className="center-title">{t('starting.title')}</h1>
          <p className="muted">{t('starting.hint')}</p>
        </div>
      </Shell>
    );
  }
  if (phase === 'failed') {
    return (
      <Shell footer={footer}>
        <RoomHeading room={v.room} />
        <Status tone="error" title={t('failed.title')} detail={t('failed.hint')} live />
        <div className="actions">
          <Button onClick={turnOn}>{t('actions.retry')}</Button>
          <Button variant="secondary" onClick={() => setPhase('view')}>{t('actions.back')}</Button>
        </div>
      </Shell>
    );
  }
  if (phase === 'started') return <Shell footer={footer}><StartedView key="started" view={v} onTurnOnAgain={turnOn} /></Shell>;
  if (phase === 'joined') return <Shell footer={footer}><StartedView key="joined" view={v} joined onTurnOnAgain={turnOn} /></Shell>;
  if (phase === 'goto' && target) {
    return <Shell><GoToView target={target} onBack={() => setPhase('view')} /></Shell>;
  }

  const screen = screenFor(v);
  const next = v.lecture.next;
  const cooledOnly = v.suggestions.every((s) => s.kind === 'cooled');
  const wing = v.control === 'wing';
  // In a wing building one unit cools the whole wing, so turning on a room turns on all of it.
  const wingNote = wing && v.ac.state === 'off'
    ? <p className="note-under wing-note"><Icon name="info" size={16} />{t('wing.turnOnNote', { n: v.unit.rooms, w: v.room.wing })}</p>
    : null;

  const banner = {
    closed: <Status tone="closed" title={t('status.closed')} detail={t('status.closedHours', { open: fmt.time(v.building.hours.open), close: fmt.time(v.building.hours.close) })} />,
    lectureNow: <Status tone="lecture" title={t('status.lectureNow', { time: fmt.time(v.lecture.current?.end || '00:00') })} />,
    lectureSoon: next && (
      <Status
        tone="lecture"
        title={t('status.lectureSoon', { time: fmt.time(next.start) })}
        detail={v.ac.state === 'on' ? t('status.precoolOn', { mins: next.minutesUntil }) : t('status.precool', { mins: next.minutesUntil, time: fmt.time(v.lecture.precoolAt) })}
      />
    ),
    acOn: <Status tone="on" title={t('status.on')} detail={[t('status.onCount', { n: v.occupancy.estimated, cap: v.room.capacity }), v.occupancy.scans > 0 ? t('status.byScan', { n: v.occupancy.scans }) : null, wing && v.ac.source === 'wing' && v.unit.reason ? t(`wing.cooledBy.${v.unit.reason.kind}`, { code: v.unit.reason.code }) : null].filter(Boolean).join(' · ')} />,
    emptySuggest: <Status tone="off" title={t('status.off')} detail={t('status.offEmpty')} />,
    emptyAlone: <Status tone="off" title={t('status.off')} detail={t('status.offNoSuggestions')} />,
  }[screen];

  const showList = ['lectureNow', 'lectureSoon', 'emptySuggest'].includes(screen) && v.suggestions.length > 0;

  return (
    <Shell footer={screen === 'closed' ? null : footer}>
      <RoomHeading room={v.room} />
      {banner}
      {actionError && (
        <Status tone="error" title={actionError.code === 'lecture_in_progress' ? t('errors.lectureInProgress') : t('errors.generic')} live />
      )}

      {showList && (
        <SuggestionList
          items={v.suggestions}
          value={selected}
          onChange={setSelected}
          title={cooledOnly ? t('suggest.titleCooled') : t('suggest.titleAny')}
          hint={cooledOnly ? t(wing ? 'suggest.hintWing' : 'suggest.hintCooled') : null}
        />
      )}

      <div className="actions">
        {showList && target && (
          <Button iconEnd="forward" onClick={goTo}>{t('actions.goTo', { code: target.code })}</Button>
        )}
        {screen === 'emptySuggest' && v.canTurnOn && (
          <Button variant="secondary" icon="power" onClick={turnOn}>{t(wing ? 'wing.turnOnMine' : 'actions.turnOnMine')}</Button>
        )}
        {screen === 'emptyAlone' && v.canTurnOn && (
          <Button icon="power" onClick={turnOn}>{t(wing ? 'wing.turnOn' : 'actions.turnOn')}</Button>
        )}
        {['emptySuggest', 'emptyAlone'].includes(screen) && v.canTurnOn && wingNote}
        {screen === 'acOn' && v.canJoin && (
          <>
            <Button variant="secondary" icon="timer" onClick={() => setPhase('joined')}>{t('actions.join')}</Button>
            <p className="note-under">{t('actions.joinNote')}</p>
          </>
        )}
        {screen === 'lectureSoon' && v.canTurnOn && (
          <>
            <Button variant={showList ? 'secondary' : 'primary'} icon="power" onClick={turnOn}>{t('actions.turnOnNow')}</Button>
            <p className="note-under">{t('actions.turnOnNowNote', { time: fmt.time(next.start) })}</p>
          </>
        )}
      </div>
    </Shell>
  );
}
