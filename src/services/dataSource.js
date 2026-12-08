const configuredSource = import.meta.env?.VITE_DATA_SOURCE ?? 'mock'

export function selectProvider(providers, source = configuredSource) {
  if (!Object.hasOwn(providers, source)) throw new Error(`不支援的資料來源：${source}`)
  return providers[source]
}
