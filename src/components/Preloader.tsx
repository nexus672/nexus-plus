import { useEffect, useRef, type RefObject } from "react";
import gsap from "gsap";
import s from "./Preloader.module.css";

const COMP_W = 1920;
const COMP_H = 1080;
const PATH =
  "M919.486 547.507C899.916 481.274 1030.31 451.248 1074.72 498.165C1090.28 514.612 1103.31 591.523 1019.5 625.5" +
  "C927 663 762.922 637.74 788.275 514.612C804.037 438.067 910.59 386.617 961.741 377.257" +
  "C1088.06 354.142 1125.09 413.127 1153 440.379C1230.39 515.943 1236.2 660.976 992.431 730.647" +
  "C831.999 776.5 631.999 620.5 754 448.5";
const CENTER = { x: 958, y: 555 };
const RES = 0.5;
const BRUSH = 300;
const SWEEP = 1.2;
const RAMP = 0.35;
const WIPE_DELAY = 0.8;
const FOG_BLUR = 17.3;
const GRAIN_BLUR = 4.2;
const HAND_PAD_X = 276.9;
const HAND_PAD_Y = 66.2;

export type LoaderState = {
  loaded: number;
  ready: boolean;
  shown: number;
  expand: number;
};

type CompFit = { s: number; ox: number; oy: number };

function fitComp(w: number, h: number): CompFit {
  const s = Math.max(w / COMP_W, h / COMP_H);
  return { s, ox: (w - COMP_W * s) / 2, oy: (h - COMP_H * s) / 2 };
}

function smoothstep(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

function buildFogBase(
  bitmap: ImageBitmap,
  cw: number,
  ch: number,
  fit: CompFit,
  fogTint: string
): HTMLCanvasElement {
  const base = document.createElement("canvas");
  base.width = cw;
  base.height = ch;
  const ctx = base.getContext("2d");
  if (!ctx) return base;

  const hasFilter = "filter" in CanvasRenderingContext2D.prototype;
  const blurR = FOG_BLUR * fit.s * RES;
  const pad = 3 * blurR;

  const dw = cw + 2 * pad;
  const dh = ch + 2 * pad;
  const imgAspect = bitmap.width / bitmap.height;
  const dstAspect = dw / dh;
  let sx = 0;
  let sy = 0;
  let sw = bitmap.width;
  let sh = bitmap.height;
  if (imgAspect > dstAspect) {
    sw = bitmap.height * dstAspect;
    sx = (bitmap.width - sw) / 2;
  } else {
    sh = bitmap.width / dstAspect;
    sy = (bitmap.height - sh) / 2;
  }

  if (hasFilter) {
    ctx.filter = `blur(${blurR}px)`;
    ctx.drawImage(bitmap, sx, sy, sw, sh, -pad, -pad, dw, dh);
    ctx.filter = "none";
  } else {
    const tmp = document.createElement("canvas");
    tmp.width = Math.max(1, Math.round(dw / 12));
    tmp.height = Math.max(1, Math.round(dh / 12));
    const tctx = tmp.getContext("2d");
    if (tctx) {
      tctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, tmp.width, tmp.height);
      ctx.drawImage(tmp, -pad, -pad, dw, dh);
    }
  }

  ctx.fillStyle = fogTint;
  ctx.fillRect(0, 0, cw, ch);

  const grain = document.createElement("canvas");
  grain.width = cw;
  grain.height = ch;
  const gctx = grain.getContext("2d");
  if (gctx) {
    const img = gctx.createImageData(cw, ch);
    const data = img.data;
    for (let i = 0; i < data.length; i += 4) {
      if (Math.random() < 0.5) {
        data[i] = 255;
        data[i + 1] = 255;
        data[i + 2] = 255;
        data[i + 3] = 26;
      }
    }
    gctx.putImageData(img, 0, 0);

    const gBlur = GRAIN_BLUR * fit.s * RES;
    if (hasFilter) {
      ctx.filter = `blur(${gBlur}px)`;
      ctx.drawImage(grain, 0, 0);
      ctx.filter = "none";
    } else {
      const tmp = document.createElement("canvas");
      tmp.width = Math.max(1, Math.round(cw / 12));
      tmp.height = Math.max(1, Math.round(ch / 12));
      const tctx = tmp.getContext("2d");
      if (tctx) {
        tctx.drawImage(grain, 0, 0, tmp.width, tmp.height);
        ctx.drawImage(tmp, 0, 0, cw, ch);
      }
    }
  }

  return base;
}

type PreloaderProps = {
  nightBitmap: ImageBitmap | null;
  handUrl: string | null;
  start: boolean;
  w: RefObject<LoaderState>;
  onWiped: () => void;
  onCleared: () => void;
};

export function Preloader({
  nightBitmap,
  handUrl,
  start,
  w,
  onWiped,
  onCleared,
}: PreloaderProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const sceneWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const compRef = useRef<HTMLDivElement | null>(null);
  const handOuterRef = useRef<HTMLDivElement | null>(null);
  const counterValueRef = useRef<HTMLSpanElement | null>(null);
  const pathRef = useRef<SVGPathElement | null>(null);
  const wipedRef = useRef(false);
  const exitCtxRef = useRef<gsap.Context | null>(null);
  const onWipedRef = useRef(onWiped);
  const onClearedRef = useRef(onCleared);
  onWipedRef.current = onWiped;
  onClearedRef.current = onCleared;

  useEffect(() => {
    if (!start || !nightBitmap) return;
    const root = rootRef.current;
    const sceneWrap = sceneWrapRef.current;
    const canvas = canvasRef.current;
    const comp = compRef.current;
    const handOuter = handOuterRef.current;
    const pathEl = pathRef.current;
    if (!root || !sceneWrap || !canvas || !comp || !handOuter || !pathEl) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const fogTint =
      getComputedStyle(document.documentElement).getPropertyValue("--fog-tint").trim() ||
      "rgba(217, 217, 217, 0.15)";
    const path2d = new Path2D(PATH);
    const length = pathEl.getTotalLength();

    let f = fitComp(window.innerWidth, window.innerHeight);
    let fogBase: HTMLCanvasElement | null = null;

    const layout = () => {
      const W = window.innerWidth;
      const H = window.innerHeight;
      f = fitComp(W, H);
      comp.style.transform = `translate(${f.ox}px, ${f.oy}px) scale(${f.s})`;
      const cw = Math.round(W * RES);
      const ch = Math.round(H * RES);
      canvas.width = cw;
      canvas.height = ch;
      if (cw > 0 && ch > 0) {
        fogBase = buildFogBase(nightBitmap, cw, ch, f, fogTint);
      } else {
        fogBase = null;
      }
    };

    layout();
    window.addEventListener("resize", layout);

    const enterCtx = gsap.context(() => {
      gsap.fromTo(
        sceneWrap,
        { opacity: 0 },
        { opacity: 1, duration: 0.6, ease: "power1.out" }
      );
      gsap.fromTo(
        "[data-hand]",
        { y: 160, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.6, ease: "power2.out" }
      );
      gsap.fromTo(
        "[data-press]",
        { opacity: 0 },
        { opacity: 1, duration: 0.3, delay: 0.4, ease: "power1.out" }
      );
    }, root);

    const startTime = performance.now();
    let lastTime = startTime;
    let rafId = 0;

    const tick = (now: number) => {
      const svgPath = pathRef.current;
      if (!svgPath) return;

      const dt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      const elapsed = (now - startTime) / 1000;
      const state = w.current;

      if (elapsed >= WIPE_DELAY && !wipedRef.current) {
        const wipeElapsed = elapsed - WIPE_DELAY;
        const ramp = Math.min(1, wipeElapsed / RAMP);
        const speed = ramp / SWEEP;
        const cap = state.ready ? 1 : state.loaded * 0.9;
        state.shown = Math.max(state.shown, Math.min(state.shown + speed * dt, cap));
      }

      if (counterValueRef.current) {
        counterValueRef.current.textContent = `${String(Math.round(state.shown * 100)).padStart(2, "0")}%`;
      }

      const drawn = state.shown * length;
      const p = svgPath.getPointAtLength(drawn);
      handOuter.style.transform = `translate(${p.x - HAND_PAD_X}px, ${p.y - HAND_PAD_Y}px)`;

      if (canvas.width > 0 && canvas.height > 0 && fogBase) {
        const e = state.expand;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalCompositeOperation = "source-over";
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(fogBase, 0, 0, canvas.width, canvas.height);
        if (drawn > 0.5) {
          const k = f.s * e * RES;
          ctx.setTransform(
            k,
            0,
            0,
            k,
            (f.ox + f.s * CENTER.x * (1 - e)) * RES,
            (f.oy + f.s * CENTER.y * (1 - e)) * RES
          );
          ctx.globalCompositeOperation = "destination-out";
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.lineWidth = BRUSH * (0.35 + 0.65 * smoothstep(state.shown / 0.2));
          ctx.setLineDash([drawn, length + 1]);
          ctx.shadowColor = "#000";
          ctx.shadowBlur = GRAIN_BLUR * 2 * k;
          ctx.stroke(path2d);
          ctx.setLineDash([]);
          ctx.shadowBlur = 0;
        }
      }

      if (state.ready && state.shown >= 1 && !wipedRef.current) {
        wipedRef.current = true;
        onWipedRef.current();
        exitCtxRef.current = gsap.context(() => {
          const tl = gsap.timeline();
          tl.to("[data-hand]", { y: "+=900", duration: 0.55, ease: "power2.in" }, 0);
          tl.to("[data-counter]", { opacity: 0, duration: 0.35, ease: "power1.in" }, 0.1);
          tl.fromTo(
            state,
            { expand: 1 },
            {
              expand: 7,
              duration: 0.7,
              ease: "power2.in",
              onComplete: () => {
                onClearedRef.current();
              },
            },
            0.3
          );
        }, root);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", layout);
      enterCtx.revert();
      exitCtxRef.current?.revert();
      exitCtxRef.current = null;
    };
  }, [start, nightBitmap, w]);

  return (
    <div ref={rootRef} className={s.preloader} aria-hidden="true">
      <div ref={sceneWrapRef} className={s.sceneWrap}>
        <canvas ref={canvasRef} className={s.fog} />
        <div ref={compRef} className={s.comp}>
          <div ref={handOuterRef} className={s.handOuter}>
            <div className={s.handInner} data-hand="">
              {handUrl && <img className={s.handImg} src={handUrl} alt="" />}
              <span className={s.press} data-press="" />
            </div>
          </div>
        </div>
      </div>

      <p className={s.counter} data-counter="">
        [
        <span ref={counterValueRef} className={s.counterValue}>
          00%
        </span>
        ]
      </p>

      <svg className={s.hiddenSvg} aria-hidden="true">
        <path ref={pathRef} d={PATH} />
      </svg>
    </div>
  );
}
