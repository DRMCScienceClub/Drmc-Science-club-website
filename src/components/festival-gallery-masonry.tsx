import Image from "next/image";
import type { ContentImage } from "@/types/content";

/** Natural image heights flow down masonry columns, keeping mixed portrait and
 * landscape galleries irregular without leaving row-grid holes. */
export function FestivalGalleryMasonry({
  images,
  posterArtwork = false,
  preview = false,
}: {
  images: ContentImage[];
  posterArtwork?: boolean;
  preview?: boolean;
}) {
  return (
    <div className={preview ? "festival-gallery-preview" : undefined}>
      <div className="festival-gallery-masonry">
        {images.map((image, index) => (
          <figure
            key={`${image.src}-${index}`}
            className={`festival-gallery-masonry__item festival-gallery-masonry__item--${index % 7} overflow-hidden rounded-2xl border border-white/10 bg-navy-900 shadow-card`}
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
    </div>
  );
}
