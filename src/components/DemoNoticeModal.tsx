import { useCallback, useEffect, useRef, useState } from "react";
import { CONTENT } from "../content";
import s from "./DemoNoticeModal.module.css";

type DemoNoticeModalProps = {
  onExplore: () => void;
};

export function DemoNoticeModal({ onExplore }: DemoNoticeModalProps) {
  const { eyebrow, title, text, ctaLabel, secondaryLabel, secondaryUrl } =
    CONTENT.demoNotice;
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const onExploreRef = useRef(onExplore);
  onExploreRef.current = onExplore;

  const dismiss = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      onExploreRef.current();
      return;
    }

    setClosing(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      onExploreRef.current();
    }, 200);
  }, []);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [dismiss]);

  return (
    <div
      className={closing ? `${s.overlay} ${s.overlayClosing}` : s.overlay}
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-notice-title"
    >
      <div className={s.card}>
        <button
          type="button"
          className={s.closeBtn}
          aria-label="Cerrar aviso"
          onClick={dismiss}
        >
          <svg
            className={s.closeIcon}
            viewBox="0 0 14 14"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M2.5 2.5l9 9M11.5 2.5l-9 9" />
          </svg>
        </button>

        <p className={s.eyebrow}>{eyebrow}</p>
        <h2 id="demo-notice-title" className={s.title}>
          {title}
        </h2>
        <p className={s.text}>{text}</p>

        <div className={s.actions}>
          <button type="button" className={s.cta} onClick={dismiss}>
            {ctaLabel}
          </button>
          <a
            href={secondaryUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={s.secondary}
          >
            {secondaryLabel}
          </a>
        </div>
      </div>
    </div>
  );
}
