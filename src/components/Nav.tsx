import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { CONTENT } from "../content";
import s from "./Nav.module.css";

type NavProps = {
  theme: "dark" | "light";
  reveal?: boolean;
};

export function Nav({ theme, reveal = false }: NavProps) {
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  return (
    <nav
      className={s.nav}
      data-theme={theme}
      data-reveal={reveal ? "nav" : undefined}
      aria-label="Navegación principal"
    >
      <Link
        to="/"
        className={s.brand}
        aria-label={`${CONTENT.brand} inicio`}
        onClick={() => {
          if (pathname === "/") {
            window.scrollTo({ top: 0, behavior: "smooth" });
          }
        }}
      >
        {CONTENT.brand}
      </Link>

      <div className={s.pill}>
        {CONTENT.nav.links.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === "/"}
            className={({ isActive }) => (isActive ? `${s.link} ${s.linkActive}` : s.link)}
          >
            {item.label}
          </NavLink>
        ))}
      </div>

      <div className={s.rightGroup}>
        <Link to={CONTENT.nav.ctaTo} className={s.cta}>
          {CONTENT.nav.cta}
        </Link>

        <button
          type="button"
          className={menuOpen ? `${s.menuToggle} ${s.menuToggleOpen}` : s.menuToggle}
          aria-expanded={menuOpen}
          aria-controls="mobile-nav-menu"
          aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          <span className={s.menuLine} aria-hidden="true" />
          <span className={s.menuLine} aria-hidden="true" />
        </button>
      </div>

      {menuOpen && (
        <div id="mobile-nav-menu" className={s.mobileMenu}>
          {CONTENT.nav.links.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) =>
                isActive ? `${s.mobileLink} ${s.mobileLinkActive}` : s.mobileLink
              }
              onClick={() => setMenuOpen(false)}
            >
              {item.label}
            </NavLink>
          ))}
        </div>
      )}
    </nav>
  );
}
