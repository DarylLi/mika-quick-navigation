import type { BuildingModel } from '../types'

type UnplacedBuilding = Omit<BuildingModel, 'gridX' | 'gridY'>

const categoryOffsets = [
  { x: 0, y: 0 },
  { x: 8, y: 2 },
  { x: -8, y: 2 },
  { x: 4, y: 8 },
  { x: -4, y: 8 },
  { x: 10, y: -4 },
  { x: -10, y: -4 },
  { x: 14, y: 4 },
  { x: -14, y: 4 },
]

function cellKey(x: number, y: number) {
  return `${x},${y}`
}

function canPlace(occupied: Set<string>, x: number, y: number, footprint: 1 | 2) {
  const size = footprint === 2 ? 2 : 1
  for (let dx = 0; dx < size; dx += 1) {
    for (let dy = 0; dy < size; dy += 1) {
      if (occupied.has(cellKey(x + dx, y + dy))) return false
    }
  }
  return true
}

function markOccupied(occupied: Set<string>, x: number, y: number, footprint: 1 | 2) {
  const size = footprint === 2 ? 2 : 1
  for (let dx = 0; dx < size; dx += 1) {
    for (let dy = 0; dy < size; dy += 1) {
      occupied.add(cellKey(x + dx, y + dy))
    }
  }
}

function* spiralAround(centerX: number, centerY: number) {
  yield { x: centerX, y: centerY }
  for (let radius = 1; radius < 30; radius += 1) {
    for (let x = -radius; x <= radius; x += 1) {
      yield { x: centerX + x, y: centerY - radius }
      yield { x: centerX + x, y: centerY + radius }
    }
    for (let y = -radius + 1; y <= radius - 1; y += 1) {
      yield { x: centerX - radius, y: centerY + y }
      yield { x: centerX + radius, y: centerY + y }
    }
  }
}

export function layoutCity(buildings: UnplacedBuilding[]) {
  const occupied = new Set<string>()
  const grouped = new Map<string, UnplacedBuilding[]>()

  buildings.forEach((building) => {
    const list = grouped.get(building.category) ?? []
    list.push(building)
    grouped.set(building.category, list)
  })

  const categories = [...grouped.keys()].sort()
  const placed: BuildingModel[] = []

  categories.forEach((category, categoryIndex) => {
    const group = grouped.get(category) ?? []
    const offset = categoryOffsets[categoryIndex % categoryOffsets.length]
    const ringMultiplier = Math.floor(categoryIndex / categoryOffsets.length)
    const centerX = offset.x + ringMultiplier * 6
    const centerY = offset.y + ringMultiplier * 6

    group
      .sort((a, b) => {
        if (Number(b.isLandmark) !== Number(a.isLandmark)) {
          return Number(b.isLandmark) - Number(a.isLandmark)
        }
        if (b.height !== a.height) return b.height - a.height
        return b.name.localeCompare(a.name, 'zh-CN')
      })
      .forEach((building) => {
        for (const candidate of spiralAround(centerX, centerY)) {
          if (!canPlace(occupied, candidate.x, candidate.y, building.footprint)) continue
          markOccupied(occupied, candidate.x, candidate.y, building.footprint)
          placed.push({
            ...building,
            gridX: candidate.x,
            gridY: candidate.y,
          })
          break
        }
      })
  })

  return placed
}

