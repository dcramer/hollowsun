"""Assemble the independent takes and stereo mix. Run from the project root."""
from pathlib import Path
import json
import subprocess as sp
import sys

here = Path(__file__).resolve().parent
work = Path(sys.argv[1]).resolve()
output = Path(sys.argv[2]).resolve()
fps = 24

# Take, first source frame, duration. Cuts are at exact frame numbers.
timeline = [
    (3, 2, 92),      # 00:00  Approach over the chasm
    (4, 2, 68),      # 03:20  Lantern at water level
    (6, 2, 72),      # 06:16  The patrol
    (0, 2, 92),      # 09:16  First sight of the egg
    (7, 4, 44),      # 13:12  Fracture
    (None, 0, 16),
    (2, 1, 52),      # 16:00  Something in the water
    (1, 4, 64),      # 18:04  The sentry hears it
    (None, 0, 10),
    (5, 0, 42),      # 21:06  Behemoth
    (10, 0, 18),     # 23:00  The light falls
    (10, 28, 21),    # 23:18  After the flame goes out
    (None, 0, 3),
    (8, 0, 22),      # 24:18  Skitter
    (None, 0, 28),
    (9, 0, 124),     # 26:20  Title
]
assert sum(n for _, _, n in timeline) == fps * 32


def probe(path):
    return json.loads(sp.check_output([
        'ffprobe', '-v', 'error', '-show_streams', '-of', 'json', path
    ]))['streams']


def title():
    app = work / 'corona'
    sp.run(['g++', '-std=c++17', '-O3', '-ffast-math', here/'corona.cpp', '-o', app], check=True)
    plate = sp.check_output([
        'ffmpeg', '-v', 'error', '-i', here/'9.png', '-vf', 'scale=1920:804:flags=lanczos',
        '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'
    ])
    with sp.Popen([app], stdin=sp.PIPE, stdout=sp.PIPE) as fx:
        fx.stdin.write(plate)
        fx.stdin.close()
        sp.run([
            'ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24',
            '-s', '1920x804', '-r', str(fps), '-i', '-', '-an', '-c:v', 'libx264',
            '-crf', '9', '-preset', 'veryfast', '-pix_fmt', 'yuv444p', work/'take9.mp4'
        ], stdin=fx.stdout, check=True)
        assert fx.wait() == 0


def assemble():
    args = ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-stats', '-y', '-filter_complex_threads', '6']
    inputs, graph = 0, []
    for j, (take, start, length) in enumerate(timeline):
        if take is None:
            filters = [f'color=c=black:s=1920x1080:r={fps}', f'trim=end_frame={length}']
        else:
            clip = work/f'take{take}.mp4'
            stream = probe(clip)[0]
            assert int(stream['nb_frames']) >= start + length, clip
            assert stream['r_frame_rate'] == f'{fps}/1', clip
            args.extend(['-threads', '3', '-i', clip])
            filters = [
                f'[{inputs}:v]trim=start_frame={start}:end_frame={start+length}',
                'setpts=PTS-STARTPTS',
                'scale=1920:804:flags=lanczos+accurate_rnd:in_color_matrix=bt601:out_color_matrix=bt709',
                'format=yuv444p',
            ]
            if take == 7:
                # Diffuse the fissure's own highlights over its last ten frames.
                filters[2:2] = [
                    'format=gbrp,split=2[direct][source];'
                    "[source]lutrgb=r='max(0,val-65)*1.33':g='max(0,val-20)*1.75':b='max(0,val-18)*1.55',"
                    'gblur=sigma=46:steps=3,fade=in:start_frame=34:nb_frames=9[glow];'
                    '[direct][glow]blend=all_mode=screen'
                ]
            inputs += 1
            if take != 9:
                filters.extend(['unsharp=5:5:0.42:3:3:0', 'noise=c0s=2:c0f=t+u'])
            if take == 3:
                filters.append('fade=in:start_frame=0:nb_frames=21')
            if take == 10 and start == 28:
                filters.append('fade=out:start_frame=5:nb_frames=15')
            if take == 2:
                filters.append('fade=in:start_frame=0:nb_frames=5')
            filters.append('pad=1920:1080:0:138:color=black')
        graph.append(','.join(filters + ['format=yuv420p', 'setsar=1']) + f'[s{j}]')
    graph.append(''.join(f'[s{i}]' for i in range(len(timeline))) +
                 f'concat=n={len(timeline)}:v=1:a=0,settb=1/{fps},setpts=N[out]')
    args += [
        '-i', work/'mix.wav', '-filter_complex', ';'.join(graph), '-map', '[out]', '-map', f'{inputs}:a',
        '-r', str(fps), '-c:v', 'libx264', '-crf', '16', '-preset', 'slow', '-profile:v', 'high',
        '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
        '-c:a', 'aac', '-ar', '48000', '-b:a', '320k', '-movflags', '+faststart',
        '-metadata', 'title=The Hollow Sun | Cinematic Teaser',
        '-metadata', 'comment=Original pre-rendered short. AI-assisted animation. Original music and sound design.',
        output
    ]
    sp.run(args, check=True)
    video, audio = probe(output)
    assert int(video['nb_frames']) == fps * 32 and video['avg_frame_rate'] == '24/1'
    assert (audio['channels'], audio['sample_rate']) == (2, '48000')
    assert float(audio['duration']) == float(video['duration']) == 32


if __name__ == '__main__':
    if not (work/'take9.mp4').exists():
        title()
    assemble()
