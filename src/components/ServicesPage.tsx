import { Suspense, lazy, useId } from "react";
import { Link } from "react-router-dom";
import { CONTENT } from "../content";
import { usePageSEO } from "../hooks/usePageSEO";
import { CARD_PATH } from "./StatCard";
import s from "./ServicesPage.module.css";

const Maquette3D = lazy(() => import("./Maquette3D"));

type ServiceCardProps = {
  index: string;
  title: string;
  description: string;
  accent?: boolean;
};

function ServiceCard({ index, title, description, accent = false }: ServiceCardProps) {
  const gradId = useId();

  return (
    <article className={accent ? `${s.card} ${s.cardAccent}` : s.card}>
      <svg
        className={s.cardBg}
        viewBox="0 0 448 403"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          {accent ? (
            <linearGradient
              id={gradId}
              gradientUnits="userSpaceOnUse"
              x1="224"
              y1="0"
              x2="253.204"
              y2="400.872"
            >
              <stop offset="0%" stopColor="var(--blue)" />
              <stop offset="100%" stopColor="var(--blue-pale)" />
            </linearGradient>
          ) : (
            <linearGradient
              id={gradId}
              gradientUnits="userSpaceOnUse"
              x1="224"
              y1="0"
              x2="224"
              y2="403"
            >
              <stop offset="0%" stopColor="var(--card-top)" />
              <stop offset="100%" stopColor="var(--card-bottom)" />
            </linearGradient>
          )}
        </defs>
        <path d={CARD_PATH} fill={`url(#${gradId})`} />
      </svg>

      <div className={s.cardBody}>
        <div className={s.cardTop}>
          <span className={s.cardIndex}>{index}</span>
          <h2 className={s.cardTitle}>{title}</h2>
        </div>
        <p className={s.cardText}>{description}</p>
      </div>
    </article>
  );
}

export function ServicesPage() {
  usePageSEO(CONTENT.seo.services);
  const { line1, line2, text, items, maquette, cta } = CONTENT.services;

  return (
    <main className={s.page}>
      <div className={s.container}>
        <header className={s.header}>
          <h1 className={s.headline} aria-label={`${line1[0]}${line1[1]} ${line2}`}>
            <span className={s.line} aria-hidden="true">
              {line1[0]}
              <span className={s.serif}>{line1[1]}</span>
            </span>
            <span className={`${s.line} ${s.accent}`} aria-hidden="true">
              {line2}
            </span>
          </h1>
          <p className={s.lead}>{text}</p>
        </header>

        <section className={s.grid} aria-label="Servicios de estudio">
          {items.map((item, i) => (
            <ServiceCard
              key={item.index}
              index={item.index}
              title={item.title}
              description={item.description}
              accent={i === items.length - 1}
            />
          ))}
        </section>

        <section className={s.maquetteSection} aria-label="Maqueta arquitectónica 3D interactiva">
          <div className={s.maquetteHeader}>
            <h2
              className={s.maquetteHeading}
              aria-label={`${maquette.line1[0]}${maquette.line1[1]} ${maquette.line2}`}
            >
              <span className={s.maquetteLine} aria-hidden="true">
                {maquette.line1[0]}
                <span className={s.maquetteSerif}>{maquette.line1[1]}</span>
              </span>
              <span className={`${s.maquetteLine} ${s.accent}`} aria-hidden="true">
                {maquette.line2}
              </span>
            </h2>
            <p className={s.maquetteText}>{maquette.text}</p>
          </div>

          <Suspense
            fallback={<div className={s.maquetteFallback}>{maquette.loadingLabel}</div>}
          >
            <Maquette3D />
          </Suspense>
        </section>

        <section className={s.ctaBlock}>
          <div className={s.ctaCopy}>
            <h2 className={s.ctaHeading}>{cta.heading}</h2>
            <p className={s.ctaText}>{cta.text}</p>
          </div>
          <Link to={cta.to} className={s.ctaBtn}>
            {cta.label}
          </Link>
        </section>
      </div>
    </main>
  );
}
