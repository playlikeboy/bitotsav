import { type ComponentType, lazy, Suspense } from "react";
import { createBrowserRouter, Outlet, useRouteError } from "react-router";
import { RouterProvider } from "react-router/dom";
import { Loading, Page } from "./components/parts.tsx";
import { Shell } from "./components/Shell.tsx";
import Home from "./pages/Home.tsx";

/** `ground` is the colour of the page while it loads, for a page that is dark all day. */
const page = (load: () => Promise<{ default: ComponentType }>, ground = "") => {
  const Lazy = lazy(load);
  return (
    <Suspense
      fallback={
        <div className={ground}>
          <div className="page">
            <Loading />
          </div>
        </div>
      }
    >
      <Lazy />
    </Suspense>
  );
};

function Crash() {
  const error = useRouteError();
  return (
    <Page title="This page broke" isNarrow>
      <div className="stack">
        <p>{error instanceof Error ? error.message : "Something went wrong on this page."}</p>
        <div className="row">
          <button type="button" className="btn" onClick={() => location.reload()}>
            Reload
          </button>
          <a href="/">Go to the home page</a>
        </div>
      </div>
    </Page>
  );
}

const router = createBrowserRouter([
  { path: "/crew", element: page(() => import("./pages/Crew.tsx")), errorElement: <Crash /> },
  { path: "/stage", element: page(() => import("./pages/Stage.tsx")), errorElement: <Crash /> },
  {
    element: <Shell />,
    children: [
      {
        element: <Outlet />,
        errorElement: <Crash />,
        children: [
          { path: "/", element: <Home /> },
          { path: "/events", element: page(() => import("./pages/Events.tsx")) },
          { path: "/events/:id", element: page(() => import("./pages/Event.tsx"), "on-deep") },
          { path: "/map", element: page(() => import("./pages/Map.tsx")) },
          { path: "/play", element: page(() => import("./pages/Play.tsx")) },
          { path: "/play/where", element: page(() => import("./pages/Where.tsx")) },
          { path: "/play/dhol", element: page(() => import("./pages/Dhol.tsx")) },
          { path: "/play/stamps", element: page(() => import("./pages/Stamps.tsx")) },
          { path: "/s/:code", element: page(() => import("./pages/StampClaim.tsx")) },
          { path: "/alerts", element: page(() => import("./pages/Alerts.tsx")) },
          { path: "/wall", element: page(() => import("./pages/Wall.tsx")) },
          { path: "/leaderboard", element: page(() => import("./pages/Leaderboard.tsx")) },
          { path: "/pass", element: page(() => import("./pages/Pass.tsx")) },
          { path: "/squad", element: page(() => import("./pages/Squad.tsx")) },
          { path: "/me", element: page(() => import("./pages/Me.tsx")) },
          { path: "/login", element: page(() => import("./pages/Login.tsx")) },
          { path: "/admin", element: page(() => import("./pages/Admin.tsx")) },
          { path: "/brand", element: page(() => import("./pages/Brand.tsx")) },
          { path: "/privacy", element: page(() => import("./pages/Privacy.tsx")) },
          { path: "*", element: page(() => import("./pages/NotFound.tsx")) },
        ],
      },
    ],
  },
]);

export const App = () => <RouterProvider router={router} />;
