import { Link } from "react-router";
import { Empty, Page } from "../components/parts.tsx";

export default function NotFound() {
  return (
    <Page title="No such page" isNarrow>
      <Empty species="deer">
        <p>The link may be old, or an event may have been renamed.</p>
        <Link to="/events">See all events</Link>
      </Empty>
    </Page>
  );
}
