import { useEffect, useMemo, useState } from 'react'
import CityStage from './CityStage'
import type { BuildingModel } from './types'
import { useToolsCityData } from './useToolsCityData'

type ToolsCityPageProps = {
  onBack?: () => void
}

function compactNumber(value: number) {
  if (value >= 10000) return `${(value / 10000).toFixed(1)}w`
  if (value >= 1000) return `${(value / 1000).toFixed(1)}k`
  return `${value}`
}

export default function ToolsCityPage(props: ToolsCityPageProps) {
  const { buildings, stats } = useToolsCityData()
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  useEffect(() => {
    if (!selectedId && buildings.length > 0) {
      setSelectedId(buildings[0].id)
    }
  }, [buildings, selectedId])

  const selectedBuilding = useMemo<BuildingModel | null>(() => {
    const activeId = hoveredId ?? selectedId
    if (!activeId) return null
    return buildings.find((item) => item.id === activeId) ?? null
  }, [buildings, hoveredId, selectedId])

  const topLandmarks = useMemo(() => {
    return [...buildings]
      .filter((item) => item.isLandmark)
      .sort((a, b) => b.views - a.views)
      .slice(0, 6)
  }, [buildings])

  return (
    <div className="w-full min-h-screen text-white bg-[radial-gradient(circle_at_top,rgba(80,70,229,0.32),transparent_30%),linear-gradient(180deg,#030712_0%,#081121_45%,#0d172a_100%)]">
      <div className="h-16 px-6 flex items-center justify-between border-b border-white/10 backdrop-blur-sm">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-cyan-400 via-purple-500 to-pink-500 flex items-center justify-center shadow-lg shadow-fuchsia-500/30">
            <span className="text-sm font-black tracking-[0.2em] ml-1">TC</span>
          </div>
          <div className="leading-tight">
            <div className="text-lg font-bold">Tools City</div>
            <div className="text-xs text-white/65">用等距城市重新浏览工具集合</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden md:flex items-center gap-2 text-xs text-white/60">
            <span className="px-2.5 py-1 rounded-full bg-white/8 border border-white/10">拖拽平移</span>
            <span className="px-2.5 py-1 rounded-full bg-white/8 border border-white/10">滚轮缩放</span>
            <span className="px-2.5 py-1 rounded-full bg-white/8 border border-white/10">点击建筑查看</span>
          </div>
          <button
            className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 active:bg-white/20 transition text-sm font-semibold"
            onClick={props.onBack}
          >
            返回导航
          </button>
        </div>
      </div>
      <div className="px-6 py-6">
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
              <div>
                <div className="text-[42px] font-black tracking-wide leading-none">Tools City</div>
                <div className="mt-3 text-white/72 max-w-2xl">
                  当前先基于已有工具分类、标签和热度生成首版城市。高热度工具会成为地标，分类会自动聚成街区。
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                <div className="px-4 py-3 rounded-2xl bg-white/7 border border-white/10 min-w-[120px]">
                  <div className="text-[11px] uppercase tracking-[0.18em] text-white/45">Buildings</div>
                  <div className="mt-1 text-2xl font-bold">{stats.toolCount}</div>
                </div>
                <div className="px-4 py-3 rounded-2xl bg-white/7 border border-white/10 min-w-[120px]">
                  <div className="text-[11px] uppercase tracking-[0.18em] text-white/45">Districts</div>
                  <div className="mt-1 text-2xl font-bold">{stats.categoryCount}</div>
                </div>
                <div className="px-4 py-3 rounded-2xl bg-white/7 border border-white/10 min-w-[120px]">
                  <div className="text-[11px] uppercase tracking-[0.18em] text-white/45">Views</div>
                  <div className="mt-1 text-2xl font-bold">{compactNumber(stats.totalViews)}</div>
                </div>
              </div>
            </div>
            <div className="h-[72vh] min-h-[560px] rounded-[32px] border border-white/10 bg-black/20 shadow-[0_30px_80px_rgba(0,0,0,0.35)] overflow-hidden">
              <CityStage
                buildings={buildings}
                hoveredId={hoveredId}
                selectedId={selectedId}
                onHover={setHoveredId}
                onSelect={(building) => setSelectedId(building.id)}
              />
            </div>
          </div>
          <div className="space-y-5">
            <div className="rounded-[28px] border border-white/10 bg-white/7 backdrop-blur-sm p-5">
              <div className="text-xs uppercase tracking-[0.24em] text-cyan-300/80">当前建筑</div>
              {selectedBuilding ? (
                <div className="mt-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-2xl font-bold">{selectedBuilding.name}</div>
                      <div className="mt-2 text-sm text-white/55">
                        {selectedBuilding.category} / {selectedBuilding.subCategory}
                      </div>
                    </div>
                    <div className="px-3 py-1 rounded-full text-xs font-semibold bg-fuchsia-500/15 text-fuchsia-200 border border-fuchsia-400/20">
                      {selectedBuilding.isLandmark ? '地标建筑' : '普通建筑'}
                    </div>
                  </div>
                  <div className="mt-4 text-sm leading-6 text-white/76">
                    {selectedBuilding.description}
                  </div>
                  <div className="mt-5 grid grid-cols-2 gap-3">
                    <div className="rounded-2xl bg-black/20 border border-white/8 px-4 py-3">
                      <div className="text-[11px] uppercase tracking-[0.18em] text-white/40">Height</div>
                      <div className="mt-1 text-xl font-semibold">{selectedBuilding.height} 层</div>
                    </div>
                    <div className="rounded-2xl bg-black/20 border border-white/8 px-4 py-3">
                      <div className="text-[11px] uppercase tracking-[0.18em] text-white/40">Heat</div>
                      <div className="mt-1 text-xl font-semibold">{compactNumber(selectedBuilding.views)}</div>
                    </div>
                    <div className="rounded-2xl bg-black/20 border border-white/8 px-4 py-3">
                      <div className="text-[11px] uppercase tracking-[0.18em] text-white/40">Likes</div>
                      <div className="mt-1 text-xl font-semibold">{selectedBuilding.likes}</div>
                    </div>
                    <div className="rounded-2xl bg-black/20 border border-white/8 px-4 py-3">
                      <div className="text-[11px] uppercase tracking-[0.18em] text-white/40">Footprint</div>
                      <div className="mt-1 text-xl font-semibold">{selectedBuilding.footprint}x{selectedBuilding.footprint}</div>
                    </div>
                  </div>
                  <div className="mt-5 flex flex-wrap gap-2">
                    {selectedBuilding.tags.length > 0 ? (
                      selectedBuilding.tags.slice(0, 6).map((tag) => (
                        <span
                          key={tag}
                          className="px-2.5 py-1 rounded-full text-xs bg-white/8 border border-white/10 text-white/75"
                        >
                          {tag}
                        </span>
                      ))
                    ) : (
                      <span className="text-sm text-white/45">暂无标签</span>
                    )}
                  </div>
                  <a
                    href={selectedBuilding.url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-5 inline-flex items-center justify-center w-full px-4 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 via-blue-500 to-purple-500 text-sm font-bold hover:brightness-110 transition"
                  >
                    打开工具官网
                  </a>
                </div>
              ) : (
                <div className="mt-4 text-sm text-white/55">移动到建筑上即可查看详细信息。</div>
              )}
            </div>

            <div className="rounded-[28px] border border-white/10 bg-white/7 backdrop-blur-sm p-5">
              <div className="flex items-center justify-between">
                <div className="text-xs uppercase tracking-[0.24em] text-amber-300/80">城市地标</div>
                <div className="text-xs text-white/45">{stats.landmarkCount} 个</div>
              </div>
              <div className="mt-4 space-y-3">
                {topLandmarks.map((item, index) => (
                  <button
                    key={item.id}
                    className={`w-full text-left rounded-2xl border px-4 py-3 transition ${
                      item.id === selectedId
                        ? 'border-cyan-300/40 bg-cyan-300/10'
                        : 'border-white/8 bg-black/15 hover:bg-white/8'
                    }`}
                    onClick={() => setSelectedId(item.id)}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">
                          {index + 1}. {item.name}
                        </div>
                        <div className="mt-1 text-xs text-white/50 truncate">
                          {item.category} / {item.subCategory}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-semibold">{compactNumber(item.views)}</div>
                        <div className="text-[11px] text-white/40">{item.height} 层</div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
            </div>
          </div>
      </div>
    </div>
  )
}
