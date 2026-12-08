import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { resolve, extname } from 'node:path'
// 僅供 Node 原生測試載入 Vite 的 @ alias，不影響正式建置。
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const path = resolve('src', specifier.slice(2))
      return nextResolve(pathToFileURL(extname(path) ? path : `${path}.js`).href, context)
    }
    if (specifier.startsWith('.') && !extname(specifier)) return nextResolve(`${specifier}.js`, context)
    return nextResolve(specifier, context)
  },
})
