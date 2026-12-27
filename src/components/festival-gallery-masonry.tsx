"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { createPortal } from "react-dom";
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
  const closeRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const [width, setWidth] = useState(0);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);
  const isOpen = activeIndex !== null;

  useEffect(() => {
    const element = galleryRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const columns = columnsForWidth(width);
  const cellWidth = width > 0 ? (width - (columns - 1) * GAP) / columns : 160;

  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActiveIndex(null);
      if (event.key === "ArrowRight") {
        setActiveIndex((current) => current === null ? null : (current + 1) % images.length);
        setZoom(1);
      }
      if (event.key === "ArrowLeft") {
        setActiveIndex((current) => current === null ? null : (current - 1 + images.length) % images.length);
        setZoom(1);
      }
      if (event.key === "Tab") {
        const controls = document.querySelectorAll<HTMLElement>("[data-gallery-dialog] button:not([tabindex='-1']):not(:disabled)");
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      openerRef.current?.focus();
    };
  }, [isOpen, images.length]);

  function showImage(index: number) {
    setActiveIndex(index);
    setZoom(1);
  }

  const activeImage = activeIndex === null ? null : images[activeIndex];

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
              <button
                type="button"
                onClick={(event) => { openerRef.current = event.currentTarget; showImage(index); }}
                aria-label={`View image ${index + 1} of ${images.length}: ${image.alt || "Festival photo"}`}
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
              </button>
            </figure>
          );
        })}
      </div>
      {activeImage && activeIndex !== null && createPortal(
        <div data-gallery-dialog role="dialog" aria-modal="true" aria-label="Festival photo viewer" className="fixed inset-0 z-[200] flex flex-col bg-[#080c14]/95 text-white backdrop-blur-xl">
          <button type="button" aria-label="Close photo viewer" onClick={() => setActiveIndex(null)} className="absolute inset-0 cursor-default" tabIndex={-1} />
          <div className="relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-3 py-3 sm:px-6">
            <div className="flex items-center gap-2 rounded-full bg-white/10 px-2 py-1 shadow-lg backdrop-blur-md">
              <button type="button" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom((value) => Math.max(1, value - 0.5))} className="h-11 w-11 rounded-full text-xl hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-teal-300 disabled:opacity-40">−</button>
              <span className="min-w-16 text-center text-sm tabular-nums" aria-live="polite">{activeIndex + 1} / {images.length}</span>
              <button type="button" aria-label="Zoom in" disabled={zoom >= 3} onClick={() => setZoom((value) => Math.min(3, value + 0.5))} className="h-11 w-11 rounded-full text-xl hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-teal-300 disabled:opacity-40">+</button>
            </div>
            <button ref={closeRef} type="button" aria-label="Close photo viewer" onClick={() => setActiveIndex(null)} className="h-11 w-11 rounded-full bg-white/10 text-2xl hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-teal-300">×</button>
          </div>
          <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center gap-1 px-2 sm:gap-3 sm:px-5">
            <button type="button" aria-label="Previous image" onClick={() => showImage((activeIndex - 1 + images.length) % images.length)} className="z-10 h-11 w-11 shrink-0 rounded-full bg-white/10 text-2xl hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-teal-300">‹</button>
            <div className="relative h-full min-w-0 flex-1 overflow-auto rounded-md" aria-label={activeImage.alt || `Festival photo ${activeIndex + 1}`}>
              <div className="relative mx-auto h-full w-full" style={{ minWidth: `${zoom * 100}%`, minHeight: `${zoom * 100}%` }}>
                <Image src={activeImage.src} alt={activeImage.alt || `Festival photo ${activeIndex + 1}`} fill sizes="(max-width: 640px) 90vw, 90vw" className="object-contain" priority />
              </div>
            </div>
            <button type="button" aria-label="Next image" onClick={() => showImage((activeIndex + 1) % images.length)} className="z-10 h-11 w-11 shrink-0 rounded-full bg-white/10 text-2xl hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-teal-300">›</button>
          </div>
          <div className="relative z-10 mx-auto flex w-full max-w-7xl gap-2 overflow-x-auto px-3 py-3 sm:px-6" aria-label="Gallery thumbnails">
            {images.map((image, index) => (
              <button key={`${image.src}-thumbnail-${index}`} type="button" aria-label={`Show image ${index + 1} of ${images.length}`} aria-current={index === activeIndex ? "true" : undefined} onClick={() => showImage(index)} className={`relative h-16 w-20 shrink-0 overflow-hidden rounded-md border-2 focus-visible:outline-2 focus-visible:outline-teal-300 sm:h-20 sm:w-24 ${index === activeIndex ? "border-sky-400" : "border-transparent opacity-70 hover:opacity-100"}`}>
                <Image src={image.src} alt="" fill sizes="96px" className="object-cover" />
              </button>
            ))}
          </div>
        </div>, document.body
      )}
    </div>
  );
}
