type MagazinePageCountProps = {
  pages: number;
  caption?: boolean;
  className?: string;
};

export function MagazinePageCount({ pages, caption = false, className = "" }: MagazinePageCountProps) {
  if (pages <= 0) return null;

  const classes = `absolute z-10 whitespace-nowrap rounded-xl border border-white/20 bg-navy-950 px-4 py-3 text-xs font-black uppercase tracking-wider text-white shadow-xl ${className}`;
  const content = `${pages} pages`;

  return caption ? <figcaption className={classes}>{content}</figcaption> : <span className={classes}>{content}</span>;
}
