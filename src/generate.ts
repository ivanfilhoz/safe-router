import { spawnSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { watch } from 'chokidar'
import type ts from 'typescript'
import { compile } from './service/compile'
import { compiler } from './service/compiler'
import { writeGeneratedRoutes } from './service/generateRoutesFromProgram'
import { resolveGenerationConfig } from './service/generationConfig'
import type { SafeRouterPluginConfig } from './service/pluginConfig'

export type FormatOption = 'biome' | 'prettier' | false

export type GenerateRoutesOptions = SafeRouterPluginConfig & {
	projectRoot?: string
	tsconfigPath?: string
	format?: FormatOption
	logger?: (message: string) => void
}

export type GenerateRoutesResult = {
	configPath: string
	contents: string
	projectRoot: string
	router: string
	routesDir: string
	routesDirPath: string
	outputFile: string
	outputFilePath: string
}

export type WatchRoutesOptions = GenerateRoutesOptions & {
	onGenerated?: (result: GenerateRoutesResult) => void
}

export type WatchRoutesResult = {
	close: () => void
	initialResult: GenerateRoutesResult
}

type GenerationContext = {
	configPath: string
	parsedConfig: ts.ParsedCommandLine
	resolvedConfig: ReturnType<typeof resolveGenerationConfig>
}

export function generateRoutes(
	options: GenerateRoutesOptions = {},
): GenerateRoutesResult {
	const result = renderRoutes(resolveGenerationContext(options))
	writeRoutes(result, options.format)
	return result
}

export function watchRoutes(
	options: WatchRoutesOptions = {},
): WatchRoutesResult {
	const context = resolveGenerationContext(options)
	const logger = options.logger ?? (() => {})
	const initialResult = renderRoutes(context)
	let lastRawContents = initialResult.contents
	let lastFormat = options.format
	writeRoutes(initialResult, lastFormat)
	let lastOutputFilePath = initialResult.outputFilePath
	let lastContents = initialResult.contents
	const normalizeWatchPath = (filePath: string) => {
		const resolved = path.resolve(filePath)
		return compiler.sys.useCaseSensitiveFileNames
			? resolved
			: resolved.toLowerCase()
	}
	let ignoredOutputPath = normalizeWatchPath(lastOutputFilePath)

	options.onGenerated?.(initialResult)
	logger(`safe-router: watching directory: ${context.resolvedConfig.routesDir}`)

	let pendingGeneration: ReturnType<typeof setTimeout> | undefined
	const scheduleGeneration = (reconcileStartup = false) => {
		clearTimeout(pendingGeneration)
		pendingGeneration = setTimeout(() => {
			let result: GenerateRoutesResult
			try {
				result = renderRoutes(resolveGenerationContext(options))
				const rawContents = result.contents
				const format = options.format
				if (
					reconcileStartup &&
					result.outputFilePath === lastOutputFilePath &&
					rawContents === lastRawContents &&
					format === lastFormat &&
					outputMatches(result.outputFilePath, lastContents)
				) {
					return
				}

				ignoredOutputPath = normalizeWatchPath(result.outputFilePath)
				writeRoutes(result, format)
				lastRawContents = rawContents
				lastFormat = format
			} catch (error) {
				logger(`safe-router: failed to generate routes file: ${error}`)
				return
			}

			if (
				reconcileStartup &&
				result.outputFilePath === lastOutputFilePath &&
				result.contents === lastContents
			) {
				return
			}

			lastOutputFilePath = result.outputFilePath
			lastContents = result.contents
			logger(`safe-router: generated ${result.outputFile}`)
			options.onGenerated?.(result)
		}, 300)
	}

	const watcher = watch(context.resolvedConfig.routesDirPath, {
		ignoreInitial: true,
	})
		.on('all', (_event, filePath) => {
			if (normalizeWatchPath(filePath) !== ignoredOutputPath) {
				scheduleGeneration()
			}
		})
		// Rescan for changes made between initial generation and watcher setup.
		.once('ready', () => scheduleGeneration(true))
		.on('error', (error) =>
			logger(`safe-router: route watcher error: ${error}`),
		)

	return {
		close: () => {
			clearTimeout(pendingGeneration)
			void watcher.close()
		},
		initialResult,
	}
}

function resolveGenerationContext(
	options: GenerateRoutesOptions,
): GenerationContext {
	const configPath = resolveTsconfigPath(options)
	const parsedConfig = parseTsconfig(configPath)
	const pluginConfig = readSafeRouterPluginConfig(parsedConfig)
	const projectRoot = path.resolve(
		options.projectRoot ?? path.dirname(configPath),
	)

	const resolvedConfig = resolveGenerationConfig({
		...pluginConfig,
		...definedConfig({
			outputFile: options.outputFile,
			router: options.router,
			routesDir: options.routesDir,
			srcDir: options.srcDir,
		}),
		projectRoot,
	})

	return {
		configPath,
		parsedConfig,
		resolvedConfig,
	}
}

function renderRoutes(context: GenerationContext): GenerateRoutesResult {
	const program = compiler.createProgram({
		options: context.parsedConfig.options,
		projectReferences: context.parsedConfig.projectReferences,
		rootNames: context.parsedConfig.fileNames,
	})
	const contents = compile(
		compiler,
		program,
		context.resolvedConfig.router,
		context.resolvedConfig.routesDirPath,
	)

	return {
		configPath: context.configPath,
		contents,
		outputFile: context.resolvedConfig.outputFile,
		outputFilePath: context.resolvedConfig.outputFilePath,
		projectRoot: context.resolvedConfig.projectRoot,
		router: context.resolvedConfig.router,
		routesDir: context.resolvedConfig.routesDir,
		routesDirPath: context.resolvedConfig.routesDirPath,
	}
}

function writeRoutes(
	result: GenerateRoutesResult,
	format: FormatOption | undefined,
) {
	writeGeneratedRoutes(result.outputFilePath, result.contents)
	if (format) {
		formatGeneratedFile(result.outputFilePath, format, result.projectRoot)
		result.contents = fs.readFileSync(result.outputFilePath, 'utf8')
	}
}

function outputMatches(filePath: string, contents: string) {
	try {
		return fs.readFileSync(filePath, 'utf8') === contents
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
		throw error
	}
}

function resolveTsconfigPath(options: GenerateRoutesOptions) {
	const projectRoot = path.resolve(options.projectRoot ?? process.cwd())

	if (options.tsconfigPath) {
		return path.resolve(projectRoot, options.tsconfigPath)
	}

	const configPath = compiler.findConfigFile(
		projectRoot,
		compiler.sys.fileExists,
		'tsconfig.json',
	)

	if (!configPath) {
		throw new Error(`No tsconfig.json found in ${projectRoot}`)
	}

	return configPath
}

function parseTsconfig(configPath: string) {
	const config = compiler.readConfigFile(configPath, compiler.sys.readFile)

	if (config.error) {
		throw new Error(formatDiagnostics([config.error]))
	}

	const parsed = compiler.parseJsonConfigFileContent(
		config.config,
		compiler.sys,
		path.dirname(configPath),
		undefined,
		configPath,
	)

	if (parsed.errors.length > 0) {
		throw new Error(formatDiagnostics(parsed.errors))
	}

	return parsed
}

function readSafeRouterPluginConfig(
	parsedConfig: ts.ParsedCommandLine,
): SafeRouterPluginConfig {
	const plugins =
		(parsedConfig.options.plugins as
			| Array<SafeRouterPluginConfig & { name?: string }>
			| undefined) ?? []
	const pluginConfig = plugins.find((plugin) => plugin.name === 'safe-router')

	return pluginConfig ?? {}
}

function definedConfig(config: SafeRouterPluginConfig): SafeRouterPluginConfig {
	return Object.fromEntries(
		Object.entries(config).filter(([, value]) => value !== undefined),
	)
}

function formatGeneratedFile(
	filePath: string,
	format: Exclude<FormatOption, false>,
	projectRoot: string,
) {
	const command = getFormatterCommand(format, projectRoot)
	const args =
		format === 'biome' ? ['format', '--write', filePath] : ['--write', filePath]
	const result = spawnSync(command, args, {
		cwd: projectRoot,
		encoding: 'utf8',
	})

	if (result.error) {
		throw result.error
	}

	if (result.status !== 0) {
		throw new Error(
			`${format} failed to format ${filePath}:\n${result.stderr || result.stdout}`,
		)
	}
}

function getFormatterCommand(
	format: Exclude<FormatOption, false>,
	cwd: string,
) {
	const executable = process.platform === 'win32' ? `${format}.cmd` : format
	const localCommand = path.join(cwd, 'node_modules', '.bin', executable)

	return fs.existsSync(localCommand) ? localCommand : format
}

function formatDiagnostics(diagnostics: ts.Diagnostic[]) {
	return compiler.formatDiagnosticsWithColorAndContext(diagnostics, {
		getCanonicalFileName: (fileName) => fileName,
		getCurrentDirectory: compiler.sys.getCurrentDirectory,
		getNewLine: () => compiler.sys.newLine,
	})
}
