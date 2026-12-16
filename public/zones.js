// Centres and radii in metres in the Blender bind pose. Negative Z is
// forward. Store these once for collision and the field manual overlay.
const zone = (bone, name, center, radius) => ({ bone, name, center, radius })
const body = (x, y, z, w, h, d) => zone('body', 'body', [x, y, z], [w, h, d])
const head = (y, z, w, h, d) => zone('head', 'head', [0, y, z], [w, h, d])
const pair = (x, y, z, w, h, d) => [body(-x, y, z, w, h, d), body(x, y, z, w, h, d)]
export const regions = [
  // Skitter, Ravager, Spitter, Luna, Behemoth and Vanguard.
  [
    head(0.449, -0.205, 0.198, 0.177, 0.185),
    body(0, 0.349, 0.101, 0.279, 0.235, 0.269),
    ...pair(0.22, 0.184, 0.02, 0.125, 0.169, 0.222),
  ],
  [
    head(1.238, -0.68, 0.19, 0.27, 0.34),
    body(0, 1.135, 0.046, 0.4, 0.406, 0.64),
    body(0, 1.101, 0.75, 0.339, 0.35, 0.457),
    ...pair(0.424, 0.654, -0.335, 0.186, 0.64, 0.19),
    ...pair(0.269, 0.574, 0.59, 0.166, 0.59, 0.223),
  ],
  [
    head(0.654, -0.651, 0.285, 0.287, 0.359),
    body(0, 0.63, 0.218, 0.49, 0.472, 0.785),
    ...pair(0.398, 0.349, -0.164, 0.164, 0.334, 0.212),
    ...[-1, 1].map((s) => zone('tail0', 'sac', [0.206 * s, 1.191, -0.259], [0.232, 0.272, 0.25])),
    zone('tail2', 'sac', [0, 1.306, 0.596], [0.462, 0.286, 0.352]),
  ],
  [
    head(0.826, -0.319, 0.129, 0.154, 0.182),
    body(0, 0.602, 0.008, 0.169, 0.39, 0.203),
    ...pair(0.214, 0.885, 0.025, 0.131, 0.17, 0.186),
  ],
  [
    head(2.339, -1.101, 0.62, 0.76, 0.533),
    zone('jaw', 'jaw', [0, 1.52, -1.56], [0.489, 0.46, 0.538]),
    body(0, 2.412, 0.543, 1.122, 1.025, 1.52),
    ...pair(0.775, 1.24, -0.715, 0.403, 1.277, 0.562),
    ...pair(0.644, 1.03, 1.16, 0.376, 1.036, 0.514),
  ],
  [
    zone('head', 'visor', [0, 1.693, -0.207], [0.172, 0.108, 0.085]),
    head(1.751, -0.031, 0.19, 0.193, 0.191),
    body(0, 1.221, 0, 0.346, 0.416, 0.254),
    body(0, 0.866, 0, 0.251, 0.255, 0.219),
    ...pair(0.323, 1.267, -0.06, 0.143, 0.293, 0.166),
    ...[-1, 1].map((s) => zone('feet', 'body', [0.152 * s, 0.435, 0], [0.154, 0.437, 0.184])),
  ],
]

export function multiplier(zone, brood) {
  if (!zone || zone === 'body') return 1
  return brood ? 1.25 : 1.5
}
