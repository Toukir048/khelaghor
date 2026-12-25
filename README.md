# Khelaghor (খেলাঘর)

Seven browser games in plain HTML, CSS and JavaScript. No build step.

- Highway rush, a 3D car game with coins and a garage
- Battle royale for up to 4 players online, with room codes and bots
- Snake
- 2048 (with undo)
- Memory match (12, 16 or 20 cards)
- XO against the computer (easy, medium, hard)
- Brick breaker

Best scores, coins, cars, settings and unfinished 2048, Memory and XO boards are saved in `localStorage` under the key `khelaghor:v1`.

## How online play works

The player who creates a room hosts the match in their own browser. Others connect to that browser with WebRTC. [PeerJS](https://peerjs.com) (MIT, in `js/vendor`) introduces players through its free public server, so there is no backend to run. If the host closes the page, the match ends. Some mobile networks block direct connections; try Wi-Fi if joining fails.

To use your own PeerServer, set `window.KHELAGHOR_PEER = { host, port, path, secure }` before the game scripts.

## Run

Open `index.html` in a browser.

## Publish on GitHub Pages

Settings → Pages → Deploy from a branch → `main`, `/ (root)`.

## Add a game

Create `js/your-game.js` that pushes an object to `GAMES` (see `js/xo.js`), then add its script tag to `index.html` before `js/app.js`.

Made by Toukir
