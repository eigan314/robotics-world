// Every planet and star is a camera-facing square on which a perfect sphere is drawn,
// so surfaces stay round and detailed at any distance.
export const NOISE = `
float hash(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
vec3 hash3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float noise(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p,int n){ float a=.5,s=0.; for(int i=0;i<8;i++){ if(i>=n)break; s+=a*noise(p); p=p*2.03+17.1; a*=.5; } return s; }
float ridge(vec3 p,int n){ float a=.5,s=0.; for(int i=0;i<8;i++){ if(i>=n)break; s+=a*(1.-abs(noise(p)*2.-1.)); p=p*2.07+9.2; a*=.5; } return s; }
`;
const PLACE = `
vec3 toCam=cameraPosition-aPos; float d=length(toCam); vec3 F=toCam/d, X=normalize(cross(vec3(0,1,0),F)), Y=cross(F,X);`;

export const planetVert = `
attribute vec3 aPos,aSun,aC1,aC2,aC3,aAtm; attribute vec4 aData; uniform float uProj;
varying vec2 vUv; varying vec3 vX,vY,vF,vL,vC1,vC2,vC3,vAtm; varying vec4 vData; varying float vPx;
void main(){ ${PLACE}
  float R=aData.x, px=R*uProj/d, grow=max(1.,1.15/max(px,1e-4)); vPx=px;
  float r=R*grow/sqrt(max(.05,1.-min(.9,(R/d)*(R/d))));
  vUv=position.xy*HALO; vX=X; vY=Y; vF=F; vL=normalize(aSun-aPos); vC1=aC1; vC2=aC2; vC3=aC3; vAtm=aAtm; vData=aData;
  gl_Position=projectionMatrix*viewMatrix*vec4(aPos+(X*vUv.x+Y*vUv.y)*r,1.); if(HALO>1.&&px<5.) gl_Position=vec4(2.,2.,2.,1.); }`;

export const planetFrag = NOISE + `
uniform float uTime; varying vec2 vUv; varying vec3 vX,vY,vF,vL,vC1,vC2,vC3,vAtm; varying vec4 vData; varying float vPx;
vec2 craters(vec3 p){ vec3 c=floor(p),f=fract(p); float h=0.,e=0.; for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec3 g=vec3(x,y,z),o=hash3(c+g); float r=.18+.3*o.x*o.x, d=length(g+o-f)/r; if(d<1.35){ h+=(d<1.?(d*d-1.)*.8:0.)+.45*exp(-pow((d-1.)*6.,2.)); e+=exp(-d*d*1.5)*.2; } } return vec2(h,e); }
void main(){
  float r2=dot(vUv,vUv), edge=fwidth(length(vUv));
  float a=vPx<2.?1.:1.-smoothstep(1.-edge*1.5,1.,sqrt(r2)); if(a<=.01) discard;
  vec3 N=normalize(vX*vUv.x+vY*vUv.y+vF*sqrt(max(0.,1.-r2)));
  if(vPx<2.){ gl_FragColor=vec4(mix(vC1,vC2,.5)*(.95+.9*max(0.,dot(vF,vL)*.5+.5)),1.); return; }
  float seed=vData.z*61.7, tilt=.15+vData.z*.5, spin=uTime*(.012+.02*vData.z)+seed;
  vec3 q=N; q.xy=mat2(cos(tilt),-sin(tilt),sin(tilt),cos(tilt))*q.xy; q.xz=mat2(cos(spin),-sin(spin),sin(spin),cos(spin))*q.xz;
  int oc=vPx>220.?7:vPx>50.?5:3; float k=vData.y, h=0., bump=0., spec=0.; vec3 col,glow=vec3(0.); vec3 s=q+seed;
  if(k<.5){ // banded gas giant
    float w=fbm(s*2.6,oc)-.5, w2=fbm(vec3(q.x*3.,q.y*11.,q.z*3.)+seed+w*1.6,oc)-.5, lat=q.y+w*.09+w2*.055;
    float b=noise(vec3(lat*8.5,seed,1.)), b2=noise(vec3(lat*24.,seed,7.));
    col=mix(vC1,vC2,smoothstep(.25,.75,b)); col=mix(col,vC3,smoothstep(.55,.9,b2)*.55); col*=.86+.5*w2;
    vec3 sp=normalize(vec3(.6,-.32,.7)); float sd=length((q-sp)*vec3(1.,2.1,1.)); col=mix(col,vC3*.85,smoothstep(.27,.12,sd+w2*.09)*.8);
  } else if(k<1.5){ // cratered rock
    vec2 c1=craters(s*3.1),c2=vPx>30.?craters(s*8.3):vec2(0.); float f=fbm(s*3.4,oc); h=c1.x*.55+c2.x*.22+f*.7+(vPx>120.?fbm(s*30.,3)*.22:0.); bump=.055;
    col=mix(vC1,vC2,smoothstep(.3,.68,f)); col=mix(col,vC3,smoothstep(.5,.72,fbm(s*1.3+4.,4))*.7)*(.82+.25*c1.x+c1.y);
  } else if(k<2.5){ // oceans, land and cloud
    float f=fbm(s*1.7,oc)+.18*(fbm(s*6.,oc)-.5), land=smoothstep(.505,.53,f); h=land*(f*2.2+ridge(s*7.,oc)*.35); bump=.06;
    vec3 l=mix(vC2,vC3,smoothstep(.53,.7,f+.12*noise(s*9.))); col=mix(vC1*(.6+.8*smoothstep(.36,.505,f)),l,land);
    float ice=smoothstep(.8,.88,abs(q.y)+.12*(noise(s*6.)-.5)); col=mix(col,vec3(.82,.88,.93),ice);
    float cl=smoothstep(.5,.74,fbm(vec3(q.x*2.4,q.y*4.2,q.z*2.4)+seed*1.7+fbm(s*2.,4)*1.5+uTime*.004,oc)); col=mix(col,vec3(.93),cl*.88); h*=1.-cl; spec=(1.-land)*(1.-cl)*(1.-ice);
  } else if(k<3.5){ // volcanic
    float f=fbm(s*3.,oc), cr=ridge(s*2.3+f*.8,oc); h=f*1.3-cr*.6; bump=.07; col=mix(vC1,vC2,f)*.8; float m=smoothstep(.79,.9,cr)*smoothstep(.35,.62,fbm(s*1.4+3.,4)); glow=vC3*m*2.6;
  } else if(k<4.5){ // fractured ice
    float f=fbm(s*2.2,oc), l1=smoothstep(.86,.97,1.-abs(noise(s*2.6+f*1.1)*2.-1.)), l2=smoothstep(.88,.98,1.-abs(noise(s*6.3+f*1.7)*2.-1.)); h=f*.5-(l1+l2*.6)*.5; bump=.04;
    col=mix(vC1,vC2,smoothstep(.35,.7,f)); col=mix(col,vC3,clamp(l1*.75+l2*.45,0.,.85)); spec=.25;
  } else { // thick haze
    float w=fbm(vec3(q.x*1.5,q.y*4.,q.z*1.5)+seed+fbm(s*1.6,4)*1.3,oc); col=mix(vC1,vC2,smoothstep(.3,.72,w)); col=mix(col,vC3,smoothstep(.6,.95,abs(q.y))*.5);
  }
  if(bump>0.&&vPx>10.){ vec2 g=vec2(dFdx(h),dFdy(h)); vec2 du=vec2(dFdx(vUv.x),dFdy(vUv.y)); g/=max(abs(du),vec2(1e-5))*sign(du+1e-9); g=clamp(g,-9.,9.); N=normalize(N-bump*(vX*g.x+vY*g.y)); }
  float nl=dot(N,vL), geo=dot(normalize(vX*vUv.x+vY*vUv.y+vF*sqrt(max(0.,1.-r2))),vL), lit=smoothstep(-.06,.3,geo)*max(nl,0.), rim=pow(1.-sqrt(max(0.,1.-r2)),2.6);
  float far=1.-smoothstep(16.,90.,vPx); vec3 o=col*lit*2.1+col*mix(.05,.85,far)+glow+vAtm*rim*mix(.1,.5,far); // small planets get fill light so their unlit side still reads
   if(spec>0.) o+=vec3(1.,.93,.82)*spec*pow(max(0.,dot(reflect(-vL,N),vF)),70.)*1.1*step(0.,geo);
  o=mix(o,vAtm*1.5,rim*.75*smoothstep(-.25,.5,geo)); gl_FragColor=vec4(o,a); }`;

export const haloFrag = `
varying vec2 vUv; varying vec3 vX,vY,vF,vL,vAtm; varying vec4 vData; varying float vPx;
void main(){ float r=length(vUv); if(r<.985||r>HALO) discard; float t=(r-1.)/(HALO-1.); vec3 n=normalize(vX*vUv.x+vY*vUv.y);
  float thick=vData.y>.5&&vData.y<1.5?.12:vData.y>2.5&&vData.y<4.5?.3:1.; float g=exp(-t*7.5)*(1.-t)*smoothstep(-.35,.75,dot(n,vL)+.15*dot(vF,vL));
  gl_FragColor=vec4(vAtm*g*.75*thick*smoothstep(5.,14.,vPx),1.); }`;

export const ringVert = `
attribute vec3 aPos,aSun,aC1; attribute vec2 aRing; varying vec3 vP,vC,vL,vCol; varying float vR,vS; uniform float uProj; varying float vPx;
void main(){ float R=aRing.x,s=aRing.y,a=.35+s*.45,b=s*6.28; vec3 p=position; p.yz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.yz; p.xz=mat2(cos(b),-sin(b),sin(b),cos(b))*p.xz;
  vP=aPos+p*R; vC=aPos; vL=aSun; vCol=aC1; vR=length(position); vS=s; vPx=R*uProj/length(cameraPosition-aPos); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
export const ringFrag = NOISE + `
varying vec3 vP,vC,vL,vCol; varying float vR,vS,vPx; uniform float uRad;
void main(){ float t=(vR-1.45)/1.05, b=noise(vec3(vR*26.,vS*40.,0.))*.6+noise(vec3(vR*90.,vS*9.,3.))*.4; float a=smoothstep(0.,.06,t)*(1.-smoothstep(.93,1.,t))*(.18+.8*b)*(1.-.85*smoothstep(.02,0.,abs(t-.62)));
  vec3 L=normalize(vL-vP), c=vC-vP; float along=dot(c,L), off=length(c-L*along), R=length(vP-vC)/vR; float sh=along>0.?smoothstep(.93,1.04,off/R):1.;
  gl_FragColor=vec4(mix(vCol,vec3(.86,.8,.7),.65)*(.05+1.05*sh)*(.6+.6*b),a*.85*smoothstep(4.,12.,vPx)); }`;

export const starVert = `
attribute vec3 aPos,aC1; attribute vec2 aStar; uniform float uProj; varying vec2 vUv; varying vec3 vCol; varying float vS,vPx; varying vec3 vX,vY,vF;
void main(){ ${PLACE} float R=aStar.x; vPx=R*uProj/d; float r=R*max(1.,1.7/max(vPx,1e-4)); vUv=position.xy*GLOW; vCol=aC1; vS=aStar.y; vX=X; vY=Y; vF=F;
  gl_Position=projectionMatrix*viewMatrix*vec4(aPos+(X*vUv.x+Y*vUv.y)*r,1.); }`;
export const starFrag = NOISE + `
uniform float uTime; varying vec2 vUv; varying vec3 vCol; varying float vS,vPx; varying vec3 vX,vY,vF;
void main(){ float r=length(vUv);
  if(GLOW<2.){ if(r>1.) discard; float z=sqrt(max(0.,1.-r*r)); vec3 N=vX*vUv.x+vY*vUv.y+vF*z, s=N*3.+vS*40.; float g=vPx>8.?fbm(s*3.+uTime*.03+fbm(s+uTime*.02,3)*2.,5):.5; float spots=vPx>8.?smoothstep(.33,.24,fbm(s*.8,4)):0.;
    vec3 c=mix(vCol*vec3(1.,.62,.32),mix(vCol,vec3(1.),.55),clamp(g*1.25*(.35+.65*z),0.,1.)); gl_FragColor=vec4(c*(1.5+1.7*g)*(1.-.75*spots)*(.55+.45*z),1.); return; }
  float t=r/GLOW, ang=atan(vUv.y,vUv.x); float ray=vPx>8.?fbm(vec3(cos(ang)*2.4,sin(ang)*2.4,vS*9.+uTime*.02-r*.25),4):.5; float g=exp(-(r-1.)*1.05)*.55*(.45+1.1*ray)+.05/(r*r+.4);
  gl_FragColor=vec4(vCol*g*pow(1.-min(1.,t),1.6)*step(.96,r),1.); }`;

export const skyVert = `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
export const skyFrag = NOISE + `
varying vec3 vD; void main(){ vec3 d=normalize(vD), pole=normalize(vec3(.74,.42,-.52)), core=normalize(cross(pole,vec3(1.,.55,.35)));
  float lat=dot(d,pole), toCore=dot(d,core)*.5+.5, w=fbm(d*3.,6)-.5; float band=exp(-pow((lat+w*.12)*(4.6-1.7*toCore),2.));
  float cl=fbm(d*5.+w,8), dust=smoothstep(.42,.72,ridge(d*4.2+vec3(w)*1.4,7))*exp(-pow((lat+w*.16)*8.,2.));
  vec3 c=mix(vec3(.16,.2,.3),vec3(.62,.47,.33),toCore*toCore)*band*(.2+1.25*cl*cl)*(.25+1.1*toCore); c*=1.-.86*dust;
  float neb=smoothstep(.58,.9,fbm(d*3.4+30.,7))*exp(-lat*lat*9.); c+=vec3(.42,.08,.12)*neb*.22; c+=vec3(.05,.12,.25)*smoothstep(.55,.9,fbm(d*2.1+60.,6))*.1;
  vec3 p=d*230.; vec3 i=floor(p); float st=hash(i); vec3 o=hash3(i+5.)-.5; float dd=length(fract(p)-.5-o*.6); c+=mix(vec3(.7,.8,1.),vec3(1.,.8,.6),hash(i+9.))*smoothstep(.2,0.,dd)*step(1.-.05-.22*band*(1.-dust),st)*(.1+.5*pow(hash(i+3.),5.));
  gl_FragColor=vec4(c*.8+vec3(.0012,.0016,.0028),1.); }`;
