import test from 'node:test'
import assert from 'node:assert/strict'
import { existing, refresh } from './design.js'
import { tech, plan, branches } from '../public/world.js'
test('The design document agrees with player prices, abilities, team projects and income', async () => {
  const actual = existing()
  assert.equal(actual, await refresh(actual), 'Run node test/design.js after changing a balance table')
  for (const t of [0, 1]) {
    const tree = plan(t)
    for (const key of Object.keys(tech)) {
      assert(tree[key])
      assert.equal(tree[key].cost, tech[key].cost)
      if (tree[key].seconds) assert([...branches.flat(), 'tracking', 'breach'].includes(key))
    }
  }
})
