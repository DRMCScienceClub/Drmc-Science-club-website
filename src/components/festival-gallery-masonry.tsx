import Image from "next/image";
import type { ContentImage } from "@/types/content";

/** Natural image heights flow into the next available column, avoiding the
 * empty cells produced by a row-based grid when gallery photos vary in shape. */
export function FestivalGalleryMasonry({
  images,
  posterArtwork = false,
}: {
  images: ContentImage[];
  posterArtwork?: boolean;
}) {
  return (
    <div className="columns-2 gap-3 sm:columns-3 sm:gap-4 xl:columns-4">
      {images.map((image, index) => (
        <figure
          key={`${image.src}-${index}`}
          className="mb-3 break-inside-avoid overflow-hidden rounded-2xl border border-white/10 bg-navy-900 shadow-card sm:mb-4"
        >
          <a
            href={image.src}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open full-size image: ${image.alt || `Festival photo ${index + 1}`}`}
            className="group block overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-300"
          >
            <Image
              src={image.src}
              alt={image.alt || `Festival photo ${index + 1}`}
              width={image.width > 0 ? image.width : 1600}
              height={image.height > 0 ? image.height : 900}
              sizes="(min-width: 1280px) 24vw, (min-width: 1024px) 31vw, (min-width: 640px) 48vw, 100vw"
              className={`h-auto w-full transition-transform duration-300 motion-reduce:transition-none ${posterArtwork ? "bg-navy-950 object-contain" : "object-cover group-hover:scale-[1.015]"}`}
            />
          </a>
        </figure>
      ))}
    </div>
  );
}
