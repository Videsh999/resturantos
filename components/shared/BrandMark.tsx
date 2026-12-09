import Image from "next/image";

type BrandMarkProps = {
  subtitle?: string;
  size?: "sm" | "md";
  className?: string;
  /** Force the brand tagline under the wordmark (ignored when `subtitle` is set). */
  showTagline?: boolean;
};

const SIZE = {
  sm: {
    mark: 28,
    frame: "h-7 w-7 rounded-md",
    word: "text-[12px] tracking-[0.16em]",
    gap: "gap-2",
  },
  md: {
    mark: 36,
    frame: "h-9 w-9 rounded-lg",
    word: "text-[13px] tracking-[0.18em]",
    gap: "gap-2.5",
  },
} as const;

const TAGLINE = "Dine · Discover · Enjoy";

export default function BrandMark({
  subtitle,
  size = "md",
  className = "",
  showTagline = false,
}: BrandMarkProps) {
  const s = SIZE[size];
  const secondary = subtitle ?? (showTagline ? TAGLINE : null);
  const isTagline = !subtitle && Boolean(secondary);

  return (
    <span className={`flex items-center ${s.gap} ${className}`}>
      <span
        className={`relative shrink-0 overflow-hidden bg-[#F9F6F0] ring-1 ring-[#E8E0D6] ${s.frame}`}
      >
        <Image
          src="/brand/counter-mark.webp"
          alt=""
          width={s.mark}
          height={s.mark}
          className="h-full w-full object-contain p-[2px]"
          sizes={`${s.mark}px`}
        />
      </span>
      <span className="min-w-0 leading-none">
        <span
          className={`font-display block font-semibold uppercase text-[#2D2926] ${s.word}`}
        >
          Counter
        </span>
        {secondary ? (
          <span
            className={
              isTagline
                ? "mt-1 block truncate text-[9px] font-medium uppercase tracking-[0.14em] text-[#9A7B62]"
                : "mt-0.5 block truncate text-[11px] font-medium text-neutral-500"
            }
          >
            {secondary}
          </span>
        ) : null}
      </span>
    </span>
  );
}
