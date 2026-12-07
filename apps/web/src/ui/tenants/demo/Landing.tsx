import BaseLanding from '../../base/Landing';

const SPICES = ['Cardamom', 'Cumin', 'Saffron', 'Turmeric', 'Chilli', 'Coriander', 'Clove', 'Fenugreek'];

/**
 * Spice Garden's own landing page: a warm spice strip on top of the standard landing sections.
 * (Public pages use only public data: the strip is content, nothing here calls a staff API.)
 */
export default function DemoLanding() {
  return (
    <>
      <div className="bg-brand text-brand-fg overflow-hidden" role="note" aria-label="Spice Garden">
        <div className="mx-auto max-w-280 px-5 py-2.5 flex items-center justify-between gap-6 text-[13px] font-semibold uppercase tracking-[.2em] whitespace-nowrap overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {SPICES.map((s, i) => <span key={s} className="flex items-center gap-6"><span>{s}</span>{i < SPICES.length - 1 && <span aria-hidden="true">✦</span>}</span>)}
        </div>
      </div>
      <div className="bg-card border-b border-line2 text-center px-5 py-6">
        <div className="font-brand font-bold text-[22px] text-accent">Grilled in the tandoor, finished at the table</div>
        <div className="text-muted mt-1">Four kitchen stations, one terrace, and a QR on every table. On FC Road since 2014.</div>
      </div>
      <BaseLanding />
    </>
  );
}
