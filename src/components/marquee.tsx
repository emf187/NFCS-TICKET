export function Marquee({
  text = "Art · Sound · Performance · Ten years · Inspiring through art",
}: {
  text?: string;
}) {
  const content = (
    <span className="flex shrink-0 items-center">
      {Array.from({ length: 4 }).map((_, index) => (
        <span key={index} className="flex shrink-0 items-center">
          <span className="whitespace-nowrap px-6 font-display text-[15px] uppercase tracking-[0.06em] text-bone">
            {text}
          </span>
          <span className="font-display text-sm text-ink/70" aria-hidden>
            X
          </span>
        </span>
      ))}
    </span>
  );

  return (
    <div className="relative overflow-hidden border-y border-white/10 bg-blood py-3.5">
      <div className="marquee-track">
        {content}
        <span aria-hidden>{content}</span>
      </div>
    </div>
  );
}
