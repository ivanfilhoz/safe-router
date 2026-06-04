export function getVariableNameFromPath(path: Path) {
	const variableName = path.map(([name]) => sanitizeIdentifierPart(name)).join('_')
	return /^\d/.test(variableName) ? `_${variableName}` : variableName
}

function sanitizeIdentifierPart(name: string) {
	return name.replace(/\W/g, '_')
}
