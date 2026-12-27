"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import type { ContentImage } from "@/types/content";

const GAP = 8;
const ROW_STEP = 12;

function columnsForWidth(width: number) {
  if (width >= 1450) return 9;
  if (width >= 1150) return 8;
  if (width >= 850) return 6;
  if (width >= 600) return 4;
  return 2;
}

function tileSize(image: ContentImage, index: number, columns: number, width: number) {
  const ratio = image.width > 0 && image.height > 0 ? image.width / image.height : 1;
  // A few taller portraits anchor the collage; landscape frames get more width.
  // Dense placement fills around them without changing the source image order.
  const wide = columns > 2 && (ratio > 1.18 || (index % 7 === 3 && columns >= 6));
  const columnSpan = wide ? 2 : 1;
  const cellWidth = (width - (columns - 1) * GAP) / columns;
  const tileWidth = cellWidth * columnSpan + GAP * (columnSpan - 1);
  const tileHeight = tileWidth / Math.max(0.45, Math.min(ratio, 3));
  const rowSpan = Math.max(3, Math.round((tileHeight + GAP) / ROW_STEP));
  return { columnSpan, rowSpan };
}

export function FestivalGalleryMasonry({
  images,
  posterArtwork = false,
  preview = false,
}: {
  images: ContentImage[];
  posterArtwork?: boolean;
  preview?: boolean;
}) {
  const galleryRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = galleryRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const columns = columnsForWidth(width);

  return (
    <div className={preview ? "festival-gallery-preview" : undefined}>
      <div
        ref={galleryRef}
        className="festival-gallery-masonry"
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {images.map((image, index) => {
          const { columnSpan, rowSpan } = width
            ? tileSize(image, index, columns, width)
            : { columnSpan: 1, rowSpan: 18 };
          return (
            <figure
              key={`${image.src}-${index}`}
              className="festival-gallery-masonry__item overflow-hidden rounded-lg border border-white/10 bg-navy-900 shadow-card"
              style={{ gridColumn: `span ${columnSpan}`, gridRow: `span ${rowSpan}` }}
            >
              <a
                href={image.src}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Open full-size image: ${image.alt || `Festival photo ${index + 1}`}`}
                className="group block h-full w-full overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-300"
              >
                <Image
                  src={image.src}
                  alt={image.alt || `Festival photo ${index + 1}`}
                  width={image.width > 0 ? image.width : 1600}
                  height={image.height > 0 ? image.height : 900}
                  sizes="(min-width: 1450px) 22vw, (min-width: 850px) 30vw, (min-width: 600px) 45vw, 48vw"
                  className={`h-full w-full transition-transform duration-300 motion-reduce:transition-none ${posterArtwork ? "bg-navy-950 object-contain" : "object-cover group-hover:scale-[1.015]"}`}
                />
              </a>
            </figure>
          );
        })}
      </div>
    </div>
  );
}
