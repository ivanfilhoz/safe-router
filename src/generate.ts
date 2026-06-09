import { spawnSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as path from 'node:path'
import ts from 'typescript'
import {
	type GenerateRoutesFromProgramResult,
	generateRoutesFromProgram,
} from './service/generateRoutesFromProgram'
import {
	type SafeRouterPluginConfig,
	resolveGenerationConfig,
} from './service/generationConfig'
import { throttle } from './service/throttle'

export type FormatOption = 'biome' | 'prettier' | false

export type GenerateRoutesOptions = SafeRouterPluginConfig & {
	projectRoot?: string
	tsconfigPath?: string
	format?: FormatOption
	logger?: (message: string) => void
}

export type GenerateRoutesResult = GenerateRoutesFromProgramResult & {
	configPath: string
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
	const context = resolveGenerationContext(options)
	const result = generateRoutesForContext(context)

	if (options.format) {
		formatGeneratedFile(
			context.resolvedConfig.outputFilePath,
			options.format,
			context.resolvedConfig.projectRoot,
		)
		result.contents = fs.readFileSync(
			context.resolvedConfig.outputFilePath,
			'utf8',
		)
	}

	return result
}

export function watchRoutes(
	options: WatchRoutesOptions = {},
): WatchRoutesResult {
	const context = resolveGenerationContext(options)
	const logger = options.logger ?? (() => {})
	const initialResult = generateRoutes(options)

	options.onGenerated?.(initialResult)
	logger(`safe-router: watching directory: ${context.resolvedConfig.routesDir}`)

	if (!ts.sys.watchDirectory) {
		throw new Error(
			'The current TypeScript host does not support watchDirectory',
		)
	}

	const generate = throttle(() => {
		const result = generateRoutes(options)
		logger(`safe-router: generated ${context.resolvedConfig.outputFile}`)
		options.onGenerated?.(result)
	}, 300)

	const watcher = ts.sys.watchDirectory(
		context.resolvedConfig.routesDirPath,
		() => generate(),
		true,
	)

	return {
		close: () => watcher.close(),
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

function generateRoutesForContext(
	context: GenerationContext,
): GenerateRoutesResult {
	const program = ts.createProgram({
		options: context.parsedConfig.options,
		projectReferences: context.parsedConfig.projectReferences,
		rootNames: context.parsedConfig.fileNames,
	})
	const result = generateRoutesFromProgram({
		outputFilePath: context.resolvedConfig.outputFilePath,
		program,
		router: context.resolvedConfig.router,
		routesDirPath: context.resolvedConfig.routesDirPath,
	})

	return {
		...result,
		configPath: context.configPath,
		outputFile: context.resolvedConfig.outputFile,
		outputFilePath: context.resolvedConfig.outputFilePath,
		projectRoot: context.resolvedConfig.projectRoot,
		router: context.resolvedConfig.router,
		routesDir: context.resolvedConfig.routesDir,
		routesDirPath: context.resolvedConfig.routesDirPath,
	}
}

function resolveTsconfigPath(options: GenerateRoutesOptions) {
	const projectRoot = path.resolve(options.projectRoot ?? process.cwd())

	if (options.tsconfigPath) {
		return path.resolve(projectRoot, options.tsconfigPath)
	}

	const configPath = ts.findConfigFile(
		projectRoot,
		ts.sys.fileExists,
		'tsconfig.json',
	)

	if (!configPath) {
		throw new Error(`No tsconfig.json found in ${projectRoot}`)
	}

	return configPath
}

function parseTsconfig(configPath: string) {
	const config = ts.readConfigFile(configPath, ts.sys.readFile)

	if (config.error) {
		throw new Error(formatDiagnostics([config.error]))
	}

	const parsed = ts.parseJsonConfigFileContent(
		config.config,
		ts.sys,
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
	return ts.formatDiagnosticsWithColorAndContext(diagnostics, {
		getCanonicalFileName: (fileName) => fileName,
		getCurrentDirectory: ts.sys.getCurrentDirectory,
		getNewLine: () => ts.sys.newLine,
	})
}
