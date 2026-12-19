import { useEffect, useId, useRef, useState } from "react";
import gsap from "gsap";
import { CONTENT } from "../content";
import { ArrowLeft, ArrowRight } from "./Icons";
import s from "./LensCard.module.css";

const RING_RADIUS = 85.29;
export const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
export const RING_TARGET = CONTENT.lens.items[0].score;

export function LensCard() {
  const gradId = useId();
  const { title, scoreLabel, items } = CONTENT.lens;
  const [activeIndex, setActiveIndex] = useState(0);

  const ringRef = useRef<SVGCircleElement | null>(null);
  const scoreRef = useRef<HTMLSpanElement | null>(null);
  const prevIndexRef = useRef(0);
  const prevScoreRef = useRef(items[0].score);

  const current = items[activeIndex];

  useEffect(() => {
    if (activeIndex === prevIndexRef.current) return;
    const ringEl = ringRef.current;
    const scoreEl = scoreRef.current;
    const from = prevScoreRef.current;
    const to = items[activeIndex].score;
    prevIndexRef.current = activeIndex;
    prevScoreRef.current = to;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      if (ringEl) {
        ringEl.setAttribute("stroke-dasharray", `${(RING_LENGTH * to) / 100} ${RING_LENGTH}`);
      }
      if (scoreEl) {
        scoreEl.textContent = String(to);
      }
      return;
    }

    const ctx = gsap.context(() => {
      const state = { v: from };
      gsap.to(state, {
        v: to,
        duration: 0.7,
        ease: "power2.out",
        onUpdate: () => {
          if (ringEl) {
            ringEl.setAttribute(
              "stroke-dasharray",
              `${(RING_LENGTH * state.v) / 100} ${RING_LENGTH}`
            );
          }
          if (scoreEl) {
            scoreEl.textContent = String(Math.round(state.v));
          }
        },
      });
    });

    return () => {
      ctx.revert();
    };
  }, [activeIndex, items]);

  const handlePrev = () => {
    setActiveIndex((i) => (i - 1 + items.length) % items.length);
  };

  const handleNext = () => {
    setActiveIndex((i) => (i + 1) % items.length);
  };

  return (
    <aside className={s.card} data-reveal="card">
      <div className={s.header}>
        <p className={s.title}>{title}</p>
        <div className={s.rule} />
        <div className={s.row}>
          <div className={s.itemGroup}>
            <span className={s.index}>{current.index}</span>
            <span className={s.item}>{current.item}</span>
          </div>
          <div className={s.arrows}>
            <button
              type="button"
              className={s.arrowBtn}
              aria-label="Proyecto anterior"
              onClick={handlePrev}
            >
              <ArrowLeft className={s.arrowIcon} />
            </button>
            <button
              type="button"
              className={s.arrowBtn}
              aria-label="Proyecto siguiente"
              onClick={handleNext}
            >
              <ArrowRight className={s.arrowIcon} />
            </button>
          </div>
        </div>
      </div>

      <div className={s.content}>
        <div className={s.visual}>
          <svg className={s.svg} viewBox="0 0 175.694 175.694" aria-hidden="true">
            <defs>
              <linearGradient
                id={gradId}
                gradientUnits="userSpaceOnUse"
                x1="87.8473"
                y1="0"
                x2="19.1388"
                y2="27.334"
                gradientTransform="rotate(90 87.847 87.847)"
              >
                <stop offset="0%" stopColor="var(--blue)" />
                <stop offset="100%" stopColor="var(--blue-deep)" />
              </linearGradient>
            </defs>
            <circle cx="87.847" cy="87.847" r="87.847" fill="var(--glass-button)" />
            <circle
              ref={ringRef}
              data-ring=""
              cx="87.847"
              cy="87.847"
              r={RING_RADIUS}
              fill="none"
              stroke={`url(#${gradId})`}
              strokeWidth={5.12}
              strokeLinecap="butt"
              transform="rotate(-90 87.847 87.847)"
              strokeDasharray={`${(RING_LENGTH * RING_TARGET) / 100} ${RING_LENGTH}`}
            />
          </svg>
          <div className={s.scoreBox}>
            <span ref={scoreRef} className={s.score}>
              {RING_TARGET}
            </span>
            <span className={s.scoreLabel}>{scoreLabel}</span>
          </div>
        </div>

        <dl className={s.metrics}>
          {current.metrics.map((m) => (
            <div key={m.label} className={s.metricRow}>
              <dt className={s.metricLabel}>{m.label}</dt>
              <dd className={s.metricValue}>{m.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </aside>
  );
}
