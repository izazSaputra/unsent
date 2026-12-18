// Turn the page over (dark blueprint ↔ light paper) in a circle from (x, y).
export function turnPage(dark, x, y, apply) {
  const set = () => {
    apply?.();
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  };
  if (!document.startViewTransition) {
    set();
    return;
  }
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.startViewTransition(set).ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
      { duration: 900, easing: "cubic-bezier(0.65, 0, 0.35, 1)", pseudoElement: "::view-transition-new(root)" },
    );
  });
}
