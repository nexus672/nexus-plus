import { useRef, useState } from "react";
import { CONTENT } from "../content";
import { usePageSEO } from "../hooks/usePageSEO";
import type { PortfolioFilter, PortfolioProject } from "../content/types";
import { MediaImage } from "./MediaImage";
import { ProjectLightbox } from "./ProjectLightbox";
import { ArrowUpRight } from "./Icons";
import s from "./PortfolioPage.module.css";

export function PortfolioPage() {
  usePageSEO(CONTENT.seo.portfolio);
  const { line1, line2, text, filters, featuredVideo, projects } = CONTENT.portfolio;
  const [activeFilter, setActiveFilter] = useState<PortfolioFilter>("Todos");
  const [selected, setSelected] = useState<{ project: PortfolioProject; tone: number } | null>(
    null
  );
  const [videoFailed, setVideoFailed] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const filtered =
    activeFilter === "Todos"
      ? projects
      : projects.filter((p) => p.filterCategory === activeFilter);

  const featuredProject =
    projects.find((p) => p.id === featuredVideo.projectId) ?? projects[0];

  const handleTogglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play();
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  return (
    <main className={s.page}>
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

      <section className={s.videoBlock} aria-label={featuredVideo.badge}>
        {videoFailed ? (
          <div className={s.videoFallback}>
            <div className={s.videoGrid} aria-hidden="true" />
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              className={s.video}
              src={featuredVideo.src}
              poster={featuredVideo.poster}
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onError={() => setVideoFailed(true)}
            />
            <div className={s.videoOverlay} aria-hidden="true" />
          </>
        )}

        <div className={s.videoTop}>
          <span className={s.glassTag}>
            <span className={s.tagDot} aria-hidden="true" />
            {featuredVideo.badge}
          </span>
        </div>

        <div className={s.videoBottom}>
          <div className={s.videoInfo}>
            <h2 className={s.videoTitle}>{featuredVideo.title}</h2>
            <p className={s.videoMeta}>{featuredVideo.meta}</p>
            <p className={s.videoSummary}>{featuredVideo.summary}</p>
          </div>

          <div className={s.videoActions}>
            <button
              type="button"
              className={s.galleryBtn}
              onClick={() => setSelected({ project: featuredProject, tone: 0 })}
            >
              Ver galería HD
            </button>

            {!videoFailed && (
              <button
                type="button"
                className={s.playBtn}
                aria-label={isPlaying ? "Pausar video" : "Reproducir video"}
                onClick={handleTogglePlay}
              >
                {isPlaying ? (
                  <svg className={s.playIcon} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                    <rect x="3" y="2" width="3.5" height="12" rx="1" />
                    <rect x="9.5" y="2" width="3.5" height="12" rx="1" />
                  </svg>
                ) : (
                  <svg className={s.playIcon} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                    <path d="M4 2.5l9 5.5-9 5.5V2.5z" />
                  </svg>
                )}
              </button>
            )}
          </div>
        </div>
      </section>

      <div className={s.filterBar}>
        <div className={s.filters} role="group" aria-label="Filtrar proyectos por categoría">
          {filters.map((filter) => {
            const active = activeFilter === filter;
            return (
              <button
                key={filter}
                type="button"
                aria-pressed={active}
                className={active ? `${s.filterBtn} ${s.filterActive}` : s.filterBtn}
                onClick={() => setActiveFilter(filter)}
              >
                {filter}
              </button>
            );
          })}
        </div>
        <span className={s.filterCount}>
          {filtered.length} {filtered.length === 1 ? "proyecto" : "proyectos"}
        </span>
      </div>

      <section className={s.grid} aria-label="Proyectos seleccionados">
        {filtered.map((project, i) => (
          <button
            key={project.id}
            type="button"
            className={s.projectCard}
            onClick={() => setSelected({ project, tone: i })}
          >
            <div className={s.coverWrap}>
              <MediaImage
                src={project.coverImage}
                alt={`${project.title} — ${project.location}`}
                tone={i}
              />
              <span className={s.coverBadge}>{project.year}</span>
            </div>

            <div className={s.cardContent}>
              <div className={s.cardHead}>
                <span className={s.projectIndex}>{project.index}</span>
                <span className={s.projectMeta}>
                  {project.area} · {project.location}
                </span>
              </div>

              <div>
                <p className={s.projectCategory}>{project.category}</p>
                <h2 className={s.projectTitle}>{project.title}</h2>
              </div>

              <p className={s.projectDesc}>{project.summary}</p>

              <div className={s.cardFooter}>
                <span>Ver galería ({project.gallery.length})</span>
                <ArrowUpRight className={s.cardFooterIcon} />
              </div>
            </div>
          </button>
        ))}
      </section>

      {selected && (
        <ProjectLightbox
          project={selected.project}
          tone={selected.tone}
          onClose={() => setSelected(null)}
        />
      )}
    </main>
  );
}
