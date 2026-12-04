# Rostfront · Outpost 07

[**Play Rostfront on GitHub Pages**](https://ratfury.github.io/rostfront-public/) · [Explore Mars](https://ratfury.github.io/rostfront-public/mars-explorer.html)

<img src="assets/kampfmech.webp" alt="Rostfront combat mech" width="144" align="right">

Rostfront is a real-time strategy game set in a Martian mining sector. You command alien robots directed by an unknown power. As you take over the facility, the human crew flees to an orbital supply ship and leaves autonomous combat robots behind to defend the mines, railway, and power grid.

The game runs in a desktop or mobile browser. The interface supports English, German, Spanish, French, and Simplified Chinese. Use the sound toggle to mute effects and radio chatter.

## Getting started

1. **Establish a base.** Move the construction mech to clear ground, select **Deploy construction yard**, and confirm the site. Send the scout ahead to survey iron and mineral deposits.
2. **Build your economy.** Start with a solar array, then connect mines and build a workshop. Watch the power readout as you produce units and add buildings. Select a failed solar array to repair it.
3. **Secure the sector.** Produce combat units, clear the sentries, and hold the area around Relay 07. Capturing the relay triggers the human evacuation. Defend it until the freighter departs.

For mining farther from the yard, select the yard after building a workshop and place a **Mining outpost** near surveyed deposits. Pipes stay on their side of the railway. Select a harvester and click the outpost to start a recurring delivery route back to the yard.

## Controls

| Action | Input |
| --- | --- |
| Select a unit or building | Click or tap it |
| Select several units | Drag a selection box |
| Move the selection | Click or tap the ground, or use `WASD` or the arrow keys |
| Give a fire order | Press `F` or click **Fire order**, then choose a target |
| Set a patrol | Press `P` or click **Patrol**, then choose the two endpoints |
| Pan the map | Click, tap, or drag on the minimap. Arrow keys pan while the minimap has focus. |
| Cancel an action or clear the selection | Press `Esc` |

Combat units and powered watchtowers fire automatically at targets in range with a clear line of sight. Select a watchtower to see its upgrade options. A moving train can run over troops on foot. A collision with a vehicle damages both the vehicle and the train.

## Campaign

| Mission | Objective |
| --- | --- |
| **01 · Outpost 07** | Build a base, capture Relay 07, and survive the counterattack during the human evacuation. |
| **02 · Behind the Bulkhead** | Secure both station platforms and repel two waves of human defense robots. Engineers can repair the sabotaged track. |
| **03 · The Solar Farm** | Use engineers to capture three substations while human reinforcements try to retake the facility. Each secured site adds three units of power to your grid. |

## Development and publishing

Open [`index.html`](index.html) directly in a modern browser for local development. The game uses HTML, CSS, vanilla JavaScript, and Canvas. Local play from the source checkout requires no installation.

Publishing requires Node.js (20.9+ on the 20.x line, or 22+), npm, Git, and rsync. Install the build dependencies from the lockfile with `npm ci`. The publishing checkout must have a clean `main` branch.

```sh
npm ci
./deploy.sh
```

The deploy script builds the files in a temporary directory. It minifies HTML and CSS and obfuscates and minifies the application JavaScript. It copies images, audio, and the Mars terrain data as assets. After a successful build, the script syncs the result to the publishing checkout, removes obsolete site files, and commits any changes on `main`.

The default publishing checkout is `/Users/tobiasheise/workspace/rostfront-pub`. Set `ROSTFRONT_PUBLISH_DIR` to use another checkout. Run `./deploy.sh --push` to also publish the resulting commit to GitHub Pages.

| Path | Contents |
| --- | --- |
| [`index.html`](index.html) and [`style.css`](style.css) | Game interface and responsive layout |
| [`game.js`](game.js) | Campaign, economy, unit orders, combat, and Canvas rendering |
| [`mars-explorer.html`](mars-explorer.html) | Interactive Mars explorer with MOLA terrain |
| [`i18n.js`](i18n.js), [`audio.js`](audio.js), and [`assets/`](assets/) | Translations, sound, artwork, and terrain data |
| [`deploy.sh`](deploy.sh) and [`build-publish.mjs`](build-publish.mjs) | Staging, minification, obfuscation, and publishing |
| [`studio`](studio), [`rostforge/`](rostforge/), and [`studio.toml`](studio.toml) | Studio orchestrator for Codex and Claude Code |
| [`tests/`](tests/) | Automated checks (`./studio test`) |
| [`docs/studio/`](docs/studio/README.md), [`AGENTS.md`](AGENTS.md), and [`CLAUDE.md`](CLAUDE.md) | Shared project knowledge base and agent instructions |

## Studio

Codex (product owner, game design, art direction) and Claude Code (engineering, quality) develop the game through a deterministic orchestrator. Run `./studio setup` once, check the environment with `./studio doctor`, and start a run with live dashboard via `./studio start`. Details: [`docs/studio/orchestrator.md`](docs/studio/orchestrator.md).

## License

Copyright © 2026 Tobias Heise. All rights reserved. See [`LICENSE`](LICENSE). The Mars terrain data in `assets/mars/` comes from NASA MOLA and is in the public domain.
