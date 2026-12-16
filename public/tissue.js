// A common growth field for the deck, vertical trim and relief meshes.
// Hold world coordinates through LOD changes and animate only the heartbeat.
export const growthGLSL = `
  uniform float growthAge;
  float biomass(vec2 uv){
    vec4 channels=textureLod(powerMap,uv,0.);
    vec2 age=vec2(channels.b,max(.0,(128.-255.*channels.r)/127.));
    return mix(age.x,age.y,min(1.,growthAge/(age.x>age.y?.78:.21)));
  }
  float sapAt(vec3 p){
    return smoothstep(.031,.972,textureLod(powerMap,p.xz/sizeXZ+.5,0.).a);
  }
  float tissueAt(vec3 p,vec3 n) {
    vec2 st=p.xz/sizeXZ+.5;
    float mass=biomass(st);
    if(abs(n.y)<.91)mass=max(mass,biomass(st+n.xz*1.15/sizeXZ));
    return mass;
  }
  float systole(vec3 p) {
    float t=echoTime*2.48-dot(p,vec3(.82,1.22,-.58))+.61*sin(p.x*1.73+p.z*2.);
    float crest=.5+.5*sin(t);
    return crest*crest*crest*crest;
  }
`
export const tissueGLSL =
  growthGLSL +
  `
  uniform sampler2D tendons;
  // Irregular islands are joined first by hairline vessels. Thickness,
  // colour, specular width and emissive follicles share the same height.
  vec4 membrane(vec3 p,vec3 axis,float mass,inout vec3 base,inout vec3 N,inout vec4 lobe) {
    float horizontal=step(.65,abs(axis.y));
    vec2 uv=mix(vec2(dot(p.xz,vec2(.861,.798)),p.y),p.xz,horizontal);
    vec3 bark=texture2D(tendons,uv.yx*.137).rgb;
    vec2 at=uv+vec2(.105,-.13)*sin(uv.yx*1.53+.55*sin(uv*3.74))+.216*bark.rg;
    vec3 fibre=texture2D(tendons,at*.267+bark.gb*.23).rgb;
    vec2 field=at*2.18+sin(at.yx*3.7)*.22;
    float folds=sin(field.y+sin(field.x*.93)*1.21+sin(field.y*1.53-field.x)*.62)+.43*sin(field.x*2.72+sin(field.y));
    float rib=1.-smoothstep(.01,.36,abs(folds));
    float thread=1.-smoothstep(.014,.106,abs(folds));
    float lace=clamp(dot(fibre,vec3(.81,.42,.25))+.73*bark.r,0.,1.);
    float advance=mass+.24*lace+.21*rib+.068*sin(at.x*2.+at.y)-.39;
    advance-=max(p.y-.18,0.)*(.142-.067*bark.r);
    float tissue=smoothstep(-.037,.09,advance)*smoothstep(.02,.15,mass);
    float wet=clamp(.23+fibre.g+rib*.43,0.,1.);
    float fed=sapAt(p+axis*.97);
    float pulse=systole(p)*fed;
    float rim=1.-smoothstep(.005,.067,abs(advance-.064));
    float height=fibre.r*.29+bark.r*.65+.39*rib+.11*thread+.06*rim;
    vec3 relief=reliefNormal(p,axis,height,.041);
    N=normalize(mix(N,relief,tissue));
    vec3 skin=mix(vec3(.023,.014,.039),vec3(.232,.046,.056),smoothstep(.16,.81,lace));
    skin+=vec3(.105,.079,.096)*fibre.g+vec3(.137,.054,.031)*thread;
    skin*=.43+.72*lace;
    float iridescence=pow(1.-abs(dot(normalize(cameraPosition-p),N)),2.);
    skin+=iridescence*vec3(.034,.083,.141)*wet;
    skin=mix(vec3(.083,.082,.092)*(.4+lace),skin,fed);
    base=mix(base,skin,tissue);
    lobe=mix(lobe,vec4(vec3(.62,.57,.66)+wet*.49,46.+wet*55.),tissue);
    float pin=smoothstep(.42,.61,fibre.g);
    float flow=thread*pow(lace,2.1)+pin*.48+rim*lace*.68;
    vec3 lum=vec3(.33,.041,.009)*flow*(.31+.91*pulse);
    lum+=vec3(.048,.006,.013)*height*height;
    lum+=vec3(.015,.026,.057)*iridescence*wet*bark.r;
    return vec4(lum*tissue*(.19+.81*fed),tissue);
  }
`
