import sys;
from pieces import *
W=lambda:mat('w',*WHITE);B=lambda:mat('b',*BLACK)
def scene_hero():
    clear();world(.42);w=W();b=B()
    put(king(w),.1,.4,0,1);put(knight(b),-1.75,-.75,math.radians(205),1.02);put(queen(b),1.95,.55,0,.98);put(pawn(w),1.25,-1.5,0,1)
    light(0,(-5,-6,9),760,3);light(0,(6,-3,5),330,4);light(0,(2,7,7),900,3);camera((0,-14,4.2),(0.05,0,2.25),lens=80);shoot('hero.png',720,680,56)
def scene_bg():
    clear();world(.10,(.7,.8,1));w=W();b=B();n=14
    bpy.ops.mesh.primitive_plane_add(size=80,location=(0,0,0));t=mat('t',(.010,.060,.042),.95,.72,0);bpy.context.object.data.materials.append(t)
    import random;random.seed(5)
    q=[(king(w),-3.7,15.8,0),(queen(b),3.9,13.6,0),(knight(b),-1.2,12,2.5),(rook(w),6.1,17.6,0),(bishop(w),1.2,18.5,.4),(pawn(b),-6.2,12.2,0),(pawn(w),6.3,10.6,0),(knight(w),-3.8,-13.2,2.4),(bishop(b),3.8,-14,0),(pawn(w),1.2,-11.2,0),(rook(b),-6.3,-16.5,0),(pawn(b),6.3,-11.2,0),(king(b),-1.0,-17.2,0)]
    for o,x,y,r in q:put(o,x,y,r)
    light(0,(-9,10,16),4200,5,(0,4,0),(1,.86,.66));light(0,(10,-16,14),2600,5,(0,-10,0),(1,.8,.6))
    camera((0,-7,46),(0,0,0),lens=42);shoot('bg.png',900,1400,40,False)
for f in (scene_hero,scene_bg):
    if f.__name__[6:] in sys.argv or len(sys.argv)<2:f()
