"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import type { ContentImage } from "@/types/content";

const GAP = 8;
function columnsForWidth(width: number) {
  if (width >= 1450) return 6;
  if (width >= 1150) return 5;
  if (width >= 850) return 4;
  if (width >= 600) return 3;
  return 2;
}

function tileSize(index: number, columns: number) {
  // Deliberately mix crops, regardless of the image's stored dimensions.
  // Small tiles can fill the spaces around larger portraits and wide photos.
  if (columns < 3) return index % 7 === 3 ? { columnSpan: 2, rowSpan: 1 } : { columnSpan: 1, rowSpan: index % 5 === 2 ? 2 : 1 };
  const pattern = [
    [1, 2], [1, 1], [2, 1], [1, 1], [1, 2], [2, 2],
    [1, 1], [2, 1], [1, 2], [1, 1], [2, 1], [1, 1],
    [1, 2], [2, 1], [1, 1], [1, 1], [2, 2], [1, 1],
  ];
  const [columnSpan, rowSpan] = pattern[index % pattern.length];
  return { columnSpan: Math.min(columnSpan, columns - 1), rowSpan };
}

export function FestivalGalleryMasonry({
  images,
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
  const cellWidth = width > 0 ? (width - (columns - 1) * GAP) / columns : 160;

  return (
    <div className={preview ? "festival-gallery-preview" : undefined}>
      <div
        ref={galleryRef}
        className="festival-gallery-masonry"
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gridAutoRows: `${Math.round(cellWidth * 0.78)}px` }}
      >
        {images.map((image, index) => {
          const { columnSpan, rowSpan } = tileSize(index, columns);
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
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.015] motion-reduce:transition-none"
                />
              </a>
            </figure>
          );
        })}
      </div>
    </div>
  );
}
