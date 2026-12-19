import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { PortfolioProject } from "../content/types";
import { MediaImage } from "./MediaImage";
import { ArrowLeft, ArrowRight } from "./Icons";
import s from "./ProjectLightbox.module.css";

type ProjectLightboxProps = {
  project: PortfolioProject;
  tone?: number;
  onClose: () => void;
};

export function ProjectLightbox({ project, tone = 0, onClose }: ProjectLightboxProps) {
  const [photoIndex, setPhotoIndex] = useState(0);
  const total = project.gallery.length;

  useEffect(() => {
    setPhotoIndex(0);
  }, [project.id]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setPhotoIndex((i) => (i + 1) % total);
      if (e.key === "ArrowLeft") setPhotoIndex((i) => (i - 1 + total) % total);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose, total]);

  const formattedCurrent = String(photoIndex + 1).padStart(2, "0");
  const formattedTotal = String(total).padStart(2, "0");

  return (
    <div
      className={s.backdrop}
      role="dialog"
      aria-modal="true"
      aria-label={`Galería de ${project.title}`}
      onClick={onClose}
    >
      <div className={s.dialog} onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className={s.closeBtn}
          aria-label="Cerrar galería"
          onClick={onClose}
        >
          <svg
            className={s.closeIcon}
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            aria-hidden="true"
          >
            <path d="M3 3l10 10M13 3L3 13" />
          </svg>
        </button>

        <div className={s.stage}>
          <MediaImage
            src={project.gallery[photoIndex]}
            alt={`${project.title} — vista ${photoIndex + 1}`}
            tone={tone + photoIndex}
            className={s.stageImg}
          />
          <div className={s.stageControls}>
            <span className={s.counter}>
              {formattedCurrent} / {formattedTotal}
            </span>
            <div className={s.navBtns}>
              <button
                type="button"
                className={s.navBtn}
                aria-label="Fotografía anterior"
                onClick={() => setPhotoIndex((i) => (i - 1 + total) % total)}
              >
                <ArrowLeft className={s.arrowIcon} />
              </button>
              <button
                type="button"
                className={s.navBtn}
                aria-label="Siguiente fotografía"
                onClick={() => setPhotoIndex((i) => (i + 1) % total)}
              >
                <ArrowRight className={s.arrowIcon} />
              </button>
            </div>
          </div>
        </div>

        <aside className={s.sidebar}>
          <div className={s.header}>
            <p className={s.category}>{project.category}</p>
            <h2 className={s.title}>{project.title}</h2>
            <p className={s.summary}>{project.summary}</p>
          </div>

          <dl className={s.specs}>
            <div className={s.specRow}>
              <dt className={s.specLabel}>Ubicación</dt>
              <dd className={s.specValue}>{project.location}</dd>
            </div>
            <div className={s.specRow}>
              <dt className={s.specLabel}>Superficie</dt>
              <dd className={s.specValue}>{project.area}</dd>
            </div>
            <div className={s.specRow}>
              <dt className={s.specLabel}>Año</dt>
              <dd className={s.specValue}>{project.year}</dd>
            </div>
            <div className={`${s.specRow} ${s.specRowFull}`}>
              <dt className={s.specLabel}>Alcance</dt>
              <dd className={s.specValue}>{project.scope}</dd>
            </div>
          </dl>

          <Link
            to={`/contacto?proyecto=${encodeURIComponent(project.id)}`}
            className={s.cta}
            onClick={onClose}
          >
            Cotizar proyecto similar
          </Link>
        </aside>
      </div>
    </div>
  );
}
