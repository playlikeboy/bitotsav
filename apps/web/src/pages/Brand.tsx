import { Bloom, FEST_DAYS } from "../art/Bloom.tsx";
import { Logo } from "../art/Logo.tsx";
import { Page } from "../components/parts.tsx";
import "../styles/brand.css";
import "../styles/home.css";

const PAINTS = [
  { name: "Palash", hex: "#FF5A1F", use: "The main wall. Dark text on it, never white.", isDark: false },
  { name: "Kesar", hex: "#FF8A1F", use: "Middle petals", isDark: false },
  { name: "Haldi", hex: "#FFC61A", use: "Outer petals and highlights", isDark: false },
  { name: "Chhaal", hex: "#2A0D1C", use: "Letters, and the night wall", isDark: true },
  { name: "Aasman", hex: "#EEF4F6", use: "The day page", isDark: false },
  { name: "Sal", hex: "#1E6B45", use: "Yes, open, on now", isDark: true },
] as const;

const DOWNLOADS = [
  { file: "post.png", label: "Instagram post", width: 1080, height: 1350 },
  { file: "story.png", label: "Story or status", width: 1080, height: 1920 },
  { file: "event-post.png", label: "Blank post for your event", width: 1080, height: 1350 },
  { file: "profile.png", label: "Profile picture", width: 1080, height: 1080 },
  { file: "banner.png", label: "Wide banner", width: 1920, height: 640 },
] as const;

const Logos = () => (
  <section className="stack" aria-label="The logo">
    <div className="logo-walls">
      <figure>
        <div className="logo-wall on-palash">
          <Logo hasYear isCombed />
        </div>
        <figcaption className="muted">On palash. Use this one first.</figcaption>
      </figure>
      <figure>
        <div className="logo-wall logo-wall-day">
          <Logo hasYear isCombed />
        </div>
        <figcaption className="muted">On the page, by day or night</figcaption>
      </figure>
      <figure>
        <div className="logo-wall on-deep">
          <Logo hasYear isCombed />
        </div>
        <figcaption className="muted">On the night wall</figcaption>
      </figure>
    </div>
    <p>
      The word is Bitotsav in Hindi. Two of its vowel signs rise above the line, and here they are palash petals. The lines in them are cut the way Khovar painters comb a
      clay wall.
    </p>
    <ul className="bullets">
      <li>Leave space around it at least as tall as the year.</li>
      <li>Smaller than 160 pixels or 4 centimetres wide, use the plain logo without comb lines.</li>
      <li>On a photo, a T-shirt or anything in one colour, use the white or the dark logo.</li>
      <li>Do not recolour the petals, stretch the logo or add a shadow.</li>
    </ul>
  </section>
);

const Kit = () => (
  <section className="stack">
    <h2>Downloads</h2>
    <p>The kit has the logo in every version as SVG and PNG, the flowers, all the pictures below and an A3 poster to print.</p>
    <div className="row">
      <a href="/brand/bitotsav-2027-kit.zip" className="btn" download>
        Download the whole kit
      </a>
      <a href="/brand/poster-a3.pdf" className="btn btn-quiet">
        A3 poster (PDF)
      </a>
    </div>
    <ul className="kit">
      {DOWNLOADS.map(({ file, label, width, height }) => (
        <li key={file}>
          <a href={`/brand/${file}`} download={`bitotsav-2027-${file}`}>
            <img src={`/brand/${file}`} width={width} height={height} alt="" loading="lazy" />
            {label}
          </a>
        </li>
      ))}
    </ul>
  </section>
);

export default function Brand() {
  return (
    <Page title="Logo and theme" lede="Everything you need to make a Bitotsav 2027 poster, post or T-shirt that belongs with the rest.">
      <div className="stack-l">
        <Logos />
        <section className="stack">
          <h2>
            Jungle ki Aag,{" "}
            <span className="theme-word" lang="hi">
              जंगल की आग
            </span>
          </h2>
          <p>
            The forest on fire: another name for palash, the state flower of Jharkhand. Each day of the fest has its own stage of the flower. Use it on that day’s posters
            and wristbands.
          </p>
          <ol className="opening">
            {FEST_DAYS.map((day, index) => (
              <li key={day.stage}>
                <Bloom stage={day.stage} isCombed />
                <h3>
                  <span className="theme-word" lang="hi">
                    {day.hindi}
                  </span>{" "}
                  {day.name}
                </h3>
                <p className="muted">
                  Day {index + 1}, {day.means}
                </p>
              </li>
            ))}
          </ol>
        </section>
        <section className="stack">
          <h2>Colours</h2>
          <ul className="paints">
            {PAINTS.map(({ name, hex, use, isDark }) => (
              <li key={hex} className="paint" style={{ background: hex, color: isDark ? "#fff" : "#2a0d1c" }}>
                <strong>{name}</strong>
                <span>{hex}</span>
                <span className="small">{use}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="stack">
          <h2>Type</h2>
          <p className="type-sample">
            Anek{" "}
            <span className="theme-word" lang="hi">
              अनेक
            </span>
          </p>
          <p>
            One family for Hindi and English, free to use.{" "}
            <a href="https://fonts.google.com/specimen/Anek+Devanagari" rel="noreferrer">
              Get Anek Devanagari
            </a>
            . Headlines are ExtraBold and condensed. Text is Regular.
          </p>
        </section>
        <Kit />
      </div>
    </Page>
  );
}
