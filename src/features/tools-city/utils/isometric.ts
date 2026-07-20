export const TILE_W = 64
export const TILE_H = 32
export const FLOOR_HEIGHT = 10

export function gridToScreen(col: number, row: number) {
  return {
    x: (col - row) * (TILE_W / 2),
    y: (col + row) * (TILE_H / 2),
  }
}

