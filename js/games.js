// The list of games. The code of a game is fetched when the game is opened, so the first page stays light.
const CATALOG = (() => {
  const people = ['surface', 'people', 'icons', 'guns'], battle = [...people, 'gyro', 'tdm-sim', 'land', 'tdm-view'], won = k => () => `${Store.get(k, {}).w || 0} won`, best = k => () => `Best ${Store.get(k, 0)}`;
  return [
    { id: 'tdm', name: 'Fire Circle', art: 'c-tdm.webp', pads: true, files: [...battle, 'engine', 'tdm'], score: () => `${Store.get('tdm.stats', {}).k || 0} kills` },
    { id: 'cubes', name: 'Block Island', art: 'c-cubes.webp', pads: true, files: [...people, 'cubes-world', 'cubes-life', 'cubes-dragon', 'cubes-orders', 'blockman', 'cubes-view', 'cubes'], score: () => `${Store.get('cubes.stats', {}).b || 0} built` },
    { id: 'hide', name: 'Hide and Seek', art: 'c-hide.webp', pads: true, files: [...battle, 'stage', 'wardrobe', 'avatar', 'hide-maps', 'hide-sim', 'hide'], score: won('hide.stats') },
    { id: 'headball', name: 'Header Soccer', art: 'c-headball.webp', pads: true, files: ['surface', 'people', 'headball'], score: won('head.stats') },
    { id: 'ludo', name: 'Ludo', art: 'c-ludo.svg', files: ['people', 'ludo-rules', 'ludo-view', 'ludo'], score: won('ludo.stats') },
    { id: 'lastcard', name: 'Last Card', art: 'c-lastcard.webp', files: ['people', 'lastcard-rules', 'lastcard-view', 'lastcard'], score: won('lastcard.stats') },
    { id: 'car', name: 'Highway Rush', art: 'c-car.svg', files: ['car'], score: () => `Best ${(Store.get('car.best', 0) / 1000).toFixed(1)} km` },
    { id: 'snake', name: 'Mango Snake', art: 'c-snake.svg', files: ['snake'], score: best('snake.best') },
    { id: 'g2048', name: '2048', art: 'c-g2048.svg', files: ['2048'], score: best('2048.best') },
    { id: 'memory', name: 'Memory Match', art: 'c-memory.svg', files: ['memory'], score: () => { const b = Store.get('memory.best.16', null); return b ? `Best ${b} moves` : 'Not played yet'; } },
    { id: 'xo', name: 'Tic Tac Toe', art: 'c-xo.svg', files: ['xo'], score: won('xo.stats') },
    { id: 'bricks', name: 'Brick Breaker', art: 'c-bricks.svg', files: ['bricks'], score: best('bricks.best') }
  ];
})();
const Loader = {
  version: /v=(\d+)/.exec(document.currentScript?.src || '')?.[1] || '1', got: new Map(),
  url: f => `js/${f}.js?v=${Loader.version}`,
  file(f) { if (!Loader.got.has(f)) Loader.got.set(f, new Promise((ok, no) => { const s = document.createElement('script'); s.src = Loader.url(f); s.async = false; s.onload = ok; s.onerror = () => { s.remove(); Loader.got.delete(f); no(new Error(f)); }; document.head.append(s); })); return Loader.got.get(f); },
  lib(f) { const k = '/' + f; if (!Loader.got.has(k)) Loader.got.set(k, new Promise((ok, no) => { const s = document.createElement('script'); s.src = `js/vendor/${f}.min.js`; s.onload = ok; s.onerror = () => { s.remove(); Loader.got.delete(k); no(new Error(f)); }; document.head.append(s); })); return Loader.got.get(k); },
  async game(id) { const g = CATALOG.find(g => g.id === id); await Promise.all(g.files.map(Loader.file)); return GAMES.find(g => g.id === id); }
};
