"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import logger from "@/utils/loggerBrowser";

export const DEFAULT_PRELOAD_LEAD_TIME_MS = 7000;

type Props = {
  nextIndex?: number;
  src: string;
  nextSrc?: string;
  preloadLeadTimeMs?: number;
  onAdvance?: () => void;
};

export const RefreshImage = ({
  src,
  nextSrc,
  preloadLeadTimeMs = DEFAULT_PRELOAD_LEAD_TIME_MS,
  onAdvance,
}: Props) => {
  const [hasError, setHasError] = useState(false);
  const [isPreloaded, setIsPreloaded] = useState(false);
  const [outgoingSrc, setOutgoingSrc] = useState(src);
  const [incomingSrc, setIncomingSrc] = useState<string | null>(null);
  const [incomingLoaded, setIncomingLoaded] = useState(false);
  const preloadedRef = useRef(false);
  const advanceRef = useRef(onAdvance);
  const settleTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  advanceRef.current = onAdvance;

  useEffect(() => {
    setHasError(false);
    setIsPreloaded(false);
    preloadedRef.current = false;

    if (src !== outgoingSrc) {
      setIncomingLoaded(false);
      setIncomingSrc(src);
    }

    return () => {
      if (settleTimeoutRef.current) {
        clearTimeout(settleTimeoutRef.current);
      }
    };
  }, [src, outgoingSrc]);

  useEffect(() => {
    const slideshowTiming = parseInt(process.env.slideshowTiming || "20000", 10);

    const timeoutId = setTimeout(() => {
      advanceRef.current?.();
    }, hasError ? 2000 : slideshowTiming);

    return () => clearTimeout(timeoutId);
  }, [hasError, src]);

  useEffect(() => {
    if (!nextSrc) return;

    const slideshowTiming = parseInt(process.env.slideshowTiming || "20000", 10);

    const preloadNextImage = () => {
      if (preloadedRef.current) return;
      preloadedRef.current = true;
      if (typeof window !== "undefined" && typeof window.Image !== "undefined") {
        const preloadImg = new window.Image();
        preloadImg.src = nextSrc;
      }
      setIsPreloaded(true);
    };

    if (hasError) {
      preloadNextImage();
      return;
    }

    const preloadDelay = Math.max(0, slideshowTiming - preloadLeadTimeMs);
    const preloadTimeout = setTimeout(preloadNextImage, preloadDelay);
    return () => clearTimeout(preloadTimeout);
  }, [hasError, nextSrc, preloadLeadTimeMs, src]);

  const handleImageError = () => {
    if (!hasError) {
      logger.warn(`Error loading image ${src}, skipping to next in 2s`);
      setHasError(true);
    }
  };

  const handleIncomingLoad = () => {
    if (!incomingSrc) return;
    requestAnimationFrame(() => setIncomingLoaded(true));

    settleTimeoutRef.current = setTimeout(() => {
      setOutgoingSrc(incomingSrc);
      setIncomingSrc(null);
      setIncomingLoaded(false);
    }, 1100);
  };

  return (
    <>
      {isPreloaded && nextSrc && (
        <link rel="preload" as="image" href={nextSrc} data-testid="preload-link" />
      )}

      {incomingSrc ? (
        <>
          <Image
            src={outgoingSrc}
            alt=""
            fill
            unoptimized
            aria-hidden="true"
            className="object-contain"
            style={{
              opacity: incomingLoaded ? 0 : 1,
              transition: "opacity 1s ease-in-out",
              zIndex: 1,
            }}
          />
          <Image
            src={incomingSrc}
            alt="image"
            fill
            unoptimized
            className="object-contain"
            style={{
              opacity: incomingLoaded ? 1 : 0,
              transition: "opacity 1s ease-in-out",
              zIndex: 2,
            }}
            onLoad={handleIncomingLoad}
            onError={handleImageError}
          />
        </>
      ) : (
        <Image
          src={outgoingSrc}
          alt="image"
          fill
          unoptimized
          className="object-contain"
          style={{ objectFit: "contain", zIndex: 1 }}
          onError={handleImageError}
        />
      )}
    </>
  );
};