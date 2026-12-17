"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import type { HeroSlide } from "@/lib/types";

const SLIDE_INTERVAL_MS = 6500;
const CROSSFADE_MS = 1800;

export function HeroMedia({
  posterUrl,
  videoUrl,
  alt,
  slides = [],
}: {
  posterUrl: string;
  videoUrl: string;
  alt: string;
  slides?: HeroSlide[];
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [active, setActive] = useState(0);
  const reduce = useReducedMotion();
  const hasSlides = slides.length > 0;

  useEffect(() => {
    if (hasSlides || !videoUrl) return;
    const video = videoRef.current;
    if (!video) return;
    if (reduce) {
      video.pause();
      setPlaying(false);
      return;
    }
    const attempt = video.play();
    if (attempt) attempt.catch(() => setPlaying(false));
  }, [reduce, hasSlides, videoUrl]);

  useEffect(() => {
    if (!hasSlides || reduce || slides.length < 2) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      setActive((current) => (current + 1) % slides.length);
    }, SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [hasSlides, reduce, slides.length]);

  return (
    <div className="absolute inset-0 overflow-hidden bg-ink">
      {hasSlides ? (
        <div className="absolute inset-0">
          {slides.map((slide, index) => {
            const current = index === active;
            return (
              <div
                key={slide.id || slide.imageUrl}
                aria-hidden={!current}
                className={`absolute inset-0 transition-opacity ease-in-out ${
                  current ? "opacity-100" : "opacity-0"
                }`}
                style={{ transitionDuration: `${CROSSFADE_MS}ms` }}
              >
                <Image
                  src={slide.imageUrl}
                  alt={slide.alt || "Past ART FIESTA edition poster"}
                  fill
                  priority={index === 0}
                  loading={index === 0 ? undefined : "eager"}
                  sizes="100vw"
                  className={`object-cover object-center ease-out ${
                    current && !reduce
                      ? "scale-[1.07] transition-transform duration-[6500ms]"
                      : "scale-100 transition-transform duration-[1200ms]"
                  }`}
                />
              </div>
            );
          })}
          <div className="absolute inset-0 bg-ink/25" aria-hidden />
        </div>
      ) : (
        <>
          <Image
            src={posterUrl}
            alt={alt}
            fill
            priority
            sizes="100vw"
            className="object-cover object-center opacity-90"
          />
          {videoUrl ? (
            <video
              ref={videoRef}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-[1600ms] ${
                playing ? "opacity-80" : "opacity-0"
              }`}
              autoPlay
              muted
              loop
              playsInline
              preload="auto"
              poster={posterUrl}
              aria-hidden
              tabIndex={-1}
              onPlaying={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onError={() => setPlaying(false)}
            >
              <source src={videoUrl} type="video/mp4" />
            </video>
          ) : null}
        </>
      )}

      <div
        aria-hidden
        className={`absolute inset-0 ${
          hasSlides
            ? "bg-gradient-to-b from-ink/90 via-ink/5 to-ink"
            : "bg-gradient-to-b from-ink/80 via-transparent to-ink"
        }`}
      />
      <div
        aria-hidden
        className={`absolute inset-0 ${
          hasSlides
            ? "bg-gradient-to-r from-ink via-ink/45 to-transparent"
            : "bg-gradient-to-r from-ink via-ink/35 to-transparent"
        }`}
      />
      <div
        aria-hidden
        className="absolute inset-0 bg-[radial-gradient(75%_65%_at_78%_35%,rgba(176,0,32,0.18),transparent_65%)]"
      />
      <div
        aria-hidden
        className="absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-ink to-transparent"
      />
    </div>
  );
}
