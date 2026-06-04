import { getVariableNameFromPath } from './getVariableNameFromPath'

export function getRealUrlFromPath(path: Path) {
	let hasParams = false
	const url = path
		.map(([name, type], index) => {
			if (!type || type === 'static') {
				return name
			}

			hasParams = true
			const variableName = getVariableNameFromPath(path.slice(0, index + 1))
			return type === 'catchAll' || type === 'optionalCatchAll'
				? `\${${variableName}.join('/')}`
				: `\${${variableName}}`
		})
		.join('/')

	if (!hasParams) return `'/${url}'`

	const optionalCatchAllIndex = path.findIndex(
		([, type]) => type === 'optionalCatchAll',
	)

	if (optionalCatchAllIndex === -1) {
		return '`/' + url + '`'
	}

	const optionalPath = path.slice(0, optionalCatchAllIndex)
	const optionalUrl = optionalPath.map(([name]) => name).join('/')
	const variableName = getVariableNameFromPath(
		path.slice(0, optionalCatchAllIndex + 1),
	)
	const prefix = optionalUrl ? `/${optionalUrl}` : ''

	return `${variableName}.length ? \`${prefix}/\${${variableName}.join('/')}\` : '${prefix || '/'}'`
}
