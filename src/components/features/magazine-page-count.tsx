type MagazinePageCountProps = {
  pages: number;
  accent?: "teal" | "gold";
  caption?: boolean;
  className?: string;
};

export function MagazinePageCount({ pages, accent = "teal", caption = false, className = "" }: MagazinePageCountProps) {
  if (pages <= 0) return null;

  const classes = `absolute bottom-3 right-3 z-10 inline-flex min-w-20 flex-col items-center rounded-xl border border-white/20 bg-navy-950 px-3 py-2 text-white shadow-xl ${className}`;
  const content = <><span className="font-display text-xl font-black leading-none tabular-nums">{pages}</span><span className={`mt-1 text-[0.65rem] font-extrabold uppercase tracking-[0.14em] ${accent === "gold" ? "text-gold-300" : "text-teal-200"}`}>pages</span></>;

  return caption ? <figcaption className={classes}>{content}</figcaption> : <span className={classes}>{content}</span>;
}
