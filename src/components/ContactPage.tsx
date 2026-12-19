import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { CONTENT } from "../content";
import { usePageSEO } from "../hooks/usePageSEO";
import s from "./ContactPage.module.css";

function mapFilterToType(category: string, types: string[]): string {
  if (category === "Interiorismo") {
    return types.find((t) => t.toLowerCase().includes("interiorismo")) ?? types[0];
  }
  if (category === "Residencial") {
    return types.find((t) => t.toLowerCase().includes("residencial")) ?? types[0];
  }
  return types.find((t) => t.toLowerCase().includes("vertical")) ?? types[0];
}

export function ContactPage() {
  usePageSEO(CONTENT.seo.contact);
  const { line1, line2, text, studio, form } = CONTENT.contact;
  const [searchParams] = useSearchParams();
  const projectParam = searchParams.get("proyecto");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [projectType, setProjectType] = useState(form.types[0]);
  const [message, setMessage] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!projectParam) return;
    const match = CONTENT.portfolio.projects.find((p) => p.id === projectParam);
    if (!match) return;
    setProjectType(mapFilterToType(match.filterCategory, form.types));
    setMessage(`Me interesa cotizar un proyecto similar a ${match.title}.`);
    setSubmitted(false);
  }, [projectParam, form.types]);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (honeypot.trim().length > 0) return;
    setSubmitted(true);
  };

  const handleReset = () => {
    setName("");
    setEmail("");
    setProjectType(form.types[0]);
    setMessage("");
    setHoneypot("");
    setSubmitted(false);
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

      <section className={s.grid} aria-label="Información y formulario de contacto">
        <aside className={s.studioCard}>
          <h2 className={s.studioTitle}>{studio.title}</h2>
          <dl className={s.details}>
            <div className={s.detailRow}>
              <dt className={s.detailLabel}>{studio.locationsLabel}</dt>
              <dd className={s.detailValue}>{studio.locations}</dd>
            </div>
            <div className={s.detailRow}>
              <dt className={s.detailLabel}>{studio.hoursLabel}</dt>
              <dd className={s.detailValue}>{studio.hours}</dd>
            </div>
            <div className={s.detailRow}>
              <dt className={s.detailLabel}>{studio.emailLabel}</dt>
              <dd className={s.detailValue}>
                <a className={s.emailLink} href={`mailto:${studio.email}`}>
                  {studio.email}
                </a>
              </dd>
            </div>
          </dl>
          <p className={s.studioNote}>{studio.note}</p>
        </aside>

        {submitted ? (
          <div className={s.confirmation} role="status">
            <h2 className={s.confirmTitle}>{form.successTitle}</h2>
            <p className={s.confirmText}>
              {form.successText}
              {name ? ` (${name} · ${projectType})` : ""}
            </p>
            <button type="button" className={s.submitBtn} onClick={handleReset}>
              {form.resetLabel}
            </button>
          </div>
        ) : (
          <form className={s.form} onSubmit={handleSubmit}>
            <input
              type="text"
              name="website"
              className={s.honeypot}
              aria-hidden="true"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
            />
            <div className={s.fieldRow}>
              <label className={s.field}>
                <span className={s.label}>{form.nameLabel}</span>
                <input
                  className={s.input}
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={form.namePlaceholder}
                />
              </label>

              <label className={s.field}>
                <span className={s.label}>{form.emailLabel}</span>
                <input
                  className={s.input}
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={form.emailPlaceholder}
                />
              </label>
            </div>

            <label className={s.field}>
              <span className={s.label}>{form.typeLabel}</span>
              <select
                className={s.select}
                value={projectType}
                onChange={(e) => setProjectType(e.target.value)}
              >
                {form.types.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </label>

            <label className={s.field}>
              <span className={s.label}>{form.messageLabel}</span>
              <textarea
                className={s.textarea}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={form.messagePlaceholder}
              />
            </label>

            <div className={s.actions}>
              <button type="submit" className={s.submitBtn}>
                {form.submitLabel}
              </button>
            </div>
          </form>
        )}
      </section>
    </main>
  );
}
