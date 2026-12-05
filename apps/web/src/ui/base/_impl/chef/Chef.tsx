import { chefAvgCookMinutes, chefBatches, chefCookMinutes, timeAgo, useChef, useClaimItems, useDoneToday, useMarkReady, useMenu, useStockToggle, useTick } from '@dineos/core';
import { Loading, Sec, Title, useIsMobile, useMe, useToast } from '../../../../ui';
import { ChefDoneM, ChefHomeM, ChefStockM } from './mobile';
import { QRow } from '../manager/Service';

/** Station queue: Waiting → Cooking → At the pass. Start takes a dish; nobody else can take it. Phones get the app's chef home. */
export function StationQueue() { return useIsMobile() ? <ChefHomeM /> : <StationQueueDesktop />; }

function StationQueueDesktop() {
  useTick(10000);
  const me = useMe();
  const toast = useToast();
  const c = useChef();
  const { data, error } = c.queue;
  const claimM = useClaimItems(); const readyM = useMarkReady();
  const onErr = { onError: (e: Error) => toast(e.message) };
  if (error) return <div className="text-red text-[13.5px]">{(error as Error).message}</div>;
  if (!data) return <Loading />;
  const { mine, limit, onBreak, full } = c;
  // Cook together: same dish waiting for 2+ tables
  const batches = chefBatches(data.waiting);
  const claim = (ids: number[]) => claimM.mutate(ids, onErr);
  return (
    <>
      <Title title={`${data.station.name} station`} sub={`Shared queue for ${data.chefs.length} chefs · tap Start to take a dish · urgent and oldest first`}
        right={<button className="font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap [transition:transform_var(--t-fast)_var(--ease),_background-color_var(--t-base)_var(--ease),_color_var(--t-base)_var(--ease),_border-color_var(--t-base)_var(--ease),_box-shadow_var(--t-base)_var(--ease)] h-9 py-0 px-3.5 rounded-[18px] text-[13.5px] bg-transparent border border-edge text-fg active:enabled:[transform:scale(.98)] in-[.m-app]:min-h-11" style={{ color: onBreak ? 'var(--color-amber)' : 'var(--color-green)' }} onClick={c.toggleBreak}><span className="w-2 h-2 rounded-[4px] inline-block flex-none [transition:background-color_var(--t-base)_var(--ease)]" style={{ background: onBreak ? 'var(--color-amber)' : 'var(--color-green)' }} />{onBreak ? 'On break · tap to resume' : 'On duty'}</button>} />
      <div className="flex items-center gap-2.5 flex-wrap gap-y-4 gap-x-0">
        {data.chefs.map((c: any, i: number) => (
          <div key={c.id} className="min-w-50 pr-7" style={{ paddingLeft: i ? 28 : 0, borderLeft: i ? '1px solid var(--color-line2)' : 0 }}>
            <div className="flex items-center gap-2"><span className="font-semibold">{c.name}</span>{c.id === me.id && <span className="text-[12.5px] text-accent font-bold">You</span>}</div>
            <div className="flex items-center gap-2.5 mt-1.5">
              <span className="flex items-center gap-1">{Array.from({ length: c.maxParallel }, (_, k) => <span key={k} className="w-4.5 h-1.25 rounded-[3px]" style={{ background: k < c.cooking ? 'var(--color-amber)' : 'var(--color-edge)' }} />)}</span>
              <span className={(c.onBreak) ? "text-[12.5px] text-amber" : "text-muted text-[12.5px]"}>{c.onBreak ? 'On break' : `${c.cooking} of ${c.maxParallel} cooking`}</span>
            </div>
          </div>
        ))}
      </div>
      {full && <div className="text-amber">You are cooking {limit} dishes. Finish one to take the next.</div>}
      {onBreak && <div className="text-amber">You are on break. Resume duty to take dishes.</div>}
      <div className="grid gap-y-8 gap-x-0 [&>*]:py-0 [&>*]:px-7 [&>*:first-child]:pl-0 [&>*:last-child]:pr-0 [&>*+*]:border-l [&>*+*]:border-l-line2 phone:[&>*]:p-0! phone:[&>*]:border-l-0! grid-cols-[minmax(0,_1.25fr)_minmax(0,_1fr)_minmax(0,_.85fr)]">
        <Sec title="Waiting" n={data.waiting.length}>
          {batches.map(([name, l]) => (
            <div key={name} className="flex items-center gap-3.5 py-3.5 px-0 border-b border-b-line stagger last:border-b-0 py-3! px-0!">
              <div className="flex-1 min-w-0"><div className="text-[12.5px] text-accent font-bold">Cook together</div><div className="font-semibold">{l.reduce((a, i) => a + i.qty, 0)} × {name} <span className="text-dim font-medium">· {l.map((i) => i.table).join(', ')}</span></div></div>
              <button className="font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap [transition:transform_var(--t-fast)_var(--ease),_background-color_var(--t-base)_var(--ease),_color_var(--t-base)_var(--ease),_border-color_var(--t-base)_var(--ease),_box-shadow_var(--t-base)_var(--ease)] h-9 py-0 px-3.5 rounded-[18px] text-[13.5px] bg-transparent border border-edge text-fg active:enabled:[transform:scale(.98)] in-[.m-app]:min-h-11" disabled={onBreak || mine + l.length > limit} onClick={() => claim(l.map((i) => i.id))}>Start all {l.length}</button>
            </div>
          ))}
          {data.waiting.length === 0 && <div className="border border-dashed border-edge rounded-brand-16 p-5.5 text-dim text-center">Queue is clear</div>}
          {data.waiting.map((i: any) => <QRow key={i.id} i={i} right={full || onBreak ? <span className="text-dim text-[12.5px]">{onBreak ? 'On break' : 'At limit'}</span> : <button className="border-0 font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap [transition:transform_var(--t-fast)_var(--ease),_background-color_var(--t-base)_var(--ease),_color_var(--t-base)_var(--ease),_border-color_var(--t-base)_var(--ease),_box-shadow_var(--t-base)_var(--ease)] h-9 py-0 px-3.5 rounded-[18px] text-[13.5px] bg-fg text-bg active:enabled:[transform:scale(.98)] in-[.m-app]:min-h-11" onClick={() => claim([i.id])}>Start</button>} />)}
        </Sec>
        <Sec title="Cooking" n={data.cooking.length}>
          {data.cooking.map((i: any) => <QRow key={i.id} i={{ ...i, chef: i.claimedBy === me.id ? 'You' : i.chef }} right={i.claimedBy === me.id ? <button className="border-0 bg-brand text-brand-fg font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap [transition:transform_var(--t-fast)_var(--ease),_background-color_var(--t-base)_var(--ease),_color_var(--t-base)_var(--ease),_border-color_var(--t-base)_var(--ease),_box-shadow_var(--t-base)_var(--ease)] h-9 py-0 px-3.5 rounded-[18px] text-[13.5px] active:enabled:[transform:scale(.98)] in-[.m-app]:min-h-11" onClick={() => readyM.mutate(i.id, onErr)}>Ready</button> : undefined} />)}
        </Sec>
        <Sec title="At the pass" n={data.ready.length}>
          {data.ready.map((i: any) => <QRow key={i.id} i={i} />)}
        </Sec>
      </div>
    </>
  );
}

export function ChefDone() { return useIsMobile() ? <ChefDoneM /> : <ChefDoneDesktop />; }

function ChefDoneDesktop() {
  const { data } = useDoneToday();
  if (!data) return <Loading />;
  const avg = chefAvgCookMinutes(data);
  return (
    <>
      <Title title="Done today" sub={`${data.length} dishes · ${avg} min average cook time`} />
      <div>{data.map((d: any) => <div key={d.id} className="flex items-center gap-3.5 py-3.5 px-0 border-b border-b-line stagger last:border-b-0"><span className="font-bold w-12">{d.table}</span><span className="font-semibold flex-1 min-w-0">{d.qty} × {d.name}</span><span className="text-muted text-[12.5px]">{chefCookMinutes(d)} min</span><span className="text-dim text-[12.5px] w-22.5 text-right">{timeAgo(d.readyAt)} ago</span></div>)}</div>
      {data.length === 0 && <div className="border border-dashed border-edge rounded-brand-16 p-5.5 text-dim text-center">Nothing finished yet</div>}
    </>
  );
}

export function ChefStock() { return useIsMobile() ? <ChefStockM /> : <ChefStockDesktop />; }

function ChefStockDesktop() {
  const me = useMe();
  const { data } = useMenu();
  const m = useStockToggle();
  if (!data) return <Loading />;
  const dishes = data.flatMap((c: any) => c.dishes).filter((d: any) => d.stationId === me.stationId);
  return (
    <>
      <Title title="Stock" sub="Out-of-stock dishes disappear from the guest menu and the waiter's order screen" />
      <div>{dishes.map((d: any) => <div key={d.id} className="flex items-center gap-3.5 py-3.5 px-0 border-b border-b-line stagger last:border-b-0"><span className={(d.veg) ? "w-3 h-3 border-[1.5px] border-green rounded-[2px] inline-flex items-center justify-center flex-none after:content-[''] after:w-1.25 after:h-1.25 after:rounded-[3px] after:bg-green" : "w-3 h-3 border-[1.5px] rounded-[2px] inline-flex items-center justify-center flex-none after:content-[''] after:w-1.25 after:h-1.25 after:rounded-[3px] border-red after:bg-red"} /><span className="font-semibold flex-1 min-w-0">{d.name}</span><button className={(d.available) ? "font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap [transition:transform_var(--t-fast)_var(--ease),_background-color_var(--t-base)_var(--ease),_color_var(--t-base)_var(--ease),_border-color_var(--t-base)_var(--ease),_box-shadow_var(--t-base)_var(--ease)] h-9 py-0 px-3.5 rounded-[18px] text-[13.5px] bg-transparent border border-edge text-fg active:enabled:[transform:scale(.98)] in-[.m-app]:min-h-11" : "font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap [transition:transform_var(--t-fast)_var(--ease),_background-color_var(--t-base)_var(--ease),_color_var(--t-base)_var(--ease),_border-color_var(--t-base)_var(--ease),_box-shadow_var(--t-base)_var(--ease)] h-9 py-0 px-3.5 rounded-[18px] text-[13.5px] bg-transparent border border-edge text-red active:enabled:[transform:scale(.98)] in-[.m-app]:min-h-11"} onClick={() => m.mutate({ id: d.id, available: !d.available })}>{d.available ? 'In stock' : 'Out of stock'}</button></div>)}</div>
    </>
  );
}
