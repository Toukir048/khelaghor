# Khelaghor (খেলাঘর)

Seven browser games in plain HTML, CSS and JavaScript. No build step.

- Highway rush, a 3D car game with coins and a garage
- Container yard TDM, a 3D third-person team deathmatch: 4 v 4, up to 4 players online with room codes, bots fill the rest
- Snake
- 2048 (with undo)
- Memory match (12, 16 or 20 cards)
- XO against the computer (easy, medium, hard) or 2 players on one device
- Brick breaker

Best scores, coins, cars, match stats, settings and unfinished 2048, Memory and XO boards are saved in `localStorage` under the key `khelaghor:v1`.

## How online play works

The player who creates a room hosts the match in their own browser. Others connect to that browser with WebRTC. [PeerJS](https://peerjs.com) (MIT, in `js/vendor`) introduces players through its free public server, so there is no backend to run. If the host closes the page, the match ends. Some mobile networks block direct connections; try Wi-Fi if joining fails.

The rules are in `js/tdm-sim.js`, the 3D drawing in `js/tdm-view.js` ([three.js](https://threejs.org), MIT, in `js/vendor`) and the room, screen and controls in `js/tdm.js`. All models and textures are made in code.

To use your own PeerServer, set `window.KHELAGHOR_PEER = { host, port, path, secure }` before the game scripts.

## Run

Open `index.html` in a browser.

## Publish on GitHub Pages

Settings → Pages → Deploy from a branch → `main`, `/ (root)`.

## Add a game

Create `js/your-game.js` that pushes an object to `GAMES` (see `js/xo.js`), then add its script tag to `index.html` before `js/app.js`.

Made by Toukir
