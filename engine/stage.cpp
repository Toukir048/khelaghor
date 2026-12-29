// Draws the rooms of Hide and Seek, in C++ (WebAssembly and WebGL 2). js/stage.js hands over the shapes, materials and places of a
// three.js scene; this file sorts them, leaves out what cannot be seen, makes the shadows and the lamp light, and draws.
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


/* ---------------------------------------------------------------- what the page hands over */
enum { BASIC = 1, MAP = 2, EMAP = 4, NOR = 8, ROU = 16, BUMP = 32, TINTED = 64, STUFF = 128, HAIR = 256, TWO = 512, GLASS = 1024, OVER = 2048, THIN = 4096, LIFT = 8192, NOFOG = 16384, RAW = 32768, CUT = 65536, PACK = 131072, MIRROR = 262144, ADD = 524288 };
struct Mat { float bits, map, nor, rou, r, g, b, a, er, eg, eb, rough, metal, bump, ru, rv, tr, tg, tb, gr, gg, gb, lift, pad; }; static const int MATS = 384, ITEMS = 900, SKINS = 16, BONES = 32;
struct Item { float geo, mat, skin, flags, order; float m[12]; };       // flags: 1 throws a shadow, 2 never moves, 4 is out of sight
static Mat mats[MATS]; static Item items[ITEMS]; static float skinIn[SKINS][BONES * 16]; static R34 skins[SKINS][BONES];
struct Geo { GLuint vao = 0, vbo = 0, ibo = 0; int n = 0; bool ix = false; float x = 0, y = 0, z = 0, r = 0; }; static vector<Geo> geos; static vector<GLuint> tex;
struct Bit { V3 p, v; float t, s; float r, g, b; bool fall; }; static vector<Bit> bits;
struct Label { float tex, x, y, w, h; }; static Label labels[12]; static int nLabel = 0;
static float light[40];   // sky 3, ground 3, sun 3, sun way 3, glow 3, glow place 3, glow reach, glow fade, fog 3, fog near, fog far, exposure, lamp strength
struct Box2 { float cx, hl, cz, ht, y0, ux, uz; float along(float x, float z) const { return (x - cx) * ux + (z - cz) * uz; } float over(float x, float z) const { return (z - cz) * ux - (x - cx) * uz; } };   // its middle, half length, half depth, and which way it runs

/* ---------------------------------------------------------------- shaders */
static const char *VERT = R"(
precision highp float;precision highp int;
layout(location=0) in vec3 aP;layout(location=1) in vec4 aN;layout(location=2) in vec2 aU;layout(location=3) in vec4 aC;layout(location=4) in vec4 aS;layout(location=5) in vec3 aL;
uniform mat4 VP;uniform vec4 M[3];
#ifdef SKIN
layout(location=8) in uvec4 aJ;layout(location=9) in vec4 aW;uniform vec4 bones[96];
#endif
#ifndef DEPTH
uniform mat4 L0,L1;out vec3 vN,vW,vP,vL,s0,s1;out vec4 vC,vS;out vec2 vU;
#endif
void main(){vec4 p=vec4(aP,1);
#ifdef SKIN
vec4 a=vec4(0),b=vec4(0),c=vec4(0);for(int i=0;i<4;i++){int k=int(aJ[i])*3;a+=bones[k]*aW[i];b+=bones[k+1]*aW[i];c+=bones[k+2]*aW[i];}
#else
vec4 a=M[0],b=M[1],c=M[2];
#endif
vec3 W=vec3(dot(a,p),dot(b,p),dot(c,p));
#ifndef DEPTH
vN=vec3(dot(a.xyz,aN.xyz),dot(b.xyz,aN.xyz),dot(c.xyz,aN.xyz));vW=W;vP=aP;vU=aU;vC=vec4(aC.rgb*aC.rgb,1);vS=vec4(aS.xy,floor(aS.z*255.+.5),0);vL=aL;vec3 o=W+normalize(vN)*.03;s0=(L0*vec4(o,1)).xyz*.5+.5;s1=(L1*vec4(o,1)).xyz*.5+.5;
#endif
gl_Position=VP*vec4(W,1);})";
static const char *FRAG = R"(
precision highp float;precision highp int;precision highp sampler2DShadow;
#ifdef DEPTH
void main(){}
#else
in vec3 vN,vW,vP,vL,s0,s1;in vec4 vC,vS;in vec2 vU;out vec4 O;
uniform sampler2D map,nor,rou,lampT,wayT,floorT;uniform vec2 size;uniform sampler2DShadow sh0,sh1;uniform vec4 col,emi,pbr;uniform vec3 tip,shine,eye;uniform vec2 room,rep;uniform vec3 sky,gnd,sun,sunW,glo,gloP;uniform vec4 fog;uniform vec4 misc;
const float PI=3.14159265;
vec3 aces(vec3 c){c*=misc.x/.6;mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);c=A*c;vec3 a=c*(c+.0245786)-.000090537,b=c*(.983729*c+.4329510)+.238081;return clamp(B*(a/b),0.,1.);}
float lit(sampler2DShadow s,vec3 p,float t){if(any(lessThan(p,vec3(0)))||any(greaterThan(p,vec3(1))))return 1.;
#ifdef FINE
float r=0.;for(int i=0;i<4;i++){vec2 o=vec2(float(i&1)-.5,float(i>>1)-.5)*1.5*t;r+=texture(s,vec3(p.xy+o,p.z));}return r*.25;
#else
return texture(s,p);
#endif
}
#ifdef STUFF
float nz(vec3 p){return texture(rou,p.yz*.0625+p.x*vec2(.037,.071)).r;}
#endif
vec3 spec(vec3 n,vec3 V,vec3 L,vec3 f0,float al){vec3 h=normalize(L+V);float nl=max(dot(n,L),0.),nv=max(dot(n,V),1e-3),nh=max(dot(n,h),0.),vh=max(dot(V,h),0.),a2=al*al,d=nh*nh*(a2-1.)+1.;return min(a2/(PI*d*d)*.5/max(nl*sqrt(a2+(1.-a2)*nv*nv)+nv*sqrt(a2+(1.-a2)*nl*nl),1e-4),6.)*(f0+(1.-f0)*exp2((-5.55473*vh-6.98316)*vh))*nl;}
void main(){vec3 al=col.rgb;float a=col.a;vec3 C=vec3(1);
#ifdef TINTED
C=vC.rgb;
#endif
#ifdef HAIR
float ha=atan(vP.x,vP.z+.012)*.15915,hb=fract(ha+.5),hf=min(fwidth(ha),fwidth(hb));vec2 hu=vec2(ha*3.,vU.y*1.2);float strand=textureGrad(map,hu,vec2(hf*3.,0.),vec2(0.,fwidth(hu.y))).r;al=mix(tip,al,smoothstep(.10,.40,vU.y))*strand;
#elif defined(MAP)
vec4 t=texture(map,vU);al*=t.rgb;a*=t.a;
#endif
#ifdef CUT
a=(a-.42)/max(fwidth(a),1e-4)+.5;if(a<.5)discard;a=min(a,1.);
#endif
al*=C;
#ifdef BASIC
vec3 c=al;
#else
float rg=pbr.x,me=pbr.y;
#ifdef PACK
vec3 pk=texture(nor,vU).xyz;rg=clamp(pk.z*pbr.x,.04,1.);
#endif
#ifdef STUFF
float kd=floor(vS.z+.5);{vec3 g=vL;rg=vS.y;me=vS.x;
if(kd==1.){float warp=nz(vec3(g.x*.7,g.yz*2.5))*.16,ring=abs(fract((g.y+g.z*.7+warp)*13.)-.5)*2.,fi=nz(vec3(g.x*16.,g.y*230.,g.z*230.));al*=(.66+.26*smoothstep(.05,.95,ring)+.26*fi);al=mix(al,al*vec3(1.05,.98,.9),ring);rg*=.8+.5*fi;}
else if(kd==2.){vec2 q=fract((g.xy+g.z)*vec2(95.,95.))-.5;float o=step(0.,q.x*q.y);al*=.80+.17*o+.12*nz(g*50.);}
else if(kd==3.){float h=nz(g*34.)*.6+nz(g*80.)*.4;al*=.82+.28*h;rg*=.75+.6*h;}
else if(kd==7.){float v=abs(nz(g*3.)+.5*nz(g*9.)-.75);al*=mix(.78,1.04,smoothstep(0.,.12,v));}
else al*=.95+.08*nz(g*14.);
rg=clamp(rg*(.92+.2*nz(g*23.)),.05,1.);}
#endif
#ifdef ROU
rg*=texture(rou,vU).g;
#endif
vec3 n=normalize(vN);
#ifdef TWO
if(!gl_FrontFacing)n=-n;
#endif
#if defined(PACK)||defined(NOR)&&defined(FINE)
{
#ifdef PACK
vec3 m=vec3(pk.xy*2.-1.,0.);m.z=sqrt(max(0.,1.-dot(m.xy,m.xy)));m.xy*=pbr.z;
#else
vec3 m=texture(nor,vU).xyz*2.-1.;m.xy*=pbr.z;
#endif
vec3 dx=dFdx(vW),dy=dFdy(vW);vec2 ux=dFdx(vU),uy=dFdy(vU);vec3 A=cross(dy,n)*ux.x+cross(n,dx)*uy.x,B=cross(dy,n)*ux.y+cross(n,dx)*uy.y;float iv=inversesqrt(max(dot(A,A),dot(B,B))+1e-12);n=normalize(A*iv*m.x+B*iv*m.y+n*m.z);}
#endif
#if defined(BUMP)&&defined(FINE)
{vec2 u=vU*rep;float h=texture(nor,u).r;vec2 dh=vec2(texture(nor,u+dFdx(u)).r-h,texture(nor,u+dFdy(u)).r-h)*pbr.z*.001;vec3 sx=dFdx(vW),sy=dFdy(vW),r1=cross(sy,n),r2=cross(n,sx);float d=dot(sx,r1);n=normalize(abs(d)*n-sign(d)*(dh.x*r1+dh.y*r2));}
#endif
#if defined(STUFF)&&defined(FINE)
if(kd>1.5&&kd<3.5){vec3 g=vL*(kd<2.5?70.:38.);n=normalize(n+(vec3(nz(g),nz(g+3.7),nz(g+8.1))-.5)*(kd<2.5?.28:.34));}
#endif
vec3 V=normalize(eye-vW),f0=mix(vec3(.04),al,me),df=al*(1.-me)/PI;float A2=max(rg,.06);A2*=A2;
vec3 c=df*mix(gnd,sky,n.y*.5+.5);
// all the lamps of the building: how much of their light gets here, and from which side
vec3 gN=normalize(vN);vec2 lu=(vW.xz+gN.xz*.36)/room+.5;vec4 E4=texture(lampT,lu);vec3 E=E4.rgb;E*=E*misc.y;
// less light where the floor meets walls and furniture
float oc=mix(1.,E4.a,gN.y>.5?1.-smoothstep(.02,.5,vW.y):.75*(1.-smoothstep(0.,.9,vW.y)));vec3 w=texture(wayT,lu).xyz;vec3 L=normalize(vec3((w.x*2.-1.)*9.,max(2.85-vW.y,.12),(w.y*2.-1.)*9.));float nl=dot(n,L);
c+=df*E*(.20+.80*max(nl,0.)+(n.y<-.5?(.62)*exp2(-dot(w.xy*2.-1.,w.xy*2.-1.)*300.):0.));
#ifdef SHINE
c+=spec(n,V,L,f0,A2)*E;
// what a shiny surface sees of the room: the ceiling with its lamps above, the floor below
{vec3 R=reflect(-V,n);float up=step(0.,R.y),h=(up>0.?3.05-vW.y:-vW.y)/(abs(R.y)<.04?(up>0.?.04:-.04):R.y);vec2 q=(vW.xz+R.xz*min(h,7.))/room+.5;vec3 e=textureLod(lampT,q,0.).rgb;e*=e*misc.y;vec3 env=e*mix(vec3(.10,.085,.07),vec3(.34,.33,.31),smoothstep(-.25,.5,R.y))+sky*.05;float nv=max(dot(n,V),0.);c+=env*(f0+(max(vec3(1.-rg),f0)-f0)*exp2(-8.*nv))*(1.-rg*.75);}
#endif
#ifdef STUFF
if(kd==6.){float k=pow(1.-max(dot(n,V),0.),2.6);c+=al*E*k*.55;}
if(kd==5.)c+=al*al*E*.18;
if(kd>=4.&&kd<5.)c=vS.y<.95?c+al*.55:al*1.7;
#endif
c*=oc;
{vec3 q=gloP-vW;float d=length(q);q/=d;float k=clamp(1.-pow(d/misc.z,4.),0.,1.);k*=k*pow(max(d,.01),-misc.w);c+=(df*max(dot(n,q),0.)
#ifdef FINE
+spec(n,V,q,f0,A2)
#endif
)*glo*k;}
{float q=max(dot(n,sunW),0.);if(q>0.){float s=min(lit(sh0,s0,1./2048.),lit(sh1,s1,1./1024.));c+=df*q*s*sun;}}
vec3 em=emi.rgb;
#ifdef EMAP
em*=t.rgb;
#endif
c+=em;
#ifdef HAIR
{vec3 hd=vec3(0,-1,0);hd=normalize(hd-n*dot(hd,n)+n*(strand-.85)*.55);for(int k=0;k<2;k++){vec3 hh=normalize(V+(k==0?normalize(vec3(-.35,1.,.55)):normalize(vec3(.6,.5,.7))));float th=dot(hd,hh);c+=(1.-smoothstep(.72,.96,abs(n.y)))*shine*pow(max(0.,1.-th*th),k==0?90.:26.)*(k==0?.50:.11)*vC.r*strand;}}
#endif
#endif
#ifndef RAW
float hot=max(max(c.r,c.g),c.b);c=aces(c);
#ifdef MIRROR
{vec2 q=gl_FragCoord.xy/size+(n.xz-gN.xz)*vec2(.10,.16);vec3 m=textureLod(floorT,q,min(rg*6.,4.)).rgb;float nv=max(dot(n,V),0.);c=mix(c,m*m,clamp((.13+.75*pow(1.-nv,2.4))*(1.-rg*1.15),0.,.78));}
#endif
#endif
c=clamp(c,0.,1.);c=mix(12.92*c,1.055*pow(c,vec3(.41666))-.055,step(.0031308,c));
#ifndef NOFOG
c=mix(c,fog.rgb,smoothstep(fog.w,emi.w,distance(vW,eye)));
#endif
#ifdef BASIC
O=vec4(c,pbr.w>.5?a:1.-smoothstep(.62,.98,max(max(c.r,c.g),c.b)));
#else
O=vec4(c,pbr.w>.5?a:1.
#ifndef RAW
-.45*smoothstep(1.1,2.6,hot)
#endif
);
#endif
}
#endif)";

/* ---------------------------------------------------------------- drawing */
static GLuint shader(GLenum t, const std::string &s) { GLuint h = glCreateShader(t); const char *c = s.c_str(); glShaderSource(h, 1, &c, nullptr); glCompileShader(h); GLint ok; glGetShaderiv(h, GL_COMPILE_STATUS, &ok); if (!ok) { char l[900]; glGetShaderInfoLog(h, 900, nullptr, l); fprintf(stderr, "shader: %s\n", l); } return h; }
static GLuint link(const std::string &d, const char *v, const char *f) { std::string h = "#version 300 es\n" + d; GLuint p = glCreateProgram(), a = shader(GL_VERTEX_SHADER, h + v), b = shader(GL_FRAGMENT_SHADER, h + f); glAttachShader(p, a); glAttachShader(p, b); glLinkProgram(p); glDeleteShader(a); glDeleteShader(b); GLint ok; glGetProgramiv(p, GL_LINK_STATUS, &ok); if (!ok) { char l[900]; glGetProgramInfoLog(p, 900, nullptr, l); fprintf(stderr, "link: %s\n", l); } return p; }
struct Prog { int key; GLuint p; GLint size, VP, M, L0, L1, bones, col, emi, pbr, tip, shine, eye, room, rep, sky, gnd, sun, sunW, glo, gloP, fog, misc; int frame; };
static vector<Prog *> progs; static int fine = 2;   // 2: relief, soft shadows and shine from every light, 1: shine from the lamps, 0: plain
 static int frameNo = 0; static const int DEPTH = 1 << 20, SKIN = 1 << 21, LITE = 1 << 22; static bool lite = false;   // LITE: the room in the floor, which is blurred, without the small things nobody can see there
static void lose(GLenum a, GLenum b = 0) { const GLenum l[] = {a, b}; glInvalidateFramebuffer(GL_FRAMEBUFFER, b ? 2 : 1, l); }   // a picture that is drawn anew or done with need not travel through the memory of the phone
static Prog &prog(int key) {
  for (auto *p : progs) if (p->key == key) return *p; static const std::pair<int, const char *> D[] = {{BASIC, "BASIC"}, {MAP, "MAP"}, {EMAP, "EMAP"}, {NOR, "NOR"}, {ROU, "ROU"}, {BUMP, "BUMP"}, {TINTED, "TINTED"}, {STUFF, "STUFF"}, {HAIR, "HAIR"}, {TWO, "TWO"}, {NOFOG, "NOFOG"}, {RAW, "RAW"}, {CUT, "CUT"}, {PACK, "PACK"}, {MIRROR, "MIRROR"}, {DEPTH, "DEPTH"}, {SKIN, "SKIN"}};
  std::string d = key & LITE ? "" : fine > 1 ? "#define FINE\n#define SHINE\n" : fine ? "#define SHINE\n" : ""; for (auto &q : D) if (key & q.first) d += std::string("#define ") + q.second + "\n"; Prog *p = new Prog; p->key = key; p->frame = -1; p->p = link(d, VERT, FRAG); glUseProgram(p->p); auto U = [&](const char *n) { return glGetUniformLocation(p->p, n); };
  p->size = U("size"); p->VP = U("VP"); p->M = U("M"); p->L0 = U("L0"); p->L1 = U("L1"); p->bones = U("bones"); p->col = U("col"); p->emi = U("emi"); p->pbr = U("pbr"); p->tip = U("tip"); p->shine = U("shine"); p->eye = U("eye"); p->room = U("room"); p->rep = U("rep"); p->sky = U("sky"); p->gnd = U("gnd"); p->sun = U("sun"); p->sunW = U("sunW"); p->glo = U("glo"); p->gloP = U("gloP"); p->fog = U("fog"); p->misc = U("misc");
  const char *S[] = {"map", "nor", "rou", "lampT", "sh0", "sh1", "wayT", "floorT"}; for (int i = 0; i < 8; i++) { GLint l = U(S[i]); if (l >= 0) glUniform1i(l, i); } progs.push_back(p); return *p;
}
static GLuint shadowTex[2], shadowFbo[2], quadVao, quadVbo, bitProg, tagProg, skyVao, lampTex, wayTex; static int W = 1, HH = 1, draws, tris; static M4 L0, L1, VP; static V3 cam, camF, camU, camR; static float roomW = 60, roomD = 46;
static float planes[6][4];
static void frustum(const M4 &m) { for (int i = 0; i < 6; i++) { float s = i & 1 ? -1 : 1; int r = i / 2; float l = 0; for (int c = 0; c < 4; c++) { planes[i][c] = m.m[c * 4 + 3] + s * m.m[c * 4 + r]; if (c < 3) l += planes[i][c] * planes[i][c]; } l = 1 / sqrtf(l); for (float &c : planes[i]) c *= l; } }
static bool seen(V3 c, float r) { for (auto &p : planes) if (p[0] * c.x + p[1] * c.y + p[2] * c.z + p[3] < -r) return false; return true; }
static bool seenBox(const float *lo, const float *hi) { for (auto &p : planes) if (p[0] * (p[0] > 0 ? hi[0] : lo[0]) + p[1] * (p[1] > 0 ? hi[1] : lo[1]) + p[2] * (p[2] > 0 ? hi[2] : lo[2]) + p[3] < 0) return false; return true; }
static int viewW = 1, viewH = 1;    // the picture of the room upside down, for floors that shine
static int keyOf(int b) { int k = b & (BASIC | MAP | EMAP | NOR | ROU | BUMP | TINTED | STUFF | HAIR | TWO | NOFOG | RAW | CUT | PACK | MIRROR); if (fine < 2) k &= ~(BUMP | (b & PACK ? 0 : NOR)); if (b & PACK) k &= ~(NOR | ROU); if (fine < 1) k &= ~(PACK | MIRROR); return k; }
static int haveTex[3] = {-9, -9, -9}; static void bindTex(int unit, int t) { if (t < 0 || t >= (int)tex.size() || haveTex[unit] == t) return; haveTex[unit] = t; glActiveTexture(GL_TEXTURE0 + unit); glBindTexture(GL_TEXTURE_2D, tex[t]); }
struct Seen { float key; int i; }; static vector<Seen> solid, clear1;
static V3 middle(const Item &q, float &r) { const Geo &g = geos[(int)q.geo]; const float *m = q.m; if (q.skin >= 0) { r = 1.5f; const float *b = skins[(int)q.skin][0].m; (void)b; return {m[3], m[7] + .9f, m[11]}; } float s = max(max(m[0] * m[0] + m[4] * m[4] + m[8] * m[8], m[1] * m[1] + m[5] * m[5] + m[9] * m[9]), m[2] * m[2] + m[6] * m[6] + m[10] * m[10]); r = g.r * sqrtf(s); return {m[0] * g.x + m[1] * g.y + m[2] * g.z + m[3], m[4] * g.x + m[5] * g.y + m[6] * g.z + m[7], m[8] * g.x + m[9] * g.y + m[10] * g.z + m[11]}; }
static Prog *cur = nullptr; static int curMat = -1;
static void paint(const Item &q, bool depth, const M4 &vp) {
  const Mat &m = mats[(int)q.mat]; const Geo &g = geos[(int)q.geo]; if (!g.vao || !g.n) return; int bitsM = (int)m.bits, key = depth ? DEPTH : keyOf(bitsM); if (q.skin >= 0) key |= SKIN; if (lite && !depth) key = (key | LITE) & ~BUMP; Prog &p = prog(key);
  if (cur != &p) { cur = &p; curMat = -1; glUseProgram(p.p); if (p.frame != frameNo || depth) { p.frame = depth ? -1 : frameNo; glUniformMatrix4fv(p.VP, 1, 0, vp.m); if (!depth) { const float *l = light; glUniformMatrix4fv(p.L0, 1, 0, L0.m); glUniformMatrix4fv(p.L1, 1, 0, L1.m); glUniform3f(p.eye, cam.x, cam.y, cam.z); glUniform2f(p.size, viewW, viewH); glUniform2f(p.room, roomW, roomD); glUniform3fv(p.sky, 1, l); glUniform3fv(p.gnd, 1, l + 3); glUniform3fv(p.sun, 1, l + 6); glUniform3fv(p.sunW, 1, l + 9); glUniform3fv(p.glo, 1, l + 12); glUniform3fv(p.gloP, 1, l + 15); glUniform4f(p.fog, l[20], l[21], l[22], l[23]); glUniform4f(p.misc, l[25], l[26], l[18], l[19]); } } }
  if (!depth && curMat != (int)q.mat) { curMat = q.mat; glUniform4f(p.col, m.r, m.g, m.b, m.a); glUniform4f(p.emi, m.er, m.eg, m.eb, light[24]); glUniform4f(p.pbr, m.rough, m.metal, m.bump, bitsM & (GLASS | CUT) ? 1 : 0); if (key & HAIR) { glUniform3f(p.tip, m.tr, m.tg, m.tb); glUniform3f(p.shine, m.gr, m.gg, m.gb); } if (key & BUMP) glUniform2f(p.rep, m.ru, m.rv); if (key & (MAP | HAIR)) bindTex(0, m.map); if (key & (NOR | BUMP | PACK)) bindTex(1, m.nor); if (key & (ROU | STUFF)) bindTex(2, m.rou); if (bitsM & TWO) glDisable(GL_CULL_FACE); else glEnable(GL_CULL_FACE); if (bitsM & CUT) glEnable(GL_SAMPLE_ALPHA_TO_COVERAGE); else glDisable(GL_SAMPLE_ALPHA_TO_COVERAGE); }
  if (q.skin >= 0) glUniform4fv(p.bones, BONES * 3, skins[(int)q.skin][0].m); else glUniform4fv(p.M, 3, q.m);
  glBindVertexArray(g.vao); if (g.ix) glDrawElements(GL_TRIANGLES, g.n, GL_UNSIGNED_INT, nullptr); else glDrawArrays(GL_TRIANGLES, 0, g.n); draws++; tris += g.n / 3;
}
static void shadowMap(int k, int size, float hx, float hy, V3 at, M4 &L) { V3 way = {light[9], light[10], light[11]}, up = {0, 0, -1}; M4 v = view(at + way * 40, way * -1, up); M4 o = ortho(1, 5, 80); o.m[0] = 1 / hx; o.m[5] = 1 / hy; L = mul(o, v); glBindFramebuffer(GL_FRAMEBUFFER, shadowFbo[k]); glViewport(0, 0, size, size); glClear(GL_DEPTH_BUFFER_BIT); frustum(L); cur = nullptr; }
static void shadows(int n, bool again, V3 at) {
  glDisable(GL_SAMPLE_ALPHA_TO_COVERAGE); glEnable(GL_DEPTH_TEST); glDepthMask(1); glDepthFunc(GL_LEQUAL); glColorMask(0, 0, 0, 0); glDisable(GL_CULL_FACE); glEnable(GL_POLYGON_OFFSET_FILL); glPolygonOffset(1.6f, 3); float r;
  if (again) { shadowMap(0, 2048, roomW * .5f + 1, roomD * .5f + 1, {0, 0, 0}, L0); for (int i = 0; i < n; i++) if (((int)items[i].flags & 3) == 3) paint(items[i], true, L0); }
  float t = 14.f / 1024; at = {floorf(at.x / t) * t, 0, floorf(at.z / t) * t}; shadowMap(1, 1024, 7, 7, at, L1); for (int i = 0; i < n; i++) if (((int)items[i].flags & 3) == 1) { V3 c = middle(items[i], r); if (seen(c, r)) paint(items[i], true, L1); }
  glDisable(GL_POLYGON_OFFSET_FILL); glColorMask(1, 1, 1, 1);
}
struct Q { float x, y, z, u, v, r, g, b, a; }; static vector<Q> quads;
static void quad(V3 a, V3 b, V3 c, V3 d, float r, float g, float bl, float al) { Q k[4] = {{a.x, a.y, a.z, 0, 0, r, g, bl, al}, {b.x, b.y, b.z, 1, 0, r, g, bl, al}, {c.x, c.y, c.z, 1, 1, r, g, bl, al}, {d.x, d.y, d.z, 0, 1, r, g, bl, al}}; for (int i : {0, 1, 2, 0, 2, 3}) quads.push_back(k[i]); }
static void puff(V3 p, float s, float r, float g, float b, float a, float turn = 0) { float c = cosf(turn), t = sinf(turn); V3 x = (camR * c + camU * t) * s, y = (camU * c - camR * t) * s; quad(p - x - y, p + x - y, p + x + y, p - x + y, r, g, b, a); }
static void flushQuads(const M4 &vp, int solid) {
  if (quads.empty()) return; glDisable(GL_SAMPLE_ALPHA_TO_COVERAGE); glUseProgram(bitProg); static GLint l = glGetUniformLocation(bitProg, "VP"); glUniformMatrix4fv(l, 1, 0, vp.m); glBindVertexArray(quadVao); glBindBuffer(GL_ARRAY_BUFFER, quadVbo); glBufferData(GL_ARRAY_BUFFER, quads.size() * sizeof(Q), quads.data(), GL_STREAM_DRAW); glDisable(GL_CULL_FACE); glEnable(GL_BLEND); glDepthMask(0);
  if (solid) { glBlendFuncSeparate(GL_SRC_ALPHA, GL_ONE_MINUS_SRC_ALPHA, GL_ZERO, GL_ONE); glDrawArrays(GL_TRIANGLES, 0, solid); draws++; } if ((int)quads.size() > solid) { glBlendFuncSeparate(GL_SRC_ALPHA, GL_ONE, GL_ZERO, GL_ONE); glDrawArrays(GL_TRIANGLES, solid, quads.size() - solid); draws++; } glDepthMask(1); glDisable(GL_BLEND); quads.clear();
}

static void drawBits(float dt) { quads.clear(); for (size_t i = 0; i < bits.size();) { Bit &b = bits[i]; b.t -= dt; b.v.y -= 9 * dt; b.p = b.p + b.v * dt; if (b.p.y < .02f) { b.p.y = .02f; b.v = {}; } if (b.t <= 0) { b = bits.back(); bits.pop_back(); continue; } puff(b.p, b.s, b.r, b.g, b.b, min(1.f, b.t * 5)); i++; } flushQuads(VP, quads.size()); }
static void tags() {
  if (!nLabel) return; glDisable(GL_SAMPLE_ALPHA_TO_COVERAGE); glUseProgram(tagProg); static GLint l = glGetUniformLocation(tagProg, "box"); glBindVertexArray(skyVao); glDisable(GL_CULL_FACE); glDisable(GL_DEPTH_TEST); glEnable(GL_BLEND); glBlendFunc(GL_ONE, GL_ONE_MINUS_SRC_ALPHA);
  for (int i = 0; i < nLabel; i++) { const Label &q = labels[i]; bindTex(0, (int)q.tex); glUniform4f(l, q.x, q.y, q.w, q.h); glDrawArrays(GL_TRIANGLE_STRIP, 0, 4); draws++; } glDisable(GL_BLEND); glEnable(GL_DEPTH_TEST);
}
static void look(V3 p, float yaw, float pitch, float roll) { float c = cosf(pitch), cr = cosf(roll), sr = sinf(roll); cam = p; camF = {-sinf(yaw) * c, sinf(pitch), -cosf(yaw) * c}; V3 r = {cosf(yaw), 0, -sinf(yaw)}, u = cross(r, camF); camU = u * cr - r * sr; camR = r * cr + u * sr; }
static void attr(int l, int n, GLenum t, int nrm, int st, int at) { glEnableVertexAttribArray(l); glVertexAttribPointer(l, n, t, nrm, st, (void *)(intptr_t)at); }

/* ---------------------------------------------------------------- the picture before it reaches the screen */
static const char *FULL = "out vec2 q;void main(){q=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(q*2.-1.,0,1);}";
static GLuint msFbo, msCol, msDep, sceneFbo, sceneTex, blurTex[5], blurFbo[5], mirTex, mirFbo, mirDep, downProg, upProg, lastProg; static int tw = 0, th = 0, bw[5], bh[5], mw = 1, mh = 1; static GLint downPx, downCut, upPx, lastT;
static void target(GLuint &t, GLuint &f, int w, int h, int levels) { if (!t) { glGenTextures(1, &t); glGenFramebuffers(1, &f); } else { glDeleteTextures(1, &t); glGenTextures(1, &t); } glActiveTexture(GL_TEXTURE0); glBindTexture(GL_TEXTURE_2D, t); glTexStorage2D(GL_TEXTURE_2D, levels, GL_RGBA8, w, h); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, levels > 1 ? GL_LINEAR_MIPMAP_LINEAR : GL_LINEAR); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, GL_LINEAR); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE); glBindFramebuffer(GL_FRAMEBUFFER, f); glFramebufferTexture2D(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, t, 0); haveTex[0] = -9; }
static void targets() {
  if (tw == W && th == HH) return; tw = W; th = HH; target(sceneTex, sceneFbo, W, HH, 1); if (!msFbo) { glGenFramebuffers(1, &msFbo); glGenRenderbuffers(1, &msCol); glGenRenderbuffers(1, &msDep); glGenRenderbuffers(1, &mirDep); } GLint most = 0; glGetIntegerv(GL_MAX_SAMPLES, &most); int n = min(fine > 1 ? 4 : 2, (int)most);
  glBindRenderbuffer(GL_RENDERBUFFER, msCol); glRenderbufferStorageMultisample(GL_RENDERBUFFER, n, GL_RGBA8, W, HH); glBindRenderbuffer(GL_RENDERBUFFER, msDep); glRenderbufferStorageMultisample(GL_RENDERBUFFER, n, GL_DEPTH_COMPONENT24, W, HH); glBindFramebuffer(GL_FRAMEBUFFER, msFbo); glFramebufferRenderbuffer(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_RENDERBUFFER, msCol); glFramebufferRenderbuffer(GL_FRAMEBUFFER, GL_DEPTH_ATTACHMENT, GL_RENDERBUFFER, msDep);
  int w = W / 4, h = HH / 4; for (int i = 0; i < 5; i++) { bw[i] = max(2, w); bh[i] = max(2, h); target(blurTex[i], blurFbo[i], bw[i], bh[i], 1); w /= 2; h /= 2; }
  float k = fine > 1 ? .42f : .32f; mw = max(4, (int)(W * k)); mh = max(4, (int)(HH * k)); target(mirTex, mirFbo, mw, mh, 5); glBindRenderbuffer(GL_RENDERBUFFER, mirDep); glRenderbufferStorage(GL_RENDERBUFFER, GL_DEPTH_COMPONENT16, mw, mh); glFramebufferRenderbuffer(GL_FRAMEBUFFER, GL_DEPTH_ATTACHMENT, GL_RENDERBUFFER, mirDep);
}
static void pass(GLuint p, GLuint f, int w, int h, GLuint t, bool fresh = true) { glBindFramebuffer(GL_FRAMEBUFFER, f); glViewport(0, 0, w, h); if (f && fresh) lose(GL_COLOR_ATTACHMENT0); glUseProgram(p); glActiveTexture(GL_TEXTURE0); glBindTexture(GL_TEXTURE_2D, t); haveTex[0] = -9; glDrawArrays(GL_TRIANGLES, 0, 3); }
// The light of lamps, windows and bright edges spreads a little; then colour, corners and a grain that hides the steps in soft gradients.
static void finish(float t) {
  lose(GL_DEPTH_ATTACHMENT); glBindFramebuffer(GL_FRAMEBUFFER, sceneFbo); lose(GL_COLOR_ATTACHMENT0); glBindFramebuffer(GL_READ_FRAMEBUFFER, msFbo); glBindFramebuffer(GL_DRAW_FRAMEBUFFER, sceneFbo); glBlitFramebuffer(0, 0, W, HH, 0, 0, W, HH, GL_COLOR_BUFFER_BIT, GL_NEAREST); glBindFramebuffer(GL_FRAMEBUFFER, msFbo); lose(GL_COLOR_ATTACHMENT0);
  glDisable(GL_DEPTH_TEST); glDepthMask(0); glDisable(GL_CULL_FACE); glDisable(GL_BLEND); glDisable(GL_SAMPLE_ALPHA_TO_COVERAGE); glBindVertexArray(skyVao); const int N = fine > 1 ? 5 : 4;
  glUseProgram(downProg); for (int i = 0; i < N; i++) { glUniform2f(downPx, i ? 1.f / bw[i - 1] : 1.f / W * 2, i ? 1.f / bh[i - 1] : 1.f / HH * 2); glUniform1f(downCut, i ? 0 : 1); pass(downProg, blurFbo[i], bw[i], bh[i], i ? blurTex[i - 1] : sceneTex); }
  glUseProgram(upProg); glEnable(GL_BLEND); glBlendFunc(GL_ONE, GL_ONE); for (int i = N - 1; i > 0; i--) { glUniform2f(upPx, 1.f / bw[i], 1.f / bh[i]); pass(upProg, blurFbo[i - 1], bw[i - 1], bh[i - 1], blurTex[i], false); } glDisable(GL_BLEND);
  glActiveTexture(GL_TEXTURE1); glBindTexture(GL_TEXTURE_2D, blurTex[0]); haveTex[1] = -9; glUseProgram(lastProg); glUniform1f(lastT, t); pass(lastProg, 0, W, HH, sceneTex); draws += N * 2; glDepthMask(1); glEnable(GL_DEPTH_TEST);
}

/* ---------------------------------------------------------------- what the page calls */
static int out[2];
extern "C" {
EMSCRIPTEN_KEEPALIVE uint8_t *room_for(int n) { return (uint8_t *)malloc(n); }
EMSCRIPTEN_KEEPALIVE void let_go(void *p) { free(p); }
EMSCRIPTEN_KEEPALIVE int new_texture(int i) { if ((int)tex.size() <= i) tex.resize(i + 1); if (!tex[i]) glGenTextures(1, &tex[i]); for (int &h : haveTex) h = -9; return tex[i]; }
EMSCRIPTEN_KEEPALIVE void drop_texture(int i) { if (i < (int)tex.size() && tex[i]) { glDeleteTextures(1, &tex[i]); tex[i] = 0; } for (int &h : haveTex) h = -9; }
EMSCRIPTEN_KEEPALIVE void start(int f) {
  fine = f; geos.resize(1200); glGenVertexArrays(1, &quadVao); glBindVertexArray(quadVao); glGenBuffers(1, &quadVbo); glBindBuffer(GL_ARRAY_BUFFER, quadVbo); attr(0, 3, GL_FLOAT, 0, 36, 0); attr(1, 2, GL_FLOAT, 0, 36, 12); attr(2, 4, GL_FLOAT, 0, 36, 20); glGenVertexArrays(1, &skyVao);
  glGenTextures(2, shadowTex); glGenFramebuffers(2, shadowFbo); for (int i = 0; i < 2; i++) { int s = i == 1 ? 1024 : 2048; glActiveTexture(GL_TEXTURE4 + i); glBindTexture(GL_TEXTURE_2D, shadowTex[i]); glTexStorage2D(GL_TEXTURE_2D, 1, GL_DEPTH_COMPONENT24, s, s); for (GLenum f : {GL_TEXTURE_MIN_FILTER, GL_TEXTURE_MAG_FILTER}) glTexParameteri(GL_TEXTURE_2D, f, GL_LINEAR); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_COMPARE_MODE, GL_COMPARE_REF_TO_TEXTURE); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_COMPARE_FUNC, GL_LEQUAL); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE); glBindFramebuffer(GL_FRAMEBUFFER, shadowFbo[i]); glFramebufferTexture2D(GL_FRAMEBUFFER, GL_DEPTH_ATTACHMENT, GL_TEXTURE_2D, shadowTex[i], 0); GLenum none = GL_NONE; glDrawBuffers(1, &none); glReadBuffer(GL_NONE); }
  bitProg = link("", "layout(location=0) in vec3 p;layout(location=1) in vec2 a;layout(location=2) in vec4 c;uniform mat4 VP;out vec2 q;out vec4 k;void main(){q=a*2.-1.;k=c;gl_Position=VP*vec4(p,1);}", "precision highp float;in vec2 q;in vec4 k;out vec4 O;void main(){float r=dot(q,q);if(r>=1.)discard;float a=k.a;vec3 c=k.rgb;if(a>3.5){c*=.45+.9*max(0.,dot(vec3(q,sqrt(1.-r)),vec3(-.4,.75,.5)));a=1.;}else if(a>1.5){float w=pow(abs(cos(atan(q.y,q.x)*2.5)),5.),R=sqrt(r);a=(a-2.)*(smoothstep(.45+.55*w,0.,R)+smoothstep(.4,0.,R));c=mix(c,vec3(1.,.97,.85),smoothstep(.4,0.,R));}else a*=min(1.,(1.-r)*1.6);O=vec4(c,a);}");
  tagProg = link("", "uniform vec4 box;out vec2 q;void main(){q=vec2(float(gl_VertexID&1),float(gl_VertexID>>1));gl_Position=vec4(box.xy+(q-.5)*box.zw,0,1);}", "precision mediump float;in vec2 q;uniform sampler2D map;out vec4 O;void main(){O=texture(map,q);}");
  for (GLuint *t : {&lampTex, &wayTex}) { glGenTextures(1, t); glActiveTexture(t == &lampTex ? GL_TEXTURE3 : GL_TEXTURE6); glBindTexture(GL_TEXTURE_2D, *t); uint8_t z[4] = {90, 90, 90, 255}; glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA8, 1, 1, 0, GL_RGBA, GL_UNSIGNED_BYTE, z); for (GLenum f1 : {GL_TEXTURE_MIN_FILTER, GL_TEXTURE_MAG_FILTER}) glTexParameteri(GL_TEXTURE_2D, f1, GL_LINEAR); for (GLenum w1 : {GL_TEXTURE_WRAP_S, GL_TEXTURE_WRAP_T}) glTexParameteri(GL_TEXTURE_2D, w1, GL_CLAMP_TO_EDGE); }
  if (fine) {
    downProg = link("", FULL, "precision mediump float;in vec2 q;out vec4 O;uniform sampler2D t;uniform vec2 px;uniform float cut;vec3 g(vec2 o){vec4 c=texture(t,q+o*px);return cut>.5?c.rgb*c.rgb*(1.-c.a):c.rgb;}void main(){O=vec4(g(vec2(0))*.36+(g(vec2(-1,-1))+g(vec2(1,-1))+g(vec2(-1,1))+g(vec2(1,1)))*.16,1);}"); downPx = glGetUniformLocation(downProg, "px"); downCut = glGetUniformLocation(downProg, "cut");
    upProg = link("", FULL, "precision mediump float;in vec2 q;out vec4 O;uniform sampler2D t;uniform vec2 px;vec3 g(float x,float y){return texture(t,q+vec2(x,y)*px).rgb;}void main(){O=vec4((g(-1.,-1.)+g(1.,-1.)+g(-1.,1.)+g(1.,1.)+2.*(g(-1.,0.)+g(1.,0.)+g(0.,-1.)+g(0.,1.))+4.*g(0.,0.))/16.*.82,1);}"); upPx = glGetUniformLocation(upProg, "px");
    lastProg = link("", FULL, "precision highp float;in vec2 q;out vec4 O;uniform sampler2D t,b;uniform float T;void main(){vec3 c=texture(t,q).rgb;vec3 g=texture(b,q).rgb;c=c*c;c+=g*.55*(1.-c*.6);c=sqrt(c);float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.10);c=mix(c,c*c*(3.-2.*c),.22);c+=mix(vec3(-.006,.002,.014),vec3(.012,.004,-.012),smoothstep(.15,.75,l));vec2 v=q-.5;c*=1.-.34*smoothstep(.18,.62,dot(v,v)*1.5);float n=fract(sin(dot(gl_FragCoord.xy+T,vec2(12.9898,78.233)))*43758.5453);c+=(n-.5)/170.;O=vec4(c,1);}"); lastT = glGetUniformLocation(lastProg, "T"); glUseProgram(lastProg); glUniform1i(glGetUniformLocation(lastProg, "b"), 1);
  }
  glFrontFace(GL_CCW); glCullFace(GL_BACK); bits.reserve(500);
}
// kind: 1 props with their stuff, 2 skinned. Points: place 12, direction 4, picture place 8, colour 4 (root), then stuff 4 + own place 12, or bones 4 + weights 4.
EMSCRIPTEN_KEEPALIVE void shape(int i, int kind, const void *v, int nv, const void *ix, int ni, float x, float y, float z, float r) {
  if ((int)geos.size() <= i) geos.resize(i + 200); Geo &g = geos[i]; if (!g.vao) { glGenVertexArrays(1, &g.vao); glGenBuffers(1, &g.vbo); if (ni) glGenBuffers(1, &g.ibo); } int st = kind == 1 ? 44 : kind == 2 ? 36 : 28; glBindVertexArray(g.vao); glBindBuffer(GL_ARRAY_BUFFER, g.vbo); glBufferData(GL_ARRAY_BUFFER, nv * st, v, GL_STATIC_DRAW); attr(0, 3, GL_FLOAT, 0, st, 0); attr(1, 4, GL_BYTE, 1, st, 12); attr(2, 2, GL_FLOAT, 0, st, 16); attr(3, 4, GL_UNSIGNED_BYTE, 1, st, 24);
  if (kind == 1) { attr(4, 4, GL_UNSIGNED_BYTE, 1, st, 28); attr(5, 3, GL_FLOAT, 0, st, 32); } if (kind == 2) { glEnableVertexAttribArray(8); glVertexAttribIPointer(8, 4, GL_UNSIGNED_BYTE, st, (void *)28); attr(9, 4, GL_UNSIGNED_BYTE, 1, st, 32); }
  if (ni) { glBindBuffer(GL_ELEMENT_ARRAY_BUFFER, g.ibo); glBufferData(GL_ELEMENT_ARRAY_BUFFER, ni * 4, ix, GL_STATIC_DRAW); } g.ix = ni > 0; g.n = ni ? ni : nv; g.x = x; g.y = y; g.z = z; g.r = r; glBindVertexArray(0);
}
EMSCRIPTEN_KEEPALIVE void drop_shape(int i) { Geo &g = geos[i]; if (g.vao) { glDeleteVertexArrays(1, &g.vao); glDeleteBuffers(1, &g.vbo); if (g.ibo) glDeleteBuffers(1, &g.ibo); } g = Geo(); }
EMSCRIPTEN_KEEPALIVE float *mats_in() { return &mats[0].bits; }
EMSCRIPTEN_KEEPALIVE float *items_in() { return &items[0].geo; }
EMSCRIPTEN_KEEPALIVE float *skins_in() { return skinIn[0]; }
EMSCRIPTEN_KEEPALIVE float *light_in() { return light; }
EMSCRIPTEN_KEEPALIVE float *labels_in() { return &labels[0].tex; }
EMSCRIPTEN_KEEPALIVE void screen(int w, int h) { W = max(1, w); HH = max(1, h); }
EMSCRIPTEN_KEEPALIVE void spray(float x, float y, float z, int n, float r, float g, float b, float power, float up, float size) { for (int i = 0; i < n && bits.size() < 400; i++) bits.push_back({{x, y, z}, {(rnd() - .5f) * power, rnd() * power * up, (rnd() - .5f) * power}, .25f + rnd() * .35f, size * (.6f + rnd() * .8f), r, g, b, true}); }
// Works out the lamp light of a building once: for every spot on the floor plan, which lamps shine there and which walls are in between.
// lamps: x, z, r, g, b. walls: x0, x1, z0, z1, y0 (a wall that starts above head height lets light through below).
EMSCRIPTEN_KEEPALIVE void lamps(const float *l, int n, const float *w, int nw, float width, float depth) {
  roomW = width; roomD = depth; const int K = 5, U = (int)(width * K), D = (int)(depth * K); static vector<float> e, d; e.assign(U * D * 3, 0); d.assign(U * D * 3, 0); vector<uint8_t> wall(U * D, 0); const Box2 *box = (const Box2 *)w;
  for (int j = 0; j < D; j++) for (int i = 0; i < U; i++) { float x = (i + .5f) / K - width / 2, z = (j + .5f) / K - depth / 2; for (int k = 0; k < nw; k++) if (box[k].y0 >= 0 && box[k].y0 < 1 && fabsf(box[k].along(x, z)) < box[k].hl && fabsf(box[k].over(x, z)) < box[k].ht) wall[i + j * U] = 1; }
  auto open = [&](float x, float z, float a, float b) { for (int k = 0; k < nw; k++) { const Box2 &q = box[k]; if (q.y0 > 1 || q.y0 < 0) continue; float t0 = 0, t1 = 1; const float o[2] = {q.along(x, z), q.over(x, z)}, v[2] = {q.along(a, b) - o[0], q.over(a, b) - o[1]}, lo[2] = {-q.hl, -q.ht}, hi[2] = {q.hl, q.ht}; bool miss = false; for (int c = 0; c < 2 && !miss; c++) { if (fabsf(v[c]) < 1e-6f) { if (o[c] < lo[c] || o[c] > hi[c]) miss = true; continue; } float s0 = (lo[c] - o[c]) / v[c], s1 = (hi[c] - o[c]) / v[c]; if (s0 > s1) std::swap(s0, s1); t0 = max(t0, s0); t1 = min(t1, s1); if (t0 >= t1) miss = true; } if (!miss) return false; } return true; };
  for (int j = 0; j < D; j++) for (int i = 0; i < U; i++) { int at = i + j * U; if (wall[at]) continue; float x = (i + .5f) / K - width / 2, z = (j + .5f) / K - depth / 2; for (int k = 0; k < n; k++) { const float *q = l + k * 5; float dx = q[0] - x, dz = q[1] - z, f = dx * dx + dz * dz; if (f > 100) continue; float far = sqrtf(f), soft = 0; for (int s = 0; s < 3; s++) soft += open(x, z, q[0] + (s - 1) * .3f, q[1] + (s - 1) * .3f); if (!soft) continue; float r = sqrtf(f + 3.1f), c = 1 - powf(min(1.f, far / 10), 4), p = soft / 3 * c * c * powf(r, -1.7f); for (int c1 = 0; c1 < 3; c1++) e[at * 3 + c1] += q[2 + c1] * p; d[at * 3] += dx * p; d[at * 3 + 1] += dz * p; d[at * 3 + 2] += p; } }
  // spots inside walls take the light beside them, so that no dark seam shows
  for (int turn = 0; turn < 3; turn++) { vector<uint8_t> was = wall; for (int j = 0; j < D; j++) for (int i = 0; i < U; i++) { int at = i + j * U; if (!was[at]) continue; float s[6] = {0}; int m = 0; for (int b = -1; b < 2; b++) for (int a = -1; a < 2; a++) { int u = i + a, v = j + b; if (u < 0 || v < 0 || u >= U || v >= D || was[u + v * U]) continue; for (int c = 0; c < 3; c++) { s[c] += e[(u + v * U) * 3 + c]; s[3 + c] += d[(u + v * U) * 3 + c]; } m++; } if (m) { for (int c = 0; c < 3; c++) { e[at * 3 + c] = s[c] / m; d[at * 3 + c] = s[3 + c] / m; } wall[at] = 0; } } }
  vector<float> dark(U * D, 1); for (int k = 0; k < nw; k++) { const Box2 &q = box[k]; if (q.y0 > 1) continue; const float R = 1.1f, s = q.y0 < 0 ? min(1.f, -q.y0) : 1, w = fabsf(q.ux) * q.hl + fabsf(q.uz) * q.ht, h = fabsf(q.uz) * q.hl + fabsf(q.ux) * q.ht; for (int j = max(0, (int)((q.cz - h - R + depth / 2) * K)); j < D && (j + .5f) / K - depth / 2 < q.cz + h + R; j++) for (int i = max(0, (int)((q.cx - w - R + width / 2) * K)); i < U && (i + .5f) / K - width / 2 < q.cx + w + R; i++) { float x = (i + .5f) / K - width / 2, z = (j + .5f) / K - depth / 2, dx = max(fabsf(q.along(x, z)) - q.hl, 0.f), dz = max(fabsf(q.over(x, z)) - q.ht, 0.f), g = sqrtf(dx * dx + dz * dz); dark[i + j * U] *= 1 - .42f * s * expf(-g * 4.2f); } }
  vector<uint8_t> a(U * D * 4), b(U * D * 4); for (int i = 0; i < U * D; i++) { for (int c = 0; c < 3; c++) a[i * 4 + c] = min(255.f, sqrtf(e[i * 3 + c] / 4) * 255); a[i * 4 + 3] = clampf(dark[i], .3f, 1) * 255; float k = d[i * 3 + 2]; for (int c = 0; c < 2; c++) b[i * 4 + c] = clampf((k > 1e-6f ? d[i * 3 + c] / k / 9 : 0) * .5f + .5f, 0, 1) * 255; b[i * 4 + 2] = 0; b[i * 4 + 3] = 255; }
  glActiveTexture(GL_TEXTURE3); glBindTexture(GL_TEXTURE_2D, lampTex); glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA8, U, D, 0, GL_RGBA, GL_UNSIGNED_BYTE, a.data()); glActiveTexture(GL_TEXTURE6); glBindTexture(GL_TEXTURE_2D, wayTex); glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA8, U, D, 0, GL_RGBA, GL_UNSIGNED_BYTE, b.data());
}
// Every shader is made while the building loads, not in the middle of a round.
EMSCRIPTEN_KEEPALIVE void ready(int n) { for (int i = 0; i < n; i++) { const Item &q = items[i]; int key = keyOf((int)mats[(int)q.mat].bits); if (q.skin >= 0) key |= SKIN; prog(key); if (fine && !((int)mats[(int)q.mat].bits & (MIRROR | GLASS))) prog((key | LITE) & ~BUMP); prog(DEPTH | (q.skin >= 0 ? SKIN : 0)); } cur = nullptr; }
EMSCRIPTEN_KEEPALIVE int *frame(float dt, float x, float y, float z, float yaw, float pitch, float roll, float fov, float far, int n, int nSkins, int t, int again, float ex, float ez) {
  frameNo++; draws = tris = 0; nLabel = min(t, 12); n = min(n, ITEMS); for (int s = 0; s < nSkins; s++) { const float *q = skinIn[s]; for (int k = 0; k < BONES; k++, q += 16) { float *r = skins[s][k].m; for (int c = 0; c < 4; c++) { r[c] = q[c * 4]; r[4 + c] = q[c * 4 + 1]; r[8 + c] = q[c * 4 + 2]; } } }
  look({x, y, z}, yaw, pitch, roll); VP = mul(perspective(fov, (float)W / HH, .05f, far), view(cam, camF, camU)); shadows(n, again, {ex, 0, ez});
  auto units = [&]() { glActiveTexture(GL_TEXTURE3); glBindTexture(GL_TEXTURE_2D, lampTex); glActiveTexture(GL_TEXTURE6); glBindTexture(GL_TEXTURE_2D, wayTex); glActiveTexture(GL_TEXTURE4); glBindTexture(GL_TEXTURE_2D, shadowTex[0]); glActiveTexture(GL_TEXTURE5); glBindTexture(GL_TEXTURE_2D, shadowTex[1]); for (int &h : haveTex) h = -9; };
  auto by = [](const Seen &a, const Seen &b) { return a.key < b.key; }; auto gather = [&](bool mirror) { solid.clear(); clear1.clear(); bool shine = false; for (int i = 0; i < n; i++) { const Item &q = items[i]; if ((int)q.flags & 4) continue; float r; V3 c = middle(q, r); if (!seen(c, r)) continue; int b = (int)mats[(int)q.mat].bits; if (mirror && b & (MIRROR | GLASS)) continue; V3 v = c - cam; float d = dot(v, camF); if (mirror && d - r > 10) continue; if (b & MIRROR) shine = true; if (b & GLASS) clear1.push_back({q.order * 1000 - d, i}); else solid.push_back({floorf(max(0.f, d - r) / 5) * 1000 + q.mat, i}); } std::sort(solid.begin(), solid.end(), by); std::sort(clear1.begin(), clear1.end(), by); return shine; };
  if (fine) targets(); frustum(VP); bool shine = gather(false); glEnable(GL_DEPTH_TEST);
  if (fine && shine) {                                         // the room once more, upside down under the floor
    M4 flip = {{1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1}}, vp = mul(VP, flip); V3 keep = cam; units(); frustum(vp); gather(true); cam.y = -cam.y; viewW = mw; viewH = mh; glBindFramebuffer(GL_FRAMEBUFFER, mirFbo); glViewport(0, 0, mw, mh); glClearColor(light[27], light[28], light[29], 1); glClear(GL_COLOR_BUFFER_BIT | GL_DEPTH_BUFFER_BIT); glFrontFace(GL_CW); frameNo++; cur = nullptr; lite = true; for (auto &q : solid) paint(items[q.i], false, vp); lite = false; lose(GL_DEPTH_ATTACHMENT); glFrontFace(GL_CCW); cam = keep; frameNo++; glDisable(GL_SAMPLE_ALPHA_TO_COVERAGE); glActiveTexture(GL_TEXTURE7); glBindTexture(GL_TEXTURE_2D, mirTex); glGenerateMipmap(GL_TEXTURE_2D); frustum(VP); gather(false);
  }
  viewW = W; viewH = HH; glBindFramebuffer(GL_FRAMEBUFFER, fine ? msFbo : 0); glViewport(0, 0, W, HH); glClearColor(light[27], light[28], light[29], 1); glClear(GL_COLOR_BUFFER_BIT | GL_DEPTH_BUFFER_BIT); units(); cur = nullptr; for (auto &q : solid) paint(items[q.i], false, VP);
  glEnable(GL_BLEND); for (auto &q : clear1) { const Mat &m = mats[(int)items[q.i].mat]; int b = m.bits; glBlendFuncSeparate(GL_SRC_ALPHA, b & ADD ? GL_ONE : GL_ONE_MINUS_SRC_ALPHA, GL_ZERO, GL_ONE); glDepthMask(b & THIN ? 0 : 1); if (b & OVER) glDisable(GL_DEPTH_TEST); if (b & LIFT) { glEnable(GL_POLYGON_OFFSET_FILL); glPolygonOffset(m.lift, 0); } paint(items[q.i], false, VP); if (b & LIFT) glDisable(GL_POLYGON_OFFSET_FILL); if (b & OVER) glEnable(GL_DEPTH_TEST); } glDepthMask(1); glDisable(GL_BLEND);
  drawBits(dt); if (fine) finish(frameNo % 61); tags(); cur = nullptr; out[0] = draws; out[1] = tris; return out;
}
}
