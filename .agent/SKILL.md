---
name: tools-city
description: 将 mika-quick-navigation 工具集改造为「Tools City」扁平 2.5D 等距城市可视化功能，使用 PixiJS(WebGL Canvas 渲染引擎)而非纯 CSS 实现建筑与场景。参考 git-city（数据指标→建筑高度/外观）与 saascity.io（Canvas 图层渲染、等距网格、缩放/小地图交互）。当用户提到"工具城市"、"tools-city"、"等距可视化"、"用建筑展示工具数据"时使用本 skill。
---

# Tools City — 扁平 2.5D 等距工具城市可视化（Canvas 渲染方案）

## 0. 结论先行：渲染技术选型

上一版把 saascity.io 的效果误判为纯 CSS `clip-path`，但仔细看缩放表现——边缘抗锯齿稳定、发光描边是均匀的 shader 质感、大量图层同时平移不掉帧——**这是 Canvas/WebGL 渲染引擎的特征**，不是 DOM。纠正结论：

**不用纯 CSS/DOM 画建筑，改用 Canvas 图层 + 轻量 2D 渲染引擎。** 但也不需要像 git-city 那样上 Three.js 做真 3D 几何体——saascity 的"建筑"本质还是**贴图精灵（sprite）**，只是画在 canvas 里而不是 DOM 里，靠等距坐标摆放位置、靠 sprite 高度/贴图变化模拟楼层。

### 技术选型对比

| 方案 | 说明 | 适用场景 |
|---|---|---|
| **PixiJS**（推荐） | WebGL/WebGPU 2D 渲染引擎，sprite batching、内置滤镜（发光/描边）、生态成熟 | 建筑数量多、需要发光特效、缩放/平移流畅度要求高——你的场景首选 |
| **Konva.js** | Canvas2D 场景图库，API 比原生 Canvas 友好，但没有 WebGL 加速 | 建筑数量少（几十个）、不想引入 WebGL 依赖时的轻量备选 |
| **原生 Canvas2D 手写** | 零依赖，全手动管理绘制/坐标/事件命中 | 只有极端 bundle size 限制时才考虑，开发成本高，不推荐 |

结论：**用 PixiJS + pixi-viewport（官方生态的缩放/平移/惯性拖拽插件）**。PixiJS 是 sprite-based 2D 引擎，不是 Three.js 那种要管理真实几何体/光照的 3D 引擎，学习成本和 git-city 的 Three.js 方案不是一个量级，符合你"避免 3D 渲染精度带来性能问题"的初衷。

---

## 1. 数据 → 视觉的映射设计（不变）

这部分和渲染技术无关，先定义清楚指标：

| 数据维度 | 视觉映射 | 说明 |
|---|---|---|
| Search Console 曝光量（impressions） | 建筑高度（对数缩放） | `height = baseFloors + Math.log2(impressions + 1) * unitFloors`，来源见第 1.1 节，不再做客户端埋点 |
| 工具分类（category） | 建筑贴图配色（色阶） | 每个分类一套配色 token，用于生成贴图时上色 |
| Search Console 点击量（clicks） | 窗户发光强度 | 点击量相对曝光量的占比（近似 CTR）越高，窗户越亮，代表"搜到就点"的真实吸引力 |
| 置顶 / 精选工具 | 地标建筑（Landmark） | 靠近网格中心，体量更大，常驻 GlowFilter 描边——这个字段继续手动维护即可，不依赖外部数据 |
| 标签数量 / 功能复杂度 | 建筑占地格数（1x1 / 2x1 / 2x2） | 复杂工具占用更宽的地基 |
| 新增工具 / 无检索数据 | 建造入场动画 + 保底高度 | 用 pixi-ease 或 GSAP 让高度从 0 长到目标值；曝光量为 0 时给一个保底楼层数，见第 1.2 节冷启动说明 |

```ts
// composables/useCityData.ts
export interface ToolMeta {
  id: string
  name: string
  category: string
  icon: string
  pageUrl: string   // 该工具在站内对应的独立 URL，用于匹配 GSC 数据，见 1.1 节
  pinned: boolean
  tags: string[]
}

// 构建时脚本产出的静态数据，见第 1.1 节，运行时直接 import，不发起网络请求
export interface SearchMetric {
  id: string
  impressions: number
  clicks: number
}

export interface BuildingModel {
  id: string
  gridX: number
  gridY: number
  footprint: 1 | 2
  height: number        // 楼层数，决定贴图高度
  colorScheme: string   // category 映射的配色 token
  glowLevel: number     // 0~1，由 clicks/impressions 近似 CTR 计算
  isLandmark: boolean
  icon: string
}

const FALLBACK_FLOORS = 3 // 冷启动/零曝光保底楼层数，见 1.2 节

export function toolToBuilding(
  t: ToolMeta,
  metric: SearchMetric | undefined,
): Omit<BuildingModel, 'gridX' | 'gridY'> {
  const impressions = metric?.impressions ?? 0
  const clicks = metric?.clicks ?? 0
  const height = impressions > 0
    ? Math.round(2 + Math.log2(impressions + 1) * 1.6)
    : FALLBACK_FLOORS
  const ctr = impressions > 0 ? clicks / impressions : 0

  return {
    id: t.id,
    icon: t.icon,
    footprint: t.tags.length > 4 ? 2 : 1,
    height: t.pinned ? Math.max(height, 10) : height,
    colorScheme: categoryColorMap[t.category] ?? 'default',
    glowLevel: Math.min(1, ctr * 4), // CTR 一般个位数百分比，乘个系数让差异肉眼可辨
    isLandmark: t.pinned,
  }
}
```

### 1.1 数据来源：Google Search Console 检索指标

先澄清一个容易搞混的点：GSC 的 `searchanalytics.query` 返回的是**你自己网站的页面在 Google 搜索结果里的曝光/点击**（也就是有人搜了某个词、Google 把你的页面显示出来了/点进来了），**不是"这个词全网被搜索了多少次"**——那是 Google Trends 或 Ads 的 Keyword Planner 管的事，GSC 拿不到。这个区分很重要，直接决定了这套方案能不能用：

**前提条件：每个工具需要一个独立可被索引的 URL**（比如 `/tools/notion`、`/#/tool/figma` 且做了 SSR/预渲染让 Google 能抓到），GSC 才能按 `page` 维度把数据拆到具体工具上。如果所有工具都挂在同一个首页、靠 JS 动态渲染卡片，GSC 只能给你整个首页一条聚合数据，没法区分是哪个工具带来的曝光——这种情况下退化方案是用 `dimensions: ['query']` 做关键词文本和工具名的模糊匹配，但准确度会打折扣（比如搜"这个人的公司叫 Notion 吗"也会匹配到"Notion"）。**建议优先给每个工具做独立路由**，这个投入不大，还顺带对 SEO 有好处。

**不要真的对每个工具循环调用 API**——GSC 一次 `dimensions: ['page']` 查询就能拿回全站所有页面的数据（默认按点击量排序、单次最多 25000 行），本地按 URL 做一次 map 匹配即可，比逐个工具发请求更省配额、更快：

```ts
// scripts/fetch-search-metrics.ts —— 构建时脚本，不在浏览器里跑
import { google } from 'googleapis'
import fs from 'node:fs/promises'
import { tools } from '../src/data/tools' // 你现有的工具清单

const SITE_URL = 'sc-domain:your-domain.com' // 或完整带协议的 URL，取决于你在 GSC 里验证的属性类型

async function main() {
  const auth = new google.auth.OAuth2(
    process.env.GSC_CLIENT_ID,
    process.env.GSC_CLIENT_SECRET,
  )
  auth.setCredentials({ refresh_token: process.env.GSC_REFRESH_TOKEN })
  const searchconsole = google.searchconsole({ version: 'v1', auth })

  const end = new Date(Date.now() - 3 * 86400000)      // GSC 数据有 2~3 天延迟
  const start = new Date(end.getTime() - 90 * 86400000) // 取 90 天，样本量太小会全是 0

  const { data } = await searchconsole.searchanalytics.query({
    siteUrl: SITE_URL,
    requestBody: {
      startDate: start.toISOString().slice(0, 10),
      endDate: end.toISOString().slice(0, 10),
      dimensions: ['page'],
      rowLimit: 25000,
    },
  })

  const byPage = new Map<string, { clicks: number; impressions: number }>()
  for (const row of data.rows ?? []) {
    byPage.set(row.keys![0], { clicks: row.clicks ?? 0, impressions: row.impressions ?? 0 })
  }

  const metrics = tools.map(t => {
    const stat = byPage.get(t.pageUrl)
    return { id: t.id, impressions: stat?.impressions ?? 0, clicks: stat?.clicks ?? 0 }
  })

  await fs.writeFile('src/data/search-metrics.json', JSON.stringify(metrics, null, 2))
}

main()
```

认证方式两选一：
- **服务账号（推荐用于自动化）**：在 Google Cloud 建一个服务账号，把它的邮箱地址以"受限用户"身份加进 Search Console 属性的用户权限里，脚本用服务账号密钥直接认证，不需要人工授权流程，适合放进 CI
- **OAuth installed app flow**：本地跑一次授权拿到 `refresh_token`，存进 CI 的 secret（`GSC_CLIENT_ID` / `GSC_CLIENT_SECRET` / `GSC_REFRESH_TOKEN`），后续脚本用这个 refresh token 换 access token

调度上不需要每天跑（GSC 数据本来就有 2~3 天延迟，日环比意义不大），**用 GitHub Actions 配一个每周一次的 cron**，跑完把 `search-metrics.json` commit 回仓库或作为构建产物，Tools City 前端**始终从这个静态 JSON 读数据，运行时不发起任何 GSC 请求**——OAuth 凭据也就完全不用出现在浏览器端，这个口子比之前讨论的 localStorage 埋点更安全，也确实不需要你额外埋点。

```yaml
# .github/workflows/fetch-search-metrics.yml
on:
  schedule:
    - cron: '0 3 * * 1'   # 每周一
  workflow_dispatch: {}    # 也支持手动触发
jobs:
  fetch:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - run: pnpm install
      - run: pnpm tsx scripts/fetch-search-metrics.ts
        env:
          GSC_CLIENT_ID: ${{ secrets.GSC_CLIENT_ID }}
          GSC_CLIENT_SECRET: ${{ secrets.GSC_CLIENT_SECRET }}
          GSC_REFRESH_TOKEN: ${{ secrets.GSC_REFRESH_TOKEN }}
      - run: git add src/data/search-metrics.json && git commit -m "chore: update search metrics" && git push
```

### 1.2 冷启动风险：新站/低曝光怎么办

要坦率地说清楚一个风险：如果站点目前搜索曝光量还很小（工具集类站点起步阶段很常见），大部分工具第一次拉取到的 `impressions` 会是 0，城市会呈现"少数几栋楼、一片空地"的样子，观感反而不如手动权重。应对方式已经写进上面的 `toolToBuilding`：**曝光量为 0 时给保底楼层数（`FALLBACK_FLOORS`），而不是高度归零**，视觉上不会太难看，等数据攒够几个月后，`impressions` 慢慢把保底值"顶"上去，城市会自然生长——这个渐进过程本身也是个不错的产品叙事（"这是一个会随搜索热度生长的城市"）。

### 1.3 接入 GSC 之前：先用假数据把渲染跑起来

GSC 集成（服务账号、CI 定时任务）不用现在就做，可以先专注把第 4 节的渲染管线跑通。`scripts/generate-mock-search-metrics.ts` 生成一批**幂律分布**的假曝光/点击数据（少数工具曝光量很高，长尾很低，约 15% 为 0——刻意模拟真实 GSC 数据和冷启动场景），输出格式和真实脚本产出的 `search-metrics.json` **字段完全一致**，渲染层代码不用感知数据来源，接真实数据时只要把这一个脚本换掉：

```bash
pnpm add -D tsx
pnpm tsx scripts/generate-mock-search-metrics.ts
# 生成 data/mock-tools.json 和 data/mock-search-metrics.json
```

脚本里的 48 个工具是按 mika-development-tools 常见类型（格式化/编码/生成/转换/设计/网络/3D）造的占位样本，正式接入时把 `tools` 数组换成你项目里真实的工具清单（保留 `id/category/pinned` 字段结构即可）。用固定 seed（`mulberry32(20260715)`）保证同一批假数据可复现，方便你反复调整 `toolToBuilding` 里的高度公式、对比调参前后的城市观感；想要不同的分布，改 seed 数字重新跑一遍就行。

---

## 2. 等距投影数学（不变）

```ts
// utils/isometric.ts
export const TILE_W = 64
export const TILE_H = 32

export function gridToScreen(col: number, row: number) {
  return {
    x: (col - row) * (TILE_W / 2),
    y: (col + row) * (TILE_H / 2),
  }
}

export function screenToGrid(x: number, y: number) {
  const col = (x / (TILE_W / 2) + y / (TILE_H / 2)) / 2
  const row = (y / (TILE_H / 2) - x / (TILE_W / 2)) / 2
  return { col: Math.round(col), row: Math.round(row) }
}
```

Pixi 场景里点击/hover 建筑不需要手动反算——PixiJS 的事件系统会直接命中 sprite（`eventMode: 'static'` + `pointertap`），`screenToGrid` 只在做"点击空地/小地图跳转"这类没有具体 sprite 的场景下才用得上。

---

## 3. 网格布局算法（不变）

```ts
// utils/cityLayout.ts
export function layoutCity(buildings: Omit<BuildingModel, 'gridX' | 'gridY'>[]): BuildingModel[] {
  const occupied = new Set<string>()
  const placed: BuildingModel[] = []
  const sorted = [...buildings].sort((a, b) => Number(b.isLandmark) - Number(a.isLandmark))

  for (const b of sorted) {
    const pos = findNextFreeSpot(occupied, b.footprint)
    occupied.add(cellKey(pos.col, pos.row))
    if (b.footprint === 2) {
      occupied.add(cellKey(pos.col + 1, pos.row))
      occupied.add(cellKey(pos.col, pos.row + 1))
      occupied.add(cellKey(pos.col + 1, pos.row + 1))
    }
    placed.push({ ...b, gridX: pos.col, gridY: pos.row })
  }
  return placed
}
```

分类相同的工具在排序阶段聚簇（先按 category 分组，组内再螺旋摆放），自然形成"街区分区"效果。这一层是纯数据计算，和渲染引擎完全解耦，方便单测。

---

## 4. PixiJS 场景搭建

### 4.1 应用初始化 + 视口

```ts
// composables/useCityEngine.ts
import { Application, Container } from 'pixi.js'
import { Viewport } from 'pixi-viewport'

export async function createCityEngine(container: HTMLElement) {
  const app = new Application()
  await app.init({
    resizeTo: container,
    backgroundAlpha: 0,
    antialias: true,
    resolution: Math.min(window.devicePixelRatio, 2), // 高分屏限制，避免纹理过大
  })
  container.appendChild(app.canvas)

  const viewport = new Viewport({
    screenWidth: app.screen.width,
    screenHeight: app.screen.height,
    worldWidth: 4000,
    worldHeight: 4000,
    events: app.renderer.events,
  })
  app.stage.addChild(viewport)

  viewport
    .drag()
    .pinch()
    .wheel()
    .decelerate()
    .clampZoom({ minScale: 0.4, maxScale: 2.5 })

  const cityLayer = new Container()
  cityLayer.sortableChildren = true // 靠 zIndex 做等距深度排序
  viewport.addChild(cityLayer)

  return { app, viewport, cityLayer }
}
```

`resizeTo` + `resolution` 组合是 Pixi 在移动端保持清晰度又不炸显存的标准做法，别忘了限制 `resolution` 上限（比如 2），否则 4K 高刷屏上纹理会大到拖垮低端 GPU。

### 4.2 建筑贴图：烘焙缓存，而不是每帧现画

不要用 `Graphics` 每帧画三个面——正确做法是**按 `(colorScheme, height)` 组合生成一次贴图并缓存**，后续所有同规格建筑复用同一张 `Texture`，Pixi 的 batch renderer 会自动合批，这是保证几百栋楼同屏流畅的关键：

```ts
// utils/buildingTexture.ts
import { Application, Graphics, Texture } from 'pixi.js'

const textureCache = new Map<string, Texture>()

export function getBuildingTexture(app: Application, colorScheme: string, height: number): Texture {
  const key = `${colorScheme}-${height}`
  if (textureCache.has(key)) return textureCache.get(key)!

  const colors = colorSchemes[colorScheme]
  const floorH = 8
  const h = height * floorH
  const g = new Graphics()

  // 顶面（菱形）
  g.poly([32, -h, 64, -h + 16, 32, -h + 32, 0, -h + 16]).fill(colors.top)
  // 左侧面
  g.poly([0, 16 - h, 32, 32 - h, 32, 48, 0, 32]).fill(colors.left)
  // 右侧面
  g.poly([32, 32 - h, 64, 16 - h, 64, 32, 32, 48]).fill(colors.right)

  const texture = app.renderer.generateTexture(g)
  g.destroy()
  textureCache.set(key, texture)
  return texture
}
```

图标单独作为一个小 `Sprite` 叠加在顶面（不同工具即使高度/配色相同，图标也不同，不能一起烘焙进主体贴图）。

### 4.3 建筑精灵与深度排序

```ts
// utils/buildingSprite.ts
import { Container, Sprite, Assets } from 'pixi.js'
import { gridToScreen } from './isometric'

export function createBuildingSprite(app: Application, model: BuildingModel): Container {
  const wrapper = new Container()
  const body = new Sprite(getBuildingTexture(app, model.colorScheme, model.height))
  const icon = new Sprite(Assets.get(model.icon))
  icon.anchor.set(0.5)
  icon.position.set(32, -model.height * 8 - 8)
  icon.scale.set(0.4)

  wrapper.addChild(body, icon)

  const { x, y } = gridToScreen(model.gridX, model.gridY)
  wrapper.position.set(x, y)
  wrapper.zIndex = model.gridX + model.gridY // 等距深度排序：越靠右下越晚绘制

  wrapper.eventMode = 'static'
  wrapper.cursor = 'pointer'
  wrapper.hitArea = new Rectangle(0, -model.height * 8 - 16, 64, model.height * 8 + 48)

  return wrapper
}
```

`zIndex = gridX + gridY` 是等距城市的标准画家算法（painter's algorithm）：格子和（对角线距离）越大，说明离摄像机越"近"（在屏幕上越靠下），要后绘制才能正确遮挡前面的楼。地标建筑（`isLandmark`）额外挂 `GlowFilter`（来自 `pixi-filters`），用 GPU 滤镜实现常驻发光描边，比 CSS box-shadow 便宜得多。

### 4.4 缩放/平移/小地图

平移缩放直接交给 `pixi-viewport`，不用自己写手势逻辑（上一版 CSS 方案里手撸的 `useZoomPan` 可以整个丢掉）：

```ts
viewport.on('zoomed', () => syncMinimapViewbox())
viewport.on('moved', () => syncMinimapViewbox())
```

小地图用**第二个更小的 PixiJS `Container`**渲染一份简化场景（每栋楼画成一个纯色小方块，不加载图标贴图），叠加一个半透明矩形表示当前视口范围，随上面两个事件同步位置。数据量小、纯装饰性，不需要每帧刷新，只在 `moved`/`zoomed` 事件触发时更新即可。

---

## 5. 交互细节

- **hover**：`pointerover`/`pointerout` 切换 `OutlineFilter`（`pixi-filters`），弹出信息卡——信息卡文字用 **DOM 元素**叠加在 canvas 上方定位（`viewport.toScreen(worldX, worldY)` 换算屏幕坐标），文字排版/换行交给浏览器原生渲染，不要在 canvas 里画文字，这样能保证清晰度和 i18n 排版正确
- **点击**：`pointertap` 事件触发路由跳转/打开工具面板
- **搜索定位**：计算目标坐标后调用 `viewport.animate({ position: {x, y}, scale, time: 500, ease: 'easeInOutSine' })`，pixi-viewport 自带缓动动画 API，不用自己写 tween
- **Top5 榜单 / 人口计数器**：这两块是纯信息展示，直接用 **DOM/Vue 组件**做成浮层叠在 canvas 容器外层，不需要进 Pixi 场景——canvas 只负责"城市"本身，UI chrome（顶部栏、侧边榜单、搜索框、小地图容器）继续用 Vue 组件，这也是 saascity 页面本身的做法（顶部搜索框、Population 计数器明显是 DOM）

**分层原则：城市场景（建筑、地面、车辆装饰）用 Pixi canvas；文字密集、需要无障碍访问、需要原生表单交互的 UI chrome 用 DOM。** 两者靠一个坐标换算函数（`viewport.toScreen`）桥接，不要试图把所有东西都塞进 canvas。

---

## 6. Vue3 集成方式

Pixi 的对象树（`Application`/`Container`/`Sprite`）不需要、也不应该放进 Vue 的响应式系统（会被 Proxy 包裹后拖慢渲染，且 Pixi 内部有自己的 ticker 循环）。用一个 composable 管理 Pixi 生命周期，Vue 组件只负责挂载容器和转发数据：

```vue
<!-- components/CityStage.vue -->
<template>
  <div ref="stageEl" class="city-stage" />
  <HoverCard v-if="hovered" :model="hovered" :style="cardStyle" />
</template>

<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, shallowRef } from 'vue'
import { createCityEngine } from '@/composables/useCityEngine'
import { toolToBuilding } from '@/composables/useCityData'
import { layoutCity } from '@/utils/cityLayout'
import { createBuildingSprite } from '@/utils/buildingSprite'

const stageEl = ref<HTMLElement | null>(null)
const hovered = shallowRef<BuildingModel | null>(null)
let engine: Awaited<ReturnType<typeof createCityEngine>> | null = null

onMounted(async () => {
  engine = await createCityEngine(stageEl.value!)
  const buildings = layoutCity(props.tools.map(toolToBuilding))
  for (const model of buildings) {
    const sprite = createBuildingSprite(engine.app, model)
    sprite.on('pointerover', () => (hovered.value = model))
    sprite.on('pointerout', () => (hovered.value = null))
    sprite.on('pointertap', () => emit('open', model))
    engine.cityLayer.addChild(sprite)
  }
})

onBeforeUnmount(() => engine?.app.destroy(true, { children: true, texture: true }))
</script>
```

`app.destroy(true, { texture: true })` 一定要在组件卸载时调用，否则 WebGL 上下文和贴图不会释放，路由反复进出会造成显存泄漏——这是 Pixi 集成里最容易踩的坑。

### 路由级懒加载

PixiJS 打包体积不小（核心 + `pixi-viewport` + `pixi-filters` 大约几百 KB），不能让工具箱首页背这个包体。用动态 import 让 Tools City 只在真正进入这个视图时才加载：

```ts
const ToolsCity = () => import('@/features/tools-city/CityStage.vue')
```

---

## 7. 性能要点

1. **贴图复用**（第 4.2 节）是最重要的一条：相同 `(colorScheme, height)` 只生成一次纹理，几百栋楼复用同一批贴图，Pixi 自动合批渲染
2. **视口剔除**：`pixi-viewport` 配合 `@pixi/culling` 或手写一个基于 `getVisibleBounds()` 的简单剔除——建筑数超过几百个之后再引入，120 个量级完全不需要
3. **`resolution` 上限**：初始化时 clamp 到 2，避免高分屏拖累 GPU
4. **静态背景层缓存**：地面网格、装饰性道路如果不随数据变化，画一次后用 `RenderTexture` 缓存成一张大背景图，不要每帧重绘网格线
5. **发光滤镜适度使用**：`GlowFilter` 是逐像素 shader，只给地标建筑和当前 hover 的建筑常驻开启，不要给全部楼体常驻发光

---

## 8. 建议依赖与目录结构

```bash
pnpm add pixi.js pixi-viewport pixi-filters
```

```
src/features/tools-city/
├── CityStage.vue            # 顶层容器：挂载 canvas、桥接 Vue UI chrome
├── components/
│   ├── HoverCard.vue        # DOM 悬浮信息卡
│   ├── Minimap.vue          # 小地图（可用 Pixi 或轻量 SVG）
│   ├── TopList.vue          # Top5 榜单（纯 DOM）
│   └── SearchBar.vue        # 搜索定位输入框（纯 DOM）
├── composables/
│   ├── useCityEngine.ts     # 第4.1节：Application + Viewport 生命周期
│   ├── useCityData.ts       # 第1节：工具元数据 → BuildingModel
│   └── useCitySearch.ts     # viewport.animate 定位飞行
├── utils/
│   ├── isometric.ts         # 第2节：投影公式
│   ├── cityLayout.ts        # 第3节：布局算法
│   ├── buildingTexture.ts   # 第4.2节：贴图烘焙与缓存
│   └── buildingSprite.ts    # 第4.3节：精灵创建与深度排序
├── theme/
│   └── categoryColors.ts    # 分类 → 三色阶配色表
└── index.ts
```

---

## 9. 实施步骤 Checklist

1. [ ] 确认每个工具是否有独立可索引 URL（第1.1节前提条件），没有的话先补路由，否则 GSC 数据没法按工具拆分
2. [ ] 在 Search Console 里加服务账号为受限用户，跑通 `fetch-search-metrics.ts` 本地拉一次数据，确认 `search-metrics.json` 里有非零值（新站可能大部分是 0，属正常，见第1.2节）
3. [ ] 配好 GitHub Actions 每周定时任务 + secrets
4. [ ] 引入 `pixi.js` / `pixi-viewport` / `pixi-filters`，做一个空场景 + 一个测试 sprite 验证初始化/销毁流程无内存泄漏（反复挂载卸载组件，观察 devtools memory）
2. [ ] 实现 `isometric.ts` 投影公式，写单测验证坐标换算
3. [ ] 实现 `cityLayout.ts` 螺旋布局，用 mock 数据验证不重叠、分区聚簇合理
4. [ ] 实现 `buildingTexture.ts` 贴图烘焙，先跑通一栋楼的高度/配色公式观感
5. [ ] 实现 `buildingSprite.ts`，接入 `zIndex` 深度排序，验证前后楼遮挡关系正确
6. [ ] 接入 `pixi-viewport` 的 `drag/pinch/wheel/decelerate`，验证移动端手势
7. [ ] 接入真实工具数据，跑通 120+ 工具的完整场景，检查帧率（尤其是中端安卓机）
8. [ ] 加 hover 卡片（DOM 叠加定位）/ 点击跳转 / 搜索定位动画 / Top5 榜单
9. [ ] 加地标建筑 `GlowFilter` + 新建筑入场动画
10. [ ] 补 `onBeforeUnmount` 里的 `app.destroy` 释放逻辑，做路由反复进出的内存泄漏回归测试
11. [ ] 视口剔除只在验证到实际卡顿（多半是 300+ 建筑之后）再做

---

## 10. 与 git-city / saascity 的取舍对照表

| 维度 | git-city（参考） | saascity.io（参考） | Tools City（本方案） |
|---|---|---|---|
| 渲染技术 | Three.js / 真 3D 几何体 | Canvas 图层，疑似 Pixi 类 2D 引擎 | PixiJS（sprite-based 2D 引擎，非真 3D） |
| 建筑实现 | 3D mesh + 材质 + 光照 | 烘焙贴图 sprite | 烘焙贴图 sprite（第4.2节，可复用同规格贴图） |
| 数据来源 | GitHub 提交/文件 | 人工提交的产品链接 | GSC 曝光/点击量（构建时脚本拉取）+ 手动置顶字段 |
| 建筑高度含义 | 文件大小/提交量 | 无明确规则，偏装饰 | 曝光量（log 缩放，零曝光保底）+ 置顶加权 |
| 缩放/平移 | 3D 相机飞行 | Canvas viewport 变换 | `pixi-viewport`（drag/pinch/wheel/decelerate 全套） |
| UI chrome（文字/表单） | 游戏化 HUD | 明显是 DOM（搜索框、计数器） | DOM/Vue 组件，与 canvas 分层桥接 |
| 性能策略 | LOD + instanced mesh | 未知，推测 sprite batching | 贴图缓存复用 + resolution clamp + 按需视口剔除 |
