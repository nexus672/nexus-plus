import { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { CONTENT } from "../content";
import { usePageSEO } from "../hooks/usePageSEO";
import { bakePair } from "../lib/scene";
import { loadImage } from "../lib/loadImages";
import { Scene } from "./Scene";
import { Preloader, type LoaderState } from "./Preloader";
import { Hero } from "./Hero";
import { Clarity } from "./Clarity";
import { RING_LENGTH, RING_TARGET } from "./LensCard";

const HAND_URL = "/hand.webp";

let introSeen = false;
export function isIntroSeen(): boolean {
  return introSeen;
}

// Module-level caches so React StrictMode's double mount doesn't restart the GPU bake or hand download.
let handPromise: Promise<Blob> | null = null;
let handProgress = 0;
const handListeners = new Set<(p: number) => void>();

let bakeCache: { night: Promise<Blob>; day: Promise<Blob> } | null = null;
let bakeProgress = 0;
const bakeListeners = new Set<(p: number) => void>();

function getHand(onProgress: (p: number) => void): {
  promise: Promise<Blob>;
  unsubscribe: () => void;
} {
  handListeners.add(onProgress);
  if (!handPromise) {
    handPromise = loadImage(HAND_URL, (p) => {
      handProgress = Math.max(handProgress, p);
      handListeners.forEach((fn) => fn(handProgress));
    });
  } else {
    onProgress(handProgress);
  }
  return {
    promise: handPromise,
    unsubscribe: () => {
      handListeners.delete(onProgress);
    },
  };
}

function getBake(onProgress: (p: number) => void): {
  pair: { night: Promise<Blob>; day: Promise<Blob> };
  unsubscribe: () => void;
} {
  bakeListeners.add(onProgress);
  if (!bakeCache) {
    bakeCache = bakePair(CONTENT.art, (p) => {
      bakeProgress = Math.max(bakeProgress, p);
      bakeListeners.forEach((fn) => fn(bakeProgress));
    });
  } else {
    onProgress(bakeProgress);
  }
  return {
    pair: bakeCache,
    unsubscribe: () => {
      bakeListeners.delete(onProgress);
    },
  };
}

function loadFonts(): Promise<void> {
  return Promise.all([
    document.fonts.load('400 1em "Geist"'),
    document.fonts.load('500 1em "Geist"'),
    document.fonts.load('italic 400 1em "Instrument Serif"'),
  ]).then(() => undefined);
}

type PageProps = {
  paused?: boolean;
  onThemeChange: (theme: "dark" | "light") => void;
  onIntroEnd: () => void;
};

export function Page({ paused = false, onThemeChange, onIntroEnd }: PageProps) {
  usePageSEO(CONTENT.seo.home);
  const [reduced] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
  const [skipIntro] = useState(() => reduced || introSeen);
  const [nightUrl, setNightUrl] = useState<string | null>(null);
  const [dayUrl, setDayUrl] = useState<string | null>(null);
  const [handUrl, setHandUrl] = useState<string | null>(null);
  const [nightBitmap, setNightBitmap] = useState<ImageBitmap | null>(null);
  const [started, setStarted] = useState(false);
  const [sceneVisible, setSceneVisible] = useState(false);
  const [failed, setFailed] = useState(false);
  const [wiped, setWiped] = useState(false);
  const [cleared, setCleared] = useState(false);

  const wRef = useRef<LoaderState>({ loaded: 0, ready: false, shown: 0, expand: 1 });
  const sceneRef = useRef<HTMLDivElement | null>(null);
  const clarityRef = useRef<HTMLElement | null>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const handleWiped = useCallback(() => {
    introSeen = true;
    setWiped(true);
  }, []);

  const handleCleared = useCallback(() => {
    setCleared(true);
    document.documentElement.style.overflow = "";
    onIntroEnd();
  }, [onIntroEnd]);

  // M0 · Loading + reduced motion / repeat-visit / fallback reveal
  useEffect(() => {
    history.scrollRestoration = "manual";
    window.scrollTo(0, 0);

    let stale = false;
    const urls: string[] = [];
    let bitmap: ImageBitmap | null = null;
    let fallbackCtx: gsap.Context | null = null;

    const revealInstant = (duration = 0.4) => {
      if (stale || pausedRef.current) return;
      if (sceneRef.current) sceneRef.current.style.setProperty("--sun", "1");
      setSceneVisible(true);
      document.documentElement.style.overflow = "";
      fallbackCtx = gsap.context(() => {
        gsap.to('[data-reveal]:not([data-reveal^="clarity"])', {
          opacity: 1,
          duration,
          ease: "power1.out",
        });
      });
    };

    let handP = handProgress;
    let bakeP = bakeProgress;
    const updateLoaded = () => {
      const total = (handP + 2 * bakeP) / 3;
      wRef.current.loaded = Math.max(wRef.current.loaded, total);
    };
    updateLoaded();

    const bake = getBake((p) => {
      bakeP = p;
      updateLoaded();
    });

    const fontsP = loadFonts().catch(() => undefined);
    let didFail = false;

    const handleFailure = (err: unknown) => {
      if (didFail) return;
      didFail = true;
      console.error(err);
      if (stale) return;
      setFailed(true);
      onIntroEnd();
      void fontsP.then(() => {
        revealInstant(0.4);
      });
    };

    if (skipIntro) {
      if (!pausedRef.current) {
        document.documentElement.style.overflow = "";
        if (sceneRef.current) sceneRef.current.style.setProperty("--sun", "1");
        revealInstant(reduced ? 0.4 : 0.35);
      }
      onIntroEnd();

      void Promise.all([bake.pair.day, fontsP])
        .then(async ([dBlob]) => {
          if (stale) return;
          const dUrl = URL.createObjectURL(dBlob);
          urls.push(dUrl);
          const img = new Image();
          img.src = dUrl;
          await img.decode();
          if (stale) return;
          setDayUrl(dUrl);
          wRef.current.ready = true;
        })
        .catch((err) => {
          if (!stale) handleFailure(err);
        });

      return () => {
        stale = true;
        bake.unsubscribe();
        fallbackCtx?.revert();
        urls.forEach((u) => URL.revokeObjectURL(u));
        document.documentElement.style.overflow = "";
      };
    }

    document.documentElement.style.overflow = "hidden";
    const hand = getHand((p) => {
      handP = p;
      updateLoaded();
    });

    void Promise.all([hand.promise, bake.pair.night])
      .then(async ([hBlob, nBlob]) => {
        if (stale) return;
        const hUrl = URL.createObjectURL(hBlob);
        const nUrl = URL.createObjectURL(nBlob);
        urls.push(hUrl, nUrl);

        const bmp = await createImageBitmap(nBlob);
        if (stale) {
          bmp.close();
          return;
        }
        bitmap = bmp;
        setHandUrl(hUrl);
        setNightUrl(nUrl);
        setNightBitmap(bmp);
        setStarted(true);
        setSceneVisible(true);
      })
      .catch(handleFailure);

    void Promise.all([hand.promise, bake.pair.day, fontsP])
      .then(async ([, dBlob]) => {
        if (stale) return;
        const dUrl = URL.createObjectURL(dBlob);
        urls.push(dUrl);
        const img = new Image();
        img.src = dUrl;
        await img.decode();
        if (stale) return;
        setDayUrl(dUrl);
        wRef.current.ready = true;
      })
      .catch((err) => {
        if (!stale) handleFailure(err);
      });

    return () => {
      stale = true;
      hand.unsubscribe();
      bake.unsubscribe();
      fallbackCtx?.revert();
      urls.forEach((u) => URL.revokeObjectURL(u));
      bitmap?.close();
      document.documentElement.style.overflow = "";
    };
  }, [skipIntro, reduced, onIntroEnd]);

  // Reveal hero when modal closes under skipIntro or failure
  useEffect(() => {
    if (paused || (!skipIntro && !failed)) return;
    if (sceneRef.current) sceneRef.current.style.setProperty("--sun", "1");
    setSceneVisible(true);
    document.documentElement.style.overflow = "";
    const ctx = gsap.context(() => {
      gsap.to('[data-reveal]:not([data-reveal^="clarity"])', {
        opacity: 1,
        duration: reduced ? 0.4 : 0.35,
        ease: "power1.out",
      });
    });
    return () => {
      ctx.revert();
    };
  }, [paused, skipIntro, failed, reduced]);

  // M2 · Intro timeline (keyed ONLY on wiped so unmounting Preloader never reverts it)
  useEffect(() => {
    if (!wiped) return;
    const ctx = gsap.context(() => {
      const ringEl = document.querySelector<SVGCircleElement>("[data-ring]");
      const glowEl = document.querySelector<HTMLElement>("[data-glow]");
      const navEl = document.querySelector<HTMLElement>('[data-reveal="nav"]');
      const sceneEl = sceneRef.current;

      if (ringEl) {
        ringEl.setAttribute("stroke-dasharray", `0 ${RING_LENGTH}`);
      }

      const tl = gsap.timeline();

      if (navEl) {
        tl.fromTo(
          navEl,
          { opacity: 0, filter: "blur(8px)" },
          {
            opacity: 1,
            filter: "blur(0px)",
            duration: 0.5,
            ease: "power2.out",
            clearProps: "filter",
          },
          0.2
        );
      }

      tl.fromTo(
        '[data-reveal="eyebrow"]',
        { opacity: 0, filter: "blur(8px)" },
        {
          opacity: 1,
          filter: "blur(0px)",
          duration: 0.55,
          ease: "power2.out",
          clearProps: "filter",
        },
        0.65
      );

      tl.set('[data-reveal="headline"]', { opacity: 1 }, 0.75);
      const heroLines = document.querySelectorAll('[data-reveal="headline"] [data-line]');
      heroLines.forEach((line) => {
        tl.fromTo(
          line.querySelectorAll("[data-char]"),
          { opacity: 0, filter: "blur(18px)", xPercent: -30 },
          {
            opacity: 1,
            filter: "blur(0px)",
            xPercent: 0,
            duration: 0.8,
            ease: "power2.out",
            stagger: 0.035,
            clearProps: "filter,transform",
          },
          0.75
        );
      });

      tl.fromTo(
        '[data-reveal="lead"]',
        { opacity: 0, filter: "blur(10px)" },
        {
          opacity: 1,
          filter: "blur(0px)",
          duration: 0.6,
          ease: "power2.out",
          clearProps: "filter",
        },
        1.3
      );

      tl.fromTo(
        '[data-reveal="demo"]',
        { opacity: 0, filter: "blur(10px)" },
        {
          opacity: 1,
          filter: "blur(0px)",
          duration: 0.6,
          ease: "power2.out",
          clearProps: "filter",
        },
        1.5
      );

      if (glowEl) {
        tl.fromTo(
          glowEl,
          { opacity: 0 },
          { opacity: 1, duration: 0.45, ease: "power1.out" },
          1.6
        );
        tl.fromTo(
          glowEl,
          { opacity: 1 },
          { opacity: 0, duration: 0.9, ease: "power1.inOut", immediateRender: false },
          2.05
        );
      }

      if (sceneEl) {
        tl.fromTo(
          sceneEl,
          { "--sun": 0 },
          { "--sun": 1, duration: 1.1, ease: "power2.inOut" },
          1.75
        );
      }

      tl.fromTo(
        '[data-reveal="card"]',
        { opacity: 0, filter: "blur(10px)", yPercent: 6 },
        {
          opacity: 1,
          filter: "blur(0px)",
          yPercent: 0,
          duration: 0.7,
          ease: "power2.out",
          clearProps: "filter,transform",
        },
        1.9
      );

      tl.fromTo(
        '[data-reveal="discover"]',
        { opacity: 0, filter: "blur(10px)" },
        {
          opacity: 1,
          filter: "blur(0px)",
          duration: 0.6,
          ease: "power2.out",
          clearProps: "filter",
        },
        1.95
      );

      if (ringEl) {
        const progress = { v: 0 };
        tl.to(
          progress,
          {
            v: RING_TARGET,
            duration: 1.2,
            ease: "power2.out",
            onUpdate: () => {
              ringEl.setAttribute(
                "stroke-dasharray",
                `${(RING_LENGTH * progress.v) / 100} ${RING_LENGTH}`
              );
            },
          },
          2.1
        );
      }
    });

    return () => {
      ctx.revert();
    };
  }, [wiped]);

  // M3 · Nav theme + M4 · Section 2 reveal
  useEffect(() => {
    let rafId = 0;
    let revealed = false;
    const observers: IntersectionObserver[] = [];
    const ctx = gsap.context(() => {});

    const triggerClarity = (section: HTMLElement) => {
      if (revealed) return;
      revealed = true;

      if (reduced) {
        ctx.add(() => {
          gsap.to('[data-reveal^="clarity"]', {
            opacity: 1,
            duration: 0.4,
            ease: "power1.out",
          });
        });
        return;
      }

      ctx.add(() => {
        const tl = gsap.timeline();
        const headline = section.querySelector('[data-reveal="clarity-headline"]');
        if (headline) {
          tl.set(headline, { opacity: 1 }, 0);
          headline.querySelectorAll("[data-line]").forEach((line) => {
            tl.fromTo(
              line.querySelectorAll("[data-char]"),
              { opacity: 0, filter: "blur(18px)", xPercent: -30 },
              {
                opacity: 1,
                filter: "blur(0px)",
                xPercent: 0,
                duration: 0.8,
                ease: "power2.out",
                stagger: 0.035,
                clearProps: "filter,transform",
              },
              0
            );
          });
        }

        const text = section.querySelector('[data-reveal="clarity-text"]');
        if (text) {
          tl.fromTo(
            text,
            { opacity: 0, filter: "blur(10px)" },
            {
              opacity: 1,
              filter: "blur(0px)",
              duration: 0.6,
              ease: "power2.out",
              clearProps: "filter",
            },
            0.45
          );
        }

        const cards = section.querySelectorAll<HTMLElement>('[data-reveal="clarity-card"]');
        let visibleIdx = 0;
        cards.forEach((card) => {
          if (card.getBoundingClientRect().top < window.innerHeight) {
            const delay = 0.6 + visibleIdx * 0.2;
            visibleIdx++;
            tl.fromTo(
              card,
              { opacity: 0, y: 40 },
              { opacity: 1, y: 0, duration: 0.7, ease: "power2.out" },
              delay
            );
          } else {
            const io = new IntersectionObserver(
              (entries) => {
                entries.forEach((entry) => {
                  if (entry.isIntersecting) {
                    io.unobserve(entry.target);
                    ctx.add(() => {
                      gsap.fromTo(
                        entry.target,
                        { opacity: 0, y: 40 },
                        { opacity: 1, y: 0, duration: 0.7, ease: "power2.out" }
                      );
                    });
                  }
                });
              },
              { threshold: 0.1 }
            );
            io.observe(card);
            observers.push(io);
          }
        });
      });
    };

    const check = () => {
      rafId = 0;
      const section = clarityRef.current;
      if (!section) return;
      const isLight = section.getBoundingClientRect().top <= window.innerHeight * 0.1;
      onThemeChange(isLight ? "light" : "dark");
      if (isLight && !revealed) {
        triggerClarity(section);
      }
    };

    const onScrollOrResize = () => {
      if (!rafId) rafId = requestAnimationFrame(check);
    };

    check();
    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize);

    return () => {
      window.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
      if (rafId) cancelAnimationFrame(rafId);
      observers.forEach((io) => io.disconnect());
      ctx.revert();
    };
  }, [reduced, onThemeChange]);

  return (
    <>
      <Scene
        rootRef={sceneRef}
        clarityRef={clarityRef}
        nightUrl={nightUrl}
        dayUrl={dayUrl}
        visible={sceneVisible && !paused}
      />
      <main>
        <Hero />
        <Clarity sectionRef={clarityRef} />
      </main>
      {!paused && !skipIntro && !failed && !cleared && (
        <Preloader
          nightBitmap={nightBitmap}
          handUrl={handUrl}
          start={started}
          w={wRef}
          onWiped={handleWiped}
          onCleared={handleCleared}
        />
      )}
    </>
  );
}
