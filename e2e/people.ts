interface Someone {
  email: string;
  name: string;
  role?: "crew" | "admin";
}

/**
 * Made-up people for the tests. Each spec has its own, so specs can run side by side.
 * Accounts ending in @bitmesra.ac.in count as BIT students, the others as visitors.
 */
export const PEOPLE = {
  admin: { email: "admin@example.com", name: "Test Admin", role: "admin" },
  crew: { email: "crew@example.com", name: "Test Crew", role: "crew" },
  crewOffline: { email: "crew-offline@example.com", name: "Test Crew Two", role: "crew" },
  crewCamera: { email: "crew-camera@example.com", name: "Test Crew Three", role: "crew" },
  crewBroken: { email: "crew-broken@example.com", name: "Test Crew Four", role: "crew" },
  gateOne: { email: "gate-one@bitmesra.ac.in", name: "Gate One" },
  gateTwo: { email: "gate-two@bitmesra.ac.in", name: "Gate Two" },
  gateThree: { email: "gate-three@bitmesra.ac.in", name: "Gate Three" },
  gateFour: { email: "gate-four@bitmesra.ac.in", name: "Gate Number Four" },
  misspelt: { email: "misspelt@bitmesra.ac.in", name: "Asha Kumarri" },
  mover: { email: "mover@bitmesra.ac.in", name: "Phone Mover" },
  leader: { email: "leader@bitmesra.ac.in", name: "Squad Leader" },
  friend: { email: "friend@bitmesra.ac.in", name: "Squad Friend" },
  outsider: { email: "outsider@example.com", name: "Other College" },
  attacker: { email: "attacker@bitmesra.ac.in", name: "<img src=x onerror=alert(1)>" },
  drummerOne: { email: "drum-one@bitmesra.ac.in", name: "Drummer One" },
  drummerTwo: { email: "drum-two@bitmesra.ac.in", name: "Drummer Two" },
  player: { email: "player@bitmesra.ac.in", name: "Map Player" },
  collector: { email: "collector@bitmesra.ac.in", name: "Stamp Collector" },
  promoted: { email: "promoted@bitmesra.ac.in", name: "New Volunteer" },
  offline: { email: "offline@bitmesra.ac.in", name: "No Signal" },
  leaver: { email: "leaver@bitmesra.ac.in", name: "Going Away" },
} as const satisfies Record<string, Someone>;

/** Set E2E_PORT to run two halves of the tests side by side. */
export const PORT = Number(process.env.E2E_PORT ?? 4788);
export const STATE_DIR = new URL(`.state/${PORT}/`, import.meta.url);
export const TOKENS_FILE = new URL("tokens.json", STATE_DIR);
