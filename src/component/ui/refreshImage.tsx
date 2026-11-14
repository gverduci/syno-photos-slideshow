"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { unstable_ViewTransition as ViewTransition } from "react"
import logger from "@/utils/loggerBrowser";

const cx = (...classes: (string | undefined | null | false)[]): string => {
  return classes.filter(Boolean).join(' ')
}

export const DEFAULT_PRELOAD_LEAD_TIME_MS = 7000;

type Props = {
    nextIndex: number,
    src: string,
    nextSrc?: string,
    preloadLeadTimeMs?: number,
  };

export const RefreshImage = ({
  nextIndex,
  src,
  nextSrc,
  preloadLeadTimeMs = DEFAULT_PRELOAD_LEAD_TIME_MS,
}: Props) => { 
    const router = useRouter();
    const routerRef = useRef(router);
    routerRef.current = router;

    const [hasError, setHasError] = useState(false);
    const [isPreloaded, setIsPreloaded] = useState(false);
    const preloadedRef = useRef(false);

    useEffect(() => {
      setHasError(false);
      setIsPreloaded(false);
      preloadedRef.current = false;
    }, [src]);

    // Slide transition timer
    useEffect(() => {
        const slideshowTiming = parseInt(process.env.slideshowTiming || "20000", 10);

        if (hasError) {
          // If image failed to load, advance to next image after 2 seconds
          const errorTimeout = setTimeout(() => {
            routerRef.current.push(`/slideshow/${nextIndex}`);
          }, 2000);
          return () => clearTimeout(errorTimeout);
        }

        // push the new url to the router after slideshowTiming seconds
        const timeoutId = setTimeout(() => {
            routerRef.current.push(`/slideshow/${nextIndex}`)
        }, slideshowTiming);

        return () => clearTimeout(timeoutId);
    }, [nextIndex, hasError, src]);

    // Preload next image 5-10 seconds before slide transition (or immediately on error)
    useEffect(() => {
        if (!nextSrc) return;

        const slideshowTiming = parseInt(process.env.slideshowTiming || "20000", 10);

        const preloadNextImage = () => {
          if (!preloadedRef.current) {
            preloadedRef.current = true;
            if (typeof window !== "undefined" && typeof window.Image !== "undefined") {
              const preloadImg = new window.Image();
              preloadImg.src = nextSrc;
            }
            if (routerRef.current && typeof routerRef.current.prefetch === "function") {
              routerRef.current.prefetch(`/slideshow/${nextIndex}`);
            }
            setIsPreloaded(true);
          }
        };

        if (hasError) {
          preloadNextImage();
          return;
        }

        const preloadDelay = Math.max(0, slideshowTiming - preloadLeadTimeMs);
        const preloadTimeout = setTimeout(() => {
          preloadNextImage();
        }, preloadDelay);

        return () => clearTimeout(preloadTimeout);
    }, [nextIndex, hasError, nextSrc, preloadLeadTimeMs, src]);

    const handleImageError = () => {
      if (!hasError) {
        logger.warn(`Error loading image ${src}, skipping to next in 2s`);
        setHasError(true);
      }
    };
    let style = "";
    if (process.env.transition === "sliding"){
      style = `
        @keyframes enter-slide-left {
          0% {
            opacity: 0;
            transform: translate(-900px, 0);
          }
          100% {
            opacity: 1;
            transform: translate(0, 0);
          }
        }

        @keyframes exit-slide-right {
          0% {
            opacity: 1;
            transform: translate(0, 0);
          }
          100% {
            opacity: 0;
            transform: translate(900px, 0);
            
          }
        }

        ::view-transition-group(photo) {
          animation: {opacity: 0;}
          animation-duration: 2s;
        }

        ::view-transition-new(photo) {
          animation: enter-slide-left ease-in 1s;
          animation-delay: 0ms;
          animation-duration: 2s;
        }
        ::view-transition-old(photo) {
          animation: exit-slide-right ease-out 1s;
          animation-delay: 0ms;
          animation-duration: 2s;
        }
      `;
    }
    else if (process.env.transition === "fading"){
      style = `
        ::view-transition-group(photo),
        ::view-transition-new(photo),
        ::view-transition-old(photo) {
            animation-duration: 2s;
            animation-timing-function: cubic-bezier(0.5, 0.2, 0.2, 0.5);
        }
      `;        
    }
    return (
      <>
        <style>{style}</style>
        {isPreloaded && nextSrc && (
          <link rel="preload" as="image" href={nextSrc} data-testid="preload-link" />
        )}
        {ViewTransition ? (
          <ViewTransition name="photo">
            <Image
                src={src} 
                alt="image" 
                fill
                unoptimized
                style={{objectFit:"contain"}}
                onError={handleImageError}
            />
          </ViewTransition>
        ) : (
          <Image
              src={src} 
              alt="image" 
              fill
              unoptimized
              style={{objectFit:"contain"}}
              onError={handleImageError}
          />
        )}
      </>
    );
}