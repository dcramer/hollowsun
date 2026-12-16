"""Original 32 second stereo cue for The Hollow Sun. No sample library.
Usage: python score.py mix.wav  (NumPy and SciPy)
"""
import sys
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile

rate = 48000
length = 32
track = np.zeros((2, rate * length))
church = track.copy()
gen = np.random.default_rng(417)
pi = np.pi
def time(seconds):
    return np.arange(round(rate*seconds))/rate
def noise(t, low, high):
    x = sosfilt(butter(2, [low, high], 'bandpass', fs=rate, output='sos'),gen.normal(size=len(t)))
    return x/max(0.001,x.std())
def ease(x):
    return np.sin(.5*pi*np.clip(x,0,1))**2
def arc(t,up=.02,down=.06):
    return ease(t/up)*ease((t[-1]-t)/down)
def sine(cycles):
    return np.sin(2*pi*cycles)
def play(at, signal, volume, pan=0, wet=.24):
    start=round(at*rate)
    stop=min(start+len(signal),len(track[0]))
    if stop<=start:return
    s=signal[:stop-start]*volume
    for i,angle in enumerate([1-pan,1+pan]):
        side = (angle*.5)**.5
        track[i,start:stop] += s*side
        church[i,start:stop] += s*side*wet

# Bass voices with independent drift, breath noise and slowly shifting vowel colour.
def choir(at,duration,voices,gain,up,down,open_vowel=False):
    t=time(duration)
    shape=arc(t,up,down)
    for freq in voices:
        for pan in [-.84,-.25,.34,.89]:
            f=freq*(1+gen.uniform(-.005,.005))
            p=f*t+.065*sine(gen.uniform(.17,.3)*t+gen.random())+.011*sine(gen.uniform(4.3,5.1)*t+gen.random())
            s=np.zeros_like(t)
            for k in range(1, min(36, int(3500/f))):
                hz=k*f
                v1=.6*np.exp(-((hz-(628 if open_vowel else 376))/108)**2)
                v2=.37*np.exp(-((hz-(1080 if open_vowel else 780))/144)**2)
                v3=.107*np.exp(-((hz-2440)/275)**2)
                s+=sine(k*p+gen.random())*(1/k**1.38 + (v1+v2+v3)*(.4+.6*shape))
            s*=1+.05*noise(t,2,18)
            play(at,(s+.045*noise(t,390,3500))*shape,gain/np.sqrt(4*len(voices)),pan,.68)
def drone(at,duration,freq,gain,up=.5,down=.4):
    t=time(duration)
    for pan in [-.4,.4]:
        phase = freq*t+.12*sine(t*.154+pan)
        breath=.58+.25*sine(.133*t+pan*.18)+.15*sine(.84*t+.61)
        tone=sine(phase)+.32*sine(2*phase+.27)+.14*sine(3.009*phase)+.1*sine(5*phase+.45)
        play(at, (tone*breath+.12*noise(t,45,84))*arc(t,up,down),gain,pan,.28)
def brass(at,duration,f,gain):
    t=time(duration)
    sh=arc(t,.19,duration*.8)
    for pan in [-.65,.54]:
        p=f*t*(1+pan*.003)+.17*sine(.75*t)+.034*noise(t,1,16)
        s = .75*sine(p)
        for k in range(2,20):s+=sine(k*p+gen.random())*(.38+.6*sh)*k**-.8
        play(at, np.tanh(s*1.6)*sh,gain,pan,.42)
def impact(at,f,gain,tail=2,power=.3):
    t=time(tail)
    body=sine(f*t+2.4*(1-np.exp(-t*64)))+.37*sine(1.502*f*t+.4)
    boom=body*np.exp(-4*t/tail)+.47*noise(t,42,142)*np.exp(-6*t/tail)
    snap=noise(t,150,2400)*np.exp(-36*t)+.41*noise(t,900,10000)*np.exp(-123*t)
    play(at,(boom+power*snap)*arc(t,.003,.1),gain,0,.35)
def sweep(at,duration,gain,rise=True,cut=1400,pan=0):
    t=time(duration)
    amp=(t/duration)**2.7 if rise else np.exp(-t*4/duration)
    s=noise(t,58,182)+.62*noise(t,184,cut)*amp+.12*noise(t,800,7800)
    play(at,s*arc(t,.055,.054)*amp,gain,pan,.44)
def rain(at,duration,gain):
    t=time(duration)
    for pan in [-.97,.77]:
        play(at,(noise(t,480,4000)+.62*noise(t,2500,12000))*arc(t,.67,.68)*(.6+.19*sine(.19*t+pan)),gain,pan,.26)
def drop(at,vol,pan):
    t=time(.078)
    f=gen.uniform(510,1490)
    play(at,sine(f*t*(1+2.4*t))*np.exp(-68*t)*arc(t,.0007,.012),vol,pan,.55)
def splash(at,gain,pan):
    t=time(.84)
    wash=(noise(t,250,1700)+.42*noise(t,1700,8500))*(1+.34*noise(t,10,65))
    play(at,wash*arc(t,.043,.14)*np.exp(-5*t),gain,pan,.31)
    for _ in range(46):
        q=gen.random()**2
        drop(at+.057+q*.68,gain*.78*(1-q),np.clip(pan+gen.uniform(-.36,.36),-1,1))
def scrape(at,gain,pan):
    t=time(.46)
    grain=noise(t,1100,7400)+.5*noise(t,510,1250)
    grind=(.57+.37*sine(t*17+t*t*44)+.26*noise(t,19,61))
    play(at, grain*grind*arc(t,.034,.18)*np.exp(-4*t),gain,pan,.22)
    for i in range(7):
        u=time(.152)
        note=gen.uniform(560,2000)
        s=(sine(u*note)+.65*sine(1.65*note*u)+1.2*noise(u,1100,8700))*np.exp(-u*gen.uniform(33,71))
        play(at+gen.uniform(.01,.17),s*arc(u,.00085,.025),gain*.73,pan,.28)
def pulse(at,gain,pan=0):
    for step,f,pow in [(0,65,1),(.18,53,.68)]:
        t=time(.34)
        s=sine(f*t+.53*(1-np.exp(-t*33)))+.48*noise(t,37,94)
        play(at+step,s*np.exp(-t*15)*arc(t,.013,.057),gain*pow,pan,.064)
def roar(at,duration,gain,f):
    t=time(duration)
    for pan in [-.36,.36]:
        fr=f*(1+pan*.047)*(.7+.71*ease(t/.38)-.55*ease(t/duration)+.083*sine(t*4.3)+.12*noise(t,3,21))
        p=np.cumsum(fr)/rate
        throat=np.tanh((sine(p)+.77*sine(1.51*p)+.28*sine(3.04*p))*3)
        bark=(1+.45*sine(p*.41)+.2*noise(t,12,46))
        hiss=noise(t,148,690)+.52*noise(t,820,1510)+.19*noise(t,2250,4500)
        s=(.84*throat+.46*hiss*bark)*(.58+.19*noise(t,2,7)+.28*ease(t/.55))
        play(at,s*arc(t,.12,.35),gain,pan,.35)

if __name__ == '__main__':
    # The bridge, the soldiers, the procession and the suspended shell.
    drone(0,15.6,36.71,.24,1.4,.45)
    drone(.53,14.9,55,.11,3.5,.32)
    rain(0,15.5,.014)
    for pan in [-.82,.66]:
        t=time(15.43)
        play(0,noise(t,123,340)*(.66+.25*sine(.21*t+pan))*arc(t,2,.35),.032,pan,.54)
    choir(.05,6.48,[110,146.83,164.81],.092,3.7,2.4)
    sweep(2.75,1.12,.102)
    impact(3.833,41,.39,2,.14)
    for j,at in enumerate([3.96,4.79,5.62,6.38]):
        splash(at+.045,.063,-.18)
        scrape(at-.086,.061,.32)
        impact(at,72,.13,.47,.22)
    sweep(5.48,1.23,.14)
    brass(6.66,2.48,55,.103)
    impact(6.66,36.71,.52,2.5)
    for j,at in enumerate([6.735,7.20,7.79,8.425,8.915]):
        pan=.25*(-1)**j
        impact(at,57,.25,.82)
        scrape(at-.056,.064,pan)
        splash(at,.11,pan)
        splash(at+.085,.035,-.8*pan)
    choir(6.69,8.78,[110,146.83,174.61,220],.161,4.9,1.58,True)
    sweep(8.57,1.13,.204,True,2500)
    impact(9.66,34,.68,3.6)
    brass(9.67,3.7,36.71,.126)
    brass(10.05,3.17,73.42,.083)
    for i,at in enumerate([10.18,11.45,12.46,13.27]):pulse(at,.27+i*.061)
    sweep(11.28,2.24,.172,True,2600)
    impact(13.5,49,.56,1.72,.93)
    for _ in range(45):
        at=gen.random()**2*1.64
        scrape(13.48+at,.016+gen.random()*.02,gen.uniform(-.99,.99))
    sweep(13.52,1.85,.21,True,5150)
    # A sudden vacuum, then the water moves.
    pulse(15.77,.45)
    drop(15.982,.084,-.25)
    splash(16.22,.047,.18)
    drone(16.4,4.6,38.89,.14,1.6,.49)
    for a in [16.41,16.83,17.32,17.67]:drop(a,.043,gen.uniform(-.45,.7))
    sweep(17.42,.78,.083)
    scrape(18.24,.08,-.34)
    pulse(18.63,.31)
    pulse(19.65,.4)
    pulse(20.37,.48)
    t=time(2.05)
    play(18.61, (noise(t,135,493)+.45*noise(t,630,2470))*arc(t,1.45,.6),.07,.155,.18)
    sweep(19.8,1.08,.094,True,1450)
    # The weight of the Brood. Abrupt silence on the cut, then the title.
    impact(21.25,32.7,.76,3.7,.48)
    brass(21.25,3.8,43.65,.18)
    drone(21.26,5,36.71,.22,.19,.15)
    roar(21.52,2.73,.25,58)
    splash(22.99,.184,.2)
    impact(22.98,48,.41,1.35)
    choir(21.28,5.01,[87.31,110,146.83,155.56,220],.152,2.6,.2,True)
    sweep(23.69,1.12,.14,True,3300)
    impact(24.75,64,.54,1.5,.67)
    roar(24.81,1.13,.24,139)
    splash(24.87,.14,.05)
    sweep(25.025,.65,.26,True,5100)
    impact(26.83,36.71,.74,4.08,.62)
    brass(26.83,3.65,73.42,.12)
    choir(26.83,4.52,[110,146.83,220],.091,.54,3.45)
    drone(26.84,5.08,36.71,.22,.08,2.1)
    sweep(26.87,2.54,.099,False)
    for _ in range(23):
        t=time(.092)
        play(27.0+gen.random()*2.15,noise(t,2300,9800)*arc(t,.0007,.046)*np.exp(-72*t),.026,gen.uniform(-.95,.95),.33)
    pulse(30.83,.32)

    # The same wick flares in the soldier's hand, then gutters in the pool.
    def wick(at, pan, gain):
        t=time(.54)
        breath=noise(t,128,590)+.26*noise(t,550,4800)
        play(at,breath*arc(t,.17,.34)*(.8+.2*noise(t,5,15)),gain,pan,.14)
        for _ in range(33):
            u=time(.04)
            pop=noise(u,1200,8400)*arc(u,.00035,.01)*np.exp(-100*u)
            play(at+.085+gen.random()*.35,pop,gain*gen.uniform(.27,1.4),pan,.26)

    wick(5.89,.13,.086)
    wick(23.14,.18,.085)
    impact(25.627,39,.59,1.3,.65)
    scrape(22.988,.151,-.04)
    # Short glass transients spread from the point of impact.
    for _ in range(76):
        t=time(.062)
        dt=gen.random()**2*.43
        f=gen.uniform(1800,7900)
        shatter=(sine(t*f)+noise(t,1700,10800))*np.exp(-t*gen.uniform(60,140))
        play(23.005+dt,shatter*arc(t,.00033,.01),.084*np.exp(-dt*6),gen.uniform(-.73,.78),.36)
    for _ in range(18):
        t=time(.19)
        f=gen.uniform(120,430)
        bubble=sine(f*t*(1+1.25*t))*arc(t,.007,.1)*np.exp(-t*19)
        play(23.49+gen.random()*.93,bubble,.084,gen.uniform(-.58,.52),.21)

    # Crossfeed into a long, dark stone reverb with distinct early reflections.
    for i in range(2):
        t=time(4.9)
        ir=noise(t,106,5200)*np.exp(-1.72*t)*ease((t-.039)/.074)
        ir/=np.linalg.norm(ir)
        for delay,amp in [(.048,.28),(.079,.33),(.136,.19),(.208,.13)]:
            ir[round((delay+i*.005)*rate)]+=amp
        space=fftconvolve(ir,church[i]*.72+church[1-i]*.38)[:track.shape[1]]
        track[i]+=space*.88
    t=time(length)
    # Fall below the waterline. Open the high end again just before the attack.
    submerged=ease((t-23.26)/.48)*ease((24.75-t)/.156)
    low=sosfilt(butter(2,540,fs=rate,output='sos'),track)
    track=track*(1-.98*submerged)+low*.56*submerged
    for a,b in [(15.34,15.8),(20.84,21.23),(25.83,26.79)]:
        track*=1-.96*ease((t-a)/.075)*ease((b-t)/.05)
    track*=arc(t,.4,.64)
    track=sosfilt(butter(2,25,btype='highpass',fs=rate,output='sos'),track)
    track=.87*np.tanh(track*1.02)
    wavfile.write(sys.argv[1],rate,track.T.astype(np.float32))
