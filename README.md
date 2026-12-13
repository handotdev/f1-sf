# APEX · San Francisco 2086

**[Race in your browser](https://apex-website-five-liard.vercel.app/)**  ·  [Download the offline game and Blender files](https://github.com/handotdev/apex-sf-2086/releases/latest)  ·  [Driving and production guide](GUIDE.md)

![The red APX-07 leading the field on the Golden Gate Bridge at sunset](review/APEX.png)

Six cars, one lap, 5.97 km. Start on the Golden Gate Bridge, thread through the Financial District and chase the leader through the Presidio Tunnel. Save some battery for the climb out of Marin.

APEX is an independent, fictional Formula 1 concept built with Blender, Three.js and WebGL 2. The race runs in the browser. Five rivals manage their own boost strategies, the soundtrack responds to the action, and you can replay the entire lap from five cameras or export a still in photo mode.

## Drive

The car accelerates and follows the curves automatically. Steer into a rival’s slipstream to build speed, then pull out and boost to pass. Release boost or brake to recharge.

| Action | Keyboard or pointer |
| --- | --- |
| Steer | A / D or ← / → |
| Boost and brake | Space and ↓ |
| Change view or orbit | C or drag |
| Photo mode and clean view | V and H |
| Sound and fullscreen | M and F |
| Pause | Esc or P |

Touch and standard gamepads are also supported. For the 30-second film, select **Watch trailer** on the opening screen. The [guide](GUIDE.md#drive) covers replay speed, camera controls and the sound mixes.

## Downloads

| Download | Use it for |
| --- | --- |
| [APEX.html](https://github.com/handotdev/apex-sf-2086/releases/latest/download/APEX.html) · 48 MB | Play the race and watch the film offline in a desktop browser. |
| [APEX-Website.zip](https://github.com/handotdev/apex-sf-2086/releases/latest/download/APEX-Website.zip) · 35 MB | Serve the production build from any static host. |
| [APEX-Studio.zip](https://github.com/handotdev/apex-sf-2086/releases/latest/download/APEX-Studio.zip) · 271 MB | Edit the car, city, light study and timeline in Blender. Includes the 3840 × 1608 film and packed audio. |

[Verify your downloads](https://github.com/handotdev/apex-sf-2086/releases/latest/download/SHA256SUMS.txt) with the SHA-256 checksums from the [latest release](https://github.com/handotdev/apex-sf-2086/releases/latest).

## Run locally

Use Node.js 22.18 or a compatible newer release with npm. The checkout includes all runtime assets. The web build needs no Blender installation, accounts, secrets or backend.

```sh
git clone https://github.com/handotdev/apex-sf-2086.git
cd apex-sf-2086
npm ci
npm run dev -- --strictPort
```

Open [localhost on port 5173](http://127.0.0.1:5173/). A WebGL 2 browser with hardware acceleration is recommended.

| Command | Result |
| --- | --- |
| `npm test` | Run race, camera, audio and controller tests |
| `npm run build` | Build the static site into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run portable` | Build the site and a self-contained `APEX.html` |
| `npm run check -- --web` | Exercise the built site in Chrome and save screenshots in `review/` |

For Vercel, import the repository root. [vercel.json](vercel.json) runs the tests before the build and publishes only `dist/`. Any static host can serve that directory. Keep the asset filenames and relative paths intact.

## Explore the project

| Area | Starting points |
| --- | --- |
| Simulation and replay | [Race](src/race.js), [course](src/course.js), [cameras](src/cameras.js) |
| WebGL rendering | [Renderer](src/engine.js), [materials and post-processing](src/shaders.js), [city](src/world.js) |
| Sound | [Live Web Audio mix](src/sound.js), [race music](tools/music.py), [film score](tools/score.py) |
| Blender | [Car](blender/vehicle.py), [circuit](blender/circuit.py), [lighting](blender/teaser.py), [edit](blender/timeline.py) |
| Film | [Camera choreography](src/film.js), [frame capture](tools/capture.mjs), [15-shot contact sheet](review/master-sheet.png) |

Extract the entire **Studio** archive before opening `blender/APEX Edit.blend`. Keep the four Blender files together and the film one folder above them. The [production guide](GUIDE.md#edit-in-blender) explains the native scene tracks, packed audio stems, and how to bring a Blender edit into the race.

## Contributing

Run `npm test` and `npm run build` before sending a pull request. For a visual change, include a screenshot, the camera used and the approximate lap time so the shot can be compared. For a performance issue, include the browser, GPU, viewport size and graphics setting.

## License

The code and documentation use the [MIT license](LICENSE). The original creative assets use [CC BY 4.0](ASSETS.md). The distant sky and hills were generated with ImageGen. See [art direction](blender/sky-art-direction.txt) and [third-party notices](public/THIRD-PARTY.txt) for credits. This project is unaffiliated with Formula 1.
