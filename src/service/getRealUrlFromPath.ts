import { getVariableNameFromPath } from './getVariableNameFromPath'

export function getRealUrlFromPath(path: Path) {
	if (path.every(([, type]) => !type || type === 'static')) {
		return JSON.stringify('/' + path.map(([name]) => name).join('/'))
	}

	const segments = path.map(([name, type], index) => {
		if (!type || type === 'static') return JSON.stringify(name)

		const variableName = getVariableNameFromPath(path.slice(0, index + 1))
		if (type === 'optionalCatchAll') {
			return `...${variableName}.map(encodeURIComponent)`
		}
		if (type === 'catchAll') {
			return `${variableName}.map(encodeURIComponent).join('/')`
		}
		return `encodeURIComponent(${variableName})`
	})

	return `"/" + [${segments.join(', ')}].join('/')`
}
