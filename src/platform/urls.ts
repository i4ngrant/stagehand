// Media in the web version lives in the browser (IndexedDB) instead of on disk.
// Its "path" looks like web:<id>/<filename>; this maps those paths to playable blob URLs.

export const WEB_PREFIX = 'web:'
export const isWebPath = (p: string) => p.startsWith(WEB_PREFIX)

const urls = new Map<string, string>()
export const webUrl = (path: string) => urls.get(path) ?? null
export const setWebUrl = (path: string, url: string) => urls.set(path, url)
