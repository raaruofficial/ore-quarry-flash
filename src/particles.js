import * as THREE from 'three'

export function createParticles(threeScene) {
  const CAP = 4000
  const positions = new Float32Array(CAP * 3)
  const colors = new Float32Array(CAP * 3)
  const baseColor = new Float32Array(CAP * 3)
  const vel = new Float32Array(CAP * 3)
  const life = new Float32Array(CAP)
  const maxLife = new Float32Array(CAP)
  let cursor = 0
  let countScale = 1

  for (let i = 0; i < CAP; i++) {
    positions[i * 3 + 1] = -999
  }

  const geometry = new THREE.BufferGeometry()
  const positionAttr = new THREE.BufferAttribute(positions, 3)
  const colorAttr = new THREE.BufferAttribute(colors, 3)
  positionAttr.setUsage(THREE.DynamicDrawUsage)
  colorAttr.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', positionAttr)
  geometry.setAttribute('color', colorAttr)

  const material = new THREE.PointsMaterial({
    size: 0.14,
    vertexColors: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true
  })

  const points = new THREE.Points(geometry, material)
  points.frustumCulled = false
  threeScene.add(points)

  const tmpColor = new THREE.Color()

  function findSlot() {
    for (let j = 0; j < CAP; j++) {
      const i = (cursor + j) % CAP
      if (life[i] <= 0) {
        cursor = (i + 1) % CAP
        return i
      }
    }
    let best = 0
    let bestLife = Infinity
    for (let i = 0; i < CAP; i++) {
      if (life[i] < bestLife) {
        bestLife = life[i]
        best = i
      }
    }
    cursor = (best + 1) % CAP
    return best
  }

  function spawnBurst(x, y, z, colorHex, count, speed, up, lifeSec) {
    const n = Math.round(count * countScale)
    for (let k = 0; k < n; k++) {
      const i = findSlot()
      const i3 = i * 3
      positions[i3] = x
      positions[i3 + 1] = y
      positions[i3 + 2] = z

      const theta = Math.random() * Math.PI * 2
      const r = (Math.random() * 0.7 + 0.3) * speed
      vel[i3] = Math.cos(theta) * r * 0.6
      vel[i3 + 1] = up * (0.6 + Math.random() * 0.7)
      vel[i3 + 2] = Math.sin(theta) * r * 0.6

      tmpColor.set(colorHex)
      tmpColor.offsetHSL(0, 0, (Math.random() - 0.5) * 0.2)
      baseColor[i3] = tmpColor.r
      baseColor[i3 + 1] = tmpColor.g
      baseColor[i3 + 2] = tmpColor.b
      colors[i3] = tmpColor.r
      colors[i3 + 1] = tmpColor.g
      colors[i3 + 2] = tmpColor.b

      const l = lifeSec * (0.6 + Math.random() * 0.7)
      life[i] = l
      maxLife[i] = l
    }
  }

  function update(dt) {
    for (let i = 0; i < CAP; i++) {
      if (life[i] <= 0) continue
      const i3 = i * 3
      life[i] -= dt
      if (life[i] <= 0) {
        life[i] = 0
        positions[i3 + 1] = -999
        colors[i3] = 0
        colors[i3 + 1] = 0
        colors[i3 + 2] = 0
        continue
      }
      positions[i3] += vel[i3] * dt
      positions[i3 + 1] += vel[i3 + 1] * dt
      positions[i3 + 2] += vel[i3 + 2] * dt
      vel[i3 + 1] -= 3.5 * dt

      const fade = life[i] / maxLife[i]
      colors[i3] = baseColor[i3] * fade
      colors[i3 + 1] = baseColor[i3 + 1] * fade
      colors[i3 + 2] = baseColor[i3 + 2] * fade
    }
    positionAttr.needsUpdate = true
    colorAttr.needsUpdate = true
  }

  function setCountScale(f) {
    countScale = Math.max(0.4, Math.min(1, f))
  }

  return { spawnBurst, update, setCountScale }
}