import { useEffect, useState } from "react";
import s from "./MediaImage.module.css";

type MediaImageProps = {
  src: string;
  alt: string;
  tone?: number;
  className?: string;
};

const TONE_CLASSES = [s.tone0, s.tone1, s.tone2, s.tone3];

export function MediaImage({ src, alt, tone = 0, className }: MediaImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const fileName = src.split("/").pop() || src;
  const toneClass = TONE_CLASSES[Math.abs(tone) % TONE_CLASSES.length];

  return (
    <div className={className ? `${s.frame} ${className}` : s.frame}>
      {failed ? (
        <div className={`${s.fallback} ${toneClass}`} role="img" aria-label={alt}>
          <div className={s.gridOverlay} aria-hidden="true" />
          <span className={s.fileHint}>{fileName}</span>
        </div>
      ) : (
        <img
          src={src}
          alt={alt}
          className={s.img}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}
