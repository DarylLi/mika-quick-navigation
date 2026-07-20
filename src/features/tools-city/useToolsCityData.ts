import { useMemo } from "react";
import toolsData from "../../../tools.json";
import type { BuildingModel, RawTool } from "./types";
import { layoutCity } from "./utils/layoutCity";

const categoryColorMap: Record<string, string> = {
  AI工具: "violet",
  开发工具: "emerald",
  设计工具: "pink",
  测试工具: "amber",
  办公神器: "sky",
  站长工具: "cyan",
  企业服务: "indigo",
  文件工具: "orange",
  "3D项目": "fuchsia",
  视频工具: "rose",
};

const paletteMap: Record<string, { top: number; left: number; right: number }> =
  {
    violet: { top: 0xa78bfa, left: 0x7c3aed, right: 0x6d28d9 },
    emerald: { top: 0x34d399, left: 0x10b981, right: 0x059669 },
    pink: { top: 0xf472b6, left: 0xec4899, right: 0xdb2777 },
    amber: { top: 0xfbbf24, left: 0xf59e0b, right: 0xd97706 },
    sky: { top: 0x38bdf8, left: 0x0ea5e9, right: 0x0284c7 },
    cyan: { top: 0x22d3ee, left: 0x06b6d4, right: 0x0891b2 },
    indigo: { top: 0x818cf8, left: 0x6366f1, right: 0x4f46e5 },
    orange: { top: 0xfb923c, left: 0xf97316, right: 0xea580c },
    fuchsia: { top: 0xe879f9, left: 0xd946ef, right: 0xc026d3 },
    rose: { top: 0xfb7185, left: 0xf43f5e, right: 0xe11d48 },
  };

export function getPalette(colorScheme: string) {
  return paletteMap[colorScheme] ?? paletteMap.violet;
}

function normalizeTools() {
  const rawTools = toolsData as RawTool[];
  return rawTools.filter((item) => item.is_active);
}

function splitTags(value?: string) {
  if (!value) return [];
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function toBuilding(
  raw: RawTool,
  rank: number,
): Omit<BuildingModel, "gridX" | "gridY"> {
  const views = raw.views ?? 0;
  const likes = raw.likes_count ?? 0;
  const tags = splitTags(raw.tags);
  const colorScheme =
    categoryColorMap[raw.parent_category_name ?? ""] ?? "violet";
  const isLandmark = rank < 12 || views > 1000;
  const height = Math.max(
    3,
    Math.min(16, Math.round(3 + Math.log2(views + 1) * 1.25 + likes * 0.35)),
  );

  return {
    id: `tool-${raw.id}`,
    toolId: raw.id,
    name: raw.name,
    description: raw.description ?? "暂无描述",
    category: raw.parent_category_name ?? "未分类",
    subCategory: raw.sub_category_name ?? "未分类",
    tags,
    url: raw.url ?? "#",
    icon: raw.icon ?? raw.logo,
    views,
    likes,
    height: isLandmark ? Math.max(height, 10) : height,
    glowLevel: Math.min(1, likes > 0 ? likes / 20 : views / 5000),
    footprint: tags.length >= 3 || views > 1500 ? 2 : 1,
    isLandmark,
    colorScheme,
  };
}

export function useToolsCityData() {
  return useMemo(() => {
    const tools = normalizeTools()
      .sort((a, b) => (b.views ?? 0) - (a.views ?? 0))
      .map((tool, index) => toBuilding(tool, index));

    const buildings = layoutCity(tools);
    const totalViews = buildings.reduce((sum, item) => sum + item.views, 0);
    const categoryCount = new Set(buildings.map((item) => item.category)).size;
    const landmarkCount = buildings.filter((item) => item.isLandmark).length;

    return {
      buildings,
      stats: {
        toolCount: buildings.length,
        categoryCount,
        landmarkCount,
        totalViews,
      },
    };
  }, []);
}
