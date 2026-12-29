# SquadPlay

Thirteen browser games in plain HTML, CSS and JavaScript. No build step.

- Highway Rush, a 3D driving game on the real roads of Bangladesh: 64 districts, 24 missions with stars, automatic or manual gears, eight cars, traffic signals, police cases, indicators and a looking glass. Roads, rivers and places come from OpenStreetMap (© OpenStreetMap contributors, ODbL) through `tools/bd/build.py` into `map/bd.json`; surfaces are painted by `tools/street/surfaces.py`. Cars, buses and streets are built in code (`js/car-kit.js`, `js/car-city.js`, `js/car-scene.js`)
- Block Island, a big 3D island world of blocks to dig, build and fly over, with farm animals, birds, fish and command blocks; a survival mode with ghosts at night; three missions where a monster comes after some time to build; and rooms for up to 4 friends to build together
- Fire Circle, a 3D team battle in first or third person with sliding, three maps (container yard, old town, green village), five weapons and grenades and a button layout you can arrange: 2 to 4 players online with room codes, or bots. The picture is drawn by a C++ engine (`engine/`, WebAssembly and WebGL 2)
- Hide and Seek, a 3D hide and seek for 2 to 6 players online: hiders change into things every two seconds, seekers wait behind a locked door, then use radar and punches; in the last 30 seconds they see every hider. Three large indoor maps (hospital, school, hotel) with 17 rooms and about 300 things each, far noises and a pale figure in the corridor. The picture is drawn by a second C++ engine (`engine/stage.cpp`, WebAssembly and WebGL 2); three.js takes over where that is missing.
- Voice chat in every online room: players talk straight to each other (WebRTC, nothing recorded), with a mute button for each player and talk-to-my-team in team games.
- My character: a real young person of your own for the profile and for Hide and Seek: 18 faces, tops, trousers, shoes, glasses, and colours for skin, hair, eyes and clothes. Some are bought with coins earned by playing. The scripts are in `tools/man`.
- Header Soccer, 3D football against the computer, 2 players on one device, or up to 4 players online with a room code
- Chess: three computer levels, two players on one device, or online with a room code. The rules and the computer player are in `js/chess-rules.js`; the pieces are modelled and rendered by `tools/chess`
- Ludo, and snakes and ladders: against the computer, 2 to 4 players on one device, or online with a room code
- Last Card, a colour card game for 2 to 4 players: against the computer, passing one device around, or online with a room code
- Mango Snake
- 2048 (with undo)
- Memory Match (12, 16 or 20 cards)
- XO against the computer (easy, medium, hard) or 2 players on one device
- Brick Breaker

Best scores, coins, cars, match stats, settings and unfinished 2048, Memory, XO, Ludo and Last Card games are saved in `localStorage` under the key `khelaghor:v1`.

## How online play works

The player who creates a room hosts the match in their own browser. Others connect to that browser with WebRTC. [PeerJS](https://peerjs.com) (MIT, in `js/vendor`) introduces players through its free public server, so there is no backend to run. If the host closes the page, the match ends. `js/room.js` holds the rooms for Header Soccer and Hide and Seek. Some mobile networks block direct connections; try Wi-Fi if joining fails.

The rules are in `js/tdm-sim.js`, the 3D drawing in `js/tdm-view.js` ([three.js](https://threejs.org), MIT, in `js/vendor`) and the room, screen and controls in `js/tdm.js`. The yard and weapons are modelled in code, with photo-based surfaces from `js/surface.js`. `js/arena.js` turns the 3D games to landscape on an upright phone.

To use your own PeerServer, set `window.SQUADPLAY_PEER = { host, port, path, secure }` before the game scripts.

## Run

Serve the folder, for example `npx serve`, and open it in a browser. The 3D games load files, so opening `index.html` directly is not enough for them.

## Publish on GitHub Pages

Settings → Pages → Deploy from a branch → `main`, `/ (root)`.

## Add a game

Create `js/your-game.js` that pushes an object to `GAMES` (see `js/xo.js`), then add its script tag to `index.html` before `js/app.js`.

## Android app

`app/SquadPlay.apk` opens this site full screen, keeps the pictures, models and sounds on the phone, and still works with no internet (except online rooms). A button on its first page looks for a newer app (`app/version.json`), downloads it and asks Android to install it. Its source is in `android/`.

## Credits

Block Island's sounds (`audio/itkhola.mp3`) are real recordings, all CC0: drums and tabla from the [Sonic Pi samples](https://github.com/sonic-pi-net/sonic-pi/tree/dev/etc/samples), animals, trains, steps and water from freesound.org clips by felix.blume, musicradiocreative, odilonmarcenaro, zwier, nigelcoop, pepv, urupin, keweldog, Heigh-hoo, kyles, stijnjobse, justingregoire, soundmary and Mydo1.

Block pictures in `textures/cubes_*.webp` are baked from CC0 photos (ambientCG) and generated patterns.


- Trees and bushes are grown with [ez-tree](https://github.com/dgreenheck/ez-tree) by Daniel Greenheck (MIT), which also supplies the leaf, grass and stone pictures and models; bark, stone blocks and floor boards are CC0 ambientCG, the path is CC0 Poly Haven
- Surfaces in `textures` are baked from [Open 3D Engine](https://github.com/o3de/o3de) reference materials (Apache 2.0 or MIT) and CC0 pictures from Poly Haven and ambientCG; the sky is a CC0 Poly Haven HDRI
- Characters and running motions: [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), MIT, reduced in size and recoloured, licence in `models`
- Bangla voices: computer-made with the Bangla VITS voices by [mobassir94](https://github.com/mobassir94/comprehensive-bangla-tts), Apache 2.0, then acted out with Praat (pitch and timing)
- Card sounds: [Kenney](https://kenney.nl) Casino Audio, CC0
- Bullet, crosshair, magazine and gun button pictures: [game-icons.net](https://game-icons.net), CC BY 3.0, turned and resized
- Places of Highway Rush: names and positions in Dhaka from OpenStreetMap contributors (ODbL, `map/places.json` is under the same licence), stations, terminals, sights, universities and markets from [Bangladesh Geo](https://geo.jummania.com/) by Sharif Uddin Jumman (Jummania), CC BY 4.0, cut down and tied to roads
- Cars of Highway Rush: [Generic passenger car pack](https://sketchfab.com/3d-models/generic-passenger-car-pack-20f9af9b8a404d5cb022ac6fe87f21f5) by Comrade1280, [CNG](https://sketchfab.com/3d-models/cng-011baf8efab94b37988e16756951a2b1) by asrafullislamsiam, motorcycles from [asia-3d-assets](https://github.com/PandhuWibowo/asia-3d-assets) by PandhuWibowo, all CC BY 4.0, changed. Details in `models/cars/CREDITS.txt` and `models/folk/CREDITS.txt`
- three.js and PeerJS, MIT, licences in `js/vendor`

Made by Toukir

Graphics: the button at the bottom of the first page goes through Auto, Low, Medium and High. Auto looks at the phone's memory and graphics chip, and steps down when a game stays slow (`Quality` in `js/store.js`).

## Block Island: gates, diamonds and the dragon

Diamond ore lies below Y 12 and needs a copper hammer; three diamonds make the diamond hammer that digs obsidian. Water from the bucket turns lava into obsidian. Light the inside of an upright obsidian frame (at least 4 wide and 5 high, corners may be missing) to open the gate to Agun Jogot, where ember crystals grow. A diamond and an ember crystal make dragon eyes; four of them open the star gate in the old room under the island, whose place is shown in the pause menu. The rules follow the well-known block games; the dragon, places and pictures are made for SquadPlay. In a room, everybody goes through a gate together.

## Accounts, friends and leaderboards

Run `server/squadplay.sql` in a Supabase project and put its address and public key in `js/cloud-config.js`. Without them the site hides these buttons. Tables are closed; the site only calls the `kg_` functions. Passwords are stored as bcrypt hashes. Scores are sent by the player's own device, so a determined cheater can fake them.
