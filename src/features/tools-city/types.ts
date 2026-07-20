export type RawTool = {
  id: number
  name: string
  description?: string
  url?: string
  icon?: string
  logo?: string
  tags?: string
  views?: number
  likes_count?: number
  is_active?: boolean
  parent_category_name?: string
  sub_category_name?: string | null
}

export type BuildingFootprint = 1 | 2

export type BuildingModel = {
  id: string
  toolId: number
  name: string
  description: string
  category: string
  subCategory: string
  tags: string[]
  url: string
  icon?: string
  views: number
  likes: number
  height: number
  glowLevel: number
  footprint: BuildingFootprint
  isLandmark: boolean
  gridX: number
  gridY: number
  colorScheme: string
}

