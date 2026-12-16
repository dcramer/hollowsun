// Animated furnace light, grazing highlights and airborne ash for the end title.
// Read one 1920x804 rgb24 plate, emit 124 rgb24 frames at 24 fps.
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdint>
#include <random>
#include <vector>
using namespace std;
constexpr int W=1920,H=804,N=W*H;
constexpr float tau=6.28318531f;
float sq(float x) { return x*x; }
float sat(float f){return clamp(f,0.f,1.f);}
float smooth(float f){f=sat(f);return f*f*(3-2*f);}
float gaussian(float f){return expf(-f*f);}
struct RGB{uint8_t r,g,b;};
static RGB plate[N],out[N];
struct field{float ring,red,theta,heat;};
static field cache[N];
static float ash[N];
struct particle {float a,d,birth,life,weight,speed,w,phase;};
int main(){
    if (fread(plate,sizeof(RGB),N,stdin)!=N) return 1;
    mt19937 rand(9271);
    auto u=[&](){return float(rand())/float(rand.max());};
    vector<particle> sparks;
    for (int j=0;j<1120;j++){
        float birth=j<420?-.23f*u():5.07f*u();
        sparks.push_back({u()*tau,319+u()*11,birth,.24f+u()*1.78f,.24f+u()*.76f,
                          (birth<0?325:116)*(.1f+sq(u())),.46f+sq(u())*1.6f,u()*tau});
    }
    for(int i=0;i<N;i++){
        float x=i%W-956, y=i/W-388;
        float d=hypotf(x,y)-319;
        float theta=atan2f(y,x);
        cache[i]={gaussian(d/38)+.65f*gaussian(d/6),.7f*gaussian(d/122),theta,
                  sat((plate[i].r-plate[i].g*1.3f)/65)};
    }
    for(int frame=0;frame<124;frame++){
        const float t=frame/24.f;
        fill(ash,ash+N,0);
        for(auto p:sparks){
            float a=t-p.birth;
            if(a<0||a>p.life)continue;
            float r=p.d+p.speed*(1-expf(-a*1.8f))*.55f;
            float x=956+r*cosf(p.a)+a*(20+12*sinf(p.phase+4*a));
            float y=388+r*sinf(p.a)-a*(55+30*cosf(p.phase))-(a*a)*35;
            float gain=p.weight*smooth(a/.058f)*sq(1-a/p.life)*(.78f+.22f*sinf(12*a+p.phase));
            // Accumulate eight samples over a half-frame shutter interval.
            for(int k=0;k<8;k++){
                float q=k/384.f;
                float sx=x+q*(p.speed*cosf(p.a)*expf(-a*1.8f)+20);
                float sy=y+q*(p.speed*sinf(p.a)*expf(-a*1.8f)-55-70*a);
                if(sx<10||sy<10||sx>=W-10||sy>=H-10)continue;
                for(int j=int(sy)-8;j<=int(sy)+8;j++)
                for(int i=int(sx)-8;i<=int(sx)+8;i++){
                    float f=(sq(i-sx)+sq(j-sy))/sq(p.w);
                    ash[i+j*W]+=gain*(expf(-f)+.052f*expf(-f*.06f))*.23f;
                }
            }
        }
        float scan=90+695*t, flash=expf(-t*5.7f);
        float heartbeat=gaussian((t-4.08f)*13)+.44f*gaussian((t-4.26f)*13);
        float entry=smooth((t+.04f)/.32f),fade=smooth((123-frame)/19.f);
        for(int i=0;i<N;i++){
            auto [r,g,b]=plate[i];
            auto [ring,red,theta,heat]=cache[i];
            float x=i%W,y=i/W;
            float flicker=.31f*sinf(theta*9-6*t)+.15f*sinf(theta*31+10*t)+.08f*sinf(theta*53+15*t);
            float flare=.54f+flicker+flash*2.8f+.65f*heartbeat;
            float fire=(ring*31+red*7)*flare;
            float glint=gaussian((x-scan+.45f*(y-402))/135);
            float metal=sat((g-12)/48.f)*(1-heat)*entry;
            float bright=metal*(.26f*glint+.15f*gaussian((x-scan)/375)+.04f*heartbeat);
            float scale=(.79f+.21f*entry+heat*(flare*.52f-.22f)+bright);
            float spark=ash[i]*(1-.73f*metal);
            auto encode=[&](float value){
                value*=fade;
                if(value>226)value=255-29*expf((226-value)/29);
                return uint8_t(clamp(value+.5f,0.f,255.f));
            };
            float gold=glint*metal*50;
            out[i]={encode(r*scale+fire+spark*366+gold),
                    encode(g*scale+.17f*fire+spark*117+gold*.85f),
                    encode(b*scale+.035f*fire+spark*38+gold*.61f)};
        }
        if(fwrite(out,sizeof(RGB),N,stdout)!=N)return 1;
    }
}
