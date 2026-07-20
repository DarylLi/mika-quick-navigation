import { useEffect, useRef } from 'react'
import { Application, Container, Graphics, Rectangle } from 'pixi.js'
import { Viewport } from 'pixi-viewport'
import type { BuildingModel } from './types'
import { getPalette } from './useToolsCityData'
import { FLOOR_HEIGHT, TILE_H, TILE_W, gridToScreen } from './utils/isometric'

type CityStageProps = {
  buildings: BuildingModel[]
  hoveredId: string | null
  selectedId: string | null
  onHover: (id: string | null) => void
  onSelect: (building: BuildingModel) => void
}

type SpriteEntry = {
  building: BuildingModel
  wrapper: Container
  outline: Graphics
}

const WORLD_WIDTH = 4200
const WORLD_HEIGHT = 3200
const ORIGIN_X = WORLD_WIDTH / 2
const ORIGIN_Y = 480

function createDiamond(points: number[], color: number, alpha = 1) {
  const shape = new Graphics()
  shape.poly(points).fill({ color, alpha })
  return shape
}

function createGroundGrid(size = 26) {
  const grid = new Graphics()
  for (let col = -size; col <= size; col += 1) {
    for (let row = -size; row <= size; row += 1) {
      const { x, y } = gridToScreen(col, row)
      const highlight = (col + row) % 5 === 0
      grid.poly([
        ORIGIN_X + x,
        ORIGIN_Y + y,
        ORIGIN_X + x + TILE_W / 2,
        ORIGIN_Y + y + TILE_H / 2,
        ORIGIN_X + x,
        ORIGIN_Y + y + TILE_H,
        ORIGIN_X + x - TILE_W / 2,
        ORIGIN_Y + y + TILE_H / 2,
      ]).fill({
        color: highlight ? 0x0e1a30 : 0x09111f,
        alpha: highlight ? 0.65 : 0.42,
      })
    }
  }
  return grid
}

function createBuildingSprite(
  building: BuildingModel,
  onHover: (id: string | null) => void,
  onSelect: (target: BuildingModel) => void,
) {
  const palette = getPalette(building.colorScheme)
  const wrapper = new Container()
  const width = building.footprint === 2 ? 96 : 64
  const depth = building.footprint === 2 ? 48 : 32
  const halfWidth = width / 2
  const heightPx = building.height * FLOOR_HEIGHT

  const topPoints = [halfWidth, -heightPx, width, depth / 2 - heightPx, halfWidth, depth - heightPx, 0, depth / 2 - heightPx]
  const leftPoints = [0, depth / 2 - heightPx, halfWidth, depth - heightPx, halfWidth, depth, 0, depth / 2]
  const rightPoints = [halfWidth, depth - heightPx, width, depth / 2 - heightPx, width, depth / 2, halfWidth, depth]

  const left = createDiamond(leftPoints, palette.left)
  const right = createDiamond(rightPoints, palette.right)
  const top = createDiamond(topPoints, palette.top)
  const outline = new Graphics()
  const roofMarker = new Graphics()

  outline.poly(topPoints).stroke({
    color: 0xffffff,
    alpha: building.isLandmark ? 0.55 : 0.12,
    width: building.isLandmark ? 2 : 1,
  })
  outline.poly(leftPoints).stroke({
    color: 0xffffff,
    alpha: 0.08,
    width: 1,
  })
  outline.poly(rightPoints).stroke({
    color: 0xffffff,
    alpha: 0.08,
    width: 1,
  })

  if (building.isLandmark) {
    roofMarker.circle(halfWidth, depth / 2 - heightPx + 10, 6).fill({
      color: 0xffffff,
      alpha: 0.9,
    })
  }

  wrapper.addChild(left, right, top, outline, roofMarker)

  const screen = gridToScreen(building.gridX, building.gridY)
  wrapper.position.set(ORIGIN_X + screen.x - halfWidth, ORIGIN_Y + screen.y)
  wrapper.zIndex = building.gridX + building.gridY
  wrapper.eventMode = 'static'
  wrapper.cursor = 'pointer'
  wrapper.hitArea = new Rectangle(0, -heightPx - 12, width, heightPx + depth + 12)

  wrapper.on('pointerover', () => onHover(building.id))
  wrapper.on('pointerout', () => onHover(null))
  wrapper.on('pointertap', () => onSelect(building))

  return { building, wrapper, outline }
}

export default function CityStage(props: CityStageProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const spriteMapRef = useRef<Map<string, SpriteEntry>>(new Map())

  useEffect(() => {
    let mounted = true
    let app: Application | null = null
    let resizeObserver: ResizeObserver | null = null

    const init = async () => {
      if (!hostRef.current) return

      const nextApp = new Application()
      await nextApp.init({
        resizeTo: hostRef.current,
        backgroundColor: 0x050816,
        antialias: true,
        resolution: Math.min(window.devicePixelRatio || 1, 2),
      })

      if (!mounted || !hostRef.current) {
        nextApp.destroy(true, { children: true })
        return
      }

      hostRef.current.innerHTML = ''
      hostRef.current.appendChild(nextApp.canvas)
      app = nextApp

      const viewport = new Viewport({
        screenWidth: hostRef.current.clientWidth,
        screenHeight: hostRef.current.clientHeight,
        worldWidth: WORLD_WIDTH,
        worldHeight: WORLD_HEIGHT,
        events: nextApp.renderer.events,
      })

      nextApp.stage.addChild(viewport)
      viewport.drag().pinch().wheel().decelerate().clampZoom({ minScale: 0.3, maxScale: 2.4 })
      viewport.moveCenter(ORIGIN_X, ORIGIN_Y + 640)
      viewport.scale.set(0.7)

      const cityLayer = new Container()
      cityLayer.sortableChildren = true
      viewport.addChild(cityLayer)
      cityLayer.addChild(createGroundGrid())

      const spriteMap = new Map<string, SpriteEntry>()
      props.buildings.forEach((building) => {
        const entry = createBuildingSprite(building, props.onHover, props.onSelect)
        cityLayer.addChild(entry.wrapper)
        spriteMap.set(building.id, entry)
      })
      spriteMapRef.current = spriteMap

      resizeObserver = new ResizeObserver(() => {
        if (!hostRef.current) return
        viewport.resize(hostRef.current.clientWidth, hostRef.current.clientHeight, WORLD_WIDTH, WORLD_HEIGHT)
      })
      resizeObserver.observe(hostRef.current)
    }

    void init()

    return () => {
      mounted = false
      resizeObserver?.disconnect()
      spriteMapRef.current.clear()
      app?.destroy(true, { children: true })
    }
  }, [props.buildings, props.onHover, props.onSelect])

  useEffect(() => {
    spriteMapRef.current.forEach((entry, id) => {
      const isHovered = id === props.hoveredId
      const isSelected = id === props.selectedId
      const active = isHovered || isSelected
      entry.wrapper.scale.set(isSelected ? 1.08 : isHovered ? 1.04 : 1)
      entry.outline.alpha = active ? 1 : entry.building.isLandmark ? 0.45 : 0.14
      entry.wrapper.alpha = active ? 1 : 0.96
    })
  }, [props.hoveredId, props.selectedId])

  return <div ref={hostRef} className="w-full h-full rounded-[28px] overflow-hidden" />
}
