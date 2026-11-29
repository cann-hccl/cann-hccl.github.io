import { mesh } from './mesh.js'
import { ring } from './ring.js'
import { nhr } from './nhr.js'

// 新增算法：在此注册即可（每个算法文件导出 id/name/description/steps 等字段）
export const algorithms = [mesh, ring, nhr]

export const algorithmsById = Object.fromEntries(algorithms.map(a => [a.id, a]))