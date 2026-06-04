import * as path from 'node:path'
import type ts from 'typescript'
import { generate } from './generate'
import { throttle } from './throttle'
import * as fs from 'node:fs'

function init() {
	function create(info: ts.server.PluginCreateInfo) {
		const logger = info.project.projectService.logger
		const rootDir = path.resolve(info.project.getCurrentDirectory())
		const routerName = info.config.router || 'nextjs-app'
		const routerPath = path.join(__dirname, 'routers', `${routerName}.js`)

		if (!fs.existsSync(rootDir)) {
			logger.info(`safe-router: rootDir does not exist: ${rootDir}`)
			return info.languageService
		}

		if (!fs.existsSync(routerPath)) {
			logger.info(`safe-router: router does not exist: ${routerPath}`)
			const availableRouters = fs
				.readdirSync(path.join(__dirname, 'routers'))
				.filter((file) => file.endsWith('.js'))
				.map((file) => file.replace('.js', ''))
			logger.info(
				`safe-router: available routers: ${availableRouters.join(', ')}`,
			)
			logger.info(
				`safe-router: please check your tsconfig.json for the "router" option`,
			)
			return info.languageService
		}

		const router = require(routerPath)
		const routesPath: string[] = router.routesPath

		const routeCandidates = getRouteCandidates(
			routesPath,
			info.config.routesDir,
			info.config.srcDir,
		)

		const routesDir = routeCandidates.find((dir: string) =>
			fs.existsSync(path.join(rootDir, dir)),
		)

		if (!routesDir) {
			logger.info(
				`safe-router: no routes directory found in ${routeCandidates.join(', ')}`,
			)
			return info.languageService
		}

		const routesDirPath = path.join(rootDir, routesDir)
		const outputFile = info.config.outputFile || getDefaultOutputFile(routesDir)
		const routesFilePath = path.join(rootDir, outputFile)

		logger.info(`safe-router: watching directory: ${routesDir}`)
		logger.info(`safe-router: using router: ${routerName}`)
		logger.info(
			`safe-router: routes file will be generated at ${routesFilePath}`,
		)

		const throttledGenerate = throttle(() => {
			try {
				generate(info, routerName, routesDirPath, routesFilePath)
			} catch (err) {
				logger.info(`safe-router: failed to generate routes file: ${err}`)
			}
		}, 300)

		// Generate the initial routes file on startup
		throttledGenerate()

		// Use TypeScript's built-in directory watcher
		const directoryWatcher = info.serverHost.watchDirectory(
			routesDirPath,
			(filePath) => {
				logger.info(`safe-router: detected change in ${filePath}`)
				throttledGenerate()
			},
			true,
		)

		const cleanup = () => {
			logger.info('safe-router: shutting down and cleaning up...')
			directoryWatcher.close()
		}

		process.on('exit', cleanup)
		process.on('SIGINT', cleanup)
		process.on('SIGTERM', cleanup)
		process.on('uncaughtException', (err) => {
			logger.info(`safe-router: uncaught exception: ${err}`)
			cleanup()
			process.exit(1)
		})

		return info.languageService
	}

	return { create }
}

function getRouteCandidates(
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

function getDefaultOutputFile(routesDir: string) {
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

export = init
