import { useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { getLenis } from "../../utils/smoothScroll";
import { turnPage } from "../../utils/turnPage";
import { createSitePlan } from "./sitePlan";
import "./Hero.css";

gsap.registerPlugin(useGSAP, ScrollTrigger);

// The drafting grid: four bays and three rows (the middle one wider, to frame
// the title), a soft cross at every intersection, and the datum target in
// place of one of them.
const COLUMNS = Array.from({ length: 5 }, (_, i) => i / 4);
const ROWS = ["var(--bar)", "30%", "70%", "calc(100% - var(--foot))"];
const DATUM = { x: 0.75, y: "70%" };
const CROSSES = COLUMNS.flatMap((x) => ROWS.map((y) => [x, y])).filter(
  ([x, y]) => !(x === DATUM.x && y === DATUM.y),
);

// The wordmark's construction lines, in the drawing's own units (the SVG
// viewBox is 1000 × 330 and the word is set at 300).
const CAP = 44;
const X_HEIGHT = 100;
const BASELINE = 254;
const SVG_NS = "http://www.w3.org/2000/svg";

// The intro plays once per page load; a reload always starts at the top.
let introDone = false;
history.scrollRestoration = "manual";

const Hero = () => {
  const root = useRef(null);

  useGSAP(
    () => {
      const hero = root.current;
      const q = gsap.utils.selector(hero);
      const lenis = getLenis();
      const canvas = q(".hero__plan")[0];
      const drawing = q(".hero__drawing")[0];
      const outline = q(".hero__word--line")[0];
      const ink = q(".hero__word--ink")[0];
      const dot = q(".hero__dot")[0];
      const lensCircle = q(".hero__lens")[0];
      const plan = createSitePlan(canvas);

      const measure = () => plan.resize();
      measure();
      document.fonts.ready.then(measure);
      const observer = new ResizeObserver(measure);
      observer.observe(hero);

      // Mark up the set word: a hairline at every letter's edge, a cross where
      // the outer edges meet the cap line and the baseline, and the dot.
      const markUp = () => {
        const layer = q(".hero__marks")[0];
        layer.replaceChildren();
        const edges = Array.from({ length: outline.getNumberOfChars() }, (_, i) => outline.getExtentOfChar(i).x);
        const box = outline.getBBox();
        edges.push(box.x + box.width);
        edges.forEach((x) => {
          const line = document.createElementNS(SVG_NS, "line");
          line.setAttribute("class", "hero__edge");
          line.setAttribute("x1", x);
          line.setAttribute("x2", x);
          line.setAttribute("y1", 16);
          line.setAttribute("y2", 290);
          layer.append(line);
        });
        [edges[0], edges.at(-1)].forEach((x) =>
          [CAP, BASELINE].forEach((y) => {
            const tick = document.createElementNS(SVG_NS, "path");
            tick.setAttribute("class", "hero__tick");
            tick.setAttribute("d", `M${x - 9} ${y}H${x + 9}M${x} ${y - 9}V${y + 9}`);
            layer.append(tick);
          }),
        );
        dot.setAttribute("cx", box.x + box.width + 26);
      };

      // The pointer raises the land under it, and over the word it clears
      // the ink in a soft circle, showing the outline drawing underneath.
      const lens = { x: 0, y: 0, r: 0, tx: 0, ty: 0, on: false };
      const onMove = (e) => {
        if (e.pointerType !== "mouse") return;
        const box = hero.getBoundingClientRect();
        const x = e.clientX - box.left;
        const y = e.clientY - box.top;
        plan.state.pointer = { x, y, on: y >= 0 && y <= box.height };

        const area = drawing.getBoundingClientRect();
        lens.on =
          introDone &&
          e.clientX >= area.left &&
          e.clientX <= area.right &&
          e.clientY >= area.top &&
          e.clientY <= area.bottom;
        const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(drawing.getScreenCTM().inverse());
        lens.tx = p.x;
        lens.ty = p.y;
        if (lens.r < 1) {
          lens.x = p.x;
          lens.y = p.y;
        }
      };
      const onLeave = () => {
        plan.state.pointer = { ...plan.state.pointer, on: false };
        lens.on = false;
      };
      window.addEventListener("pointermove", onMove, { passive: true });
      document.documentElement.addEventListener("pointerleave", onLeave);

      // Draw only while the hero is on screen.
      let visible = true;
      ScrollTrigger.create({
        trigger: hero,
        start: "top bottom",
        end: "bottom top",
        onToggle: (self) => (visible = self.isActive),
      });
      const tick = (t) => {
        if (!visible) return;
        plan.draw(t);
        lens.x += (lens.tx - lens.x) * 0.22;
        lens.y += (lens.ty - lens.y) * 0.22;
        lens.r += ((lens.on ? 95 : 0) - lens.r) * 0.14;
        lensCircle.setAttribute("cx", lens.x);
        lensCircle.setAttribute("cy", lens.y);
        lensCircle.setAttribute("r", Math.max(0, lens.r));
      };
      gsap.ticker.add(tick);

      // The datum target turns slowly, all the time.
      gsap.to(q(".hero__datum-spin"), { rotation: 360, svgOrigin: "32 32", duration: 24, ease: "none", repeat: -1 });

      const cleanup = () => {
        gsap.ticker.remove(tick);
        observer.disconnect();
        plan.destroy();
        window.removeEventListener("pointermove", onMove);
        document.documentElement.removeEventListener("pointerleave", onLeave);
      };

      if (introDone) {
        plan.state.reveal = 1;
        document.fonts.ready.then(markUp);
        return cleanup;
      }

      // The intro, on a dark blueprint: the grid is ruled and the land
      // sketched; the word is set out on its guides, outlined, and inked; then
      // the page turns over to paper from the orange dot.
      document.documentElement.dataset.theme = "dark";
      lenis.scrollTo(0, { immediate: true });
      lenis.stop();
      document.documentElement.classList.add("is-intro");

      const skipEvents = ["pointerdown", "keydown", "wheel", "touchstart"];
      let tl = null;
      let alive = true;
      const skip = () => tl?.timeScale(4);
      const release = () => {
        skipEvents.forEach((type) => window.removeEventListener(type, skip));
        document.documentElement.classList.remove("is-intro");
        lenis.start();
      };
      skipEvents.forEach((type) => window.addEventListener(type, skip, { passive: true }));

      const vertical = q(".hero__line--v");
      const horizontal = q(".hero__line--h");
      gsap.set(vertical, { scaleY: 0 });
      gsap.set(horizontal, { scaleX: 0 });
      gsap.set(q(".hero__cross, .hero__datum, .hero__byline"), { autoAlpha: 0 });
      gsap.set(q(".hero__guide"), { scaleX: 0 });
      gsap.set(outline, { strokeDashoffset: 2400 });
      gsap.set(ink, { fillOpacity: 0 });
      gsap.set(dot, { scale: 0, transformOrigin: "50% 50%" });

      document.fonts.ready.then(() => {
        if (!alive) return;
        markUp();
        gsap.set(q(".hero__edge"), { scaleY: 0 });
        gsap.set(q(".hero__tick"), { autoAlpha: 0 });
        tl = gsap.timeline({
          onComplete: () => {
            introDone = true;
            release();
          },
        });
        tl
          // The grid is ruled: shrinking gaps, so it reads as one sweep.
          .to(vertical, { scaleY: 1, duration: 1.1, ease: "expo.inOut", stagger: { each: 0.08, ease: "power2.in" } }, 0)
          .to(horizontal, { scaleX: 1, duration: 1.1, ease: "expo.inOut", stagger: { each: 0.1, ease: "power2.in" } }, 0.1)
          .to(q(".hero__cross"), { autoAlpha: 1, duration: 0.5, stagger: { each: 0.03, from: "random" } }, 0.7)
          // The land is sketched while the grid settles.
          .to(plan.state, { reveal: 1, duration: 1.8, ease: "power1.inOut" }, 0.35)
          // The word is set out: guides, letter edges, registration crosses.
          .to(q(".hero__guide"), { scaleX: 1, duration: 1.1, ease: "expo.inOut", stagger: 0.08 }, 0.6)
          .to(q(".hero__edge"), { scaleY: 1, duration: 0.8, ease: "expo.out", stagger: 0.05 }, 1)
          .to(q(".hero__tick"), { autoAlpha: 1, duration: 0.4, stagger: 0.05 }, 1.4)
          // Outlined, then inked; the dot lands last.
          .to(outline, { strokeDashoffset: 0, duration: 1.6, ease: "power2.inOut" }, 1.1)
          .to(ink, { fillOpacity: 1, duration: 0.7, ease: "power2.out" }, 2.4)
          .to(dot, { scale: 1, duration: 0.6, ease: "back.out(2.5)" }, 2.7)
          .fromTo(q(".hero__byline"), { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.9, ease: "expo.out" }, 2.8)
          .to(q(".hero__datum"), { autoAlpha: 1, duration: 0.6 }, 2.8)
          // Then the blueprint turns over to paper.
          .call(
            () => {
              const box = dot.getBoundingClientRect();
              turnPage(false, box.left + box.width / 2, box.top + box.height / 2);
            },
            null,
            3.2,
          )
          .to({}, { duration: 0.9 });
      });

      return () => {
        alive = false;
        tl?.kill();
        release();
        cleanup();
      };
    },
    { scope: root },
  );

  return (
    <section id="prologue" className="hero" ref={root}>
      <canvas className="hero__plan" aria-hidden="true" />

      <div className="hero__grid wrap" aria-hidden="true">
        {COLUMNS.map((x) => (
          <span
            key={`v${x}`}
            className={`hero__line hero__line--v${x === 0 || x === 1 ? " is-frame" : ""}`}
            style={{ left: `${x * 100}%` }}
          />
        ))}
        {ROWS.map((y, i) => (
          <span
            key={`h${i}`}
            className={`hero__line hero__line--h${i === 0 || i === ROWS.length - 1 ? " is-frame" : ""}`}
            style={{ top: y }}
          />
        ))}
        {CROSSES.map(([x, y]) => (
          <span key={`c${x}-${y}`} className="hero__cross" style={{ left: `${x * 100}%`, top: y }} />
        ))}
        <svg className="hero__datum" viewBox="0 0 64 64" style={{ left: `${DATUM.x * 100}%`, top: DATUM.y }}>
          <path className="hero__datum-cross" d="M32 2V62M2 32H62" />
          <circle cx="32" cy="32" r="22" />
          <g className="hero__datum-spin">
            <circle cx="32" cy="32" r="14" strokeDasharray="2 4" />
            <path className="hero__datum-tip" d="M32 14V20" />
          </g>
          <circle className="hero__datum-dot" cx="32" cy="32" r="1.6" />
        </svg>
      </div>

      <h1 className="hero__title wrap">
        <svg className="hero__drawing" viewBox="0 0 1000 330" role="img" aria-label="Unsent">
          <defs>
            <radialGradient id="hero-lens-fade">
              <stop offset="0.82" stopColor="black" />
              <stop offset="1" stopColor="white" />
            </radialGradient>
            <mask id="hero-ink" maskUnits="userSpaceOnUse" x="-500" y="-300" width="2000" height="930">
              <rect x="-500" y="-300" width="2000" height="930" fill="white" />
              <circle className="hero__lens" r="0" fill="url(#hero-lens-fade)" />
            </mask>
          </defs>
          {[CAP, X_HEIGHT, BASELINE].map((y) => (
            <line key={y} className="hero__guide" x1="-3000" x2="4000" y1={y} y2={y} />
          ))}
          <g className="hero__marks" />
          <text className="hero__word hero__word--line" x="490" y={BASELINE} textAnchor="middle">
            Unsent
          </text>
          <text
            className="hero__word hero__word--ink"
            x="490"
            y={BASELINE}
            textAnchor="middle"
            mask="url(#hero-ink)"
            aria-hidden="true"
          >
            Unsent
          </text>
          <circle className="hero__dot" cx="900" cy="236" r="18" />
        </svg>
        <span className="hero__byline">Izaz Saputra, frontend developer</span>
      </h1>
    </section>
  );
};

export default Hero;
