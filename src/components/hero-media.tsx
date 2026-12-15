"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";

export function HeroMedia({
  posterUrl,
  videoUrl,
  alt,
}: {
  posterUrl: string;
  videoUrl: string;
  alt: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const reduce = useReducedMotion();

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (reduce) {
      video.pause();
      setPlaying(false);
      return;
    }
    const attempt = video.play();
    if (attempt) attempt.catch(() => setPlaying(false));
  }, [reduce]);

  return (
    <div className="absolute inset-0 overflow-hidden bg-ink">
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
      <div className="absolute inset-0 bg-gradient-to-b from-ink/80 via-transparent to-ink" />
      <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/35 to-transparent" />
      <div className="absolute inset-0 bg-[radial-gradient(75%_65%_at_78%_35%,rgba(176,0,32,0.18),transparent_65%)]" />
      <div className="absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-ink to-transparent" />
    </div>
  );
}
