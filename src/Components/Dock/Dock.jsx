import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { Moon, Sun } from "lucide-react";
import { getLenis } from "../../utils/smoothScroll";
import { turnPage } from "../../utils/turnPage";
import "./Dock.css";

gsap.registerPlugin(useGSAP, ScrollTrigger);

const NAV = [
  { label: "Work", href: "#samira-travel" },
  { label: "About", href: "#author" },
  { label: "Contact", href: "#epilogue" },
];

const scrollToSection = (e) => {
  e.preventDefault();
  getLenis().scrollTo(e.currentTarget.getAttribute("href"));
};

// The navigation lives in a pill at the bottom. It rises once the hero is
// mostly scrolled past, and drops away when you scroll back up to it.
const Dock = () => {
  const root = useRef(null);
  const [dark, setDark] = useState(false);

  useGSAP(() => {
    const dock = root.current;
    gsap.set(dock, { y: 120, autoAlpha: 0 });
    ScrollTrigger.create({
      trigger: "#prologue",
      start: "bottom 80%",
      onEnter: () => gsap.to(dock, { y: 0, autoAlpha: 1, duration: 0.6, ease: "expo.out", overwrite: true }),
      onLeaveBack: () => gsap.to(dock, { y: 120, autoAlpha: 0, duration: 0.35, ease: "power2.out", overwrite: true }),
    });
  });

  const toggleLights = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const next = document.documentElement.dataset.theme !== "dark";
    turnPage(next, box.left + box.width / 2, box.top + box.height / 2, () => flushSync(() => setDark(next)));
  };

  return (
    <nav ref={root} className="dock" aria-label="Sections">
      {NAV.map(({ label, href }) => (
        <a key={href} className="dock__link" href={href} onClick={scrollToSection}>
          {label}
        </a>
      ))}
      <span className="dock__divider" aria-hidden="true" />
      <button
        type="button"
        className="dock__lights"
        onClick={toggleLights}
        aria-pressed={dark}
        aria-label={dark ? "Turn the lights on" : "Turn the lights off"}
      >
        {dark ? <Sun size={17} strokeWidth={1.75} /> : <Moon size={17} strokeWidth={1.75} />}
      </button>
    </nav>
  );
};

export default Dock;
