import { Component, type ReactNode, Suspense } from "react";

/**
 * Holds a drawing that loads by itself. The words around it say everything it says, so when its
 * file cannot be fetched the page goes on without it.
 */
export class Scenery extends Component<{ children: ReactNode }, { hasFailed: boolean }> {
  override state = { hasFailed: false };

  static getDerivedStateFromError(): { hasFailed: boolean } {
    return { hasFailed: true };
  }

  override render(): ReactNode {
    return this.state.hasFailed ? null : <Suspense fallback={null}>{this.props.children}</Suspense>;
  }
}
