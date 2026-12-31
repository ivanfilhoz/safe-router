import * as fs from 'node:fs'
import * as path from 'node:path'
import type legacy from '@typescript/typescript6'
import type ts from 'typescript'
import { generate } from './generate'
import { resolveGenerationConfig } from './generationConfig'
import { throttle } from './throttle'

function init({ typescript }: { typescript: typeof ts }) {
	function create(info: ts.server.PluginCreateInfo) {
		const logger = info.project.projectService.logger
		const rootDir = path.resolve(info.project.getCurrentDirectory())

		if (!fs.existsSync(rootDir)) {
			logger.info(`safe-router: rootDir does not exist: ${rootDir}`)
			return info.languageService
		}

		let config: ReturnType<typeof resolveGenerationConfig>
		try {
			config = resolveGenerationConfig({
				outputFile: info.config.outputFile,
				projectRoot: rootDir,
				router: info.config.router,
				routesDir: info.config.routesDir,
				srcDir: info.config.srcDir,
			})
		} catch (err) {
			logger.info(`safe-router: ${err}`)
			return info.languageService
		}

		logger.info(`safe-router: watching directory: ${config.routesDir}`)
		logger.info(`safe-router: using router: ${config.router}`)
		logger.info(
			`safe-router: routes file will be generated at ${config.outputFilePath}`,
		)

		const throttledGenerate = throttle(() => {
			try {
				generate(
					typescript,
					info,
					config.router,
					config.routesDirPath,
					config.outputFilePath,
				)
			} catch (err) {
				logger.info(`safe-router: failed to generate routes file: ${err}`)
			}
		}, 300)

		// Generate the initial routes file on startup
		throttledGenerate()

		const normalizeWatchPath = (filePath: string) => {
			const resolved = path.resolve(config.routesDirPath, filePath)
			return info.serverHost.useCaseSensitiveFileNames
				? resolved
				: resolved.toLowerCase()
		}
		const outputPath = normalizeWatchPath(config.outputFilePath)

		// Use TypeScript's built-in directory watcher
		const directoryWatcher = info.serverHost.watchDirectory(
			config.routesDirPath,
			(filePath) => {
				if (normalizeWatchPath(filePath) === outputPath) return
				logger.info(`safe-router: detected change in ${filePath}`)
				throttledGenerate()
			},
			true,
		)

		const cleanup = () => {
			throttledGenerate.cancel()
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

// Describe the host API independently of the consuming project's TypeScript package.
export = init as unknown as legacy.server.PluginModuleFactory
