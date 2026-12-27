// evaluates a small stack program of distance shapes on points. gcc -O3 -march=native -ffast-math -fopenmp -shared -fPIC
#include <math.h>
#include <string.h>
typedef float F;
// op record: 20 floats: [op, k, m00..m23 (12, world->local), s, p0..p3, spare]
enum {ELL=0,CONE=1,BOX=2,PLANE=3,TOR=4, UNI=10,SUB=11,INT=12,OFF=13,SHELL=14,FOLD=15,NOISE=16,PLEAT=17};
static inline F mx(F a,F b){return a>b?a:b;} static inline F mn(F a,F b){return a<b?a:b;}
static inline F smin(F a,F b,F k){ if(k<=0) return mn(a,b); F h=mx(k-fabsf(a-b),0)/k; return mn(a,b)-h*h*k*.25f; }
void run(const F*restrict P,long n,const F*restrict R,int nr,F*restrict out){
 #pragma omp parallel for schedule(static,4096)
 for(long i=0;i<n;i++){ F st[64]; int sp=0; F x=P[i*3],y=P[i*3+1],z=P[i*3+2];
  for(int r=0;r<nr;r++){ const F*q=R+r*20; int op=(int)q[0]; F k=q[1];
   if(op<10){ const F*m=q+2; F X=m[0]*x+m[1]*y+m[2]*z+m[3],Y=m[4]*x+m[5]*y+m[6]*z+m[7],Z=m[8]*x+m[9]*y+m[10]*z+m[11],s=q[14],d=0; const F*p=q+15;
    if(op==ELL){ F a=X/p[0],b=Y/p[1],c=Z/p[2]; F k0=sqrtf(a*a+b*b+c*c); a/=p[0];b/=p[1];c/=p[2]; F k1=sqrtf(a*a+b*b+c*c); d=k0*(k0-1)/mx(k1,1e-6f); if(k0<.05f) d=-mn(p[0],mn(p[1],p[2])); }
    else if(op==CONE){ F h=p[0],r1=p[1],r2=p[2]; F q0=sqrtf(X*X+Z*Z),b=(r1-r2)/h,a=sqrtf(mx(0,1-b*b)),kk=-b*q0+a*Y; if(kk<0) d=sqrtf(q0*q0+Y*Y)-r1; else if(kk>a*h) d=sqrtf(q0*q0+(Y-h)*(Y-h))-r2; else d=q0*a+Y*b-r1; }
    else if(op==BOX){ F e=p[3]; F a=fabsf(X)-p[0]+e,b=fabsf(Y)-p[1]+e,c=fabsf(Z)-p[2]+e; F A=mx(a,0),B=mx(b,0),C=mx(c,0); d=sqrtf(A*A+B*B+C*C)+mn(mx(a,mx(b,c)),0)-e; }
    else if(op==PLANE) d=Y; else if(op==TOR){ F a=sqrtf(X*X+Z*Z)-p[0]; d=sqrtf(a*a+Y*Y)-p[1]; }
    st[sp++]=d*s; }
   else if(op==UNI){ F b=st[--sp]; st[sp-1]=smin(st[sp-1],b,k); } else if(op==SUB){ F b=st[--sp]; st[sp-1]=-smin(-st[sp-1],b,k); } else if(op==INT){ F b=st[--sp]; st[sp-1]=-smin(-st[sp-1],-b,k); }
   else if(op==OFF) st[sp-1]-=k; else if(op==SHELL) st[sp-1]=fabsf(st[sp-1])-k;
   else if(op==FOLD){ const F*m=q+2; F t=m[0]*x+m[1]*y+m[2]*z, u=m[4]*x+m[5]*y+m[6]*z; st[sp-1]+=k*sinf(t+1.7f*sinf(u))*.6f+k*.4f*sinf(t*2.3f+u*1.9f); }
   else if(op==PLEAT){ const F*m=q+2; F a=atan2f(x,z), f=mx(0,mn(1,(m[1]-y)/m[2])); st[sp-1]+=k*f*(fabsf(fmodf(a*m[0]*.159155f+100.f,1.f)*2-1)*2-1); }
   else if(op==NOISE){ const F*m=q+2; st[sp-1]+=k*(sinf(x*m[0]+1)*sinf(y*m[0]*1.1f+2)*sinf(z*m[0]*.9f+3)); }
  } out[i]=st[0]; } }
