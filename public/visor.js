import * as T from '/three/build/three.module.min.js'
import { bileSeconds } from './world.js'

// A reusable film height field. R is the heavy moving sheet, G the bubbles
// caught inside it, B the flecks that adhere to the glass as it drains,
// and A the smaller pockets of air suspended in the sheet.
export function bileFilm() {
  const size = 512
  const data = new Uint8Array(size * size * 4)
  let seed = 712
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  function bead(channel, x, y, width, height, angle, depth) {
    const a = Math.cos(angle),
      b = Math.sin(angle)
    const w = Math.abs(width * a) + Math.abs(height * b)
    const h = Math.abs(width * b) + Math.abs(height * a)
    const xmax = Math.min(size, Math.ceil(x + w)),
      ymax = Math.min(size, Math.ceil(y + h))
    for (let j = Math.max(0, Math.floor(y - h)); j < ymax; j++) {
      for (let i = Math.max(0, Math.floor(x - w)); i < xmax; i++) {
        const u = ((i - x) * a + (j - y) * b) / width,
          v = ((j - y) * a - (i - x) * b) / height
        const z = 1 - u * u - v * v
        if (z <= 0) continue
        const n = 4 * (j * size + i) + channel
        const weight = depth * Math.sqrt(z)
        data[n] = Math.min(255, Math.max(0, Math.max(data[n], weight) + 0.18 * Math.min(data[n], weight)))
      }
    }
  }
  const tau = Math.PI * 2
  bead(0, 256, 256, 93, 61, 0.27, 155)
  for (let i = 0; i < 26; i++) {
    const a = ((i + random()) * tau) / 26,
      cos = Math.cos(a),
      sin = Math.sin(a)
    const radius = 56 + random() * 31,
      extent = 36 + random() ** 2 * 83
    const width = 5 + random() ** 3 * 26
    const turn = random() - 0.5
    for (let j = 0; j < 14; j++) {
      const f = j / 13,
        d = radius + extent * f
      const bend = turn * extent * f * f
      const x = 256 + cos * d - bend * sin,
        y = 256 + (sin * d + bend * cos) * 0.82
      const r = width * (1 - f) ** 2 + 1.6 + 4 * random()
      if (f < 0.71 || random() > 0.45) bead(0, x, y, r + 7, r, a + f * turn, 118 + random() * 61)
      if (j === 13) bead(2, x, y, r * 1.8, r * 1.5, a, 174)
    }
  }
  for (let i = 0; i < 980; i++) {
    const a = random() * tau,
      d = random() * 239
    const r = 0.7 + random() ** 4 * 4.8
    bead(
      i < 565 ? 1 : 2,
      256 + Math.cos(a) * d,
      256 + Math.sin(a) * d,
      r * (1 + random() * 0.64),
      r,
      a,
      65 + random() * 175,
    )
  }
  for (let i = 0; i < 185; i++) {
    const x = random() * size,
      y = random() * size
    for (let j = 0; j < 8; j++) {
      const a = random() * tau,
        d = random() * 21
      const r = j ? 0.6 + random() ** 3 * 2.8 : 1.5 + random() ** 4 * 6
      bead(3, x + Math.cos(a) * d, y + Math.sin(a) * d, r, r, 0, 220)
    }
  }
  const texture = new T.DataTexture(data, size, size)
  texture.magFilter = T.LinearFilter
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

export const visorGLSL = `
  uniform bool helmet;
  uniform vec4 stain;
  uniform sampler2D film,bile;
  // One impact in coordinates relative to the helmet. The camera and
  // projection can move freely behind the glass, even while aiming.
  vec3 smear(vec3 col){
    float age=stain.x;
    if(age<0. || age>=${bileSeconds})return col;
    float t=age/${bileSeconds};
    float seed=stain.w;
    // Spread across the faceplate, including on ultrawide displays. Use a
    // separate, aspect-correct scale for the small drops stuck to the glass.
    vec2 hit=stain.yz*vec2(.19,.15);
    float spread=(.48+.52*smoothstep(0.,.095,age))*(1.+.045*sin(seed*2.3));
    vec2 q=(p-.5-hit)/(vec2(2.36,2.56)*spread);
    vec2 glass=(p-.5)*vec2(pixel.y/pixel.x,1.);
    float a=sin(seed*7.3)*.76;
    mat2 spin=mat2(cos(a),sin(a),-sin(a),cos(a));
    float pull=t*t*(.9-.19*t);
    vec3 ripple=textureLod(film,glass*.46+seed*.3,2.).rgb-.5;
    vec3 fine=textureLod(film,glass*1.72+seed*.16,1.).rgb-.5;
    vec2 uv=q+(.023*ripple.br+.003*fine.rb);
    vec2 flecks=fract(spin*glass*1.15+vec2(seed*.37,pull*.14)+.5);
    // Thick columns fall first. Narrow tongues stretch along the glass,
    // leaving translucent trails behind the faster beads.
    float lanes=textureLod(film,vec2(uv.x*2.25+seed*.29,seed*.114),3.5).b;
    float drag=.27+.95*lanes;
    float shift=pull*drag;
    vec2 flowing=uv;
    flowing.x+=sin(uv.y*29.+seed)*.009*t;
    flowing.y+=shift;
    flowing.y/=1.+t*.68;
    vec2 at=spin*flowing+.5;
    vec2 liquid=textureLod(bile,at,0.).rg;
    float beads=textureLod(bile,flecks,0.).b;
    // Swirls in the fluid travel with the sheet. Tiny air pockets break
    // up the dense centre, while the perimeter separates into fingers.
    vec2 flow=flowing*vec2(1.45,1.);
    float folds=textureLod(film,flow*2.4+seed*.11,1.4).b;
    vec2 pockets=glass*.48+vec2(seed*.13,.59*pull*drag)+.008*ripple.rb;
    float foam=textureLod(bile,fract(pockets),0.).a;
    float sheet=liquid.r*(.53+.86*folds);
    float thickness=max(sheet,beads*.69);
    // The sheet breaks into rivulets with different release times.
    float lane=floor(q.x*39.);
    float hash=fract(sin(lane*5.3+seed+1.)*767.31);
    float reach=max(0.,t-hash*.19);
    float down=reach*reach*(.51+hash*.33);
    float bottom=-.06-down;
    float stem=(fract(q.x*39.)-.29-.39*hash)+.075*sin(q.y*93.+lane);
    float width=.10+.11*hash;
    float tip=length(vec2(stem*.77,(q.y-bottom)*17.));
    float tail=abs(stem)+.7*max(q.y-bottom,0.);
    float stream=min(tip,max(tail,max(bottom-q.y,q.y+.05)*46.));
    float drip=sqrt(max(0.,1.-stream/width))*smoothstep(.006,.048,down);
    thickness=max(thickness,.95*drip*(1.-smoothstep(.129,.244,abs(q.x))));
    float bubbles=max(liquid.g,foam)*smoothstep(.14,.48,sheet);
    float rim=smoothstep(.08,.36,bubbles)*(1.-smoothstep(.36,.64,bubbles));
    float wet=thickness*(.98+.43*ripple.b+.115*fine.b)-.16*bubbles;
    vec2 slope=vec2(dFdx(wet),dFdy(wet))/pixel.y*.019;
    float cover=smoothstep(.028,.19,wet)*(1.-smoothstep(.35,1.,t));
    if(cover<.001)return col;
    vec3 n=normalize(vec3(-slope,1.));
    vec2 offset=vec2(pixel.x/pixel.y,1.)*n.xy*(.019+wet*.016);
    vec3 under=textureLod(sceneColor,p+offset,0.).rgb;
    vec2 blur=vec2(.008,.012)*wet;
    under=.4*under+.15*(textureLod(sceneColor,p+offset+blur,0.).rgb+
      textureLod(sceneColor,p+offset-blur,0.).rgb+textureLod(sceneColor,p+offset+vec2(-blur.x,blur.y),0.).rgb+
      textureLod(sceneColor,p+offset+vec2(blur.x,-blur.y),0.).rgb);
    vec3 pulp=mix(vec3(.47,.52,.051),vec3(.054,.091,.007),smoothstep(.14,.75,wet));
    vec3 scatter=textureLod(glow,.5+stain.yz*.24,0.).rgb+textureLod(glow,p*.54+.23,0.).rgb;
    float light=clamp(.155+dot(scatter,vec3(.43,.47,.29))+dot(under,vec3(.21,.49,.17)),.155,1.15);
    float glint=pow(max(0.,dot(n,normalize(vec3(-.35,.63,.69)))),26.);
    float edge=1.-n.z;
    vec3 shine=(glint*1.45+edge*.23+rim*.18)*vec3(.89,.98,.63);
    vec3 tinted=under*vec3(.66,.73,.18)*exp(-3.7*wet)+light*(pulp*(.72+.45*bubbles)+shine);
    return mix(col,tinted,cover*mix(.72,.97,smoothstep(.16,.6,wet)));
  }

  vec3 throughGlass(vec3 col,vec3 bloom){
    vec3 view=smear(col);
    vec2 u=abs(2.*p-1.);
    if(max(u.x,u.y)<.72)return view;
    // A shallow curved, laminated seal, with a short return at each temple.
    float top=step(.5,p.y);
    float brow=1.-u.y-(.012+.091*pow(u.x,4.))*top;
    float side=1.-u.x-.065*pow(u.y,3.);
    float r=.119;
    float seam=min(brow,side)-pow(max(r-abs(brow-side),0.),2.)/(4.*r);
    float ear=1.-smoothstep(.09,.23,abs(p.y-.49));
    seam-=ear*.015;
    if(seam>.18)return view;
    vec3 finish=textureLod(film,p*vec2(3.,2.),0.).rgb;
    vec3 reflected=textureLod(glow,.5+(p-.5)*vec2(.71,.76),0.).rgb;
    vec3 light=vec3(.029,.05,.071)+.63*min(vec3(.85),reflected+bloom*.8);
    vec3 reflection=vec3(.36,.69,.87)*light;
    float fresnel=1.-smoothstep(-.015,.165,seam);
    view+=fresnel*fresnel*reflection*(.1+finish.g*.21);
    view+=reflection*.19*exp(-abs(seam-.049)*570.);
    vec3 gasket=light*(.014+.034*finish.g);
    gasket+=light*(.42*exp(-abs(seam+.008)*399.)+.11*exp(-abs(seam+.024)*280.));
    float hinge=step(brow,side)*smoothstep(.54,.57,u.x)*(1.-smoothstep(.76,.78,u.x));
    gasket+=hinge*.07*light*smoothstep(.6,.91,fract((u.x+seam*.45)*61.));
    return mix(view,gasket,smoothstep(-.002,.002,-seam));
  }
`
