import { type RefObject, useEffect, useState } from "react";

/** True from one screen before the target comes into view. Large drawings are not loaded until then. */
export function useIsNear(target: RefObject<Element | null>): boolean {
  const [isNear, setIsNear] = useState(false);
  useEffect(() => {
    if (!target.current) return undefined;
    const sight = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setIsNear(true);
        sight.disconnect();
      },
      { rootMargin: "100% 0px" },
    );
    sight.observe(target.current);
    return () => sight.disconnect();
  }, [target]);
  return isNear;
}
