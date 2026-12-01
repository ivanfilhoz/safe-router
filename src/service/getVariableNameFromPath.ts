export function getVariableNameFromPath(path: Path) {
	const variableName = path.map(([name]) => sanitizeIdentifierPart(name)).join('_')
	// Generated parameters must not shadow the encoder. Sanitized names cannot contain '$'.
	if (variableName === 'encodeURIComponent') return `$${variableName}`
	return /^\d/.test(variableName) ? `_${variableName}` : variableName
}

function sanitizeIdentifierPart(name: string) {
	return name.replace(/\W/g, '_')
}
