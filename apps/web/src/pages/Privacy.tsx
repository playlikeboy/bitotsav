import { Link } from "react-router";
import { Page } from "../components/parts.tsx";
import { useNow } from "../lib/fest.ts";

export default function Privacy() {
  const { data: now } = useNow();
  const help = now?.settings.helpEmail;
  return (
    <Page title="Privacy" isNarrow lede="What we keep, why, who sees it and when it goes.">
      <div className="stack-l">
        <section className="stack">
          <h2>What we keep</h2>
          <ul className="bullets">
            <li>Your email, name, phone and college, and your roll number if you study at BIT Mesra.</li>
            <li>Your squad, the events it enters and its results. Squad names and results are public.</li>
            <li>When your night pass is scanned at the arena gate, and which way you went.</li>
            <li>If you turn on alerts, the address and key your browser gives us for them. This works without an account.</li>
            <li>Game scores and stamps. Boards show your first name and one initial.</li>
          </ul>
        </section>
        <section className="stack">
          <h2>What we do not keep</h2>
          <ul className="bullets">
            <li>Passwords. There are none.</li>
            <li>Your location. The map works it out on your phone and never sends it.</li>
            <li>
              The night pass list. We store a scrambled fingerprint of each hostel resident’s or guest’s email, which cannot be read back, to know who can make a pass.
            </li>
            <li>Advertising or tracking cookies. One cookie keeps you signed in.</li>
          </ul>
        </section>
        <section className="stack">
          <h2>Who sees it</h2>
          <p>
            Gate volunteers see your name and college when they scan you. Organisers see the leader’s phone number for squads in their event. Admins can look people up to
            fix passes, and those changes are logged.
          </p>
          <p>
            Cloudflare runs the servers, sends the sign-in emails and checks that sign-ins come from people. If you turn on alerts, Google, Apple or Mozilla carries them
            to your phone. They are encrypted on the way, so those companies cannot read them.
          </p>
        </section>
        <section className="stack">
          <h2>When it goes</h2>
          <p>
            Phone numbers, roll numbers, gate scans, the night pass list and alert addresses are erased 90 days after the fest. You can delete your whole account at any
            time from <Link to="/me">your details</Link>. If you had a pass, we keep its code and a scrambled fingerprint of your email until then, so that the gate can
            refuse it.
          </p>
          {help && (
            <p>
              Questions: <a href={`mailto:${help}`}>{help}</a>
            </p>
          )}
        </section>
      </div>
    </Page>
  );
}
