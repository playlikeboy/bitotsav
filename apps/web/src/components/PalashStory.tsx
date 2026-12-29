import { lazy, type RefObject, Suspense, useCallback, useRef, useState } from "react";
import { useIsStill } from "../lib/motion.ts";
import { useIsNear } from "../lib/near.ts";
import "../styles/film.css";

const loadScene = () => import("../film/PalashScene.tsx");
const PalashScene = lazy(loadScene);
const PalashStill = lazy(() => loadScene().then((scene) => ({ default: scene.PalashStill })));

/** What the tree is doing, from when, and the moment that shows it best in a still picture. */
const CHAPTERS = [
  { from: 0, still: 0, text: "All winter, the palash is an ordinary tree." },
  { from: 0.17, still: 0.34, text: "In spring it drops every leaf." },
  { from: 0.5, still: 0.64, text: "Then it flowers all at once, on bare wood." },
  { from: 0.77, still: 1, text: "From the hills around Ranchi, it looks as if the forest is burning." },
] as const;

const Heading = () => (
  <h2>
    This year:{" "}
    <span className="theme-word" lang="hi">
      जंगल की आग
    </span>
  </h2>
);

function StillStory({ isNear }: { isNear: boolean }) {
  return (
    <ol className="palash-stills">
      {CHAPTERS.map(({ from, still, text }) => (
        <li key={from}>
          <div className="palash-frame">
            <Suspense fallback={null}>{isNear && <PalashStill progress={still} />}</Suspense>
          </div>
          <p>{text}</p>
        </li>
      ))}
    </ol>
  );
}

function ScrolledStory({ isNear, section }: { isNear: boolean; section: RefObject<HTMLElement | null> }) {
  const [chapter, setChapter] = useState(0);
  const follow = useCallback((progress: number) => setChapter(CHAPTERS.findLastIndex(({ from }) => progress >= from)), []);
  return (
    <div className="palash-stage">
      <Suspense fallback={null}>{isNear && <PalashScene section={section} onProgress={follow} />}</Suspense>
      <div className="palash-words">
        <Heading />
        <ol>
          {CHAPTERS.map(({ from, text }, index) => (
            <li key={from} data-now={index === chapter || undefined}>
              {text}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/** Why the fest is called the forest on fire, told by one tree. It waits while the opening plays. */
export function PalashStory({ isWaiting }: { isWaiting: boolean }) {
  const section = useRef<HTMLElement>(null);
  const isNear = useIsNear(section) && !isWaiting;
  const isStill = useIsStill();
  return (
    <section ref={section} className={isStill ? "band" : "palash"}>
      {isStill ? (
        <div className="band-in">
          <Heading />
          <StillStory isNear={isNear} />
        </div>
      ) : (
        <ScrolledStory isNear={isNear} section={section} />
      )}
    </section>
  );
}
