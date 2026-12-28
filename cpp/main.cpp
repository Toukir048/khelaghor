// Fire Circle in C++: the renderer, movement, bots and shooting for one map (Green village), compiled to WebAssembly.
// Build: see build.sh. The page around it (touch buttons, sound, loading) is in page.js.
#include <GLES3/gl3.h>
#include <emscripten/emscripten.h>
#include <emscripten/html5.h>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <string>
#include <vector>
using std::max; using std::min; using std::vector;

/* ---------------------------------------------------------------- numbers */
struct V3 { float x = 0, y = 0, z = 0; };
static V3 operator+(V3 a, V3 b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static V3 operator-(V3 a, V3 b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static V3 operator*(V3 a, float k) { return {a.x * k, a.y * k, a.z * k}; }
static float dot(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static V3 cross(V3 a, V3 b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static float len(V3 a) { return sqrtf(dot(a, a)); }
static V3 norm(V3 a) { float l = len(a); return l > 1e-9f ? a * (1 / l) : V3{0, 1, 0}; }
static float clampf(float v, float a, float b) { return v < a ? a : v > b ? b : v; }
static float wrapPi(float a) { return atan2f(sinf(a), cosf(a)); }
static const float PI = 3.14159265f;
static uint32_t seed = 20261228;
static float rnd() { seed ^= seed << 13; seed ^= seed >> 17; seed ^= seed << 5; return (seed & 0xffffff) / 16777216.f; }
struct M4 { float m[16]; };                                  // column by column, as GL wants it
static M4 mul(const M4 &a, const M4 &b) { M4 r; for (int c = 0; c < 4; c++) for (int i = 0; i < 4; i++) r.m[c * 4 + i] = a.m[i] * b.m[c * 4] + a.m[4 + i] * b.m[c * 4 + 1] + a.m[8 + i] * b.m[c * 4 + 2] + a.m[12 + i] * b.m[c * 4 + 3]; return r; }
static M4 perspective(float fov, float asp, float n, float f) { float t = 1 / tanf(fov / 2); return {{t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0}}; }
static M4 ortho(float r, float n, float f) { return {{1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1}}; }
static M4 view(V3 e, V3 fwd, V3 up) { V3 z = norm(fwd) * -1, x = norm(cross(up, z)), y = cross(z, x); return {{x.x, y.x, z.x, 0, x.y, y.y, z.y, 0, x.z, y.z, z.z, 0, -dot(x, e), -dot(y, e), -dot(z, e), 1}}; }
struct R34 { float m[12]; };                                 // three rows of four: a turn, a size and a place
static R34 mul(const R34 &a, const R34 &b) { R34 r; for (int i = 0; i < 3; i++) for (int c = 0; c < 4; c++) r.m[i * 4 + c] = a.m[i * 4] * b.m[c] + a.m[i * 4 + 1] * b.m[4 + c] + a.m[i * 4 + 2] * b.m[8 + c] + (c == 3 ? a.m[i * 4 + 3] : 0); return r; }

/* ---------------------------------------------------------------- the map file */
struct Mat { int tex, nor, type, two, paint; float cut, metal, rough, rep, r, g, b, sway; };
struct Geo { int kind, mat, cast, v, nv, i, ni, n, c; float lo[3], hi[3]; };
struct Box { int k; float x0, x1, y0, y1, z0, z1; };
struct ManData { int tex, v, nv, i, ni, f; };
struct Clip { int at, n; float len; };
struct Inst { R34 m; uint32_t col; };
enum { EDGE, HOME, ROOF, TREE, PLANK };
enum { IDLE, AIM, FWD, BACK, LEFT, RIGHT, SPRINT, LOW, LOWWALK, AIR, LOAD, DIE };
static uint8_t *file = nullptr; static const int *H;
static const Mat *mats; static const Geo *geos; static const int *stands; static const Box *boxes; static const ManData *men; static const Clip *clips; static const uint8_t *upper; static const Inst *insts;
static int nMat, nGeo, nStand, nBox, nMen, nBone, texOver, texMask, texSky, gunGeo; static const uint8_t *blob;
static vector<GLuint> tex;

/* ---------------------------------------------------------------- the match */
static const float HX = 48, HZ = 36;
static const int CELL = 8, STR = 16; static vector<int> cells[STR * STR];
static int sq(float v, float half) { return max(0, min(STR - 1, (int)floorf((v + half) / CELL) + 2)); }
static const vector<int> &nearBoxes(float x, float z) { return cells[sq(x, HX) + sq(z, HZ) * STR]; }
static float hitBox(const Box &b, V3 o, V3 d, float mx) {
  float a = 0, z = mx; const float P[3] = {o.x, o.y, o.z}, Q[3] = {d.x, d.y, d.z}, L[3] = {b.x0, b.y0, b.z0}, U[3] = {b.x1, b.y1, b.z1};
  for (int i = 0; i < 3; i++) { if (fabsf(Q[i]) < 1e-9f) { if (P[i] < L[i] || P[i] > U[i]) return -1; continue; } float s = (L[i] - P[i]) / Q[i], e = (U[i] - P[i]) / Q[i]; if (s > e) std::swap(s, e); a = max(a, s); z = min(z, e); if (a > z) return -1; } return a;
}
static float ray(V3 o, V3 d, float mx) {
  float t = mx; int u = (int)floorf((o.x + HX) / CELL), v = (int)floorf((o.z + HZ) / CELL), su = d.x > 0 ? 1 : -1, sv = d.z > 0 ? 1 : -1; float du = fabsf(CELL / d.x), dv = fabsf(CELL / d.z), a = d.x != 0 ? ((u + (su > 0)) * CELL - HX - o.x) / d.x : 1e9f, b = d.z != 0 ? ((v + (sv > 0)) * CELL - HZ - o.z) / d.z : 1e9f, at = 0;
  for (int n = 0; n < 60 && at < t; n++) { int cu = u + 2, cv = v + 2; if (cu >= 0 && cv >= 0 && cu < STR && cv < STR) for (int k : cells[cu + cv * STR]) { float h = hitBox(boxes[k], o, d, t); if (h >= 0 && h < t) t = h; } if (a < b) { at = a; a += du; u += su; } else { at = b; b += dv; v += sv; } }
  if (d.y < 0) { float g = -o.y / d.y; if (g >= 0 && g < t) t = g; } return t;
}
static bool clearLine(V3 a, V3 b) { V3 d = b - a; float l = len(d); return l < .01f || ray(a, d * (1 / l), l) >= l - .01f; }
static V3 dirOf(float yaw, float pitch) { float c = cosf(pitch); return {-sinf(yaw) * c, sinf(pitch), -cosf(yaw) * c}; }

static const int GW = 96, GH = 72; static bool openCell[GW * GH]; static vector<int> freeCells;
static int cellAt(float x, float z) { return max(0, min(GW - 1, (int)floorf(x + GW / 2))) + GW * max(0, min(GH - 1, (int)floorf(z + GH / 2))); }
static V3 mid(int c) { return {c % GW - GW / 2 + .5f, 0, c / GW - GH / 2 + .5f}; }
static vector<V3> findPath(V3 a, V3 b) {
  static int from[GW * GH], q[GW * GH]; std::fill(from, from + GW * GH, -1); int s = cellAt(a.x, a.z), e = cellAt(b.x, b.z), n = 0, w = 0; q[w++] = e; from[e] = e;
  static const int D[8][2] = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}, {1, 1}, {1, -1}, {-1, 1}, {-1, -1}};
  while (n < w) { int c = q[n++]; if (c == s) break; int x = c % GW, y = c / GW; for (auto &d : D) { int u = x + d[0], v = y + d[1], m = u + v * GW; if (u < 0 || v < 0 || u >= GW || v >= GH || from[m] >= 0 || (!openCell[m] && m != s)) continue; if (d[0] && d[1] && (!openCell[x + v * GW] || !openCell[u + y * GW])) continue; from[m] = c; q[w++] = m; } }
  vector<V3> out; int c = s; if (from[c] < 0) return out; while (c != e && out.size() < 200) { c = from[c]; out.push_back(mid(c)); } return out;
}

struct Man {
  int id, team, who; bool bot; V3 p, v; float yaw = 0, pitch = 0, hp = 100, cd = 0, load = 0, wait = 0, shield = 2, hurt = 9, sinceShot = 9; int mag = 30, kills = 0, deaths = 0; bool ground = true, crouch = false, run = false, alive = true;
  // what the player or the bot wants
  float ix = 0, iy = 0; bool wantRun = false, wantLow = false, jump = false, ads = false, fire = false;
  // bot
  vector<V3> path; size_t at = 0; float think = 0, see = 0, missY = 0, missP = 0, strafe = 1, strafeT = 0, burst = 0, stuck = 0; int foe = -1; V3 last;
  // picture
  int clip = IDLE, prev = IDLE; float ph = 0, pph = 0, fade = 1, dead = 0, flash = 0, kick = 0; R34 bone[64]; V3 muzzle;
};
static vector<Man> P; static float score[2], timeLeft = 240, over = 0, roundNo = 0, level = 1; static bool running = false;
struct Ev { float t, a, b, x, y, z; }; static vector<Ev> events;   // 1 shot, 2 hit, 3 kill, 4 reload, 5 step, 6 hurt me, 7 round over, 8 round start, 9 landing
static void emit(float t, float a = 0, float b = 0, V3 p = {}) { if (events.size() < 120) events.push_back({t, a, b, p.x, p.y, p.z}); }
struct Tracer { V3 a, b; float t, l; }; static vector<Tracer> tracers;
struct Bit { V3 p, v; float t, s; float r, g, b; }; static vector<Bit> bits;
static void spray(V3 p, int n, float r, float g, float b, float sp) { for (int i = 0; i < n && bits.size() < 400; i++) bits.push_back({p, {(rnd() - .5f) * sp, rnd() * sp * .7f, (rnd() - .5f) * sp}, .35f + rnd() * .4f, .02f + rnd() * .035f, r * (.8f + rnd() * .3f), g, b}); }

static float tall(const Man &m) { return m.crouch ? 1.25f : 1.8f; }
static V3 eyeOf(const Man &m) { return {m.p.x, m.p.y + tall(m) - .16f, m.p.z}; }
static V3 shoulder(const Man &m) { V3 e = eyeOf(m), r = {cosf(m.yaw), 0, -sinf(m.yaw)}; float s = clampf(ray(e, r, 1) - .22f, 0, .45f); return e + r * s + V3{0, .1f, 0}; }

static void spawn(Man &m) {
  float s = m.team ? 1 : -1, best = -1e9f; V3 at; for (int i = 0; i < 14; i++) { V3 t = {s * (HX - 3 - rnd() * 7), 0, (rnd() * 2 - 1) * (HZ - 5)}; if (!openCell[cellAt(t.x, t.z)]) continue; float n = rnd() * 4; for (auto &o : P) if (&o != &m && o.alive) { float d = len(o.p - t); if (o.team != m.team) n += min(d, 30.f); else if (d < 2) n -= 40; } if (n > best) { best = n; at = t; } }
  m.p = at; m.v = {}; m.yaw = m.team ? PI / 2 : -PI / 2; m.pitch = 0; m.hp = 100; m.alive = true; m.mag = 30; m.cd = m.load = 0; m.shield = 2; m.dead = 0; m.ground = true; m.crouch = false; m.path.clear(); m.foe = -1; m.think = rnd(); m.see = 0; m.clip = m.prev = IDLE; m.fade = 1; m.hurt = 9;
}
static void walk(Man &m, float dt) {
  const float rad = .4f; bool under = false; if (m.crouch && !m.wantLow) for (int k : nearBoxes(m.p.x, m.p.z)) { auto &b = boxes[k]; if (m.p.x > b.x0 - .3f && m.p.x < b.x1 + .3f && m.p.z > b.z0 - .3f && m.p.z < b.z1 + .3f && b.y0 > m.p.y + .5f && b.y0 < m.p.y + 1.8f) under = true; } if (m.wantLow || !under) m.crouch = m.wantLow;
  float l = max(1.f, hypotf(m.ix, m.iy)), fx = m.ix / l, fy = m.iy / l; m.run = m.wantRun && fy > .6f && !m.crouch && !m.ads && !m.fire; float s = m.crouch ? 2.5f : m.ads ? 2.8f : m.run ? 6.5f : fy > .5f ? 5 : fy < -.5f ? 3.7f : 4.4f, sn = sinf(m.yaw), cs = cosf(m.yaw), wx = (cs * fx - sn * fy) * s, wz = (-sn * fx - cs * fy) * s, k = min(1.f, dt * (m.ground ? 8.5f : 3.f));
  m.v.x += (wx - m.v.x) * k; m.v.z += (wz - m.v.z) * k; if (m.jump && m.ground) { m.v.y = 5.9f; m.ground = false; } m.jump = false; m.v.y -= 15 * dt; m.p.x += m.v.x * dt; m.p.z += m.v.z * dt; float h = tall(m); auto &here = nearBoxes(m.p.x, m.p.z);
  for (int i : here) { auto &b = boxes[i]; if (m.p.y >= b.y1 - .28f || m.p.y + h <= b.y0) continue; float nx = clampf(m.p.x, b.x0, b.x1), nz = clampf(m.p.z, b.z0, b.z1), dx = m.p.x - nx, dz = m.p.z - nz, d = hypotf(dx, dz); if (d >= rad) continue; if (d > 1e-5f) { m.p.x = nx + dx / d * rad; m.p.z = nz + dz / d * rad; } else { float q[4] = {m.p.x - b.x0, b.x1 - m.p.x, m.p.z - b.z0, b.z1 - m.p.z}; int j = std::min_element(q, q + 4) - q; if (j == 0) m.p.x = b.x0 - rad; else if (j == 1) m.p.x = b.x1 + rad; else if (j == 2) m.p.z = b.z0 - rad; else m.p.z = b.z1 + rad; } }
  m.p.x = clampf(m.p.x, rad - HX, HX - rad); m.p.z = clampf(m.p.z, rad - HZ, HZ - rad); float floor = 0; for (int i : here) { auto &b = boxes[i]; if (b.y1 > floor && b.y1 <= m.p.y + .3f && m.p.x > b.x0 - .25f && m.p.x < b.x1 + .25f && m.p.z > b.z0 - .25f && m.p.z < b.z1 + .25f) floor = b.y1; }
  m.p.y += m.v.y * dt; if (m.p.y <= floor) { if (m.v.y < -4) emit(9, m.id, 0, m.p); m.p.y = floor; m.v.y = 0; m.ground = true; } else m.ground = m.ground && m.p.y - floor < .02f;
}
static void shoot(Man &m) {
  if (m.mag <= 0) { if (m.load <= 0) { m.load = 2; emit(4, m.id, 0, m.p); } return; } m.cd = .1f; m.mag--; m.shield = 0; m.flash = .05f; m.kick = 1; m.sinceShot = 0;
  float sp = m.bot ? .012f : m.ads ? .004f : .016f * (1 + hypotf(m.v.x, m.v.z) * .08f), a = rnd() * 6.283f, r = rnd() * sp; V3 o = shoulder(m), d = dirOf(m.yaw + cosf(a) * r, m.pitch + sinf(a) * r); float t = ray(o, d, 120); int hit = -1; bool head = false;
  for (auto &q : P) { if (!q.alive || q.team == m.team) continue; float h = tall(q); V3 hc = {q.p.x, q.p.y + h - .14f, q.p.z}; hc = hc + dirOf(q.yaw, 0) * (q.crouch ? .16f : .07f); V3 w = o - hc; float bb = dot(w, d), cc = dot(w, w) - .15f * .15f, D = bb * bb - cc; if (D > 0) { float s = -bb - sqrtf(D); if (s > 0 && s < t) { t = s; hit = q.id; head = true; } } Box b = {0, q.p.x - .27f, q.p.x + .27f, q.p.y, q.p.y + h - .28f, q.p.z - .27f, q.p.z + .27f}; float s = hitBox(b, o, d, t); if (s >= 0 && s < t) { t = s; hit = q.id; head = false; } }
  V3 e = o + d * t; emit(1, m.id, 0, m.p); tracers.push_back({m.muzzle, e, 0, len(e - m.muzzle)}); if (hit < 0) { if (t < 119) spray(e - d * .03f, 5, .62f, .56f, .46f, 2.4f); }
  else { Man &q = P[hit]; spray(e, head ? 9 : 6, .55f, .05f, .03f, 2.2f); if (q.shield <= 0) { q.hp -= 24 * (head ? 2.1f : 1) * (m.bot ? (level < 1 ? .4f : level > 1 ? .85f : .6f) : 1); q.hurt = 0; if (!q.bot) emit(6, m.id, 0, m.p); if (q.bot && q.foe < 0) { q.foe = m.id; q.see = .2f; } }
    if (!m.bot) emit(2, head, 0, e); if (q.hp <= 0) { q.alive = false; q.dead = .0001f; q.wait = 3; q.deaths++; m.kills++; score[m.team]++; emit(3, m.id, q.id, {head ? 1.f : 0.f, 0, 0}); } }
  if (!m.bot) { m.pitch = min(1.4f, m.pitch + .0085f); m.yaw += (rnd() - .5f) * .007f; } if (m.mag <= 0) { m.load = 2; emit(4, m.id, 0, m.p); }
}
static void think(Man &m, float dt) {
  m.think -= dt; m.fire = false; const float react = level < 1 ? .7f : level > 1 ? .25f : .45f, miss = level < 1 ? .085f : level > 1 ? .026f : .05f, turn = level < 1 ? 4 : level > 1 ? 9 : 6;
  if (m.think <= 0) { m.think = .16f + rnd() * .1f; int best = -1; float bd = 55; V3 e = eyeOf(m); for (auto &q : P) if (q.alive && q.team != m.team) { V3 to = q.p - m.p; float d = len(to), off = fabsf(wrapPi(atan2f(-to.x, -to.z) - m.yaw)); if (d < bd && (off < 1.15f || d < 7 || q.sinceShot < .5f && d < 30) && clearLine(e, eyeOf(q))) { bd = d; best = q.id; } } if (best != m.foe) { m.foe = best; m.see = 0; }
    if (best < 0 && (m.path.empty() || m.at >= m.path.size())) { V3 goal = mid(freeCells[(int)(rnd() * freeCells.size())]); if (rnd() < .65f) { float nd = 1e9f; for (auto &q : P) if (q.alive && q.team != m.team && len(q.p - m.p) < nd) { nd = len(q.p - m.p); goal = q.p; } } m.path = findPath(m.p, goal); m.at = 0; } }
  m.ix = m.iy = 0; m.wantRun = false; m.wantLow = false; m.ads = false;
  if (m.foe >= 0 && P[m.foe].alive) { Man &q = P[m.foe]; m.see += dt; V3 o = shoulder(m), a = {q.p.x, q.p.y + tall(q) * .68f, q.p.z}, to = a - o; float d = len(to), ya = atan2f(-to.x, -to.z) + m.missY, pi = asinf(clampf(to.y / d, -1, 1)) + m.missP; m.yaw += clampf(wrapPi(ya - m.yaw), -turn * dt, turn * dt); m.pitch += clampf(pi - m.pitch, -turn * dt, turn * dt); m.ads = d > 14;
    if ((m.strafeT -= dt) < 0) { m.strafeT = .5f + rnd() * .9f; m.strafe = rnd() < .5f ? -1 : rnd() < .75f ? 1 : 0; float k = miss * (.4f + rnd()) * (rnd() < .5f ? -1 : 1); m.missY = k; m.missP = miss * .5f * (rnd() - .5f); m.burst = .25f + rnd() * .5f; } m.ix = m.strafe * .8f; m.iy = d > 24 ? .6f : d < 7 ? -.6f : 0; m.wantLow = d > 18 && m.strafe == 0; m.burst -= dt;
    if (m.see > react && m.burst > 0 && fabsf(wrapPi(ya - m.yaw)) < .06f) m.fire = true; m.missY *= 1 - dt * .8f; m.path.clear(); }
  else if (m.at < m.path.size()) { size_t aim = min(m.at + 1, m.path.size() - 1); V3 t = m.path[aim], to = t - m.p; if (hypotf(m.path[m.at].x - m.p.x, m.path[m.at].z - m.p.z) < .8f || hypotf(to.x, to.z) < .7f) m.at++; to = m.path[min(m.at, m.path.size() - 1)] - m.p; float ya = atan2f(-to.x, -to.z), off = wrapPi(ya - m.yaw); m.yaw += clampf(off, -5 * dt, 5 * dt); m.pitch *= 1 - min(1.f, dt * 4); m.iy = cosf(off); m.ix = -sinf(off); m.wantRun = fabsf(off) < .4f && m.path.size() - m.at > 6;
    if (len(m.p - m.last) < dt * .6f) { m.stuck += dt; if (m.stuck > .7f) { m.path.clear(); m.stuck = 0; } } else m.stuck = 0; m.last = m.p; }
}
static void step(float dt) {
  if (over > 0) { over -= dt; if (over <= 0) { score[0] = score[1] = 0; timeLeft = 240; for (auto &m : P) { m.kills = m.deaths = 0; } for (auto &m : P) spawn(m); emit(8); } return; }
  timeLeft -= dt; for (auto &m : P) { if (!m.alive) { if ((m.wait -= dt) <= 0) spawn(m); continue; } m.shield -= dt; m.hurt += dt; m.sinceShot += dt; m.cd -= dt; if (m.hurt > 5 && m.hp < 100) m.hp = min(100.f, m.hp + dt * 14); if (m.load > 0 && (m.load -= dt) <= 0) m.mag = 30; if (m.bot) think(m, dt); walk(m, dt); if (m.fire && m.cd <= 0 && m.load <= 0 && !m.run) shoot(m); }
  for (size_t i = 0; i < P.size(); i++) for (size_t k = i + 1; k < P.size(); k++) { Man &a = P[i], &b = P[k]; if (!a.alive || !b.alive || fabsf(a.p.y - b.p.y) > 1.6f) continue; float dx = b.p.x - a.p.x, dz = b.p.z - a.p.z, d = hypotf(dx, dz); if (d < .7f && d > 1e-4f) { float q = (.7f - d) / 2 / d; a.p.x -= dx * q; a.p.z -= dz * q; b.p.x += dx * q; b.p.z += dz * q; } }
  if (score[0] >= 25 || score[1] >= 25 || timeLeft <= 0) { over = 7; emit(7, score[0] > score[1] ? 1 : score[0] < score[1] ? -1 : 0); }
}

/* ---------------------------------------------------------------- soldiers' poses */
static const int16_t *frames(int who) { return (const int16_t *)(blob + men[who].f); }
static void sample(int who, int c, float ph, bool loop, R34 *out, float w) {   // w: how much of it, added up
  const Clip &q = clips[c]; float f = loop ? (ph - floorf(ph)) * q.n : clampf(ph, 0, 1) * (q.n - 1); int a = min((int)f, q.n - 1), b = loop ? (a + 1) % q.n : min(a + 1, q.n - 1); float k = f - a, s = 1 / 8000.f; const int16_t *A = frames(who) + (q.at + a) * nBone * 12, *B = frames(who) + (q.at + b) * nBone * 12;
  float ka = (1 - k) * w * s, kb = k * w * s; float *o = out[0].m; for (int i = 0; i < nBone * 12; i++) o[i] += A[i] * ka + B[i] * kb;
}
static float easeSpeed = 1;
static void pose(Man &m, float dt) {
  float cy = cosf(m.yaw), sy = sinf(m.yaw), lx = cy * m.v.x - sy * m.v.z, lz = sy * m.v.x + cy * m.v.z, sp = hypotf(lx, lz); bool hot = m.ads || m.fire || m.sinceShot < .8f; int c;
  if (!m.alive) c = DIE; else if (!m.ground) c = AIR; else if (m.load > 0) c = sp > 2 ? FWD : LOAD; else if (m.crouch) c = sp > .5f ? LOWWALK : LOW; else if (sp < .5f) c = hot ? AIM : IDLE; else if (m.run && sp > 5.2f) c = SPRINT; else c = fabsf(lx) > fabsf(lz) * 1.15f ? (lx < 0 ? LEFT : RIGHT) : lz > 0 ? BACK : FWD;
  if (c != m.clip) { m.prev = m.clip; m.pph = m.ph; m.clip = c; m.fade = 0; if (c == LOAD || c == DIE || c == AIR) m.ph = 0; } m.fade = min(1.f, m.fade + dt / (c == DIE ? .08f : .16f));
  auto rate = [&](int k) { static const float V[12] = {0, 0, 5, 3.7f, 4.4f, 4.4f, 6.5f, 0, 2.5f, 0, 0, 0}; return (V[k] > 0 ? clampf(sp / V[k], .35f, 1.4f) : 1.f) / clips[k].len; }; float was = m.ph; m.ph += dt * rate(c); m.pph += dt * rate(m.prev);
  if (m.alive && m.ground && sp > 1.5f && floorf(was * 2) != floorf(m.ph * 2)) emit(5, m.id, 0, m.p);
  if (!m.alive) m.dead += dt; memset(m.bone, 0, sizeof(R34) * nBone); float w = m.fade * m.fade * (3 - 2 * m.fade); if (c == LOAD) m.ph = 1 - max(0.f, m.load) / 2; if (w < 1) sample(m.who, m.prev, m.pph, m.prev != DIE && m.prev != LOAD, m.bone, 1 - w); sample(m.who, c, m.ph, c != DIE && c != LOAD, m.bone, w);
  R34 root = {{cy, 0, sy, m.p.x, 0, 1, 0, m.p.y - (m.dead > 2.4f ? (m.dead - 2.4f) * .5f : 0), -sy, 0, cy, m.p.z}}; m.kick = max(0.f, m.kick - dt * 10); float pit = m.alive ? m.pitch * .82f + m.kick * .012f : 0; R34 up[3]; up[0] = root; for (int i = 1; i < 3; i++) { float a = pit * i / 2, c1 = cosf(a), s1 = sinf(a), py = m.crouch ? .72f : 1.08f; R34 t = {{1, 0, 0, 0, 0, c1, -s1, py - c1 * py, 0, s1, c1, -s1 * py}}; up[i] = mul(root, t); }
  const uint8_t *U = upper + m.who * 64; for (int i = 0; i < nBone; i++) m.bone[i] = mul(up[U[i]], m.bone[i]); const float *g = m.bone[nBone - 1].m; const float zz = -.72f, yy = .035f; m.muzzle = {g[1] * yy + g[2] * zz + g[3], g[5] * yy + g[6] * zz + g[7], g[9] * yy + g[10] * zz + g[11]}; m.flash -= dt;
}

/* ---------------------------------------------------------------- drawing */
static const char *VERT = R"(
precision highp float;precision highp int;
layout(location=0) in vec3 aP;layout(location=1) in vec4 aN;layout(location=2) in vec2 aU;layout(location=3) in vec4 aC;
#ifdef SKIN
layout(location=8) in uvec4 aJ;layout(location=9) in vec4 aW;uniform vec4 bones[162];
#else
layout(location=4) in vec4 r0;layout(location=5) in vec4 r1;layout(location=6) in vec4 r2;layout(location=7) in vec4 iC;
#endif
uniform mat4 VP;uniform float sway,wind;uniform float tiles;
#ifndef DEPTH
uniform mat4 L0,L1;uniform vec3 eye;out vec3 vN,vW;out vec4 vC;out vec3 s0,s1;
#endif
out vec2 vU;
void main(){
#ifdef SKIN
vec4 a=vec4(0),b=vec4(0),c=vec4(0);for(int i=0;i<4;i++){int k=int(aJ[i])*3;a+=bones[k]*aW[i];b+=bones[k+1]*aW[i];c+=bones[k+2]*aW[i];}
#else
vec4 a=r0,b=r1,c=r2;
#endif
vec4 p=vec4(aP,1);
#ifdef SWAY
float w=(sin(wind*1.6+a.w*.55+c.w*.4+aP.y*1.7)+.5*sin(wind*3.7+a.w*1.9+aP.x*2.))*sway*(sway>.04?aU.y:1.);p.x+=w;p.z+=w*.6;
#endif
vec3 W=vec3(dot(a,p),dot(b,p),dot(c,p));vU=aU*tiles;
#ifndef DEPTH
vN=vec3(dot(a.xyz,aN.xyz),dot(b.xyz,aN.xyz),dot(c.xyz,aN.xyz));vW=W;
#ifdef SKIN
vC=vec4(1);
#else
vC=aC*iC*vec4(1.6256,1.6256,1.6256,1);
#endif
vec3 o=W+normalize(vN)*.035;s0=(L0*vec4(o,1)).xyz*.5+.5;s1=(L1*vec4(o,1)).xyz*.5+.5;
#endif
gl_Position=VP*vec4(W,1);})";
static const char *FRAG = R"(
precision highp float;precision highp int;precision highp sampler2DShadow;
in vec2 vU;
#ifdef DEPTH
#ifdef CUT
uniform sampler2D map;uniform float cut;void main(){if(texture(map,vU).a<cut)discard;}
#else
void main(){}
#endif
#else
in vec3 vN,vW;in vec4 vC;in vec3 s0,s1;out vec4 O;
uniform sampler2D map,nor,over,mask;uniform sampler2DShadow sh0,sh1;uniform vec3 eye,tint,team;uniform vec3 sun;uniform float cut,metal,rough;
vec3 aces(vec3 c){c*=1.7;mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);c=A*c;vec3 a=c*(c+.0245786)-.000090537,b=c*(.983729*c+.4329510)+.238081;return clamp(B*(a/b),0.,1.);}
float lit(sampler2DShadow s,vec3 p,float t){if(any(lessThan(p,vec3(0)))||any(greaterThan(p,vec3(1))))return 1.;
#ifdef FINE
float r=0.;for(int i=0;i<4;i++){vec2 o=vec2(float(i&1)-.5,float(i>>1)-.5)*1.4*t;r+=texture(s,vec3(p.xy+o,p.z));}r*=.25;
#else
float r=texture(s,p);
#endif
vec2 e=abs(p.xy*2.-1.);return mix(r,1.,smoothstep(.86,1.,max(e.x,e.y)));}
void main(){float vD=distance(vW,eye);vec3 n=normalize(vN);vec4 t=vec4(1);float rg=rough,sp=1.;
#ifdef GROUND
vec2 u=vec2(vW.x,-vW.z)/2.6;vec2 mu=vec2(vW.x/112.+.5,-vW.z/90.+.5);vec3 mk=texture(mask,clamp(mu,.002,.998)).rgb;vec3 a1=texture(map,u).rgb,b1=texture(over,u*.93).rgb,A=a1,B=b1;const vec3 G=vec3(.333);float la=dot(a1,G),lb=dot(b1,G);
#ifdef FINE
vec3 a2=texture(map,u*.31+.37).rgb,b2=texture(over,u*.27+.2).rgb;A=mix(a1,a2*(la/max(dot(a2,G),.03)),.45);B=mix(b1,b2*(lb/max(dot(b2,G),.03)),.4);
#endif
float k=smoothstep(.34,.66,mk.r+(lb-la)*.9+(mk.g-.5)*.35);t.rgb=mix(A,B,k)*(.72+mk.g*.55)*(1.-mk.b*.6);
#elif !defined(PLAIN)
t=texture(map,vU);
#endif
#ifdef CUT
if(t.a<cut)discard;
#endif
#ifdef SKIN
if(!(vU.x>.5&&vU.y<.5)){float hi=max(t.r,max(t.g,t.b)),lo=min(t.r,min(t.g,t.b));t.rgb*=mix(team,vec3(1),smoothstep(.42,.6,(hi-lo)/max(hi,.02))*step(t.b,t.r));}
#endif
vec3 v=vC.rgb;
#ifdef PAINT
v=mix(vec3(dot(v,vec3(.3333))*1.5+.25),v,.9);
#endif
vec3 al=t.rgb*v*tint;vec3 V=(eye-vW)/vD;
#ifdef NORMAL
if(vD<32.){
#ifdef GROUND
vec2 q=u;
#else
vec2 q=vU;
#endif
vec3 m=texture(nor,q).xyz*2.-1.;vec3 dx=dFdx(vW),dy=dFdy(vW);vec2 ux=dFdx(q),uy=dFdy(q);vec3 a=cross(dy,n)*ux.x+cross(n,dx)*uy.x,b=cross(dy,n)*ux.y+cross(n,dx)*uy.y;float iv=inversesqrt(max(dot(a,a),dot(b,b))+1e-12);n=normalize(mix(n,normalize(a*iv*m.x+b*iv*m.y+n*m.z),1.-smoothstep(20.,32.,vD)));}
#endif
float nl=dot(n,sun);
#ifdef CUT
nl=nl*.75+.25;
#endif
nl=max(nl,0.);float s=nl>0.?min(lit(sh0,s0,1./2048.),lit(sh1,s1,1./1024.)):0.;
vec3 h=normalize(sun+V);float nh=max(dot(n,h),0.),a=rg*rg,d=nh*nh*(a*a-1.)+1.,D=a*a/(3.14159*d*d),f0=mix(.04,.5,metal),F=f0+(1.-f0)*pow(1.-max(dot(V,h),0.),5.);
vec3 SUN=vec3(4.3,3.23,2.16);vec3 amb=mix(vec3(.17,.15,.12),vec3(.30,.36,.46),n.y*.5+.5);
vec3 c=al*(1.-metal*.6)*(SUN*nl*s*.3183+amb)+SUN*nl*s*min(D*F*.25,2.)*.6+mix(vec3(0),al,metal)*amb*.9;
#ifdef SKIN
c+=al*pow(1.-max(dot(n,V),0.),3.)*.35;
#endif
c=aces(c);c=mix(12.92*c,1.055*pow(c,vec3(.41666))-.055,step(.0031308,c));float f=smoothstep(38.,205.,vD);O=vec4(mix(c,vec3(.851,.863,.863),f),1);}
#endif)";
struct Prog { GLuint p; GLint VP, L0, L1, eye, sway, wind, tiles, tint, team, sun, cut, metal, rough, bones; };
static vector<std::pair<std::string, Prog>> progs; static bool fine = true;
static GLuint shader(GLenum t, const std::string &s) { GLuint h = glCreateShader(t); const char *c = s.c_str(); glShaderSource(h, 1, &c, nullptr); glCompileShader(h); GLint ok; glGetShaderiv(h, GL_COMPILE_STATUS, &ok); if (!ok) { char l[900]; glGetShaderInfoLog(h, 900, nullptr, l); fprintf(stderr, "shader: %s\n", l); } return h; }
static GLuint link(const std::string &d, const char *v, const char *f) { std::string h = "#version 300 es\n" + d; GLuint p = glCreateProgram(), a = shader(GL_VERTEX_SHADER, h + v), b = shader(GL_FRAGMENT_SHADER, h + f); glAttachShader(p, a); glAttachShader(p, b); glLinkProgram(p); glDeleteShader(a); glDeleteShader(b); GLint ok; glGetProgramiv(p, GL_LINK_STATUS, &ok); if (!ok) { char l[900]; glGetProgramInfoLog(p, 900, nullptr, l); fprintf(stderr, "link: %s\n", l); } return p; }
static Prog &prog(const std::string &d0) {
  std::string d = d0 + (fine ? "#define FINE\n" : ""); for (auto &q : progs) if (q.first == d) return q.second; Prog p; p.p = link(d, VERT, FRAG); glUseProgram(p.p); auto U = [&](const char *n) { return glGetUniformLocation(p.p, n); };
  p.VP = U("VP"); p.L0 = U("L0"); p.L1 = U("L1"); p.eye = U("eye"); p.sway = U("sway"); p.wind = U("wind"); p.tiles = U("tiles"); p.tint = U("tint"); p.team = U("team"); p.sun = U("sun"); p.cut = U("cut"); p.metal = U("metal"); p.rough = U("rough"); p.bones = U("bones"); const char *S[] = {"map", "nor", "over", "mask", "sh0", "sh1"}; for (int i = 0; i < 6; i++) { GLint l = U(S[i]); if (l >= 0) glUniform1i(l, i); } progs.push_back({d, p}); return progs.back().second;
}
static GLuint vao, vbo, ibo, inst, vaoMan[4], vboMan[4], iboMan[4], shadowTex[3], shadowFbo[3], quadVao, quadVbo, skyProg, bitProg, skyVao;
static int W = 1, HH = 1; static float quality = 1; static int draws, tris;
static V3 sunDir = norm({-26, 38, 22}); static M4 L0, L1, VP; static V3 cam, camF; static V3 shadowAt = {1e9f, 0, 0};
static float planes[6][4];
static void frustum(const M4 &m) { for (int i = 0; i < 6; i++) { float s = i & 1 ? -1 : 1; int r = i / 2; float l = 0; for (int c = 0; c < 4; c++) { planes[i][c] = m.m[c * 4 + 3] + s * m.m[c * 4 + r]; if (c < 3) l += planes[i][c] * planes[i][c]; } l = 1 / sqrtf(l); for (float &c : planes[i]) c *= l; } }
static bool seen(V3 c, float r) { for (auto &p : planes) if (p[0] * c.x + p[1] * c.y + p[2] * c.z + p[3] < -r) return false; return true; }
static bool seenBox(const float *lo, const float *hi) { for (auto &p : planes) if (p[0] * (p[0] > 0 ? hi[0] : lo[0]) + p[1] * (p[1] > 0 ? hi[1] : lo[1]) + p[2] * (p[2] > 0 ? hi[2] : lo[2]) + p[3] < 0) return false; return true; }
static void bindTex(int unit, int t) { static int have[4] = {-9, -9, -9, -9}; if (t < 0 || have[unit] == t) return; have[unit] = t; glActiveTexture(GL_TEXTURE0 + unit); glBindTexture(GL_TEXTURE_2D, tex[t]); }
static std::string defs(const Mat &m, bool depth) { std::string d; if (depth) { d = "#define DEPTH\n"; if (m.cut > 0) d += "#define CUT\n"; if (m.sway > 0) d += "#define SWAY\n"; return d; } if (m.type == 3) d += "#define GROUND\n"; if (m.type == 4) d += "#define PLAIN\n"; if (m.cut > 0) d += "#define CUT\n"; if (m.sway > 0) d += "#define SWAY\n"; if (m.paint) d += "#define PAINT\n"; if (m.nor >= 0 && fine) d += "#define NORMAL\n"; return d; }
static float windT; static const M4 *curVP;
static void use(Prog &p, bool depth) { static GLuint cur = 0; static int frame = -1; extern int frameNo; (void)frame; glUseProgram(p.p); cur = p.p; glUniformMatrix4fv(p.VP, 1, 0, curVP->m); glUniform1f(p.wind, windT); if (!depth) { glUniformMatrix4fv(p.L0, 1, 0, L0.m); glUniformMatrix4fv(p.L1, 1, 0, L1.m); glUniform3f(p.eye, cam.x, cam.y, cam.z); glUniform3f(p.sun, sunDir.x, sunDir.y, sunDir.z); } }
int frameNo = 0; static int lastMat = -1; static bool lastDepth = false; static Prog *curProg = nullptr;
static void setMat(int i, bool depth) {
  if (i == lastMat && depth == lastDepth) return; const Mat &m = mats[i]; static Prog *by[2][64]; static bool fineWas = true; if (fineWas != fine) { memset(by, 0, sizeof by); fineWas = fine; } if (!by[depth][i]) { by[depth][i] = new Prog(prog(defs(m, depth))); } Prog *p = by[depth][i]; if (!curProg || curProg->p != p->p || depth != lastDepth || lastMat < 0) use(*p, depth); curProg = p; lastMat = i; lastDepth = depth;
  glUniform1f(p->tiles, m.type == 3 ? 1 : m.rep); if (m.sway > 0) glUniform1f(p->sway, m.sway); if (m.cut > 0) glUniform1f(p->cut, m.cut); if (!depth) { glUniform3f(p->tint, m.r, m.g, m.b); glUniform1f(p->metal, m.metal); glUniform1f(p->rough, max(.35f, m.rough * .85f)); if (m.nor >= 0 && fine) bindTex(1, m.nor); if (m.type == 3) { bindTex(2, texOver); bindTex(3, texMask); } } if (!depth || m.cut > 0) bindTex(0, m.tex); if (m.two) glDisable(GL_CULL_FACE); else glEnable(GL_CULL_FACE);
}
static void one(const R34 *m = nullptr) { static const float I[12] = {1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0}; const float *a = m ? m->m : I; for (int i = 4; i < 8; i++) glDisableVertexAttribArray(i); for (int i = 0; i < 3; i++) glVertexAttrib4fv(4 + i, a + i * 4); const float k = .7843f; glVertexAttrib4f(7, k, k, k, 1); }
static void drawOne(const Geo &g) { glDrawElements(GL_TRIANGLES, g.ni, GL_UNSIGNED_INT, (void *)(intptr_t)(g.i * 4)); draws++; tris += g.ni / 3; }
// Many copies in one go. Everything chosen this frame goes into one buffer, uploaded once.
struct Batch { int geo, at, n; }; static vector<Batch> batches; static vector<Inst> chosen;
static void upload() { glBindBuffer(GL_ARRAY_BUFFER, inst); if (!chosen.empty()) glBufferData(GL_ARRAY_BUFFER, chosen.size() * sizeof(Inst), chosen.data(), GL_STREAM_DRAW); }
static void drawBatches(bool depth, bool leaves) { for (auto &b : batches) { const Geo &g = geos[b.geo]; if (!b.n || (mats[g.mat].cut > 0) != leaves) continue; setMat(g.mat, depth); glBindBuffer(GL_ARRAY_BUFFER, inst); for (int i = 0; i < 3; i++) { glEnableVertexAttribArray(4 + i); glVertexAttribPointer(4 + i, 4, GL_FLOAT, 0, 52, (void *)(intptr_t)(b.at * 52 + i * 16)); } glEnableVertexAttribArray(7); glVertexAttribPointer(7, 4, GL_UNSIGNED_BYTE, 1, 52, (void *)(intptr_t)(b.at * 52 + 48)); glDrawElementsInstanced(GL_TRIANGLES, g.ni, GL_UNSIGNED_INT, (void *)(intptr_t)(g.i * 4), b.n); draws++; tris += g.ni / 3 * b.n; } }
static float radius(const Geo &g) { return .5f * sqrtf(powf(g.hi[0] - g.lo[0], 2) + powf(g.hi[1] - g.lo[1], 2) + powf(g.hi[2] - g.lo[2], 2)); }
template <class F> static void choose(int geo, const Geo &from, F keep) { const Geo &g = geos[geo]; float r = radius(from), cx = (from.lo[0] + from.hi[0]) / 2, cyy = (from.lo[1] + from.hi[1]) / 2, cz = (from.lo[2] + from.hi[2]) / 2; int at = chosen.size(); for (int i = 0; i < from.c; i++) { const Inst &q = insts[from.n + i]; const float *m = q.m.m; V3 c = {m[0] * cx + m[1] * cyy + m[2] * cz + m[3], m[4] * cx + m[5] * cyy + m[6] * cz + m[7], m[8] * cx + m[9] * cyy + m[10] * cz + m[11]}; float s = sqrtf(m[0] * m[0] + m[4] * m[4] + m[8] * m[8]), t = m[5], k = max(s, t); if (keep({m[3], 0, m[11]}, c, r * k)) chosen.push_back(q); } (void)g; batches.push_back({geo, at, (int)chosen.size() - at}); }
static void drawMen(bool depth) {
  static Prog *pr[2]; static bool fw = true; if (fw != fine) { pr[0] = pr[1] = nullptr; fw = fine; } if (!pr[depth]) pr[depth] = new Prog(prog(depth ? "#define DEPTH\n#define SKIN\n" : "#define SKIN\n")); Prog &p = *pr[depth]; use(p, depth); lastMat = -1; curProg = nullptr; glEnable(GL_CULL_FACE); glUniform1f(p.tiles, 1); if (!depth) { glUniform3f(p.tint, 1, 1, 1); glUniform1f(p.metal, 0); glUniform1f(p.rough, .8f); }
  for (auto &m : P) { if (m.dead > 3.2f || !seen(m.p + V3{0, .9f, 0}, 1.3f)) continue; if (!m.bot && len(cam - (m.p + V3{0, 1.4f, 0})) < .75f && !depth) continue; glBindVertexArray(vaoMan[m.who]); glUniform4fv(p.bones, nBone * 3, m.bone[0].m); if (!depth) { bindTex(0, men[m.who].tex); if (m.team) glUniform3f(p.team, .87f, .46f, .24f); else glUniform3f(p.team, .34f, .51f, .87f); } glDrawElements(GL_TRIANGLES, men[m.who].ni, GL_UNSIGNED_INT, nullptr); draws++; tris += men[m.who].ni / 3; }
  glBindVertexArray(vao); setMat(geos[gunGeo].mat, depth); glDisable(GL_CULL_FACE); for (auto &m : P) { if (m.dead > 3.2f || !seen(m.p + V3{0, .9f, 0}, 1.3f) || (!m.bot && !depth && len(cam - (m.p + V3{0, 1.4f, 0})) < .75f)) continue; if (depth && len(m.p - cam) > 25) continue; one(&m.bone[nBone - 1]); drawOne(geos[gunGeo]); } lastMat = -1; one();
}
static void shadowMap(int k, int size, float half, V3 at, M4 &L, bool fresh = true) {
  V3 up = {0, 1, 0}, z = sunDir * -1; M4 v = view({0, 0, 0}, z, up); float tx = half * 2 / size, x = v.m[0] * at.x + v.m[4] * at.y + v.m[8] * at.z, y = v.m[1] * at.x + v.m[5] * at.y + v.m[9] * at.z; x -= floorf(x / tx) * tx; y -= floorf(y / tx) * tx; v = view(at + sunDir * 60, z, up); v.m[12] += x; v.m[13] += y; /* whole texels, so edges do not crawl */ v = view(at + sunDir * 60, z, up); L = mul(ortho(half, 5, 125), v); glBindFramebuffer(GL_FRAMEBUFFER, shadowFbo[k]); glViewport(0, 0, size, size); if (fresh) glClear(GL_DEPTH_BUFFER_BIT); glEnable(GL_POLYGON_OFFSET_FILL); glPolygonOffset(1.6f, 3); curVP = &L; frustum(L); lastMat = -1; curProg = nullptr;
}
static void drawBits(float dt) {
  struct Q { float x, y, z, u, v, r, g, b, a; }; static vector<Q> q; q.clear(); V3 right = norm(cross(camF, {0, 1, 0})), up = cross(right, camF);
  auto quad = [&](V3 a, V3 b, V3 c, V3 d, float r, float g, float bl, float al) { Q k[4] = {{a.x, a.y, a.z, 0, 0, r, g, bl, al}, {b.x, b.y, b.z, 1, 0, r, g, bl, al}, {c.x, c.y, c.z, 1, 1, r, g, bl, al}, {d.x, d.y, d.z, 0, 1, r, g, bl, al}}; for (int i : {0, 1, 2, 0, 2, 3}) q.push_back(k[i]); };
  for (size_t i = 0; i < bits.size();) { Bit &b = bits[i]; b.t -= dt; b.v.y -= 9 * dt; b.p = b.p + b.v * dt; if (b.t <= 0 || b.p.y < 0) { b = bits.back(); bits.pop_back(); continue; } V3 x = right * b.s, y = up * b.s; quad(b.p - x - y, b.p + x - y, b.p + x + y, b.p - x + y, b.r, b.g, b.b, min(1.f, b.t * 5)); i++; } int solid = q.size();
  for (size_t i = 0; i < tracers.size();) { Tracer &t = tracers[i]; t.t += dt * 190; if (t.t > t.l) { t = tracers.back(); tracers.pop_back(); continue; } V3 d = norm(t.b - t.a), a = t.a + d * t.t, b = t.a + d * min(t.l, t.t + 5), s = norm(cross(d, camF)) * .014f; quad(a - s, a + s, b + s, b - s, 1, .82f, .5f, .8f); i++; }
  for (auto &m : P) if (m.flash > 0 && m.alive) { float s = .13f + rnd() * .1f; V3 x = right * s, y = up * s; quad(m.muzzle - x - y, m.muzzle + x - y, m.muzzle + x + y, m.muzzle - x + y, 1, .72f, .32f, 1); }
  if (q.empty()) return; glUseProgram(bitProg); curProg = nullptr; lastMat = -1; glUniformMatrix4fv(glGetUniformLocation(bitProg, "VP"), 1, 0, VP.m); glBindVertexArray(quadVao); glBindBuffer(GL_ARRAY_BUFFER, quadVbo); glBufferData(GL_ARRAY_BUFFER, q.size() * sizeof(Q), q.data(), GL_STREAM_DRAW); glDisable(GL_CULL_FACE); glEnable(GL_BLEND); glDepthMask(0); if (solid) { glBlendFunc(GL_SRC_ALPHA, GL_ONE_MINUS_SRC_ALPHA); glDrawArrays(GL_TRIANGLES, 0, solid); draws++; } if ((int)q.size() > solid) { glBlendFunc(GL_SRC_ALPHA, GL_ONE); glDrawArrays(GL_TRIANGLES, solid, q.size() - solid); draws++; } glDepthMask(1); glDisable(GL_BLEND); glBindVertexArray(vao);
}
static float zoomT = 0, camD = 2.35f, camY = 0, idleCam = 0;
static void render(float dt) {
  draws = tris = 0; frameNo++; windT += dt; float asp = (float)W / HH, wide = clampf(1.15f / max(.4f, asp), 1, 1.35f); Man &me = P[0];
  if (running) { zoomT += ((me.ads && me.alive ? 1 : 0) - zoomT) * min(1.f, dt * 12); V3 o = shoulder(me), d = dirOf(me.yaw, me.pitch); float want = 2.35f - zoomT * 1.15f, room = ray(o, d * -1, want + .3f) - .25f, to = max(.05f, min(want, room)); camD = to < camD ? to : camD + (to - camD) * min(1.f, dt * 8); camY += (o.y - camY) * (fabsf(o.y - camY) > 1.5f ? 1 : min(1.f, dt * 16)); cam = {o.x - d.x * camD, max(.15f, camY - d.y * camD), o.z - d.z * camD}; camF = d; }
  else { idleCam += dt * .06f; float a = idleCam; cam = {-12 + cosf(a) * 11, 3.4f, 4 + sinf(a) * 9}; float r = ray({-12, 3.2f, 4}, norm(cam - V3{-12, 3.2f, 4}), 12); (void)r; camF = norm(V3{-12, 1.7f, 4} - cam); }
  float fov = (68 - 20 * zoomT) * wide * PI / 180; VP = mul(perspective(min(fov, 1.66f), asp, .08f, 260), view(cam, camF, {0, 1, 0})); for (auto &m : P) pose(m, dt);
  glEnable(GL_DEPTH_TEST); glDepthFunc(GL_LEQUAL); glColorMask(0, 0, 0, 0); glBindVertexArray(vao); one();
  // The still things' shadows are kept. After a few steps new ones are drawn next to the old, a part in every frame, and then the two are swapped, so no frame has to do it all.
  { const int PARTS = 6; static int part = -1; static V3 nextAt; static M4 nextL; V3 here = {cam.x, 0, cam.z}; float gone = len(here - shadowAt); bool all = gone > 22; if (all || (part < 0 && gone > 5)) { nextAt = here; part = 0; }
    while (part >= 0) {
      shadowMap(2, 2048, 46, nextAt, nextL, part == 0); batches.clear(); chosen.clear(); int c = 0; auto in = [&](V3 p, V3 mid, float r) { return c++ % PARTS == part && seen(mid, r); };
      for (int i = 0; i < nStand; i++) { const Geo &card = geos[stands[i * 3]]; if (!card.cast) continue; int was = c; choose(stands[i * 3 + 1], card, in); c = was; choose(stands[i * 3 + 2], card, in); } for (int i = 0; i < nGeo; i++) if (geos[i].kind == 1 && geos[i].cast) choose(i, geos[i], in); upload();
      one(); for (int i = 0; i < nGeo; i++) if (geos[i].kind == 0 && geos[i].cast && i % PARTS == part && seenBox(geos[i].lo, geos[i].hi)) { setMat(geos[i].mat, true); drawOne(geos[i]); } drawBatches(true, false); drawBatches(true, true); one();
      if (++part == PARTS) { part = -1; std::swap(shadowTex[0], shadowTex[2]); std::swap(shadowFbo[0], shadowFbo[2]); L0 = nextL; shadowAt = nextAt; } if (!all) break;
    } }
  { V3 c = running ? me.p : V3{-12, 0, 4}; shadowMap(1, 1024, 20, c, L1); drawMen(true); }
  glDisable(GL_POLYGON_OFFSET_FILL); glColorMask(1, 1, 1, 1); glBindFramebuffer(GL_FRAMEBUFFER, 0); glViewport(0, 0, W, HH); glClear(GL_DEPTH_BUFFER_BIT); glActiveTexture(GL_TEXTURE4); glBindTexture(GL_TEXTURE_2D, shadowTex[0]); glActiveTexture(GL_TEXTURE5); glBindTexture(GL_TEXTURE_2D, shadowTex[1]); curVP = &VP; frustum(VP); lastMat = -1; curProg = nullptr;
  // near things first, so what they hide costs nothing
  drawMen(false); one(); static vector<std::pair<float, int>> list; list.clear(); for (int i = 0; i < nGeo; i++) { const Geo &g = geos[i]; if (g.kind || !seenBox(g.lo, g.hi)) continue; float dx = max(max(g.lo[0] - cam.x, cam.x - g.hi[0]), 0.f), dz = max(max(g.lo[2] - cam.z, cam.z - g.hi[2]), 0.f), d = hypotf(dx, dz); list.push_back({mats[g.mat].type == 3 ? 1e6f : floorf(d / 14) * 100 + g.mat, i}); } std::sort(list.begin(), list.end());
  for (auto &q : list) if (q.first < 1e5f) { setMat(geos[q.second].mat, false); drawOne(geos[q.second]); }
  batches.clear(); chosen.clear(); float reach = 26 + 16 * quality, bush = 15 + 12 * quality, grass = 16 + 20 * quality; for (int i = 0; i < nStand; i++) { const Geo &card = geos[stands[i * 3]]; float R = card.hi[1] > 3 ? reach : bush; auto nearBy = [&](V3 p, V3 c, float r) { return hypotf(p.x - cam.x, p.z - cam.z) < R && seen(c, r); }; auto farOff = [&](V3 p, V3 c, float r) { return hypotf(p.x - cam.x, p.z - cam.z) >= R && seen(c, r); }; choose(stands[i * 3 + 1], card, nearBy); choose(stands[i * 3 + 2], card, nearBy); choose(stands[i * 3], card, farOff); }
  for (int i = 0; i < nGeo; i++) if (geos[i].kind == 1) { bool tuft = mats[geos[i].mat].cut > 0; choose(i, geos[i], [&](V3 p, V3 c, float r) { return (!tuft || hypotf(p.x - cam.x, p.z - cam.z) < grass) && seen(c, r); }); } upload(); drawBatches(false, false); one(); for (auto &q : list) if (q.first > 1e5f) { setMat(geos[q.second].mat, false); drawOne(geos[q.second]); } drawBatches(false, true); one();
  glUseProgram(skyProg); curProg = nullptr; lastMat = -1; bindTex(0, texSky); { V3 r = norm(cross(camF, {0, 1, 0})), u = cross(r, camF); float t = tanf(min(fov, 1.66f) / 2); glUniform3f(glGetUniformLocation(skyProg, "f"), camF.x, camF.y, camF.z); glUniform3f(glGetUniformLocation(skyProg, "r"), r.x * t * asp, r.y * t * asp, r.z * t * asp); glUniform3f(glGetUniformLocation(skyProg, "u"), u.x * t, u.y * t, u.z * t); } glBindVertexArray(skyVao); glDisable(GL_CULL_FACE); glDrawArrays(GL_TRIANGLES, 0, 3); draws++; glBindVertexArray(vao); drawBits(dt);
}

/* ---------------------------------------------------------------- what the page calls */
static float hud[40]; static float evOut[720];
extern "C" {
EMSCRIPTEN_KEEPALIVE uint8_t *room_for(int n) { return file = (uint8_t *)malloc(n); }
EMSCRIPTEN_KEEPALIVE int new_texture(int i) { if ((int)tex.size() <= i) tex.resize(i + 1); if (!tex[i]) glGenTextures(1, &tex[i]); return tex[i]; }
EMSCRIPTEN_KEEPALIVE int gl_start(int antialias) { EmscriptenWebGLContextAttributes a; emscripten_webgl_init_context_attributes(&a); a.majorVersion = 2; a.alpha = 0; a.antialias = antialias; a.powerPreference = EM_WEBGL_POWER_PREFERENCE_HIGH_PERFORMANCE; auto c = emscripten_webgl_create_context("#view", &a); if (c <= 0) return 0; emscripten_webgl_make_context_current(c); return c; }
EMSCRIPTEN_KEEPALIVE void set_up() {
  H = (const int *)file; nMat = H[1]; nGeo = H[2]; nStand = H[3]; nBox = H[4]; nMen = H[5]; nBone = H[7]; texOver = H[8]; texMask = H[9]; texSky = H[10]; gunGeo = H[11]; const int *o = H + 12; mats = (const Mat *)(file + o[0]); geos = (const Geo *)(file + o[1]); stands = (const int *)(file + o[2]); boxes = (const Box *)(file + o[3]); men = (const ManData *)(file + o[4]); clips = (const Clip *)(file + o[5]); upper = file + o[6]; const int *q = o + 7; insts = (const Inst *)(file + q[4]); blob = file + q[5];
  glGenVertexArrays(1, &vao); glBindVertexArray(vao); glGenBuffers(1, &vbo); glGenBuffers(1, &ibo); glGenBuffers(1, &inst); glBindBuffer(GL_ARRAY_BUFFER, vbo); glBufferData(GL_ARRAY_BUFFER, q[1] * 24, file + q[0], GL_STATIC_DRAW);
  // indexes count from the start of all points
  { vector<uint32_t> ix((const uint32_t *)(file + q[2]), (const uint32_t *)(file + q[2]) + q[3]); for (int i = 0; i < nGeo; i++) for (int k = 0; k < geos[i].ni; k++) ix[geos[i].i + k] += geos[i].v; glBindBuffer(GL_ELEMENT_ARRAY_BUFFER, ibo); glBufferData(GL_ELEMENT_ARRAY_BUFFER, ix.size() * 4, ix.data(), GL_STATIC_DRAW); }
  auto attr = [](int l, int n, GLenum t, int nrm, int st, int at) { glEnableVertexAttribArray(l); glVertexAttribPointer(l, n, t, nrm, st, (void *)(intptr_t)at); }; attr(0, 3, GL_FLOAT, 0, 24, 0); attr(1, 4, GL_BYTE, 1, 24, 12); attr(2, 2, GL_HALF_FLOAT, 0, 24, 16); attr(3, 4, GL_UNSIGNED_BYTE, 1, 24, 20); for (int i = 4; i < 8; i++) glVertexAttribDivisor(i, 1);
  for (int i = 0; i < nMen; i++) { glGenVertexArrays(1, &vaoMan[i]); glBindVertexArray(vaoMan[i]); glGenBuffers(1, &vboMan[i]); glGenBuffers(1, &iboMan[i]); glBindBuffer(GL_ARRAY_BUFFER, vboMan[i]); glBufferData(GL_ARRAY_BUFFER, men[i].nv * 28, blob + men[i].v, GL_STATIC_DRAW); glBindBuffer(GL_ELEMENT_ARRAY_BUFFER, iboMan[i]); glBufferData(GL_ELEMENT_ARRAY_BUFFER, men[i].ni * 4, blob + men[i].i, GL_STATIC_DRAW); attr(0, 3, GL_FLOAT, 0, 28, 0); attr(1, 4, GL_BYTE, 1, 28, 12); attr(2, 2, GL_HALF_FLOAT, 0, 28, 16); glEnableVertexAttribArray(8); glVertexAttribIPointer(8, 4, GL_UNSIGNED_BYTE, 28, (void *)20); attr(9, 4, GL_UNSIGNED_BYTE, 1, 28, 24); }
  glGenVertexArrays(1, &quadVao); glBindVertexArray(quadVao); glGenBuffers(1, &quadVbo); glBindBuffer(GL_ARRAY_BUFFER, quadVbo); attr(0, 3, GL_FLOAT, 0, 36, 0); attr(1, 2, GL_FLOAT, 0, 36, 12); attr(2, 4, GL_FLOAT, 0, 36, 20); glGenVertexArrays(1, &skyVao); glBindVertexArray(vao);
  glGenTextures(3, shadowTex); glGenFramebuffers(3, shadowFbo); for (int i = 0; i < 3; i++) { int s = i == 1 ? 1024 : 2048; glActiveTexture(GL_TEXTURE4 + i); glBindTexture(GL_TEXTURE_2D, shadowTex[i]); glTexStorage2D(GL_TEXTURE_2D, 1, GL_DEPTH_COMPONENT24, s, s); for (GLenum f : {GL_TEXTURE_MIN_FILTER, GL_TEXTURE_MAG_FILTER}) glTexParameteri(GL_TEXTURE_2D, f, GL_LINEAR); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_COMPARE_MODE, GL_COMPARE_REF_TO_TEXTURE); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_COMPARE_FUNC, GL_LEQUAL); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE); glBindFramebuffer(GL_FRAMEBUFFER, shadowFbo[i]); glFramebufferTexture2D(GL_FRAMEBUFFER, GL_DEPTH_ATTACHMENT, GL_TEXTURE_2D, shadowTex[i], 0); GLenum none = GL_NONE; glDrawBuffers(1, &none); glReadBuffer(GL_NONE); }
  skyProg = link("", "uniform vec3 f,r,u;out vec3 d;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);d=f+r*p.x+u*p.y;gl_Position=vec4(p,1,1);}", "precision highp float;in vec3 d;uniform sampler2D map;out vec4 O;void main(){vec3 n=normalize(d);vec2 q=vec2(atan(n.z,n.x)/6.2831853+.5,asin(clamp(n.y,-1.,1.))/3.14159+.5);vec3 c=textureLod(map,q,0.).rgb;c=mix(12.92*c,1.055*pow(c,vec3(.41666))-.055,step(.0031308,c));O=vec4(mix(vec3(.851,.863,.863),c,smoothstep(-.01,.16,n.y)),1);}");
  bitProg = link("", "layout(location=0) in vec3 p;layout(location=1) in vec2 a;layout(location=2) in vec4 c;uniform mat4 VP;out vec2 q;out vec4 k;void main(){q=a*2.-1.;k=c;gl_Position=VP*vec4(p,1);}", "precision mediump float;in vec2 q;in vec4 k;out vec4 O;void main(){float r=1.-dot(q,q);if(r<=0.)discard;O=vec4(k.rgb,k.a*min(1.,r*1.6));}");
  for (int i = 0; i < nBox; i++) { auto &b = boxes[i]; for (int u = sq(b.x0 - .6f, HX); u <= sq(b.x1 + .6f, HX); u++) for (int v = sq(b.z0 - .6f, HZ); v <= sq(b.z1 + .6f, HZ); v++) cells[u + v * STR].push_back(i); }
  for (int c = 0; c < GW * GH; c++) { V3 m = mid(c); bool ok = true; for (int i : nearBoxes(m.x, m.z)) { auto &b = boxes[i]; if (b.y0 < 1.8f && b.k != PLANK && m.x > b.x0 - .45f && m.x < b.x1 + .45f && m.z > b.z0 - .45f && m.z < b.z1 + .45f) ok = false; } if ((openCell[c] = ok)) freeCells.push_back(c); }
  for (int i = 0; i < 8; i++) { Man m; m.id = i; m.team = i < 4 ? 0 : 1; m.who = i % nMen; m.bot = true; P.push_back(m); } for (auto &m : P) spawn(m); for (auto &m : P) pose(m, .01f); glFrontFace(GL_CCW); glCullFace(GL_BACK);
}
EMSCRIPTEN_KEEPALIVE void screen(int w, int h) { W = w; HH = h; }
EMSCRIPTEN_KEEPALIVE void look_of(float q, int f) { quality = q; fine = f; if (!mats) return; curVP = &VP; glBindVertexArray(vao); for (int d = 0; d < 2; d++) for (int i = 0; i < nMat; i++) setMat(i, d); lastMat = -1; curProg = nullptr; }   // every shader is made now, not in the middle of a match
EMSCRIPTEN_KEEPALIVE void play(int lv, int on) { level = lv; running = on; P[0].bot = !on; score[0] = score[1] = 0; timeLeft = 240; over = 0; for (auto &m : P) { m.kills = m.deaths = 0; spawn(m); } if (on) { camY = eyeOf(P[0]).y; emit(8); } events.clear(); }
// buttons: 1 fire, 2 aim, 4 jump, 8 crouch, 16 run, 32 reload
EMSCRIPTEN_KEEPALIVE void input(float x, float y, float dyaw, float dpitch, int b) { Man &m = P[0]; if (!running) return; m.ix = x; m.iy = y; m.yaw += dyaw; m.pitch = clampf(m.pitch + dpitch, -1.35f, 1.35f); m.fire = b & 1; m.ads = b & 2; m.jump = b & 4; m.wantLow = b & 8; m.wantRun = b & 16; if ((b & 32) && m.load <= 0 && m.mag < 30 && m.alive) { m.load = 2; emit(4, 0, 0, m.p); } }
EMSCRIPTEN_KEEPALIVE float *frame(float dt) {
  dt = clampf(dt, .001f, .05f); int n = dt > .02f ? 2 : 1; for (int i = 0; i < n; i++) step(dt / n); render(dt); Man &m = P[0]; float *h = hud; h[0] = m.hp; h[1] = m.mag; h[2] = score[0]; h[3] = score[1]; h[4] = timeLeft; h[5] = over; h[6] = m.alive; h[7] = m.wait; h[8] = m.load; h[9] = draws; h[10] = tris; h[11] = m.kills; h[12] = m.deaths; h[13] = m.yaw; h[14] = m.p.x; h[15] = m.p.z; h[16] = cam.x; h[17] = cam.y; h[18] = cam.z; h[19] = m.ads; h[20] = (float)min((int)events.size(), 120); h[21] = m.hurt; h[22] = m.shield > 0; h[23] = m.crouch; h[24] = m.run;
  int k = (int)h[20]; memcpy(evOut, events.data(), k * sizeof(Ev)); events.clear(); return hud;
}
EMSCRIPTEN_KEEPALIVE float *event_list() { return evOut; }
EMSCRIPTEN_KEEPALIVE float *man(int i) { static float o[8]; Man &m = P[i]; V3 p = {m.p.x, m.p.y + 2.05f, m.p.z}; float c[4]; for (int k = 0; k < 4; k++) c[k] = VP.m[k] * p.x + VP.m[4 + k] * p.y + VP.m[8 + k] * p.z + VP.m[12 + k]; o[0] = c[3] > 0 ? c[0] / c[3] : 9; o[1] = c[3] > 0 ? c[1] / c[3] : 9; o[2] = c[3]; o[3] = m.team; o[4] = m.alive; o[5] = m.kills; o[6] = m.deaths; o[7] = m.hp; return o; }
EMSCRIPTEN_KEEPALIVE void test_place(float x, float z, float yaw, float pitch) { Man &m = P[0]; m.p = {x, 0, z}; m.v = {}; m.yaw = yaw; m.pitch = pitch; m.shield = 999; }
}
