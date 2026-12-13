# Driving and production guide

[Play APEX](https://apex-website-five-liard.vercel.app/) · [Downloads](https://github.com/handotdev/apex-sf-2086/releases/latest) · [Project overview](README.md)

For a ready-to-play offline copy, download `APEX.html` from the release and open it in a desktop browser. The static website archive is for hosting. Phones and tablets work best with the hosted version.

The Studio archive contains the four native projects and the 3840 × 1608 film. To use these with the scripts, extract the Studio archive into the repository root. Check that `APEX-2086.mp4` sits beside the `blender/` directory, with the four projects inside that directory. The original web assets are already in the checkout.

## Drive

Select **Start race**. The rolling start counts down from three. The car accelerates and follows the curves automatically. You control the line, braking and boost. Follow a rival within roughly 5–30 m for a slipstream, then steer alongside to pass. Release boost to recharge. Braking also recovers energy. An empty battery briefly locks out boost. Each rival has its own battery and planned boost zones. The turquoise car attacks in the tunnel, and the violet car saves energy for the bridge.

| Action | Keyboard and pointer | Touch |
| --- | --- | --- |
| Steer | A and D or ← and → | Left and right arrows |
| Boost | Space, W or ↑ | Lightning bolt |
| Brake | S or ↓ | Down arrow |
| Change view | C or camera button | Camera button |
| Orbit | Drag on the track. Scroll during the drag to adjust distance. | Drag on the track |
| Pause or resume | P or Esc | Pause button or Resume |
| Clean view | H to hide or restore the instruments | Tap to reveal hidden playback controls |
| Photo mode | V or Photo mode in the pause menu | Photo mode or the replay camera |
| Sound | M or the waveform button | Waveform button |
| Full screen | F where supported | Full-screen button where available |

Sound starts off. The pause menu offers Cinematic, Engines only, Music only and Off. *Slipstream* blends three synchronized music layers with synthesized engine notes, stereo pass-bys, braking, airflow and tunnel echoes. Select **Performance** in the graphics menu if the frame rate dips.

At the finish, a reverse angle replays your last 0.93 seconds in slow motion and settles on the line. The result records your position, time, personal best and overtakes. Passing the same rival again counts as another overtake.

**Replay** opens from the results screen. The Director cuts between cameras around the car. C switches between Chase, Onboard, Front wing, Aerial and Director. Scrub the timeline, use Space to play or pause, and select the playback rate for normal, half or quarter speed. The controls fade while playing. Move the pointer or tap to bring them back.

**Photo mode** freezes the current moment and picks an opening angle that avoids nearby traffic. Drag or use the arrow keys to orbit, then scroll or pinch to frame the shot. Lens, aperture, shutter and exposure affect the actual 3D render. R resets the camera. Save photo exports a PNG without controls, up to 3840 pixels on the long edge on desktop or 2160 on touch devices, subject to a pixel budget. Esc returns to the previous view.

**Standard gamepad** is optional. Press a button while the browser is focused. Use the left stick to steer and the right stick to orbit. The right trigger boosts and the left trigger brakes. A or × starts the race, X or □ changes cameras and Y or △ opens photo mode. Menu pauses. In menus, move with the D-pad, adjust values with left or right, confirm with A or × and go back with B or ○. Disconnecting an active controller pauses the race. Browser and device support vary.

The best time, graphics setting and preferred mix are stored locally when browser storage is available. The recording stays in memory until you restart, leave the race or close the tab.

## Edit in Blender

The source projects were built with Blender 5.3.1. Each has a **START HERE** text block. The scenes use metres. The car points along local +Y and the wheels spin around local X. All animated shots run at 30 fps.

| File | Contents |
| --- | --- |
| `APX-07.blend` | Editable bodywork, livery, driver, helmet, carbon suspension, individual wheel assemblies, lights and studio cyclorama. Use F12 to render the launch view. |
| `Light study.blend` | Two Cycles macro shots with a moving camera, focus pulls and five animated light sources. Frames 1–60 reveal the nose and 61–120 reveal the cockpit. |
| `San Francisco 2086.blend` | Six keyed car rigs, 24 animated wheels, road spline, city, bridge, grandstands, tunnel, packed textures and 132 animated spark trails. The second scene holds the detailed components. |
| `APEX Edit.blend` | The 15-shot cut, linked native scenes, local editable end title, packed stereo master and six packed audio stems. |

### Editorial timeline

| Edit frames | Source frames | Shot |
| --- | --- | --- |
| 1–120 | Light study 1–120 | Studio reveal |
| 121–810 | San Francisco 1–690 | Twelve racing shots |
| 811–900 | Identity 1–90 | Moving title and signature |

**Channel 9** contains individually trimmable shots from the linked 4K release. Mute it to see **channel 8**, the matching native scene strips. Edit linked geometry and cameras in their own project files, then reopen the edit. The title curves and subtitle are local to the Identity scene.

The released film combines Cycles for the opening with the WebGL race renderer, nine shutter samples per frame and a vector end title. Native Cycles race renders use the same motion with different lighting, reflections and grading. They take longer to render than the release takes to play. For a quick preview of a single shot, open the source scene and lower the output percentage. Restore it to 100% before using the scene in the full-resolution edit.

**Channel 7** plays the final mix. Mute it and enable **channels 1–6** to rebalance the music, percussion, engine, air, reflections and signature. These stems precede final compression and limiting.

The circuit file also includes a one-second hold at frames 691–720 and an uninterrupted chase lap at frames 721–3280. Frames 3281–3346 replay the final approach in slow motion. The studio, animation projects and web model each contain their own copy of the car. You can [bring a studio edit into the website](#use-a-hand-edited-car) without regenerating the vehicle.

## Run or host the website

Unzip **APEX-Website.zip** into a static web root with `index.html` and `assets/` at the same level. All URLs are relative. The build also works in a subdirectory. Keep the supplied notices with the site. Serve the movie as `video/mp4` and support byte ranges for convenient seeking.

The editable project includes the finished assets. For development, use Node 22.18 or compatible and run these commands from the project root.

```sh
npm ci
npm run dev -- --strictPort
```

Open [the local site](http://127.0.0.1:5173/). The normal production build writes `dist/`. The portable build also writes `APEX.html`.

```sh
npm test
npm run portable
npm run check -- --web
npm run check -- --lap
```

The browser checks use an isolated headless Chrome profile. Set `CHROME_PATH` if your Chrome executable is outside the usual install location. The web check uses port 4187. The lap check uses the offline file and drives through a finish, replay and photo export.

## Rebuild the production assets

These steps regenerate files in place. Work in a copy if you want to preserve manual changes. The tested toolchain uses CPython 3.13, the Blender Python module, and FFmpeg supplied by imageio-ffmpeg. Set up the Python environment once after `npm ci`.

```sh
python3.13 -m venv .work/py
source .work/py/bin/activate
python -m pip install -r requirements.txt
```

### Use a hand-edited car

Open a copy of `blender/APX-07.blend`, edit the bodywork and save it as `blender/My car.blend`. Keep the four wheel parents and the Photography collection. Use the existing named materials for the web palette. Web colours, lacquer and reflections are controlled in `src/vehicle.js` and `src/shaders.js`. The rival number decals are positioned for the original body.

With the development server running at port 5173, run these commands in a second terminal from the project root with the Python environment active.

```sh
python blender/export_vehicle.py --source "blender/My car.blend"
node tools/pack.mjs
node tools/posters.mjs
npm run portable
```

The exporter reads the saved car and replaces `blender/apx07.glb`. The compiler rebuilds the shared geometry for all six cars. Reload the website to see the edit. The trailer and native animation projects stay as delivered. For a fresh export of the original car, omit the `--source` argument.

### Regenerate the original car and track

The next commands recreate the studio and light study from their Python sources. Save manual edits under different filenames first.

```sh
python blender/vehicle.py --fleet --proof
node tools/pack.mjs
python blender/teaser.py --proof
```

The mesh compiler uses `.work/py/bin/python` by default. Set `BPY` to another Python executable with the same packages if needed. The compiler preserves the four wheel pivots, samples occlusion and builds three levels of detail. The GLB is kept in the Blender folder.

Keep the development server running at port 5173 while exporting the environment, timing data for the film and lap, and the four loading images.

```sh
node tools/export.mjs
node tools/clearance.mjs
node tools/posters.mjs
python blender/circuit.py --proof
```

### Picture and sound

Start with a fresh `.work/frames/` directory when changing art or timing. The capture tools resume from existing numbered frames. The 900 PNG frames occupy about 8 GB. On a supported Mac use the Metal worker for the first 120 frames.

```sh
SAMPLES=56 python blender/metal.py
SAMPLES=9 node tools/capture.mjs 120 900
node tools/stills.mjs
python tools/score.py --stems
python tools/music.py
python tools/conform.py
python tools/verify-film.py
python blender/timeline.py --proof
python blender/prepare.py
python blender/verify.py --proof
npm run portable
```

For CPU rendering, substitute `SAMPLES=56 python blender/teaser.py --render 0 120` for the Metal command. The WebGL capture starts its own server on port 5178. Its frame range is zero-based and excludes the end frame. The edit uses one-based Blender frames. The preparation step saves the generated projects with relative asset paths. The verification step reopens them and checks the edit, packed resources, wheel rigs, camera keys, final positions and mixdown.

### Additional checks

With the development server running, `node tools/layout.mjs --proof --extra` measures six interface states at 37 window sizes. Run `node tools/sweep.mjs` with and without `--portrait` to sample all five cameras across a lap. `node tools/finish.mjs` checks all six finishing positions at four screen sizes. `node tools/audio.mjs` renders the interactive mix offline. `node tools/performance.mjs benchmark` records frame times and draw counts for a set of fixed scenes. `node tools/lap-profile.mjs` launches a local preview on port 4189 and measures the full production lap with audio enabled at a device pixel ratio of two. `python tools/package.py` writes a full project archive, a static website archive and their checksums from the completed build.

### Package a release

With the native scenes and master film in place, run `npm run portable` and then `python tools/package.py --release`. This produces `APEX.html`, `APEX-Website.zip`, `APEX-Studio.zip` and `SHA256SUMS.txt` at the project root. Both ZIPs are checked for duplicate names, file sizes and CRC errors. Verify the downloads together with `shasum -a 256 -c SHA256SUMS.txt` on macOS or `sha256sum -c SHA256SUMS.txt` on Linux.

### Other platforms and export formats

Run `node tools/resilience.mjs` to test restoration after a simulated WebGL interruption and keyboard input with storage disabled. `node tools/controller.mjs` checks the controller flow with an emulated standard gamepad. On macOS, compile `tools/webkit.swift` using `swiftc tools/webkit.swift -o .work/webkit`, then run `.work/webkit` to render the offline edition in a nonpersistent WebKit view.

Run `python tools/prores.py` while the original PNG sequence and score are present to generate the optional editing master. This writes and verifies 900 frames in a 10-bit 4:2:2 container from the rendered 8-bit source images.

The checks write their reports and screenshots to `review/`. The native edit can be verified with `python blender/verify.py` after extracting the Studio archive.

The two distant environment plates are [Pacific](public/assets/pacific.png) and [Marin](public/assets/marin.png). Their [art direction](blender/sky-art-direction.txt) records the ImageGen prompts. [Third-party notices](public/THIRD-PARTY.txt) cover Three.js, meshoptimizer, Inter, Anton and IBM Plex Mono.
