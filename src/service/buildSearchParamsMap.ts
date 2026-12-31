import * as path from 'node:path'
import type ts from 'typescript'

export const buildSearchParamsMap = (
	ts: typeof import('typescript'),
	program: ts.Program,
) => {
	const checker = program.getTypeChecker()
	const map: SearchParamsMap = {}
	const normalizePath = (fileName: string) =>
		ts.sys.useCaseSensitiveFileNames ? fileName : fileName.toLowerCase()
	const sourceFileByPath = createSourceFileMap(
		program.getSourceFiles(),
		normalizePath,
	)
	const moduleHost = createModuleResolutionHost(
		ts.sys,
		sourceFileByPath,
		normalizePath,
	)

	const resolveSourceFile = (fromFileName: string, moduleSpecifier: string) => {
		const relativeSourceFile = resolveRelativeSourceFile(
			sourceFileByPath,
			fromFileName,
			moduleSpecifier,
			normalizePath,
		)

		if (relativeSourceFile) return relativeSourceFile

		const resolved = ts.resolveModuleName(
			moduleSpecifier,
			fromFileName,
			program.getCompilerOptions(),
			moduleHost,
		).resolvedModule?.resolvedFileName

		if (!resolved) return null

		if (path.isAbsolute(resolved)) {
			return sourceFileByPath.get(normalizePath(resolved)) ?? null
		}

		return (
			sourceFileByPath.get(normalizePath(resolved)) ??
			sourceFileByPath.get(normalizePath(getBaseName(resolved))) ??
			null
		)
	}

	const sourceExportsCreateSearchParams = (
		sourceFile: ts.SourceFile,
		exportName: string,
		seen = new Set<string>(),
	): boolean => {
		const normalizedFileName = normalizePath(sourceFile.fileName)

		if (seen.has(`${normalizedFileName}:${exportName}`)) return false

		seen.add(`${normalizedFileName}:${exportName}`)

		const localNames = getLocalCreateSearchParamsNames(sourceFile, seen)

		for (const statement of sourceFile.statements) {
			if (ts.isExportDeclaration(statement)) {
				const moduleSpecifier = getModuleSpecifierText(
					statement.moduleSpecifier,
				)

				if (moduleSpecifier && !statement.exportClause) {
					if (
						isCreateSearchParamsModule(moduleSpecifier) &&
						exportName === 'CreateSearchParams'
					) {
						return true
					}

					const target = resolveSourceFile(sourceFile.fileName, moduleSpecifier)
					if (
						target &&
						sourceExportsCreateSearchParams(target, exportName, seen)
					) {
						return true
					}
				}

				if (
					statement.exportClause &&
					ts.isNamedExports(statement.exportClause)
				) {
					for (const element of statement.exportClause.elements) {
						const importedName = (element.propertyName ?? element.name).text
						const exportedName = element.name.text

						if (exportedName !== exportName) continue

						if (!moduleSpecifier) {
							if (localNames.has(importedName)) {
								return true
							}
							continue
						}

						if (isCreateSearchParamsModule(moduleSpecifier)) {
							if (importedName === 'CreateSearchParams') {
								return true
							}
							continue
						}

						const target = resolveSourceFile(
							sourceFile.fileName,
							moduleSpecifier,
						)
						if (
							target &&
							sourceExportsCreateSearchParams(target, importedName, seen)
						) {
							return true
						}
					}
				}
			}

			if (
				ts.isTypeAliasDeclaration(statement) &&
				hasExportModifier(statement) &&
				statement.name.text === exportName &&
				isCreateSearchParamsTypeAlias(statement, localNames)
			) {
				return true
			}
		}

		return false
	}

	const getLocalCreateSearchParamsNames = (
		sourceFile: ts.SourceFile,
		seen = new Set<string>(),
	) => {
		const localNames = new Set<string>()
		let changed = true

		for (const statement of sourceFile.statements) {
			if (!ts.isImportDeclaration(statement)) continue

			const moduleSpecifier = getModuleSpecifierText(statement.moduleSpecifier)
			if (!moduleSpecifier) continue

			const namedBindings = statement.importClause?.namedBindings
			if (!namedBindings || !ts.isNamedImports(namedBindings)) continue

			for (const element of namedBindings.elements) {
				const importedName = (element.propertyName ?? element.name).text
				const localName = element.name.text

				if (isCreateSearchParamsModule(moduleSpecifier)) {
					if (importedName === 'CreateSearchParams') {
						localNames.add(localName)
					}
					continue
				}

				const target = resolveSourceFile(sourceFile.fileName, moduleSpecifier)
				if (
					target &&
					sourceExportsCreateSearchParams(target, importedName, seen)
				) {
					localNames.add(localName)
				}
			}
		}

		while (changed) {
			changed = false

			for (const statement of sourceFile.statements) {
				if (
					ts.isTypeAliasDeclaration(statement) &&
					isCreateSearchParamsTypeAlias(statement, localNames) &&
					!localNames.has(statement.name.text)
				) {
					localNames.add(statement.name.text)
					changed = true
				}
			}
		}

		return localNames
	}

	program.getSourceFiles().forEach((sourceFile) => {
		const searchParams: NodeSearchParams = {}
		const createSearchParamsTypeNames =
			getLocalCreateSearchParamsNames(sourceFile)

		const visit = (node: ts.Node) => {
			// Search for instances of the CreateSearchParams types and add them to the map
			if (
				ts.isTypeReferenceNode(node) &&
				ts.isIdentifier(node.typeName) &&
				createSearchParamsTypeNames.has(node.typeName.text)
			) {
				// Use the type argument directly so re-exported imports do not depend on
				// resolving the generated file back to safe-router/helpers.
				const searchParamsTypeNode = node.typeArguments?.[0] ?? node
				const type = checker.getTypeFromTypeNode(searchParamsTypeNode)
				const properties = type.getProperties()

				for (const property of properties) {
					const declarations = property.getDeclarations()
					if (!declarations || declarations.length === 0) continue

					const isStringType = (type: ts.Type) =>
						(type.flags & ts.TypeFlags.String) !== 0
					const isStringArrayType = (type: ts.Type) => {
						const indexType = checker.getIndexTypeOfType(
							type,
							ts.IndexKind.Number,
						)
						return !!(indexType && !!(indexType.flags & ts.TypeFlags.String))
					}

					const propType = checker.getTypeAtLocation(declarations[0])
					const isOptional =
						(property.getFlags() & ts.SymbolFlags.Optional) !== 0
					const isString = propType.isUnion()
						? propType.types.some(isStringType)
						: isStringType(propType)
					const isStringArray = propType.isUnion()
						? propType.types.some(isStringArrayType)
						: isStringArrayType(propType)

					if (isString) {
						searchParams[property.name] = {
							type: 'string',
							optional: isOptional,
						}
					} else if (isStringArray) {
						searchParams[property.name] = {
							type: 'array',
							optional: isOptional,
						}
					}
				}

				if (Object.keys(searchParams).length > 0) {
					map[sourceFile.fileName] = searchParams
				}
			}

			ts.forEachChild(node, visit)
		}

		visit(sourceFile)
	})

	return map

	function getModuleSpecifierText(moduleSpecifier: ts.Expression | undefined) {
		if (!moduleSpecifier || !ts.isStringLiteral(moduleSpecifier)) return null
		return moduleSpecifier.text
	}

	function isCreateSearchParamsTypeAlias(
		node: ts.TypeAliasDeclaration,
		localNames: Set<string>,
	) {
		return (
			ts.isTypeReferenceNode(node.type) &&
			ts.isIdentifier(node.type.typeName) &&
			localNames.has(node.type.typeName.text)
		)
	}

	function hasExportModifier(node: ts.Node) {
		if (!ts.canHaveModifiers(node)) return false

		return ts
			.getModifiers(node)
			?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)
	}
}

function isCreateSearchParamsModule(moduleSpecifier: string) {
	return (
		moduleSpecifier === 'safe-router/helpers' ||
		/routes[/.]generated$/.test(moduleSpecifier)
	)
}

function createModuleResolutionHost(
	sys: ts.System,
	sourceFileByPath: Map<string, ts.SourceFile>,
	normalizePath: (fileName: string) => string,
): ts.ModuleResolutionHost {
	return {
		directoryExists: sys.directoryExists,
		fileExists: (fileName) =>
			sourceFileByPath.has(normalizePath(fileName)) || sys.fileExists(fileName),
		getCurrentDirectory: sys.getCurrentDirectory,
		getDirectories: sys.getDirectories,
		readFile: (fileName) =>
			sourceFileByPath.get(normalizePath(fileName))?.text ??
			sys.readFile(fileName),
		realpath: sys.realpath,
		useCaseSensitiveFileNames: () => sys.useCaseSensitiveFileNames,
	}
}

function createSourceFileMap(
	sourceFiles: readonly ts.SourceFile[],
	normalizePath: (fileName: string) => string,
) {
	const sourceFileByPath = new Map<string, ts.SourceFile>()

	for (const sourceFile of sourceFiles) {
		sourceFileByPath.set(normalizePath(sourceFile.fileName), sourceFile)

		const baseName = normalizePath(getBaseName(sourceFile.fileName))
		if (!sourceFileByPath.has(baseName)) {
			sourceFileByPath.set(baseName, sourceFile)
		}
	}

	return sourceFileByPath
}

function resolveRelativeSourceFile(
	sourceFileByPath: Map<string, ts.SourceFile>,
	fromFileName: string,
	moduleSpecifier: string,
	normalizePath: (fileName: string) => string,
) {
	if (!moduleSpecifier.startsWith('.')) return null

	const basePath = path.join(path.dirname(fromFileName), moduleSpecifier)
	const candidates = [
		basePath,
		`${basePath}.ts`,
		`${basePath}.tsx`,
		`${basePath}.js`,
		`${basePath}.jsx`,
		`${basePath}.d.ts`,
		path.join(basePath, 'index.ts'),
		path.join(basePath, 'index.tsx'),
		path.join(basePath, 'index.js'),
		path.join(basePath, 'index.jsx'),
	]

	for (const candidate of candidates) {
		const sourceFile = path.isAbsolute(candidate)
			? sourceFileByPath.get(normalizePath(candidate))
			: (sourceFileByPath.get(normalizePath(candidate)) ??
				sourceFileByPath.get(normalizePath(getBaseName(candidate))))

		if (sourceFile) return sourceFile
	}

	return null
}

function getBaseName(fileName: string) {
	const normalized = fileName.replace(/\\/g, '/')
	return normalized.slice(normalized.lastIndexOf('/') + 1)
}
