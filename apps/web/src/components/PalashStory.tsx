import { lazy, Suspense, useCallback, useRef, useState } from "react";
import { useIsStill } from "../lib/motion.ts";
import { useIsNear } from "../lib/near.ts";
import { Scenery } from "./Scenery.tsx";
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

interface ToldProps {
  isWaiting: boolean;
}

/** The same story in four pictures, or in words alone when the drawings cannot be loaded. */
function ToldInPictures({ isWaiting, hasPictures = true }: ToldProps & { hasPictures?: boolean }) {
  const section = useRef<HTMLElement>(null);
  const isNear = useIsNear(section) && !isWaiting;
  return (
    <section ref={section} className="band">
      <div className="band-in">
        <Heading />
        <ol className="palash-stills">
          {CHAPTERS.map(({ from, still, text }) => (
            <li key={from}>
              {hasPictures && (
                <div className="palash-frame">
                  <Suspense fallback={null}>{isNear && <PalashStill progress={still} />}</Suspense>
                </div>
              )}
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function ToldByScrolling({ isWaiting }: ToldProps) {
  const section = useRef<HTMLElement>(null);
  const isNear = useIsNear(section) && !isWaiting;
  const [chapter, setChapter] = useState(0);
  const follow = useCallback((progress: number) => setChapter(CHAPTERS.findLastIndex(({ from }) => progress >= from)), []);
  return (
    <section ref={section} className="palash">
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
    </section>
  );
}

/** Why the fest is called the forest on fire, told by one tree. It waits while the opening plays. */
export function PalashStory({ isWaiting }: ToldProps) {
  const isStill = useIsStill();
  return (
    <Scenery instead={<ToldInPictures isWaiting={isWaiting} hasPictures={false} />}>
      {isStill ? <ToldInPictures isWaiting={isWaiting} /> : <ToldByScrolling isWaiting={isWaiting} />}
    </Scenery>
  );
}
