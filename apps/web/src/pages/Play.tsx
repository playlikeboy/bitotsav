import { GameCards } from "../components/GameCards.tsx";
import { Page } from "../components/parts.tsx";
import { useMe } from "../lib/fest.ts";

export default function Play() {
  const { data: me } = useMe();
  return (
    <Page title="Play" lede={me?.xp ? `You have ${me.xp} XP from games and stamps.` : "Three games and a mural, for the gaps between events."}>
      <GameCards />
    </Page>
  );
}
