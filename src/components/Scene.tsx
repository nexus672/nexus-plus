import { useEffect, useRef, type CSSProperties, type RefObject } from "react";
import s from "./Scene.module.css";

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

type SceneProps = {
  rootRef: RefObject<HTMLDivElement | null>;
  clarityRef: RefObject<HTMLElement | null>;
  nightUrl: string | null;
  dayUrl: string | null;
  visible: boolean;
};

export function Scene({ rootRef, clarityRef, nightUrl, dayUrl, visible }: SceneProps) {
  const fadeRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const fade = fadeRef.current;
    if (!fade) return;

    let rafId = 0;

    const update = () => {
      rafId = 0;
      const section = clarityRef.current;
      if (!section) return;
      const q = clamp(1 - section.getBoundingClientRect().top / window.innerHeight, 0, 1);
      const t = clamp((q - 0.15) / 0.72, 0, 1);
      const eased = t * t * (3 - 2 * t);
      fade.style.opacity = String(eased);
    };

    const schedule = () => {
      if (!rafId) rafId = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);

    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [clarityRef]);

  return (
    <div
      ref={rootRef}
      className={visible ? `${s.scene} ${s.visible}` : s.scene}
      style={{ "--sun": 0 } as CSSProperties}
      aria-hidden="true"
    >
      {nightUrl && <img className={s.img} src={nightUrl} alt="" />}
      {dayUrl && <img className={`${s.img} ${s.day}`} src={dayUrl} alt="" />}
      <div className={s.glow} data-glow="" />
      <div className={s.shade} />
      <div ref={fadeRef} className={s.whiteFade} />
    </div>
  );
}
