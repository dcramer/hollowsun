// Resolve small features below shadow-map texel size, and gather one diffuse
// bounce from the visible side of those features. All distances are metres.
// No frame history, so a cut to emergency power clears the bounce immediately.
export const contactGLSL = `
  uniform sampler2D zBuffer,spill;
  uniform bool hasSpill;
  uniform mat4 invProjection;
  uniform vec4 keyPoints[4];
  vec3 atPixel(vec2 uv){
    vec4 v=invProjection*vec4(uv*2.-1.,texture2D(zBuffer,uv).r*2.-1.,1.);
    return v.xyz/v.w;
  }
  float contactShadow(vec3 v,vec3 n,float noise){
    // Dominance is evaluated at the receiver, independently of the camera.
    float sum=.009,best=0.;
    vec3 ray=vec3(0.);
    for(int i=0;i<4;i++){
      vec3 delta=keyPoints[i].xyz-v;
      float d2=dot(delta,delta);
      vec3 l=delta*inversesqrt(.0001+d2);
      float flux=max(0.,dot(n,l))*keyPoints[i].w/(1.+d2);
      sum+=flux;
      if(flux>best){best=flux;ray=l;}
    }
    if(best<.008 || -v.z>22.)return 1.;
    float shade=0.;
    vec2 scale=.5/vec2(invProjection[0][0],invProjection[1][1]);
    float epsilon=.005+.00083*abs(v.z);
    vec3 start=v+n*epsilon*1.46;
    for(int i=0;i<9;i++){
      float f=(float(i)+.59+.65*noise)/9.;
      vec3 test=start+ray*(.014+.687*f*f);
      if(test.z>-.09)break;
      vec2 uv=.5-scale*test.xy/test.z;
      float edge=max(abs(uv.x-.5),abs(uv.y-.5));
      if(edge>=.5)break;
      float gap=atPixel(uv).z-test.z;
      float hit=smoothstep(epsilon,epsilon*2.3,gap)*(1.-smoothstep(.078,.18+.09*f,gap));
      shade=max(shade,hit*(1.-.76*f)*(1.-smoothstep(.46,.5,edge)));
    }
    return 1.-.76*shade*best/sum;
  }
  void main(){
    vec3 v=atPixel(p);
    if(v.z< -39. || v.z>-.088){gl_FragColor=vec4(0.,0.,0.,1.);return;}
    vec2 dx=vec2(pixel.x,0.),dy=vec2(0.,pixel.y);
    vec3 a=atPixel(p+dx)-v,b=v-atPixel(p-dx);
    vec3 c=atPixel(p+dy)-v,d=v-atPixel(p-dy);
    vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
    float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    float phase=noise*1.047198;
    vec2 disk=vec2(cos(phase),sin(phase));
    float reach=clamp(.704/(-v.z*invProjection[1][1]*pixel.y),6.,142.);
    float occ=0.;
    vec3 indirect=vec3(0.);
    // Along each azimuth only a new horizon contributes. Never gather light
    // from behind a closer ridge, or from background pixels across a gap.
    for(int i=0;i<6;i++){
      float horizon=.053;
      for(int j=0;j<5;j++){
        float t=(float(j)+.481+noise*.465)*.2;
        vec2 uv=p+pixel*disk*(1.13+reach*t*t);
        if(any(greaterThan(abs(uv-.5),vec2(.498))))break;
        vec3 span=atPixel(uv)-v;
        float r=length(span);
        if(r>1.65)break;
        float cosine=dot(n,span)/max(.002,r);
        float solidAngle=max(0.,cosine-horizon)*smoothstep(.002,.016,r);
        horizon=max(horizon,cosine);
        occ+=solidAngle*(1.-smoothstep(.09,1.11,r));
        vec3 source=texture2D(sceneColor,uv).rgb;
        indirect+=min(vec3(1.15),source)*solidAngle/(1.+r*3.5);
      }
      disk=mat2(.5,.866025,-.866025,.5)*disk;
    }
    if(hasSpill&&-v.z<14.){
      for(int i=0;i<5;i++){
        vec3 patchPos=texelFetch(spill,ivec2(i,0),0).xyz;
        vec3 d=patchPos-v;
        float r2=dot(d,d);
        float receive=dot(n,d)*inversesqrt(.001+r2);
        if(receive<.05||r2>6.25)continue;
        vec3 mid=v+d*.5;
        vec2 tap=.5-.5*mid.xy/(mid.z*vec2(invProjection[0][0],invProjection[1][1]));
        float clear=1.-smoothstep(.06,.24,atPixel(tap).z-mid.z);
        indirect+=texelFetch(spill,ivec2(i,1),0).rgb*receive*clear*(1.-r2*.16)/(1.+r2*2.);
      }
    }
    float near=1.-smoothstep(16.,39.,-v.z);
    float visible=exp(-occ*.336*near)*contactShadow(v,n,noise);
    gl_FragColor=vec4(sqrt(indirect*.303*near),visible);
  }
`

// Bilateral reconstruction at output resolution. Use the opaque depth tap
// from the reflection pass to avoid gathering over silhouette boundaries.
export const resolveGLSL = `
  uniform sampler2D contact,mirror,zBuffer;
  uniform mat4 invProjection;
  void main(){
    vec3 base=texture2D(sceneColor,p).rgb;
    vec4 view=invProjection*vec4(p*2.-1.,texture2D(zBuffer,p).r*2.-1.,1.);
    float depth=clamp(-view.z/(40.*view.w),0.,1.);
    vec2 size=vec2(textureSize(contact,0));
    vec2 uv=(floor(p*size)+.5)/size;
    float visibility=.107,sum=.107;
    vec3 diffuse=vec3(0.),gloss=vec3(0.);
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
      vec2 tap=uv+vec2(float(i),float(j))/size;
      vec4 beam=texture2D(mirror,tap);
      vec2 off=(p-tap)*size;
      float weight=exp(-dot(off,off)*.83)*(1.-smoothstep(.002,.005+.024*depth,abs(beam.a-depth)));
      vec4 sampleLight=texture2D(contact,tap);
      visibility+=weight*sampleLight.a;
      diffuse+=weight*sampleLight.rgb*sampleLight.rgb;
      gloss+=weight*beam.rgb*beam.rgb;
      sum+=weight;
    }
    // A wet patch can mirror an illuminated object in a dark room. Diffuse
    // transfer is still limited by local exposure to preserve concealment.
    vec3 reflectance=min(sqrt(max(base,vec3(0.))),vec3(.44));
    float exposed=smoothstep(.001,.014,dot(base,vec3(.27,.61,.12)));
    vec3 bounce=(gloss+reflectance*diffuse*.468*exposed)/sum;
    gl_FragColor=vec4((base+bounce)*(visibility/sum),1.);
    #include <colorspace_fragment>
  }
`
