/**
 * 生成假的"搜索指数"数据，形状模拟真实 Google Search Console 的
 * searchanalytics.query 返回结果（幂律/长尾分布：少数工具曝光量很高，
 * 大部分工具很低甚至为 0），在正式接 GSC 之前用来跑通 Tools City 的
 * 渲染效果。
 *
 * 输出格式和 SKILL.md 第 1.1 节里 fetch-search-metrics.ts 产出的
 * search-metrics.json 完全一致，接真实数据时只要把这个脚本换成真实
 * 脚本、字段不变，前端和渲染层代码不用改一行。
 *
 * 用法：
 *   pnpm tsx scripts/generate-mock-search-metrics.ts
 */
import fs from 'node:fs/promises'
import path from 'node:path'

// ---- 可复现的伪随机数生成器（同一个 seed 每次跑结果一致，方便对比效果） ----
function mulberry32(seed: number) {
  return function () {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = mulberry32(20260715) // seed 随便定，改这个数字能换一批不同的假数据

// ---- 你的工具清单占位 ----
// 正式接入时把这段换成 `import { tools } from '../src/data/tools'`，
// 字段对齐 SKILL.md 里的 ToolMeta（id / name / category / pageUrl 等）。
// 这里先按 mika-development-tools 常见的工具类型造一批有代表性的样本。
interface MockTool {
  id: string
  name: string
  category: 'format' | 'convert' | 'generate' | 'encode' | 'design' | 'text' | 'network' | '3d'
  pinned?: boolean
}

const tools: MockTool[] = [
  { id: 'json-formatter', name: 'JSON Formatter', category: 'format', pinned: true },
  { id: 'json-diff', name: 'JSON Diff', category: 'format' },
  { id: 'yaml-formatter', name: 'YAML Formatter', category: 'format' },
  { id: 'xml-formatter', name: 'XML Formatter', category: 'format' },
  { id: 'sql-formatter', name: 'SQL Formatter', category: 'format' },
  { id: 'css-formatter', name: 'CSS Formatter', category: 'format' },
  { id: 'html-minifier', name: 'HTML Minifier', category: 'format' },
  { id: 'js-beautifier', name: 'JS Beautifier', category: 'format' },
  { id: 'markdown-editor', name: 'Markdown Editor', category: 'text', pinned: true },
  { id: 'diff-checker', name: 'Text Diff Checker', category: 'text' },
  { id: 'word-counter', name: 'Word Counter', category: 'text' },
  { id: 'lorem-ipsum', name: 'Lorem Ipsum Generator', category: 'text' },
  { id: 'case-converter', name: 'Case Converter', category: 'text' },
  { id: 'regex-tester', name: 'Regex Tester', category: 'text', pinned: true },
  { id: 'base64-encode', name: 'Base64 Encoder/Decoder', category: 'encode', pinned: true },
  { id: 'url-encode', name: 'URL Encoder/Decoder', category: 'encode' },
  { id: 'jwt-decoder', name: 'JWT Decoder', category: 'encode', pinned: true },
  { id: 'html-entity', name: 'HTML Entity Encoder', category: 'encode' },
  { id: 'hash-generator', name: 'Hash Generator (MD5/SHA)', category: 'generate' },
  { id: 'uuid-generator', name: 'UUID Generator', category: 'generate' },
  { id: 'password-generator', name: 'Password Generator', category: 'generate' },
  { id: 'qrcode-generator', name: 'QR Code Generator', category: 'generate', pinned: true },
  { id: 'favicon-generator', name: 'Favicon Generator', category: 'generate' },
  { id: 'gitignore-generator', name: '.gitignore Generator', category: 'generate' },
  { id: 'cron-parser', name: 'Cron Expression Parser', category: 'generate' },
  { id: 'timestamp-converter', name: 'Timestamp Converter', category: 'convert', pinned: true },
  { id: 'unit-converter', name: 'Unit Converter', category: 'convert' },
  { id: 'color-converter', name: 'Color Converter (HEX/RGB/HSL)', category: 'convert' },
  { id: 'image-to-base64', name: 'Image to Base64', category: 'convert' },
  { id: 'svg-optimizer', name: 'SVG Optimizer', category: 'convert' },
  { id: 'csv-to-json', name: 'CSV to JSON', category: 'convert' },
  { id: 'markdown-to-html', name: 'Markdown to HTML', category: 'convert' },
  { id: 'color-picker', name: 'Color Picker', category: 'design', pinned: true },
  { id: 'gradient-generator', name: 'CSS Gradient Generator', category: 'design' },
  { id: 'shadow-generator', name: 'CSS Box Shadow Generator', category: 'design' },
  { id: 'palette-generator', name: 'Color Palette Generator', category: 'design' },
  { id: 'contrast-checker', name: 'Contrast Checker', category: 'design' },
  { id: 'ascii-art', name: 'ASCII Art Generator', category: 'design' },
  { id: 'ip-lookup', name: 'IP Address Lookup', category: 'network' },
  { id: 'dns-lookup', name: 'DNS Lookup', category: 'network' },
  { id: 'http-status', name: 'HTTP Status Code Reference', category: 'network' },
  { id: 'user-agent-parser', name: 'User Agent Parser', category: 'network' },
  { id: 'cors-tester', name: 'CORS Tester', category: 'network' },
  { id: 'websocket-tester', name: 'WebSocket Tester', category: 'network' },
  { id: 'bvh-to-vmd', name: 'BVH to VMD Converter', category: '3d' },
  { id: 'mmd-material-preview', name: 'MMD Material Preview', category: '3d' },
  { id: 'gltf-inspector', name: 'glTF Model Inspector', category: '3d' },
  { id: 'threejs-shader-playground', name: 'Three.js Shader Playground', category: '3d' },
]

// ---- 幂律分布生成曝光量：少数头部工具曝光量很高，长尾很低甚至为 0 ----
// 真实 GSC 数据大致就是这个形状：Top 10% 的页面占了 80%+ 的曝光量
function paretoImpressions(rank: number, total: number): number {
  const topImpressions = 8000
  const alpha = 1.15 // 越大长尾衰减越快
  const base = Math.round(topImpressions / Math.pow(rank + 1, alpha))
  // 加一点随机扰动，避免曲线过于"教科书"
  const jitter = 0.7 + rand() * 0.6
  const value = Math.round(base * jitter)
  // 模拟冷启动：约 15% 的工具当前完全没有曝光数据（新上线/未被收录）
  if (rand() < 0.15) return 0
  return Math.max(0, value)
}

function main() {
  // 打乱一下顺序再排名，避免"人工列表顺序"直接决定谁是头部工具
  const shuffled = [...tools].sort(() => rand() - 0.5)

  const metrics = shuffled.map((tool, i) => {
    const impressions = paretoImpressions(i, shuffled.length)
    // CTR 用一个贴近真实网页搜索的区间：2%~9%，工具类"品牌词"搜索通常 CTR 更高一点
    const ctr = impressions > 0 ? 0.02 + rand() * 0.07 : 0
    const clicks = Math.round(impressions * ctr)
    return { id: tool.id, impressions, clicks }
  })

  return { tools, metrics }
}

async function run() {
  const { tools: toolList, metrics } = main()
  const outDir = path.resolve(process.cwd())
  await fs.writeFile(
    path.join(outDir, 'data/mock-tools.json'),
    JSON.stringify(toolList, null, 2),
  )
  await fs.writeFile(
    path.join(outDir, 'data/mock-search-metrics.json'),
    JSON.stringify(metrics, null, 2),
  )
  console.log(`生成完成：${metrics.length} 条工具，${metrics.filter(m => m.impressions === 0).length} 条为零曝光（冷启动样本）`)
}

run()
