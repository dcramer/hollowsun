"""Additive action poses for the five Kestrel rigs, metres, Y up, forward -Z."""
from mathutils import Vector
from actions import rot, solve


def pulse(t, start, apex, end):
    if t <= start or t >= end:
        return 0
    f = (t-start)/(apex-start) if t <= apex else (end-t)/(end-apex)
    return f*f*(3-2*f)


def attack(k, bind, t):
    q = {}
    peak = (.218, .27, .189, .24, .318)[k]
    load = pulse(t, 0, peak * .45, peak)
    push = pulse(t, peak * .35, peak, .77)
    follow = pulse(t, peak, peak + .22, 1)
    settle = pulse(t, .45, .72, 1)
    # The game mirrors a whole take, including the counterweight and jaw.
    if k == 0:
        # Opposing foreclaw braces. Rotate into the cut, then pull the elbow in.
        offset = Vector((.029*push, .024*load-.034*push, .031*load-.118*push))
        q['body'] = rot(.08*load-.048*push, .16*push-.06*load, -.116*push+.053*follow)
        q['head'] = rot(-.173*push, -.14*push, .054*follow)
        q['jaw'] = rot(-.4*push+.046*settle)
        q['clawl0'] = rot(.21*load+.49*push-.185*follow, -.19*load+.68*push+.25*follow, .24*push)
        q['clawl1'] = rot(-.2*load+.46*push-.18*follow, .17*follow)
        q['clawr0'] = rot(-.18*push, .16*push, -.09*push)
        for i in range(3):
            whip = pulse(t, .09*i, .29+.12*i, .8+.1*i)
            q['tail'+str(i)] = rot(-.11*whip, -.17*whip+.08*settle)
    elif k == 1:
        # The jaws close before neck recovery and the shoulders absorb the bite.
        offset = Vector((.047*push, .029*load-.083*push, .05*load-.206*push+.023*settle))
        q['body'] = rot(.05*load-.061*push, .089*push-.06*follow, .097*push)
        q['head'] = rot(.097*load-.24*push+.085*follow, .17*push-.193*follow, -.098*push)
        q['jaw'] = rot(-.63*pulse(t,0,.18,.393)-.085*settle)
    elif k == 2:
        # A sharp discharge travels from the head into three delayed sac joints.
        offset = Vector((0, -.044*load+.024*follow, -.065*push+.087*follow))
        q['body'] = rot(-.085*load+.172*follow)
        q['head'] = rot(.108*load-.21*push+.082*follow)
        for i in range(3):
            wave = pulse(t, .04*i, .197+.122*i, .66+.16*i)
            q['tail'+str(i)] = rot(.073*load-(.064+.086*i)*wave+.055*settle)
    elif k == 3:
        # The launch opens both hooks, with the fins following on the recovery.
        offset = Vector((0, -.028*push+.044*follow, -.088*push+.033*follow))
        q['body'] = rot(-.127*push+.085*follow)
        q['head'] = rot(-.098*push)
        for lr, side in [('l',1),('r',-1)]:
            q['hook'+lr] = rot(.64*push-.19*follow, side*.186*push)
            q['palp'+lr] = rot(.26*follow,side*.22*push)
            q['train'+lr] = rot(-.136*follow+.086*settle)
            q['wing'+lr] = rot(.095*follow,0,side*.157*push)
    else:
        # The horn scoops up under load, then drops back onto the forefeet.
        offset = Vector((.048*follow, -.113*load+.062*push-.088*follow, .064*load-.158*push))
        q['body'] = rot(-.095*load+.061*push-.071*follow, .049*push, .054*follow)
        q['head'] = rot(-.165*load+.278*push-.076*follow, .081*follow)
        q['jaw'] = rot(-.31*push-.07*follow)

    for side in ('l','r'):
        for leg in ('front','rear'):
            prefix = leg+side
            if prefix+'2' not in bind:
                continue
            goal = bind[prefix+'2'].copy()
            if leg == 'front' and k in (0,1,4):
                amount = [.088,.134,0,0,.072][k] * (1 if side == 'l' else .44)
                goal.z -= amount * pulse(t,.03,peak+.06,.95)
                goal.y += amount*.49*(load+settle)
            solve(k,bind,q['body'],offset,prefix,goal,0,q)
    return offset, q
