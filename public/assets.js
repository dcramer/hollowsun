import * as T from '/three/build/three.module.min.js'

const pending = []
const loader = new T.TextureLoader()
export function textureAsset(name) {
  let texture
  pending.push(
    new Promise((resolve, reject) => {
      texture = loader.load('/art/' + name + '.png', resolve, undefined, () =>
        reject(new Error('Failed to load ' + name + ' texture')),
      )
    }),
  )
  return texture
}
export const texturesReady = () => Promise.all(pending)
