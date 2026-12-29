import { metresText, type Route, type Spot, stepText, type Turn } from "@bitotsav/shared";
import { Icon, type IconName } from "../icons.tsx";

export const TURN_ICONS: Record<Turn, IconName> = {
  start: "turn-on",
  left: "turn-left",
  right: "turn-right",
  "bear-left": "bear-left",
  "bear-right": "bear-right",
  "keep-left": "keep-left",
  "keep-right": "keep-right",
  back: "turn-back",
  arrive: "map",
  "arrive-left": "map",
  "arrive-right": "map",
};

interface StepListProps {
  route: Route;
  /** Name of the place at the end. */
  place: string;
  /** The step people are on their way to, while they walk. */
  next?: number;
  onShow: (at: Spot) => void;
}

/** Each step shows its spot on the map when tapped. */
export const StepList = ({ route, place, next, onShow }: StepListProps) => (
  <ol className="steps">
    {route.steps.map((step, index) => (
      <li key={step.along} className={next !== undefined && index < next ? "step-done" : ""}>
        <button type="button" aria-current={index === next ? "step" : undefined} onClick={() => onShow(step.at)}>
          <Icon name={TURN_ICONS[step.turn]} />
          <span>{stepText(route, index, place)}</span>
          {step.metres > 0 && <span className="muted nowrap">{metresText(step.metres)}</span>}
        </button>
      </li>
    ))}
  </ol>
);
