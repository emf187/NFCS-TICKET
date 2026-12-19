import Image from "next/image";

const LOGO = {
  src: "/media/brand/nag-fupre-logo.png",
  width: 307,
  height: 300,
} as const;

const sizes = {
  md: {
    logo: "h-11 w-auto sm:h-[53px]",
    title: "text-[19px]",
    x: "text-[23px]",
    subline: "mt-1 text-[8px] tracking-[0.34em]",
    gap: "gap-[7px]",
  },
  sm: {
    logo: "h-10 w-auto",
    title: "text-[17px]",
    x: "text-[20px]",
    subline: "mt-1 text-[7px] tracking-[0.3em]",
    gap: "gap-[6px]",
  },
} as const;

/**
 * Organisation emblem (NAG FUPRE / NFCS Art Group) followed by the
 * ART FIESTA wordmark with the tenth-edition X set beside it in the
 * logo's own mint-to-orange gradient. Wrap in a Link/group for hover.
 */
export function BrandLockup({
  subline = "At Ten · Tenth edition",
  size = "md",
  priority = false,
}: {
  subline?: string;
  size?: keyof typeof sizes;
  priority?: boolean;
}) {
  const s = sizes[size];

  return (
    <>
      <Image
        src={LOGO.src}
        alt="NFCS Art Group"
        width={LOGO.width}
        height={LOGO.height}
        priority={priority}
        sizes="112px"
        className={`${s.logo} shrink-0 drop-shadow-[0_4px_14px_rgba(0,0,0,0.55)] transition-transform duration-500 ease-out group-hover:scale-[1.06]`}
      />
      <span className="flex flex-col leading-none">
        <span className={`flex items-baseline ${s.gap}`}>
          <span className={`font-display ${s.title} tracking-[0.015em] text-bone`}>
            ART FIESTA
          </span>
          <span aria-hidden className={`brand-x font-display ${s.x} leading-[0.8]`}>
            X
          </span>
        </span>
        <span className={`font-mono uppercase text-ash ${s.subline}`}>{subline}</span>
      </span>
    </>
  );
}
