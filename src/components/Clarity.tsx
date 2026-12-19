import type { RefObject } from "react";
import { CONTENT } from "../content";
import { Chars } from "./Chars";
import { StatCard } from "./StatCard";
import s from "./Clarity.module.css";

type ClarityProps = {
  sectionRef: RefObject<HTMLElement | null>;
};

export function Clarity({ sectionRef }: ClarityProps) {
  const { line1, line2, text, stats } = CONTENT.clarity;

  return (
    <section id="clarity" ref={sectionRef} className={s.clarity}>
      <h2
        className={s.headline}
        data-reveal="clarity-headline"
        aria-label={`${line1[0]}${line1[1]} ${line2}`}
      >
        <span className={s.line} data-line="" aria-hidden="true">
          <Chars text={line1[0]} />
          <span className={s.serif}>
            <Chars text={line1[1]} />
          </span>
        </span>
        <span className={`${s.line} ${s.accent}`} data-line="" aria-hidden="true">
          <Chars text={line2} />
        </span>
      </h2>

      <p className={s.text} data-reveal="clarity-text">
        {text}
      </p>

      <div className={s.cards}>
        {stats.map((stat, i) => (
          <div key={stat.value} className={s.cardWrap} data-reveal="clarity-card">
            <StatCard
              value={stat.value}
              text={stat.text}
              index={i}
              accent={i === stats.length - 1}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
