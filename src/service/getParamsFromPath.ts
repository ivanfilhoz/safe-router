import { getPropertyKey } from './propertyKey'

export const getParamsFromPath = (path: Path) => {
	const dedupedParams = Object.fromEntries(path)

	const params = Object.entries(dedupedParams)
		.map(([name, type]) => {
			switch (type) {
				case 'dynamic': {
					return `${getPropertyKey(name)}: string`
				}
				case 'catchAll': {
					return `${getPropertyKey(name)}: string[]`
				}
				case 'optionalCatchAll': {
					return `${getPropertyKey(name)}?: string[]`
				}
				default: {
					return null
				}
			}
		})
		.filter(Boolean)
		.join(', ')

	return params ? `{ ${params} }` : 'never'
}
