import { Link } from "react-router-dom";
import { CONTENT } from "../content";
import s from "./Footer.module.css";

export function Footer() {
  return (
    <footer className={s.footer}>
      <div className={s.inner}>
        <div className={s.brandCol}>
          <Link to="/" className={s.brand} aria-label={`${CONTENT.brand} inicio`}>
            {CONTENT.brand}
          </Link>
          <p className={s.credit}>
            {CONTENT.footer.creditPrefix}
            <a
              href={CONTENT.footer.creditLinkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={s.creditLink}
            >
              {CONTENT.footer.creditLinkLabel}
            </a>
          </p>
        </div>

        <nav className={s.links} aria-label="Pie de página">
          {CONTENT.nav.links.map((item) => (
            <Link key={item.to} to={item.to} className={s.link}>
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
