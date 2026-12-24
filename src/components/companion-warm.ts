import { RIG_ARTWORK } from "./companion-rig.ts";

// The painted atlases (about 460 KB) are first asked for by the first screen
// that shows a companion, which then draws empty circles until they arrive.
// Fetching them while Home sits idle means a game starts with them in hand.
// The images are kept so the browser keeps its copies too.
let warmed: HTMLImageElement[] | null = null;

function warm() {
  if (warmed) return;
  warmed = Object.values(RIG_ARTWORK).map(({ href }) => {
    const image = new Image();
    image.decoding = "async";
    image.fetchPriority = "low";
    image.src = href;
    return image;
  });
}

// Calls `then` once the page has painted its content, or two frames on where
// the browser does not report paints. Returns a way to stop waiting.
function afterFirstPaint(then: () => void): () => void {
  const painted = () =>
    performance.getEntriesByName("first-contentful-paint").length > 0;
  if (
    typeof PerformanceObserver === "function" &&
    PerformanceObserver.supportedEntryTypes?.includes("paint")
  ) {
    if (painted()) {
      then();
      return () => {};
    }
    const observer = new PerformanceObserver(() => {
      if (!painted()) return;
      observer.disconnect();
      then();
    });
    observer.observe({ type: "paint", buffered: true });
    return () => observer.disconnect();
  }
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(then);
  });
  return () => cancelAnimationFrame(frame);
}

// Waits until the page has loaded, painted and fetched its font, then for an
// idle moment, so the first paint and the first tap never share the
// connection with this. Returns a way to call it off, for a player who leaves
// Home first.
export function warmCompanionArtWhenIdle(): () => void {
  const connection = (
    navigator as {
      connection?: { saveData?: boolean; effectiveType?: string };
    }
  ).connection;
  // Not for someone saving data, or on a connection too slow to spare it.
  const sparing =
    connection?.saveData ||
    ["slow-2g", "2g"].includes(connection?.effectiveType ?? "");
  if (warmed || sparing || typeof Image !== "function") return () => {};
  let off = false;
  let cancel = () => {};
  const idle = () => {
    if (off) return;
    if (typeof requestIdleCallback === "function") {
      const id = requestIdleCallback(warm, { timeout: 4000 });
      cancel = () => cancelIdleCallback(id);
    } else {
      const id = setTimeout(warm, 1200);
      cancel = () => clearTimeout(id);
    }
  };
  const loaded = () => {
    window.removeEventListener("load", loaded);
    cancel = afterFirstPaint(() =>
      (document.fonts?.ready ?? Promise.resolve()).then(idle),
    );
  };
  if (document.readyState === "complete") loaded();
  else window.addEventListener("load", loaded);
  return () => {
    off = true;
    window.removeEventListener("load", loaded);
    cancel();
  };
}
