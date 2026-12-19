import { useCallback, useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ScrollToTop } from "./ScrollToTop";
import { Nav } from "./Nav";
import { Footer } from "./Footer";
import { Chatbot } from "./Chatbot";
import { DemoNoticeModal } from "./DemoNoticeModal";
import { Page, isIntroSeen } from "./Page";
import { ServicesPage } from "./ServicesPage";
import { PortfolioPage } from "./PortfolioPage";
import { ContactPage } from "./ContactPage";

let noticeDismissed = false;

function shouldRunIntro(pathname: string): boolean {
  if (typeof window === "undefined") return false;
  if (pathname !== "/") return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  return !isIntroSeen();
}

export function App() {
  const { pathname } = useLocation();
  const isHome = pathname === "/";

  const [noticeOpen, setNoticeOpen] = useState<boolean>(() => !noticeDismissed);
  const [homeTheme, setHomeTheme] = useState<"dark" | "light">("dark");
  const [introPending, setIntroPending] = useState<boolean>(() => shouldRunIntro(pathname));

  useEffect(() => {
    if (pathname === "/") {
      setIntroPending(shouldRunIntro(pathname));
    } else {
      setIntroPending(false);
      setHomeTheme("dark");
    }
  }, [pathname]);

  const handleExploreDemo = useCallback(() => {
    noticeDismissed = true;
    setNoticeOpen(false);
  }, []);

  const handleThemeChange = useCallback((next: "dark" | "light") => {
    setHomeTheme(next);
  }, []);

  const handleIntroEnd = useCallback(() => {
    setIntroPending(false);
  }, []);

  return (
    <>
      <ScrollToTop />
      <Nav theme={isHome ? homeTheme : "light"} reveal={isHome && introPending} />
      <Routes>
        <Route
          path="/"
          element={
            <Page
              paused={noticeOpen}
              onThemeChange={handleThemeChange}
              onIntroEnd={handleIntroEnd}
            />
          }
        />
        <Route path="/servicios" element={<ServicesPage />} />
        <Route path="/portafolio" element={<PortfolioPage />} />
        <Route path="/contacto" element={<ContactPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Footer />
      <Chatbot hidden={noticeOpen || (isHome && introPending)} />
      {noticeOpen && <DemoNoticeModal onExplore={handleExploreDemo} />}
    </>
  );
}
