# Ekko

Choose a saved game on Home (`/`) or visit the World as a guest at `/play`. Open a Challenge directly with `/play?level=6`. Time moves only when you do. Catch a ball in midair and send it back at the jar that threw it. **Other games** holds Dodgeball and the MOBA maps (the versus maps and the dungeon), and **Studio** is the workshop for units, levels, sound, type and the interface guide. Switching modes starts a fresh run; leave an online match before switching.

## Host or join

1. From a game's lobby, open **Play online**. The host chooses **New game**, public or private, and shares the displayed code.
2. Friends choose **Join** and enter that code, or **Play** to be matched into a public lobby.
3. The host assigns each human to Team A or Team B and sets each team's bot count.
4. Once both teams have a participant, the host chooses **Start match**. First to two round wins wins the match; the host advances between rounds.

| Match                  | Team A              | Team B            |
| ---------------------- | ------------------- | ----------------- |
| Humans versus humans   | Human(s), 0 bots    | Human(s), 0 bots  |
| Cooperate against bots | Both humans, 0 bots | Bots              |
| Mixed teams            | Human(s) and bots   | Human(s) and bots |

In Dodgeball, WASD moves, mouse aims, hold/release shoots the bow, 1/2 selects bow/bowl, and Space/Shift dashes. Online, Escape opens session controls while the match continues. Solo keeps its pause and difficulty flow. In the MOBA, right-click to move or attack, Q to fire, S to stop, and Space to centre the camera.

Press `` ` `` (the key above Tab) while playing to open the **Tuner**. Search for any value, pin it, and drag — or click the number to type. Tweaks stay in this browser until you reset them. When something feels better, **Share** opens a GitHub issue with what you changed so it can become the default; **Copy** puts the same JSON on the clipboard if you need to paste it yourself.

Settings are fixed during a match. New players join between matches. If a guest leaves, the match is cancelled and scores reset; if the host leaves, the session ends. Rejoining creates a fresh connection.

## Run locally

```sh
bun install
bun run dev --host 0.0.0.0
```

Open the displayed URL. Online play needs internet access for signaling and may need a TURN relay. See [network configuration](docs/network.md) and [verification](docs/verify.md).
