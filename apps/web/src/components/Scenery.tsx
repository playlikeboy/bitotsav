import { Component, type ReactNode, Suspense } from "react";

interface SceneryProps {
  children: ReactNode;
  /** What to show when the file cannot be fetched. Nothing, if the words around it say it all. */
  instead?: ReactNode;
}

/** Holds a drawing that loads by itself, and goes on without it when its file does not come. */
export class Scenery extends Component<SceneryProps, { hasFailed: boolean }> {
  override state = { hasFailed: false };

  static getDerivedStateFromError(): { hasFailed: boolean } {
    return { hasFailed: true };
  }

  override render(): ReactNode {
    const { children, instead = null } = this.props;
    return this.state.hasFailed ? instead : <Suspense fallback={null}>{children}</Suspense>;
  }
}
