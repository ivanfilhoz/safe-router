import * as fs from 'node:fs'
import * as path from 'node:path'
import {
	DEFAULT_ROUTER,
	type RouterName,
	getAvailableRouterNames,
	getRouterAdapter,
} from './routerRegistry'

export type SafeRouterPluginConfig = {
	router?: string
	srcDir?: string
	routesDir?: string
	outputFile?: string
}

export type ResolvedGenerationConfig = {
	projectRoot: string
	router: RouterName
	routesDir: string
	routesDirPath: string
	outputFile: string
	outputFilePath: string
	routeCandidates: string[]
}

type ResolveGenerationConfigOptions = SafeRouterPluginConfig & {
	projectRoot: string
}

export function resolveGenerationConfig(
	options: ResolveGenerationConfigOptions,
): ResolvedGenerationConfig {
	const projectRoot = path.resolve(options.projectRoot)
	const router = options.router || DEFAULT_ROUTER
	const adapter = getRouterAdapter(router)

	if (!adapter) {
		throw new Error(
			`Unknown router "${router}". Available routers: ${getAvailableRouterNames().join(', ')}`,
		)
	}

	const routeCandidates = getRouteCandidates(
		adapter.routesPath,
		options.routesDir,
		options.srcDir,
	)

	const routesDir = routeCandidates.find((dir) =>
		fs.existsSync(path.join(projectRoot, dir)),
	)

	if (!routesDir) {
		throw new Error(
			`No routes directory found in ${routeCandidates.join(', ')}`,
		)
	}

	const outputFile = options.outputFile || getDefaultOutputFile(routesDir)

	return {
		outputFile,
		outputFilePath: path.join(projectRoot, outputFile),
		projectRoot,
		routeCandidates,
		router: router as RouterName,
		routesDir,
		routesDirPath: path.join(projectRoot, routesDir),
	}
}

export function getRouteCandidates(
	routesPath: string[],
	routesDir?: string,
	srcDir?: string,
) {
	if (routesDir) return [routesDir]

	if (srcDir) {
		return unique(
			routesPath.map((routePath) =>
				path.join(srcDir, routePath.replace(/^src\//, '')),
			),
		)
	}

	return routesPath
}

export function getDefaultOutputFile(routesDir: string) {
	if (routesDir.startsWith('src/')) {
		return 'src/routes.generated.ts'
	}

	if (routesDir === 'app/routes' || routesDir.startsWith('app/routes/')) {
		return 'app/routes.generated.ts'
	}

	return 'routes.generated.ts'
}

function unique(values: string[]) {
	return [...new Set(values)]
}
