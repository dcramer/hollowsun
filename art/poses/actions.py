"""Pose keys in metres, radians and normalised stride time. Forward is -Z."""
from math import sin,cos,pi
from mathutils import Vector, Euler, Quaternion

# Strides per second, speed, fraction of stride planted, paw lift, rear delay.
# Separate left/right contacts of a bound are offset by less than a trot.
gaits=[
    (3.23,6.98,.116,.092,.48), (1.93,4.66,.265,.274,.54),
    (2.44,5.56,.147,.148,.41), (1.90,6.34,0,0,0),
    (1.43,4.13,.295,.264,.39), (1.67,4.33,.267,.291,0)]
creep={0:(2.05,2.93,.197,.041,.42),5:(1.16,1.82,.426,.091,0)}
def takes(k):
    if k < 5:yield 'attack'
    if k in (0,1,4):yield 'surge'
    if k in creep:yield 'stalk'
    yield 'stride'

def curve(t,values):
    # Interpolate between exposure drawings, including the seam.
    a=(t%1)*len(values)
    i=int(a)
    f=a-i
    return values[i]+(values[(i+1)%len(values)]-values[i])*f*f*(3-2*f)

def rot(x=0,y=0,z=0):
    return Euler((x,y,z),'XYZ').to_quaternion()

def solve(k,bind,base,offset,prefix,goal,pitch,q):
    # Analytic two-link solve in armature space. Preserve the animal's own
    # elbow plane, including reversed hind joints, at each contact key.
    a,b,c=[bind[prefix+str(i)] for i in range(3)]
    hip=base@(a-bind['body'])+bind['body']+offset
    up=b-a
    low=c-b
    axis=(goal-hip).normalized()
    dist=max(abs(up.length-low.length)+.002,min(up.length+low.length-.002,(goal-hip).length))
    pole=up-(c-a).normalized()*up.dot((c-a).normalized())
    if k==5:pole=Vector((.16 if c.x>0 else -.16,0,-1))
    pole=(pole-axis*pole.dot(axis)).normalized()
    along=(up.length_squared-low.length_squared+dist*dist)/(2*dist)
    joint=axis*along+pole*max(0,up.length_squared-along*along)**.5
    high=up.rotation_difference(joint)
    shin=low.rotation_difference(axis*dist-joint)
    q[prefix+'0']=base.inverted()@high
    q[prefix+'1']=high.inverted()@shin
    q[prefix+'2']=shin.inverted()@rot(pitch)

def pose(k,bind,t,kind):
    if kind=='attack':
        from combat import attack
        return attack(k,bind,t)
    slow=kind=='stalk'
    surge=kind=='surge'
    rate,speed,stance,loft,rear=creep[k] if slow else gaits[k]
    leg=speed*stance/rate
    w=2*pi*t
    # Contact, compression, toe-off, suspension. Pelvis follows the load,
    # while the shoulders and gaze counter-rotate above it.
    h=curve(t*2,[0,-1,-.52,.22,.9,.44])
    swing=cos(w-.69)
    pace=.44 if slow else 1
    dip=sin(w-.9)
    lift=sin(pi*t)**2 if surge else 0
    reach=sin(pi*t)**.68 if surge else 0
    q={}
    if k==5:
        y=(-.424+.014*h) if slow else (-.105+.039*h)
        pitch=(-.53 if slow else -.239)+pace*.031*curve(t*2,[0,-1,-.4,.36,.66,.21])
        offset=Vector((.031*swing,y,.19 if slow else .044))
        base=rot(pitch,.073*cos(w),.052*swing)
        q['head']=rot(-pitch*.84,-.051*cos(w-.23),-.035*swing)
        q['mantle']=rot(.192 if slow else -.248+.078*cos(2*w-.6),.086*sin(w-.65),-.045*swing)
        q['hem']=rot(-.61 if slow else -.202+.134*sin(2*w-.67),.16*sin(w-1.13),.108*sin(w))
        q['crest']=rot(-.19+.091*sin(2*w-1.26),.06*cos(w),.109*sin(w-.5))
    elif k==3:
        # The wrist bends behind the root, then leads the folded recovery.
        flap=curve(t,[.76,.59,.18,-.41,-.81,-.53,-.19,.53])
        offset=Vector((.018*sin(w),.073*cos(w-3.7),.041*sin(w-.5)))
        base=rot(-.19-.084*sin(w),.03*cos(w),.029*sin(w-.7))
        q['head']=rot(.11+.041*sin(w))
        for lr,side in (('l',1),('r',-1)):
            q['wing'+lr]=rot(.062*sin(w),side*(-.43+.17*sin(w-.29)),side*flap*.81)
            q['tip'+lr]=rot(.042*flap,side*(.13+.30*cos(w-1.24)),side*.37*cos(w-1.15))
            q['train'+lr]=rot(-.73+.23*sin(w-1.8),-.11*side,-side*.23*flap)
            q['hook'+lr]=rot(-.58+.19*sin(w-1.12))
            q['palp'+lr]=rot(.08*sin(w),0,.11*side*sin(w-.6))
    else:
        bound=k in (0,1) and not slow
        snap=curve(t,[.22,-.41,-1,-.74,-.24,.13,.36,.97,.83,.58,.42,.32]) if bound else h
        down=[.041,.092,.063,0,.097][k]
        y=down*(snap*.75-1)
        pitch=([.16,.152,.061,0,.058][k]*dip if bound else .043*h)
        if slow:y=-.118+.012*h
        if surge:
            y=down*curve(t,[0,-1,-.19,.74,1,.68,.26,-1.25])
            pitch=curve(t,[0,-.18,.15,.22,.05,-.05,-.22,-.18])
            if k==4:
                # Earthbreak rocks up on the back legs, then lands both forefeet.
                y=curve(t,[0,.035,.088,.059,-.23,-.26,-.095,-.04])
                pitch=curve(t,[0,.083,.176,.108,-.14,-.13,-.064,-.021])
        offset=Vector((swing*[.016,.038,.066,0,.087][k],y,-.074*reach))
        base=rot(pitch,swing*[.06,.078,.118,0,.046][k],swing*(.087 if k==2 else .048))
        q['head']=rot(-pitch*.48+(.035*h if k!=4 else -.068+.057*h),-.04*swing,-.025*swing)
        if k==0:
            for lr,side in (('l',1),('r',-1)):
                q['claw'+lr+'0']=rot(.19+.18*pace*side*swing+.79*reach,side*.077,side*.086)
                q['claw'+lr+'1']=rot(.076*side*swing+.32*reach)
        for i in range(3):
            if 'tail'+str(i) in bind:
                delay=w-.78*i
                q['tail'+str(i)]=rot(.079*cos(delay) - reach*(.21+i*.106),(.147 if k==0 else .094)*sin(delay),.042*cos(delay))
    q['body']=base
    for index,lr in enumerate(('l','r')):
        for label in ('front','rear'):
            prefix=label+lr
            if prefix+'0' not in bind:continue
            back=label=='rear'
            pair=.5 if k not in (0,1) or slow else .16
            a=(t-index*pair-(rear if back else 0))%1
            f=max(0,(a-stance)/(1-stance))
            if a<stance:
                slide=(a/stance-.5)*leg
                height=0
                toe=0
            else:
                # Push through the toe, gather the heel under the pelvis,
                # reach past the next plant and descend onto the pad.
                phi=pi*f
                slide=leg*(.5*cos(phi)+.17*sin(2*phi)) + (.056 if k==5 else .017)*sin(phi)
                height=loft*sin(phi)**2*(1+.38*cos(phi))
                toe=-(.94 if k==5 else .39)*sin(phi)**2*(.44+1.05*cos(phi))
            p=bind[prefix+'2'].copy()
            if surge:
                slide=reach*(.24 if k==0 else .52)*(1 if back else -1)
                height=loft*reach*.91
                toe=(-.48 if back else .19)*reach
                if k==4:
                    rise=curve(t,[0,.44,1,.56,0,0,0,0])
                    slide=0 if back else -.155*rise
                    height=0 if back else .42*rise
                    toe=0 if back else -.34*rise
            if k==5:
                p.x*=.81 if slow else .59
                if slow:
                    slide+=.335 if index==1 else -.099
                    toe*=.54
            p.z+=slide
            p.y+=height
            solve(k,bind,base,offset,prefix,p,toe,q)
    return offset,q
