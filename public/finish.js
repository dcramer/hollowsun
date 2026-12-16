// All colours here and in the room buffers are linear. The painted atlases
// include studio reflections, so compress their brightest values before a
// lamp can illuminate them a second time. Keep hue and the dark grooves.
export const finishGLSL = `
  // Surface gradient in the caller's coordinate space. Differentiate
  // before scaling so a material boundary never becomes a raised edge.
  vec3 reliefNormal(vec3 point,vec3 n,float height,float depth) {
    vec3 dx=dFdx(point),dy=dFdy(point);
    vec3 a=cross(dy,n),b=cross(n,dx);
    float det=dot(dx,a);
    vec3 slope=a*dFdx(height)+b*dFdy(height);
    return normalize(max(1e-8,abs(det))*n-sign(det)*depth*slope);
  }

  vec3 pigmentColor(vec3 paint) {
    float value=dot(paint,vec3(.29,.59,.12));
    return paint*(.99/(1.+2.36*max(0.,value-.038)));
  }

  // Coloured reflectance and angular exponent. A small, moving reflection
  // can describe curved plate without washing the underlying dye to white.
  const vec4 masonryLobe=vec4(1.,1.,1.,32.);
  vec4 surfaceLobe(float rough,float metal,vec3 tint) {
    float polish=clamp(1.-rough,0.,1.);
    float peak=.056+polish*(2.21*polish+.52*metal);
    return vec4(tint*peak,9.+52.*polish+metal*polish*112.);
  }
  vec3 highlight(vec3 n,vec3 l,vec3 v,vec4 lobe) {
    float halfN=max(0.,dot(n,normalize(l+v)));
    return lobe.rgb*pow(halfN,lobe.w);
  }
  // GGX distribution with joint Smith visibility and Schlick Fresnel.
  // Convert the existing lobe width to a slope variance. The emitter's
  // angular radius broadens the reflection on short, polished surfaces.
  vec3 microfacet(vec3 n,vec3 l,vec3 v,vec4 lobe,float disk){
    float nl=max(0.,dot(n,l));
    float nv=max(.025,dot(n,v));
    vec3 h=normalize(v+l);
    float nh=clamp(dot(n,h),0.,1.);
    float vh=clamp(dot(v,h),0.,1.);
    float a2=clamp(2./(lobe.w+2.)+disk*disk,.006,.85);
    float d=nh*nh*(a2-1.)+1.;
    float dist=a2/(3.141593*d*d);
    float vis=.5/max(.001,nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2));
    vec3 f0=min(vec3(.28),.045*lobe.rgb);
    vec3 F=f0+(min(vec3(.47),lobe.rgb*.414)-f0)*pow(1.-vh,5.);
    return F*(dist*vis*nl);
  }
  vec3 response(vec3 n,vec3 toLight,vec3 eye,vec3 albedo,vec4 lobe) {
    float diffuse=max(0.,dot(n,toLight));
    return albedo*(.019+diffuse)+1.18*microfacet(n,toLight,eye,lobe,.083);
  }
`

// The shell has a translucent outer layer. Its colour changes with the
// viewing angle, but even the grazing reflection needs incident light.
export const shellGLSL = `
  vec3 cuticleColor(vec3 paint,float grain,float facing,out float enamel,out float plate,out vec3 reflection) {
    float value=dot(paint,vec3(.31,.57,.12));
    float red=(paint.r-paint.g)/(.025+paint.r);
    float blood=smoothstep(.54,.83,red);
    float amber=smoothstep(.38,.73,(paint.g-paint.b)/(.025+paint.g))*smoothstep(.06,.14,paint.g);
    enamel=smoothstep(.13,.35,value)*(1.-blood);
    plate=(1.-enamel)*(1.-max(blood,amber));
    float edge=pow(clamp(1.-abs(facing),0.,1.),1.65);
    vec3 hue=mix(vec3(.39,.48,1.12),vec3(.18,1.57,1.64),edge);
    vec3 shell=value*hue*(.76+.62*grain);
    vec3 flesh=paint*vec3(1.23,.54,.63);
    vec3 bone=mix(paint,value*vec3(1.14,1.09,.89),.73);
    vec3 color=mix(mix(flesh,bone,enamel),shell,plate);
    reflection=mix(vec3(1.06,.81,.72),mix(vec3(.61,1.05,1.69),vec3(.21,1.67,1.54),edge),plate);
    return pigmentColor(mix(color,paint*vec3(1.1,1.21,.57),amber));
  }
`

// Both scales of Vanguard equipment use the same pigment and etching.
// kind 2 is textile or leather. Only exposed metal takes a burnished edge.
export const equipmentGLSL = `
  uniform sampler2D steel,transfers;
  vec3 equipment(vec3 metal,vec3 axis,vec3 rest,float kind,out float ridge,out float rough,out vec3 reflection) {
    vec3 w=pow(axis,vec3(4.)); w/=max(.001,w.x+w.y+w.z);
    vec3 marks=texture2D(steel,rest.zy).rgb*w.x+texture2D(steel,rest.xz).rgb*w.y+texture2D(steel,rest.xy).rgb*w.z;
    vec2 coord=vec2(rest.x+.71*rest.z,rest.y-.57*rest.z);
    vec3 pores=texture2D(steel,coord*3.79).rgb;
    float crown=1.-max(axis.x,max(axis.y,axis.z));
    float rim=smoothstep(.008,.121,crown);
    float scuff=smoothstep(.69,.94,marks.r+.11*pores.r);
    float patina=marks.b*.72+pores.b*.28;
    float flakes=smoothstep(.73,.96,pores.r*.53+patina*.47+rim*.19);
    float abrasion=clamp(scuff*.53+flakes+rim*(.074+.24*patina),0.,1.);
    float oil=smoothstep(.26,.79,patina);
    bool cloth=abs(kind-2.)<.1;
    float grain=marks.g*.78+pores.g*.22;
    vec3 tint=metal*mix(.54,1.21,oil)*(.8+.38*grain);
    if(abs(kind-6.)<.1 && axis.x>.8) {
      vec2 label=clamp((rest.zy/.0037-vec2(110.,9.))/vec2(39.,17.)+.5,0.,1.);
      vec4 print=texture2D(transfers,vec2(.511+.478*label.x,.014+.102*label.y));
      tint=mix(tint,print.rgb,print.a*(1.-abrasion)*.814);
    }
    if(cloth){
      vec2 weave=vec2(coord.x+coord.y,coord.y-coord.x)*128.;
      float pattern=sin(weave.x*3.14)*sin(weave.y*3.14);
      float thread=pattern*(1.-smoothstep(.12,.85,length(fwidth(weave))));
      reflection=vec3(.51,.65,.86);
      rough=.82+grain*.16;
      ridge=(pores.g+grain)*.00012+thread*.00004;
      return tint*(.84+thread*.17+grain*.31);
    }
    reflection=mix(vec3(.83,.92,1.06),vec3(1.08,1.17,1.3),rim);
    rough=clamp(.62-.19*abrasion+.18*(grain-.5)+.09*(1.-oil)-.09*rim,.31,.83);
    ridge=grain*.000119+pores.r*.00006-.000096*scuff-.000075*flakes;
    return mix(tint,vec3(.245,.267,.285)*(.45+grain),abrasion*.56);
  }
`
