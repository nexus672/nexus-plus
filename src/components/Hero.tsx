import { Link } from "react-router-dom";
import { CONTENT } from "../content";
import { Chars } from "./Chars";
import { LensCard } from "./LensCard";
import s from "./Hero.module.css";

export function Hero() {
  const { eyebrow, line1, line2, lead, demo, demoTo, discover } = CONTENT.hero;

  return (
    <section id="top" className={s.hero}>
      <p className={s.eyebrow} data-reveal="eyebrow">
        {eyebrow}
      </p>

      <h1
        className={s.headline}
        data-reveal="headline"
        aria-label={`${line1[0]}${line1[1]} ${line2}`}
      >
        <span className={s.line} data-line="" aria-hidden="true">
          <Chars text={line1[0]} />
          <span className={s.serif}>
            <Chars text={line1[1]} />
          </span>
        </span>
        <span className={`${s.line} ${s.line2}`} data-line="" aria-hidden="true">
          <Chars text={line2} />
        </span>
      </h1>

      <div className={s.lead} data-reveal="lead">
        <p className={s.leadP}>{lead}</p>
      </div>

      <div className={s.demoRow}>
        <Link to={demoTo} className={s.demo} data-reveal="demo">
          {demo}
        </Link>
      </div>

      <LensCard />

      <a href="#clarity" className={s.discover} data-reveal="discover">
        <span className={s.discoverPill} aria-hidden="true">
          ↓
        </span>
        <span>{discover}</span>
      </a>
    </section>
  );
}
