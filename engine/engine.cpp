// The 3D engine of Fire Circle, in C++ (WebAssembly and WebGL 2): it draws the map, the soldiers, the weapons and the effects.
// The rules, bots, online rooms and poses are in js/tdm-*.js and js/people.js; js/engine.js loads this and passes everything on.
#include <GLES3/gl3.h>
#include <emscripten/emscripten.h>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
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
static const float PI = 3.14159265f;
static uint32_t seed = 20261228;
static float rnd() { seed ^= seed << 13; seed ^= seed >> 17; seed ^= seed << 5; return (seed & 0xffffff) / 16777216.f; }
struct M4 { float m[16]; };                                  // column by column, as GL wants it
static M4 mul(const M4 &a, const M4 &b) { M4 r; for (int c = 0; c < 4; c++) for (int i = 0; i < 4; i++) r.m[c * 4 + i] = a.m[i] * b.m[c * 4] + a.m[4 + i] * b.m[c * 4 + 1] + a.m[8 + i] * b.m[c * 4 + 2] + a.m[12 + i] * b.m[c * 4 + 3]; return r; }
static M4 perspective(float fov, float asp, float n, float f) { float t = 1 / tanf(fov / 2); return {{t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0}}; }
static M4 ortho(float r, float n, float f) { return {{1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1}}; }
static M4 view(V3 e, V3 fwd, V3 up) { V3 z = norm(fwd) * -1, x = norm(cross(up, z)), y = cross(z, x); return {{x.x, y.x, z.x, 0, x.y, y.y, z.y, 0, x.z, y.z, z.z, 0, -dot(x, e), -dot(y, e), -dot(z, e), 1}}; }
struct R34 { float m[12]; };                                 // three rows of four: a turn, a size and a place

/* ---------------------------------------------------------------- the map file */
struct Mat { int tex, nor, type, two, paint; float cut, metal, rough, rep, r, g, b, sway; };
struct Geo { int kind, mat, cast, v, nv, i, ni, n, c; float lo[3], hi[3]; };
struct Inst { R34 m; uint32_t col; };
static uint8_t *file = nullptr; static const Mat *mats = nullptr; static const Geo *geos; static const int *stands; static const Inst *insts;
static int nMat = 0, nGeo = 0, nStand = 0, texOver, texMask, texSky; static float landW = 112, landD = 90; static vector<GLuint> tex;

/* ---------------------------------------------------------------- who is on the screen */
static const int BONES = 54, MEN = 24;
struct ManIn { float who, team, gun, flags, x, y, z, flash, mx, my, mz, turn; float gunM[12]; float bone[BONES * 16]; };   // flags: 1 shown; bones are three.js matrices, column by column
static ManIn men[MEN + 1]; static R34 bones[MEN + 1][BONES]; static int nMen = 0;   // the last one is my own body in first person
struct Mesh { GLuint vao = 0, vbo = 0, ibo = 0; int n = 0, tex = -1; }; static Mesh body[8], gunMesh[16];
// The splash where a bullet hits a player: torn clouds that swell and fade, and drops that fly on with the bullet.
struct Splat { V3 p, v; float s, grow, fall, t, T, turn, spin, seed, r, g, b; }; static vector<Splat> splats;
struct Bit { V3 p, v; float t, s; float r, g, b; bool fall; }; static vector<Bit> bits;
struct Tracer { V3 a, b; float t, l; }; static vector<Tracer> tracers;
struct Hole { V3 p, n; }; static vector<Hole> holes; static size_t holeAt = 0;
static float ball[36]; static int nBall = 0; static V3 boom; static float boomT = 9;
struct Label { float tex, x, y, w, h; }; static Label labels[12]; static int nLabel = 0;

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
uniform sampler2D map,nor,over,mask;uniform sampler2DShadow sh0,sh1;uniform vec3 eye,tint,team;uniform vec3 sun;uniform float cut,metal,rough,expo,alone;uniform vec2 land;
vec3 aces(vec3 c){c*=expo;mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);c=A*c;vec3 a=c*(c+.0245786)-.000090537,b=c*(.983729*c+.4329510)+.238081;return clamp(B*(a/b),0.,1.);}
float lit(sampler2DShadow s,vec3 p,float t){if(any(lessThan(p,vec3(0)))||any(greaterThan(p,vec3(1))))return 1.;
#ifdef FINE
float r=0.;for(int i=0;i<4;i++){vec2 o=vec2(float(i&1)-.5,float(i>>1)-.5)*1.4*t;r+=texture(s,vec3(p.xy+o,p.z));}r*=.25;
#else
float r=texture(s,p);
#endif
vec2 e=abs(p.xy*2.-1.);return mix(r,1.,smoothstep(.86,1.,max(e.x,e.y)));}
void main(){float vD=distance(vW,eye);vec3 n=normalize(vN);vec4 t=vec4(1);float rg=rough,sp=1.;
#ifdef GROUND
vec2 u=vec2(vW.x,-vW.z)/2.6;vec2 mu=vec2(vW.x/land.x+.5,-vW.z/land.y+.5);vec3 mk=texture(mask,clamp(mu,.002,.998)).rgb;vec3 a1=texture(map,u).rgb,b1=texture(over,u*.93).rgb,A=a1,B=b1;const vec3 G=vec3(.333);float la=dot(a1,G),lb=dot(b1,G);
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
float hp=max(t.r,max(t.g,t.b)),lp=min(t.r,min(t.g,t.b));v=mix(vec3(dot(v,vec3(.3333))*1.5+.25),v,mix(.9,.15,smoothstep(.45,.7,(hp-lp)/max(hp,.01))));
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
nl=max(nl,0.);float s=alone>=0.?alone:nl>0.?min(lit(sh0,s0,1./2048.),lit(sh1,s1,1./1024.)):0.;
vec3 h=normalize(sun+V);float nh=max(dot(n,h),0.),a=rg*rg,d=nh*nh*(a*a-1.)+1.,D=a*a/(3.14159*d*d),f0=mix(.04,.5,metal),F=f0+(1.-f0)*pow(1.-max(dot(V,h),0.),5.);
vec3 SUN=vec3(4.3,3.23,2.16);vec3 amb=mix(vec3(.17,.15,.12),vec3(.30,.36,.46),n.y*.5+.5);
vec3 c=al*(1.-metal*.6)*(SUN*nl*s*.3183+amb)+SUN*nl*s*min(D*F*.25,2.)*.6+mix(vec3(0),al,metal)*amb*.9;
#ifdef SKIN
c+=al*pow(1.-max(dot(n,V),0.),3.)*.35;
#endif
c=aces(c);c=mix(12.92*c,1.055*pow(c,vec3(.41666))-.055,step(.0031308,c));float f=smoothstep(38.,205.,vD);O=vec4(mix(c,vec3(.851,.863,.863),f),1);}
#endif)";
struct Prog { GLuint p; GLint VP, L0, L1, eye, sway, wind, tiles, tint, team, sun, cut, metal, rough, bones, expo, alone, land; };
static vector<std::pair<std::string, Prog>> progs; static bool fine = true;
static GLuint shader(GLenum t, const std::string &s) { GLuint h = glCreateShader(t); const char *c = s.c_str(); glShaderSource(h, 1, &c, nullptr); glCompileShader(h); GLint ok; glGetShaderiv(h, GL_COMPILE_STATUS, &ok); if (!ok) { char l[900]; glGetShaderInfoLog(h, 900, nullptr, l); fprintf(stderr, "shader: %s\n", l); } return h; }
static GLuint link(const std::string &d, const char *v, const char *f) { std::string h = "#version 300 es\n" + d; GLuint p = glCreateProgram(), a = shader(GL_VERTEX_SHADER, h + v), b = shader(GL_FRAGMENT_SHADER, h + f); glAttachShader(p, a); glAttachShader(p, b); glLinkProgram(p); glDeleteShader(a); glDeleteShader(b); GLint ok; glGetProgramiv(p, GL_LINK_STATUS, &ok); if (!ok) { char l[900]; glGetProgramInfoLog(p, 900, nullptr, l); fprintf(stderr, "link: %s\n", l); } return p; }
static Prog &prog(const std::string &d0) {
  std::string d = d0 + (fine ? "#define FINE\n" : ""); for (auto &q : progs) if (q.first == d) return q.second; Prog p; p.p = link(d, VERT, FRAG); glUseProgram(p.p); auto U = [&](const char *n) { return glGetUniformLocation(p.p, n); };
  p.VP = U("VP"); p.L0 = U("L0"); p.L1 = U("L1"); p.eye = U("eye"); p.sway = U("sway"); p.wind = U("wind"); p.tiles = U("tiles"); p.tint = U("tint"); p.team = U("team"); p.sun = U("sun"); p.cut = U("cut"); p.metal = U("metal"); p.rough = U("rough"); p.bones = U("bones"); p.expo = U("expo"); p.alone = U("alone"); p.land = U("land"); const char *S[] = {"map", "nor", "over", "mask", "sh0", "sh1"}; for (int i = 0; i < 6; i++) { GLint l = U(S[i]); if (l >= 0) glUniform1i(l, i); } progs.push_back({d, p}); return progs.back().second;
}
static GLuint vao, vbo, ibo, inst, shadowTex[3], shadowFbo[3], quadVao, quadVbo, skyProg, bitProg, tagProg, skyVao;
static int W = 1, HH = 1; static float quality = 1, expo = 1.7f, alone = -1; static int draws, tris;
static V3 sunDir = norm({-26, 38, 22}); static M4 L0, L1, VP; static V3 cam, camF, camU, camR; static V3 shadowAt = {1e9f, 0, 0}; static int shadowPart = -1;
static float planes[6][4];
static void frustum(const M4 &m) { for (int i = 0; i < 6; i++) { float s = i & 1 ? -1 : 1; int r = i / 2; float l = 0; for (int c = 0; c < 4; c++) { planes[i][c] = m.m[c * 4 + 3] + s * m.m[c * 4 + r]; if (c < 3) l += planes[i][c] * planes[i][c]; } l = 1 / sqrtf(l); for (float &c : planes[i]) c *= l; } }
static bool seen(V3 c, float r) { for (auto &p : planes) if (p[0] * c.x + p[1] * c.y + p[2] * c.z + p[3] < -r) return false; return true; }
static bool seenBox(const float *lo, const float *hi) { for (auto &p : planes) if (p[0] * (p[0] > 0 ? hi[0] : lo[0]) + p[1] * (p[1] > 0 ? hi[1] : lo[1]) + p[2] * (p[2] > 0 ? hi[2] : lo[2]) + p[3] < 0) return false; return true; }
static int haveTex[4] = {-9, -9, -9, -9}; static void bindTex(int unit, int t) { if (t < 0 || haveTex[unit] == t) return; haveTex[unit] = t; glActiveTexture(GL_TEXTURE0 + unit); glBindTexture(GL_TEXTURE_2D, tex[t]); }
static std::string defs(const Mat &m, bool depth) { std::string d; if (depth) { d = "#define DEPTH\n"; if (m.cut > 0) d += "#define CUT\n"; if (m.sway > 0) d += "#define SWAY\n"; return d; } if (m.type == 3) d += "#define GROUND\n"; if (m.type == 4) d += "#define PLAIN\n"; if (m.cut > 0) d += "#define CUT\n"; if (m.sway > 0) d += "#define SWAY\n"; if (m.paint) d += "#define PAINT\n"; if (m.nor >= 0 && fine) d += "#define NORMAL\n"; return d; }
static float windT; static const M4 *curVP;
static void use(Prog &p, bool depth) { glUseProgram(p.p); glUniformMatrix4fv(p.VP, 1, 0, curVP->m); glUniform1f(p.wind, windT); if (!depth) { glUniformMatrix4fv(p.L0, 1, 0, L0.m); glUniformMatrix4fv(p.L1, 1, 0, L1.m); glUniform3f(p.eye, cam.x, cam.y, cam.z); glUniform3f(p.sun, sunDir.x, sunDir.y, sunDir.z); glUniform1f(p.expo, expo); glUniform1f(p.alone, alone); } }
static int lastMat = -1; static bool lastDepth = false; static Prog *curProg = nullptr; static Prog *matProg[2][64];
static void setMat(int i, bool depth) {
  if (i == lastMat && depth == lastDepth) return; const Mat &m = mats[i]; if (!matProg[depth][i]) matProg[depth][i] = new Prog(prog(defs(m, depth))); Prog *p = matProg[depth][i]; if (!curProg || curProg->p != p->p || depth != lastDepth || lastMat < 0) use(*p, depth); curProg = p; lastMat = i; lastDepth = depth;
  glUniform1f(p->tiles, m.type == 3 ? 1 : m.rep); if (m.sway > 0) glUniform1f(p->sway, m.sway); if (m.cut > 0) glUniform1f(p->cut, m.cut); if (!depth) { glUniform3f(p->tint, m.r, m.g, m.b); glUniform1f(p->metal, m.metal); glUniform1f(p->rough, max(.35f, m.rough * .85f)); if (m.nor >= 0 && fine) bindTex(1, m.nor); if (m.type == 3) { bindTex(2, texOver); bindTex(3, texMask); glUniform2f(p->land, landW, landD); } } if (!depth || m.cut > 0) bindTex(0, m.tex); if (m.two) glDisable(GL_CULL_FACE); else glEnable(GL_CULL_FACE);
}
static void one(const R34 *m = nullptr) { static const float I[12] = {1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0}; const float *a = m ? m->m : I; for (int i = 4; i < 8; i++) glDisableVertexAttribArray(i); for (int i = 0; i < 3; i++) glVertexAttrib4fv(4 + i, a + i * 4); const float k = .7843f; glVertexAttrib4f(7, k, k, k, 1); }
static void drawOne(const Geo &g) { glDrawElements(GL_TRIANGLES, g.ni, GL_UNSIGNED_INT, (void *)(intptr_t)(g.i * 4)); draws++; tris += g.ni / 3; }
// Many copies in one go. Everything chosen this frame goes into one buffer, uploaded once.
struct Batch { int geo, at, n; }; static vector<Batch> batches; static vector<Inst> chosen;
static void upload() { glBindBuffer(GL_ARRAY_BUFFER, inst); if (!chosen.empty()) glBufferData(GL_ARRAY_BUFFER, chosen.size() * sizeof(Inst), chosen.data(), GL_STREAM_DRAW); }
static void drawBatches(bool depth, bool leaves) { for (auto &b : batches) { const Geo &g = geos[b.geo]; if (!b.n || (mats[g.mat].cut > 0) != leaves) continue; setMat(g.mat, depth); glBindBuffer(GL_ARRAY_BUFFER, inst); for (int i = 0; i < 3; i++) { glEnableVertexAttribArray(4 + i); glVertexAttribPointer(4 + i, 4, GL_FLOAT, 0, 52, (void *)(intptr_t)(b.at * 52 + i * 16)); } glEnableVertexAttribArray(7); glVertexAttribPointer(7, 4, GL_UNSIGNED_BYTE, 1, 52, (void *)(intptr_t)(b.at * 52 + 48)); glDrawElementsInstanced(GL_TRIANGLES, g.ni, GL_UNSIGNED_INT, (void *)(intptr_t)(g.i * 4), b.n); draws++; tris += g.ni / 3 * b.n; } }
static float radius(const Geo &g) { return .5f * sqrtf(powf(g.hi[0] - g.lo[0], 2) + powf(g.hi[1] - g.lo[1], 2) + powf(g.hi[2] - g.lo[2], 2)); }
template <class F> static void choose(int geo, const Geo &from, F keep) { const Geo &g = geos[geo]; float r = radius(from), cx = (from.lo[0] + from.hi[0]) / 2, cyy = (from.lo[1] + from.hi[1]) / 2, cz = (from.lo[2] + from.hi[2]) / 2; int at = chosen.size(); for (int i = 0; i < from.c; i++) { const Inst &q = insts[from.n + i]; const float *m = q.m.m; V3 c = {m[0] * cx + m[1] * cyy + m[2] * cz + m[3], m[4] * cx + m[5] * cyy + m[6] * cz + m[7], m[8] * cx + m[9] * cyy + m[10] * cz + m[11]}; float s = sqrtf(m[0] * m[0] + m[4] * m[4] + m[8] * m[8]), t = m[5], k = max(s, t); if (keep({m[3], 0, m[11]}, c, r * k)) chosen.push_back(q); } (void)g; batches.push_back({geo, at, (int)chosen.size() - at}); }
static Prog *skinProg[2], *gunProg[2];
static void drawMen(bool depth, int from, int to) {
  if (!skinProg[depth]) { skinProg[depth] = new Prog(prog(depth ? "#define DEPTH\n#define SKIN\n" : "#define SKIN\n")); gunProg[depth] = new Prog(prog(depth ? "#define DEPTH\n" : "#define PLAIN\n")); }
  auto on = [&](int i) { const ManIn &m = men[i]; return ((int)m.flags & 1) && (i == MEN || seen({m.x, m.y + .9f, m.z}, 1.4f)); };
  Prog &p = *skinProg[depth]; use(p, depth); lastMat = -1; curProg = nullptr; glEnable(GL_CULL_FACE); glUniform1f(p.tiles, 1); if (!depth) { glUniform3f(p.tint, 1, 1, 1); glUniform1f(p.metal, 0); glUniform1f(p.rough, .8f); }
  for (int i = from; i < to; i++) { if (!on(i)) continue; const ManIn &m = men[i]; const Mesh &b = body[(int)m.who & 7]; if (!b.n) continue; glBindVertexArray(b.vao); glUniform4fv(p.bones, BONES * 3, bones[i][0].m); if (!depth) { bindTex(0, b.tex); if (m.team > .5f) glUniform3f(p.team, .87f, .46f, .24f); else glUniform3f(p.team, .34f, .51f, .87f); } glDrawElements(GL_TRIANGLES, b.n, GL_UNSIGNED_INT, nullptr); draws++; tris += b.n / 3; }
  Prog &q = *gunProg[depth]; use(q, depth); glDisable(GL_CULL_FACE); glUniform1f(q.tiles, 1); if (!depth) { glUniform3f(q.tint, 1.25f, 1.25f, 1.25f); glUniform1f(q.metal, .35f); glUniform1f(q.rough, .5f); }
  for (int i = from; i < to; i++) { if (!on(i)) continue; const ManIn &m = men[i]; if (depth && hypotf(m.x - cam.x, m.z - cam.z) > 25) continue; const Mesh &g = gunMesh[(int)m.gun & 15]; if (!g.n) continue; glBindVertexArray(g.vao); R34 r; memcpy(r.m, m.gunM, 48); one(&r); glDrawArrays(GL_TRIANGLES, 0, g.n); draws++; tris += g.n / 3; }
  glBindVertexArray(vao); one();
}
static void shadowMap(int k, int size, float half, V3 at, M4 &L, bool fresh = true) {
  V3 up = {0, 1, 0}, z = sunDir * -1; M4 v = view({0, 0, 0}, z, up); float tx = half * 2 / size, x = v.m[0] * at.x + v.m[4] * at.y + v.m[8] * at.z, y = v.m[1] * at.x + v.m[5] * at.y + v.m[9] * at.z; x -= floorf(x / tx) * tx; y -= floorf(y / tx) * tx; v = view(at + sunDir * 60, z, up); v.m[12] += x; v.m[13] += y; /* whole texels, so edges do not crawl */ v = view(at + sunDir * 60, z, up); L = mul(ortho(half, 5, 125), v); glBindFramebuffer(GL_FRAMEBUFFER, shadowFbo[k]); glViewport(0, 0, size, size); if (fresh) glClear(GL_DEPTH_BUFFER_BIT); glEnable(GL_POLYGON_OFFSET_FILL); glPolygonOffset(1.6f, 3); curVP = &L; frustum(L); lastMat = -1; curProg = nullptr;
}
// Dust, bullet marks, grenades, shots and flashes: small squares turned to the camera.
struct Q { float x, y, z, u, v, r, g, b, a; }; static vector<Q> quads;
static void quad(V3 a, V3 b, V3 c, V3 d, float r, float g, float bl, float al) { Q k[4] = {{a.x, a.y, a.z, 0, 0, r, g, bl, al}, {b.x, b.y, b.z, 1, 0, r, g, bl, al}, {c.x, c.y, c.z, 1, 1, r, g, bl, al}, {d.x, d.y, d.z, 0, 1, r, g, bl, al}}; for (int i : {0, 1, 2, 0, 2, 3}) quads.push_back(k[i]); }
static void puff(V3 p, float s, float r, float g, float b, float a, float turn = 0) { float c = cosf(turn), t = sinf(turn); V3 x = (camR * c + camU * t) * s, y = (camU * c - camR * t) * s; quad(p - x - y, p + x - y, p + x + y, p - x + y, r, g, b, a); }
static void flushQuads(const M4 &vp, int solid) {
  if (quads.empty()) return; glUseProgram(bitProg); curProg = nullptr; lastMat = -1; static GLint l = glGetUniformLocation(bitProg, "VP"); glUniformMatrix4fv(l, 1, 0, vp.m); glBindVertexArray(quadVao); glBindBuffer(GL_ARRAY_BUFFER, quadVbo); glBufferData(GL_ARRAY_BUFFER, quads.size() * sizeof(Q), quads.data(), GL_STREAM_DRAW); glDisable(GL_CULL_FACE); glEnable(GL_BLEND); glDepthMask(0);
  if (solid) { glBlendFunc(GL_SRC_ALPHA, GL_ONE_MINUS_SRC_ALPHA); glDrawArrays(GL_TRIANGLES, 0, solid); draws++; } if ((int)quads.size() > solid) { glBlendFunc(GL_SRC_ALPHA, GL_ONE); glDrawArrays(GL_TRIANGLES, solid, quads.size() - solid); draws++; } glDepthMask(1); glDisable(GL_BLEND); glBindVertexArray(vao); quads.clear();
}
static void drawBits(float dt) {
  quads.clear(); for (auto &h : holes) { V3 d = h.p - cam; if (dot(d, d) > 900 || dot(d, camF) < 0) continue; V3 x = norm(cross(fabsf(h.n.y) > .9f ? V3{1, 0, 0} : V3{0, 1, 0}, h.n)) * .055f, y = cross(h.n, x); quad(h.p - x - y, h.p + x - y, h.p + x + y, h.p - x + y, .05f, .04f, .03f, .85f); }
  for (int i = 0; i < nBall; i++) puff({ball[i * 3], ball[i * 3 + 1], ball[i * 3 + 2]}, .085f, .2f, .25f, .11f, 4);
  for (size_t i = 0; i < bits.size();) { Bit &b = bits[i]; b.t -= dt; b.v.y -= 9 * dt; b.p = b.p + b.v * dt; if (b.p.y < .02f) { b.p.y = .02f; b.v = {}; } if (b.t <= 0) { b = bits.back(); bits.pop_back(); continue; } puff(b.p, b.s, b.r, b.g, b.b, min(1.f, b.t * 5)); i++; } 
  for (size_t i = 0; i < splats.size();) { Splat &q = splats[i]; q.t += dt; if (q.t >= q.T) { q = splats.back(); splats.pop_back(); continue; } float k = q.t / q.T; q.v = q.v * max(0.f, 1 - dt * (q.fall > 0 ? 1.2f : 4.5f)); q.v.y -= q.fall * dt; q.p = q.p + q.v * dt; q.turn += q.spin * dt; if (q.p.y < .03f) { q.p.y = .03f; q.v = {}; } float a = min(.97f, (1 - k) * (q.fall > 0 ? 3.f : 1.75f)); puff(q.p, q.s + q.grow * (1 - (1 - k) * (1 - k)), q.r, q.g, q.b, q.seed * 10 + a, q.turn); i++; } int solid = quads.size();
  for (size_t i = 0; i < tracers.size();) { Tracer &t = tracers[i]; t.t += dt * 190; if (t.t > t.l) { t = tracers.back(); tracers.pop_back(); continue; } V3 d = norm(t.b - t.a), a = t.a + d * t.t, b = t.a + d * min(t.l, t.t + 5), s = norm(cross(d, camF)) * .014f; quad(a - s, a + s, b + s, b - s, 1, .82f, .5f, .8f); i++; }
  for (int i = 0; i < nMen; i++) if (men[i].flash > 0 && ((int)men[i].flags & 1)) puff({men[i].mx, men[i].my, men[i].mz}, men[i].flash * .5f, 1, .78f, .4f, 3, men[i].turn);
  if ((boomT += dt) < .28f) { float k = boomT / .28f; puff(boom, 1 + boomT * 11, 1, .62f, .25f, 1 - k); puff(boom, .7f + boomT * 6, 1, .9f, .6f, 3 - k); }
  flushQuads(VP, solid);
}
static void picture(float dt, float fov) {
  draws = tris = 0; windT += dt; float asp = (float)W / HH;
  VP = mul(perspective(fov, asp, .05f, 260), view(cam, camF, camU));
  glEnable(GL_DEPTH_TEST); glDepthFunc(GL_LEQUAL); glColorMask(0, 0, 0, 0); glBindVertexArray(vao); one();
  // The still things' shadows are kept. After a few steps new ones are drawn next to the old, a part in every frame, and then the two are swapped, so no frame has to do it all.
  { const int PARTS = 6; int &part = shadowPart; static V3 nextAt; static M4 nextL; V3 here = {cam.x, 0, cam.z}; float gone = len(here - shadowAt); bool all = gone > 22; if (all || (part < 0 && gone > 5)) { nextAt = here; part = 0; }
    while (part >= 0) {
      shadowMap(2, 2048, 46, nextAt, nextL, part == 0); batches.clear(); chosen.clear(); int c = 0; auto in = [&](V3 p, V3 mid, float r) { return c++ % PARTS == part && seen(mid, r); };
      for (int i = 0; i < nStand; i++) { const Geo &card = geos[stands[i * 3]]; if (!card.cast) continue; int was = c; choose(stands[i * 3 + 1], card, in); c = was; choose(stands[i * 3 + 2], card, in); } for (int i = 0; i < nGeo; i++) if (geos[i].kind == 1 && geos[i].cast) choose(i, geos[i], in); upload();
      one(); for (int i = 0; i < nGeo; i++) if (geos[i].kind == 0 && geos[i].cast && i % PARTS == part && seenBox(geos[i].lo, geos[i].hi)) { setMat(geos[i].mat, true); drawOne(geos[i]); } drawBatches(true, false); drawBatches(true, true); one();
      if (++part == PARTS) { part = -1; std::swap(shadowTex[0], shadowTex[2]); std::swap(shadowFbo[0], shadowFbo[2]); L0 = nextL; shadowAt = nextAt; } if (!all) break;
    } }
  { V3 c = {cam.x + camF.x * 8, 0, cam.z + camF.z * 8}; shadowMap(1, 1024, 20, c, L1); drawMen(true, 0, nMen); }
  glDisable(GL_POLYGON_OFFSET_FILL); glColorMask(1, 1, 1, 1); glBindFramebuffer(GL_FRAMEBUFFER, 0); glViewport(0, 0, W, HH); glClear(GL_DEPTH_BUFFER_BIT); glActiveTexture(GL_TEXTURE4); glBindTexture(GL_TEXTURE_2D, shadowTex[0]); glActiveTexture(GL_TEXTURE5); glBindTexture(GL_TEXTURE_2D, shadowTex[1]); curVP = &VP; frustum(VP); lastMat = -1; curProg = nullptr;
  // near things first, so what they hide costs nothing
  drawMen(false, 0, nMen); one(); static vector<std::pair<float, int>> list; list.clear(); for (int i = 0; i < nGeo; i++) { const Geo &g = geos[i]; if (g.kind || !seenBox(g.lo, g.hi)) continue; float dx = max(max(g.lo[0] - cam.x, cam.x - g.hi[0]), 0.f), dz = max(max(g.lo[2] - cam.z, cam.z - g.hi[2]), 0.f), d = hypotf(dx, dz); list.push_back({mats[g.mat].type == 3 ? 1e6f : floorf(d / 14) * 100 + g.mat, i}); } std::sort(list.begin(), list.end());
  for (auto &q : list) if (q.first < 1e5f) { setMat(geos[q.second].mat, false); drawOne(geos[q.second]); }
  batches.clear(); chosen.clear(); float reach = 26 + 16 * quality, bush = 15 + 12 * quality, grass = 16 + 20 * quality; for (int i = 0; i < nStand; i++) { const Geo &card = geos[stands[i * 3]]; float R = card.hi[1] > 3 ? reach : bush; auto nearBy = [&](V3 p, V3 c, float r) { return hypotf(p.x - cam.x, p.z - cam.z) < R && seen(c, r); }; auto farOff = [&](V3 p, V3 c, float r) { return hypotf(p.x - cam.x, p.z - cam.z) >= R && seen(c, r); }; choose(stands[i * 3 + 1], card, nearBy); choose(stands[i * 3 + 2], card, nearBy); choose(stands[i * 3], card, farOff); }
  for (int i = 0; i < nGeo; i++) if (geos[i].kind == 1) { bool tuft = mats[geos[i].mat].cut > 0; choose(i, geos[i], [&](V3 p, V3 c, float r) { return (!tuft || hypotf(p.x - cam.x, p.z - cam.z) < grass) && seen(c, r); }); } upload(); drawBatches(false, false); one(); for (auto &q : list) if (q.first > 1e5f) { setMat(geos[q.second].mat, false); drawOne(geos[q.second]); } drawBatches(false, true); one();
  glUseProgram(skyProg); curProg = nullptr; lastMat = -1; bindTex(0, texSky); { V3 u = cross(camR, camF) ; (void)u; float t = tanf(fov / 2); static GLint f = glGetUniformLocation(skyProg, "f"), r = glGetUniformLocation(skyProg, "r"), v = glGetUniformLocation(skyProg, "u"); glUniform3f(f, camF.x, camF.y, camF.z); glUniform3f(r, camR.x * t * asp, camR.y * t * asp, camR.z * t * asp); glUniform3f(v, camU.x * t, camU.y * t, camU.z * t); } glBindVertexArray(skyVao); glDisable(GL_CULL_FACE); glDrawArrays(GL_TRIANGLES, 0, 3); draws++; glBindVertexArray(vao); drawBits(dt);
}
static void tags() {
  if (!nLabel) return; glUseProgram(tagProg); curProg = nullptr; lastMat = -1; static GLint l = glGetUniformLocation(tagProg, "box"); glBindVertexArray(skyVao); glDisable(GL_CULL_FACE); glDisable(GL_DEPTH_TEST); glEnable(GL_BLEND); glBlendFunc(GL_ONE, GL_ONE_MINUS_SRC_ALPHA);
  for (int i = 0; i < nLabel; i++) { const Label &q = labels[i]; bindTex(0, (int)q.tex); glUniform4f(l, q.x, q.y, q.w, q.h); glDrawArrays(GL_TRIANGLE_STRIP, 0, 4); draws++; } glDisable(GL_BLEND); glEnable(GL_DEPTH_TEST); glBindVertexArray(vao);
}
static void look(V3 p, float yaw, float pitch, float roll) { float c = cosf(pitch), cr = cosf(roll), sr = sinf(roll); cam = p; camF = {-sinf(yaw) * c, sinf(pitch), -cosf(yaw) * c}; V3 r = {cosf(yaw), 0, -sinf(yaw)}, u = cross(r, camF); camU = u * cr - r * sr; camR = r * cr + u * sr; }
static void attr(int l, int n, GLenum t, int nrm, int st, int at) { glEnableVertexAttribArray(l); glVertexAttribPointer(l, n, t, nrm, st, (void *)(intptr_t)at); }
static void still() { attr(0, 3, GL_FLOAT, 0, 24, 0); attr(1, 4, GL_BYTE, 1, 24, 12); attr(2, 2, GL_HALF_FLOAT, 0, 24, 16); attr(3, 4, GL_UNSIGNED_BYTE, 1, 24, 20); }

/* ---------------------------------------------------------------- what the page calls */
static int out[2];
extern "C" {
EMSCRIPTEN_KEEPALIVE uint8_t *room_for(int n) { return (uint8_t *)malloc(n); }
EMSCRIPTEN_KEEPALIVE void let_go(void *p) { free(p); }
EMSCRIPTEN_KEEPALIVE int new_texture(int i) { if ((int)tex.size() <= i) tex.resize(i + 1); if (!tex[i]) glGenTextures(1, &tex[i]); for (int &h : haveTex) h = -9; return tex[i]; }
EMSCRIPTEN_KEEPALIVE void drop_texture(int i) { if (i < (int)tex.size() && tex[i]) { glDeleteTextures(1, &tex[i]); tex[i] = 0; } for (int &h : haveTex) h = -9; }
EMSCRIPTEN_KEEPALIVE void start() {
  glGenVertexArrays(1, &quadVao); glBindVertexArray(quadVao); glGenBuffers(1, &quadVbo); glBindBuffer(GL_ARRAY_BUFFER, quadVbo); attr(0, 3, GL_FLOAT, 0, 36, 0); attr(1, 2, GL_FLOAT, 0, 36, 12); attr(2, 4, GL_FLOAT, 0, 36, 20); glGenVertexArrays(1, &skyVao);
  glGenTextures(3, shadowTex); glGenFramebuffers(3, shadowFbo); for (int i = 0; i < 3; i++) { int s = i == 1 ? 1024 : 2048; glActiveTexture(GL_TEXTURE4 + i); glBindTexture(GL_TEXTURE_2D, shadowTex[i]); glTexStorage2D(GL_TEXTURE_2D, 1, GL_DEPTH_COMPONENT24, s, s); for (GLenum f : {GL_TEXTURE_MIN_FILTER, GL_TEXTURE_MAG_FILTER}) glTexParameteri(GL_TEXTURE_2D, f, GL_LINEAR); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_COMPARE_MODE, GL_COMPARE_REF_TO_TEXTURE); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_COMPARE_FUNC, GL_LEQUAL); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE); glBindFramebuffer(GL_FRAMEBUFFER, shadowFbo[i]); glFramebufferTexture2D(GL_FRAMEBUFFER, GL_DEPTH_ATTACHMENT, GL_TEXTURE_2D, shadowTex[i], 0); GLenum none = GL_NONE; glDrawBuffers(1, &none); glReadBuffer(GL_NONE); }
  skyProg = link("", "uniform vec3 f,r,u;out vec3 d;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);d=f+r*p.x+u*p.y;gl_Position=vec4(p,1,1);}", "precision highp float;in vec3 d;uniform sampler2D map;out vec4 O;void main(){vec3 n=normalize(d);vec2 q=vec2(atan(n.z,n.x)/6.2831853+.5,asin(clamp(n.y,-1.,1.))/3.14159+.5);vec3 c=textureLod(map,q,0.).rgb;c=mix(12.92*c,1.055*pow(c,vec3(.41666))-.055,step(.0031308,c));O=vec4(mix(vec3(.851,.863,.863),c,smoothstep(-.01,.16,n.y)),1);}");
  bitProg = link("", "layout(location=0) in vec3 p;layout(location=1) in vec2 a;layout(location=2) in vec4 c;uniform mat4 VP;out vec2 q;out vec4 k;void main(){q=a*2.-1.;k=c;gl_Position=VP*vec4(p,1);}", "precision highp float;in vec2 q;in vec4 k;out vec4 O;float H(vec2 p){return fract(sin(dot(p,vec2(12.99,78.23)))*4375.85);}float N(vec2 p){vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+1.),f.x),f.y);}void main(){float r=dot(q,q);if(r>=1.)discard;float a=k.a;vec3 c=k.rgb;if(a>9.){float s=floor(a/10.),R=sqrt(r),t=atan(q.y,q.x);a-=s*10.;float e=.66+.15*sin(t*4.+s*2.1)+.1*sin(t*9.+s*4.7)+.07*sin(t*17.-s*3.3),n=.62*N(q*3.2+s*7.)+.38*N(q*7.5+s*3.);a*=smoothstep(e,e*.55,R)*smoothstep(0.,.35,a*1.6-n*.55*(1.-a));c*=.34+.95*n*(.45+R);}else if(a>3.5){c*=.45+.9*max(0.,dot(vec3(q,sqrt(1.-r)),vec3(-.4,.75,.5)));a=1.;}else if(a>1.5){float w=pow(abs(cos(atan(q.y,q.x)*2.5)),5.),R=sqrt(r);a=(a-2.)*(smoothstep(.45+.55*w,0.,R)+smoothstep(.4,0.,R));c=mix(c,vec3(1.,.97,.85),smoothstep(.4,0.,R));}else a*=min(1.,(1.-r)*1.6);O=vec4(c,a);}");
  tagProg = link("", "uniform vec4 box;out vec2 q;void main(){q=vec2(float(gl_VertexID&1),float(gl_VertexID>>1));gl_Position=vec4(box.xy+(q-.5)*box.zw,0,1);}", "precision mediump float;in vec2 q;uniform sampler2D map;out vec4 O;void main(){O=texture(map,vec2(q.x,1.-q.y));}");
  glFrontFace(GL_CCW); glCullFace(GL_BACK); bits.reserve(500);
}
// A soldier's shape: 28 bytes a point (place, direction, picture place, bones, weights).
EMSCRIPTEN_KEEPALIVE void man_mesh(int who, const void *v, int nv, const void *ix, int ni, int t) { Mesh &m = body[who]; if (!m.vao) { glGenVertexArrays(1, &m.vao); glGenBuffers(1, &m.vbo); glGenBuffers(1, &m.ibo); } glBindVertexArray(m.vao); glBindBuffer(GL_ARRAY_BUFFER, m.vbo); glBufferData(GL_ARRAY_BUFFER, nv * 28, v, GL_STATIC_DRAW); glBindBuffer(GL_ELEMENT_ARRAY_BUFFER, m.ibo); glBufferData(GL_ELEMENT_ARRAY_BUFFER, ni * 4, ix, GL_STATIC_DRAW); attr(0, 3, GL_FLOAT, 0, 28, 0); attr(1, 4, GL_BYTE, 1, 28, 12); attr(2, 2, GL_HALF_FLOAT, 0, 28, 16); glEnableVertexAttribArray(8); glVertexAttribIPointer(8, 4, GL_UNSIGNED_BYTE, 28, (void *)20); attr(9, 4, GL_UNSIGNED_BYTE, 1, 28, 24); m.n = ni; m.tex = t; glBindVertexArray(0); }
EMSCRIPTEN_KEEPALIVE void gun_mesh(int k, const void *v, int nv) { Mesh &m = gunMesh[k]; if (!m.vao) { glGenVertexArrays(1, &m.vao); glGenBuffers(1, &m.vbo); } glBindVertexArray(m.vao); glBindBuffer(GL_ARRAY_BUFFER, m.vbo); glBufferData(GL_ARRAY_BUFFER, nv * 24, v, GL_STATIC_DRAW); still(); m.n = nv; glBindVertexArray(0); }
// Takes over the unpacked map file; the one before it goes away.
EMSCRIPTEN_KEEPALIVE int open_map(uint8_t *f) {
  const int *H = (const int *)f; if (H[0] != 0x44505154) { free(f); return 0; } if (vao) { glDeleteVertexArrays(1, &vao); GLuint b[3] = {vbo, ibo, inst}; glDeleteBuffers(3, b); } free(file); file = f; memset(matProg, 0, sizeof matProg);
  nMat = H[1]; nGeo = H[2]; nStand = H[3]; texOver = H[4]; texMask = H[5]; texSky = H[6]; landW = H[15]; landD = H[16]; mats = (const Mat *)(file + H[7]); geos = (const Geo *)(file + H[8]); stands = (const int *)(file + H[9]); insts = (const Inst *)(file + H[14]);
  glGenVertexArrays(1, &vao); glBindVertexArray(vao); glGenBuffers(1, &vbo); glGenBuffers(1, &ibo); glGenBuffers(1, &inst); glBindBuffer(GL_ARRAY_BUFFER, vbo); glBufferData(GL_ARRAY_BUFFER, H[11] * 24, file + H[10], GL_STATIC_DRAW); still(); for (int i = 4; i < 8; i++) glVertexAttribDivisor(i, 1);
  { vector<uint32_t> ix((const uint32_t *)(file + H[12]), (const uint32_t *)(file + H[12]) + H[13]); for (int i = 0; i < nGeo; i++) for (int k = 0; k < geos[i].ni; k++) ix[geos[i].i + k] += geos[i].v; glBindBuffer(GL_ELEMENT_ARRAY_BUFFER, ibo); glBufferData(GL_ELEMENT_ARRAY_BUFFER, ix.size() * 4, ix.data(), GL_STATIC_DRAW); }   // indexes count from the start of all points
  shadowAt = {1e9f, 0, 0}; shadowPart = -1; holes.clear(); holeAt = 0; bits.clear(); tracers.clear(); boomT = 9; return 1;
}
EMSCRIPTEN_KEEPALIVE void screen(int w, int h) { W = max(1, w); HH = max(1, h); }
// q: how far away plants stay detailed, 0 to 1. f: soft shadows and relief. Every shader is made now, not in the middle of a match.
EMSCRIPTEN_KEEPALIVE void look_of(float q, int f, float e) { quality = q; expo = e; if (fine != !!f) { fine = f; memset(matProg, 0, sizeof matProg); skinProg[0] = skinProg[1] = nullptr; } if (!file) return; curVP = &VP; glBindVertexArray(vao); lastMat = -1; curProg = nullptr; for (int d = 0; d < 2; d++) { for (int i = 0; i < nMat; i++) setMat(i, d); drawMen(d, 0, 0); } lastMat = -1; curProg = nullptr; }
EMSCRIPTEN_KEEPALIVE float *men_in() { return &men[0].who; }
EMSCRIPTEN_KEEPALIVE float *balls_in() { return ball; }
EMSCRIPTEN_KEEPALIVE float *labels_in() { return &labels[0].tex; }
EMSCRIPTEN_KEEPALIVE int man_size() { return sizeof(ManIn) / 4; }
EMSCRIPTEN_KEEPALIVE void shot(float ax, float ay, float az, float bx, float by, float bz) { V3 a = {ax, ay, az}, b = {bx, by, bz}; float l = len(b - a); if (l > .05f && tracers.size() < 64) tracers.push_back({a, b, 0, l}); }
EMSCRIPTEN_KEEPALIVE void hole(float x, float y, float z, float a, float b, float c) { Hole h = {{x + a * .008f, y + b * .008f, z + c * .008f}, {a, b, c}}; if (holes.size() < 60) holes.push_back(h); else holes[holeAt++ % 60] = h; }
EMSCRIPTEN_KEEPALIVE void spray(float x, float y, float z, int n, float r, float g, float b, float power, float up, float size) { for (int i = 0; i < n && bits.size() < 400; i++) bits.push_back({{x, y, z}, {(rnd() - .5f) * power, rnd() * power * up, (rnd() - .5f) * power}, .25f + rnd() * .35f, size * (.6f + rnd() * .8f), r, g, b, true}); }
// dx, dz: the way the bullet flies. big: 1 for a hit, more for the last one.
EMSCRIPTEN_KEEPALIVE void splat(float x, float y, float z, float dx, float dz, float big, float r, float g, float b, int clouds, int drops) {
  auto o = [&] { return rnd() - .5f; }; V3 side = {-dz, 0, dx};
  for (int i = 0; i < clouds && splats.size() < 220; i++) { V3 at = {x + o() * .3f * big, y + o() * .36f * big, z + o() * .3f * big}, v = V3{dx, .25f, dz} * (.4f + rnd() * 1.1f) + side * (o() * 2.2f * big) + V3{0, o() * 1.6f * big, 0}; float l = .75f + rnd() * .5f; splats.push_back({at, v, .1f * big, (.2f + rnd() * .16f) * big, 0, 0, .38f + rnd() * .3f * big, rnd() * 6.28f, o() * 2.4f, 1.f + (int)(rnd() * 8.9f), r * l, g * l, b * l}); }
  for (int i = 0; i < drops && splats.size() < 220; i++) { float l = .8f + rnd() * .6f; splats.push_back({{x, y, z}, V3{dx, 0, dz} * (rnd() * 3 - .6f) + side * (o() * 5.2f) + V3{0, .4f + o() * 4.6f, 0}, (.03f + rnd() * .045f) * (.6f + big * .4f), 0, 8, 0, .3f + rnd() * .35f, rnd() * 6.28f, o() * 14, 1.f + (int)(rnd() * 8.9f), r * l, g * l, b * l}); }
}
EMSCRIPTEN_KEEPALIVE void blast(float x, float y, float z) { boom = {x, y + .6f, z}; boomT = 0; }
// One picture. n men, b grenades and t name tags are in the places above; own: my arms and weapon in front, with their own light.
EMSCRIPTEN_KEEPALIVE int *frame(float dt, float x, float y, float z, float yaw, float pitch, float roll, float fov, int n, int b, int t, int own, float sx, float sy, float sz, float lit, float fov2) {
  if (!file) { glBindFramebuffer(GL_FRAMEBUFFER, 0); glViewport(0, 0, W, HH); glClearColor(.35f, .42f, .48f, 1); glClear(GL_COLOR_BUFFER_BIT); out[0] = out[1] = 0; return out; }
  nMen = min(n, MEN); nBall = min(b, 12); nLabel = min(t, 12); for (int i = 0; i <= MEN; i++) { if (i == MEN ? !own : i >= nMen || !((int)men[i].flags & 1)) continue; const float *q = men[i].bone; for (int k = 0; k < BONES; k++, q += 16) { float *r = bones[i][k].m; for (int c = 0; c < 4; c++) { r[c] = q[c * 4]; r[4 + c] = q[c * 4 + 1]; r[8 + c] = q[c * 4 + 2]; } } }
  look({x, y, z}, yaw, pitch, roll); picture(dt, fov);
  if (own) {
    glClear(GL_DEPTH_BUFFER_BIT); V3 sun = sunDir; sunDir = norm({sx, sy, sz}); alone = lit; look({0, 1.6f, 0}, 0, 0, 0); M4 V = mul(perspective(fov2, (float)W / HH, .012f, 12), view(cam, camF, camU)); curVP = &V; frustum(V); drawMen(false, MEN, MEN + 1);
    const ManIn &m = men[MEN]; if (m.flash > 0) { puff({m.mx, m.my, m.mz}, m.flash * .5f, 1, .8f, .45f, 3, m.turn); flushQuads(V, 0); } alone = -1; sunDir = sun; curVP = &VP;
  }
  tags(); out[0] = draws; out[1] = tris; return out;
}
}
