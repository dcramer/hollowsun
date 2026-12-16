"""Build the field sample bank and seamless stereo layers. Requires NumPy, SciPy and FFmpeg."""
from pathlib import Path
import subprocess
from teaser import score as s
from teaser.score import (np, rate, gen, time, noise, ease, arc, sine, play,
                         choir, drone, impact, pulse, roar, scrape, splash, drop, brass, sweep)
from scipy.signal import butter, sosfilt
from scipy.io import wavfile

out = Path(__file__).resolve().parents[1]/'public'/'sound'
out.mkdir(exist_ok=True)
cues = {}
clips = []


def start(seconds):
    s.track = np.zeros((2, round(rate*seconds)))
    s.church = np.zeros_like(s.track)


def finish(name, peak=.85):
    mono = s.track.mean(axis=0)
    mono *= arc(time(len(mono)/rate), .0003, .034)
    mono = sosfilt(butter(2, 30, fs=rate, btype='highpass', output='sos'), mono)
    mono = np.tanh(mono * (1.68/max(abs(mono)))) * peak
    cues[name] = [round(sum(map(len, clips))/rate, 5), round(len(mono)/rate, 5)]
    clips.extend((mono, time(.04)*0))


def loop(name, volume, cross=2):
    # Overlap and trim to a whole number of bars at 80 BPM.
    a = s.track.T
    n = rate*cross
    angle = ease(time(cross)/cross)*np.pi*.5
    a[-n:] = a[-n:]*np.cos(angle[:,None]) + a[:n]*np.sin(angle[:,None])
    a = a[n:]
    a = sosfilt(butter(2, 32, fs=rate, btype='highpass', output='sos'),a,axis=0)
    a = np.tanh(a*volume / a.std())
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(rate),'-ac','2','-i','-',
                    '-c:a','libmp3lame','-b:a','144k',out/(name+'.mp3')],input=a.astype('float32').tobytes(),check=True)


def friction(at,duration,lo,hi,gain,attack=.004):
    t=time(duration)
    play(at,noise(t,lo,hi)*arc(t,attack,duration*.42)*np.exp(-t*2.1/duration),gain)


def buckle(at,gain):
    # A grab, a scrape and two short, slightly detuned metal contacts.
    friction(at,.059,240,4200,gain)
    friction(at+.009,.042,1200,8500,gain*.65)
    for f in [476,1381,2647,4762]:
        t=time(.098)
        play(at+.005,sine(t*f*gen.uniform(.94,1.06))*np.exp(-t*68)*arc(t,.0006,.016),gain*.45)


def throat(at,duration,f,gain):
    t=time(duration)
    ticks=np.maximum(0,sine(t*f*(1-.15*t)+.04*noise(t,2,30)))**4
    play(at,noise(t,260,3600)*ticks*arc(t,.015,.12),gain)
    play(at,noise(t,70,270)*arc(t,.034,duration*.72),gain*.8)


def sole(at, weight, size):
    # Brief sole compression followed by the edge releasing grit. Avoid a
    # pitched impact at every step, even under the largest creature.
    friction(at, .109*size, 112/size, 305/size, weight, .005)
    friction(at+.004, .078*size, 232, 783, weight*.54, .006)
    friction(at+.021, .15*size, 415, 1460, weight*.19, .019)
    for _ in range(5):
        friction(at+gen.uniform(.008,.09),gen.uniform(.012,.034),740,3540,weight*gen.uniform(.026,.083))


for k in range(4):
    start(.29)
    sole(.002,.79,gen.uniform(.93,1.06))
    sole(gen.uniform(.054,.082),.24,.79)
    friction(.078,.136,870,2760,.064,.02)
    finish('boot'+str(k))
    start(.22)
    sole(.004,.48,.66)
    for j in range(3):
        a=.003+j*gen.uniform(.012,.036)
        friction(a,.025,1270,3910,.13,.001)
        friction(a,.057,335,1090,.098)
    finish('claw'+str(k))
    start(.34)
    friction(.004,.11,163,564,.51,.012)
    friction(.026,.2,365,2390,.35,.023)
    for _ in range(19):
        at=gen.uniform(.011,.25)
        friction(at,.043,680,3780,.18*(1.-at*3.6),.002)
        if gen.random()<.45: drop(at,.03,0)
    finish('water'+str(k))

for k, (low, decay, grit) in enumerate([(68,.51,1.1),(49,.97,1.6),(88,.43,.87),(44,1.27,1.25),(62,.79,1.2)]):
    start(1.45)
    friction(.001,.04,980,13300,.95)
    impact(.003,low,2.1,decay,grit)
    friction(.012,.27,166,764,.72)
    friction(.002,.19,404,5220,grit*.53)
    friction(.02,decay,68,275,.82)
    for j in range(6):
        friction(.046+j*.038,decay*.55,309,1600,.18/(1+j*.43))
    buckle(.083,.29)
    if k in [1,3]:
        scrape(.21,.24,0)
        buckle(.46,.4)
    finish('report'+str(k),1.)
    start(1.31)
    if k==0:
        throat(.006,.32,49,.58)
        roar(.012,.41,.52,159)
    elif k==1:
        throat(.01,.47,22,.54)
        roar(.01,.51,.5,89)
    elif k==2:
        throat(.011,.65,36,.44)
        for j in range(5):
            friction(.05*j,.084,220,920,.41)
    elif k==3:
        throat(.028,.42,65,.7)
        roar(.01,.39,.47,202)
    else:
        roar(.01,1.24,.72,58)
        impact(.029,47,.7,.86)
    sweep(.002,.23,.24,False,3000)
    finish('cry'+str(k))

start(.39)
sole(.002,1,1.8)
sole(.064,.42,1.25)
friction(.047,.28,84,265,.39,.039)
finish('tread')
start(.4)
throat(.002,.28,43,.54)
friction(.05,.17,770,6839,.28)
finish('tear')
start(.33)
friction(0,.31,160,1900,.24,.13)
friction(.092,.184,480,3400,.19,.044)
finish('swipe')
start(.28)
buckle(0,.41)
friction(.019,.19,143,880,.27)
finish('lock')
start(.53)
scrape(0,.24,0)
friction(0,.32,370,1270,.27,.08)
buckle(.207,.3)
finish('draw')
start(.37)
friction(.001,.088,1290,11900,.71)
friction(.01,.18,184,750,.6)
for i in range(6):
    friction(.043+gen.uniform(.0,.22),.039,970,3720,.21)
finish('stone')
start(.53)
for j in range(4):
    friction(.051*j,.085,190,430,.6)
    friction(.051*j,.067,1140,5300,.3)
finish('wings')
start(1.1)
pulse(.012,.41)
finish('heart')
start(2.7)
impact(0,46,.85,2.48,.63)
sweep(.023,2.01,.1,False)
for i in range(27):
    a=gen.uniform(0,1.67)
    impact(a,gen.uniform(63,139),.28*(1-a*.46),.82,.78)
finish('rupture')
start(2.35)
brass(0,2.3,55,.19)
brass(.13,1.8,73.415,.099)
impact(.014,41.2,.47,1.84)
finish('oath')
start(.82)
throat(.04,.68,17,.23)
friction(.02,.69,97,1370,.23,.28)
finish('breath')
start(.65)
sweep(0,.43,.16,True)
impact(.39,58,.55,.26)
finish('order')
start(.49)
sweep(.012,.36,.12,False,2300)
friction(0,.25,1100,6300,.17,.04)
finish('gust')
wavfile.write(out/'field.wav',rate,(32767*np.concatenate(clips)).astype(np.int16))
rows = [f'  {key}: [{a}, {b}],' for key, (a, b) in cues.items()]
(out/'cues.js').write_text('export const cues = {\n' + '\n'.join(rows) + '\n}\n')

start(26)
t=time(26)
for pan in [-.89,.86]:
    wind=noise(t,76,217)+.55*noise(t,207,676)+.12*noise(t,960,2870)
    play(0,wind*(.56+.18*sine(t*.11+pan)+.17*noise(t,.08,.46)),.19,pan)
    play(0,noise(t,44,108)*(.34+.18*sine(t*.18+pan)),.29,pan)
drone(0,26,36.71,.27,.58,.54)
loop('stone',.14)
start(20)
s.rain(0,20,.067)
for i in range(144):
    drop(gen.uniform(0,19.88),gen.uniform(.04,.24),gen.uniform(-1,1))
for a in [1.38,6.93,11.4,16.1]:
    splash(a,.053,gen.uniform(-.78,.78))
loop('cistern',.13)
start(26)
drone(0,26,55,.18)
for a in [1.6,5.7,13.86,19.48,23.2]:
    throat(a,1.62,gen.uniform(7,14),.049)
    roar(a,2.59,.044,32)
for i in range(31):
    friction(gen.uniform(.05,25),.3,640,4700,.006)
loop('hive',.16)
start(38)
for a,voices in [
    (0,[110,146.83,164.81]),(6,[110,146.83,174.61,220]),
    (12,[98,146.83,155.56]),(18,[87.31,130.81,164.81]),
    (24,[92.50,138.59,174.61]),(30,[110,146.83,164.81])]:
    choir(a,9,voices,.12,3.4,3.61,a in (6,24))
drone(0,38,73.42,.052)
loop('voices',.145)
start(26)
for j in range(8):
    a=2+3*j
    impact(a,44,.62,1.86)
    impact(a+.375,65,.32,.62)
    impact(a+1.49,78,.21,.69)
    if j%2:
        sweep(a+.7,1.48,.13,True,1190)
        impact(a+2.2,55,.3,.46)
    if not j%3:
        brass(a,2.59,[36.71,43.65,49][j//3],.11)
loop('siege',.139)
