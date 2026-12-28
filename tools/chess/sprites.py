import sys;
from pieces import *
el=math.radians(27)
for c,M in(('w',WHITE),('b',BLACK)):
    for k in 'pnbrqk':
        clear();world(.55);m=mat('m',*M);put(MAKE[k](m),0,0,math.radians(152 if k=='n' else 0)).scale=(1,1,.8)
        f=1 if c=='w' else 2.4
        light(0,(-4,-5,8),420*f,3);light(0,(5,-2,5),130*f,4);light(0,(1,6,6),260*f,3)
        D=12;at=(0,0,1.7);camera((0,-D*math.cos(el),1.7+D*math.sin(el)),at,ortho=4.7);shoot(f'{c}{k}.png',320,320,40)
