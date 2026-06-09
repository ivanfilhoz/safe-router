#!/usr/bin/env node
import { type FormatOption, generateRoutes, watchRoutes } from './generate'

type CliOptions = {
	tsconfigPath?: string
	projectRoot?: string
	router?: string
	srcDir?: string
	routesDir?: string
	outputFile?: string
	format?: FormatOption
	watch: boolean
}

export function runCli(argv = process.argv.slice(2)) {
	let parsed: ReturnType<typeof parseArgs>

	try {
		parsed = parseArgs(argv)
	} catch (err) {
		console.error(`safe-router: ${err instanceof Error ? err.message : err}`)
		return 1
	}

	const { command, options } = parsed

	if (!command || command === '--help' || command === '-h') {
		printHelp()
		return 0
	}

	if (command !== 'generate') {
		printHelp()
		return 1
	}

	try {
		if (options.watch) {
			const watcher = watchRoutes({
				format: options.format,
				logger: console.log,
				outputFile: options.outputFile,
				projectRoot: options.projectRoot,
				router: options.router,
				routesDir: options.routesDir,
				srcDir: options.srcDir,
				tsconfigPath: options.tsconfigPath,
			})

			console.log(`safe-router: generated ${watcher.initialResult.outputFile}`)

			const close = () => {
				watcher.close()
				process.exit(0)
			}

			process.on('SIGINT', close)
			process.on('SIGTERM', close)
			return 0
		}

		const result = generateRoutes({
			format: options.format,
			outputFile: options.outputFile,
			projectRoot: options.projectRoot,
			router: options.router,
			routesDir: options.routesDir,
			srcDir: options.srcDir,
			tsconfigPath: options.tsconfigPath,
		})

		console.log(`safe-router: generated ${result.outputFile}`)
		return 0
	} catch (err) {
		console.error(`safe-router: ${err instanceof Error ? err.message : err}`)
		return 1
	}
}

function parseArgs(argv: string[]) {
	const [command, ...args] = argv
	const options: CliOptions = { watch: false }

	for (let index = 0; index < args.length; index++) {
		const arg = args[index]

		if (arg === '--help' || arg === '-h') {
			printHelp()
			process.exit(0)
		}

		if (arg === '--watch' || arg === '-w') {
			options.watch = true
			continue
		}

		if (arg === '--config' || arg === '-c') {
			options.tsconfigPath = readValue(args, ++index, arg)
			continue
		}

		if (arg === '--project-root') {
			options.projectRoot = readValue(args, ++index, arg)
			continue
		}

		if (arg === '--router') {
			options.router = readValue(args, ++index, arg)
			continue
		}

		if (arg === '--src-dir') {
			options.srcDir = readValue(args, ++index, arg)
			continue
		}

		if (arg === '--routes-dir') {
			options.routesDir = readValue(args, ++index, arg)
			continue
		}

		if (arg === '--output-file') {
			options.outputFile = readValue(args, ++index, arg)
			continue
		}

		if (arg === '--format') {
			options.format = parseFormat(readValue(args, ++index, arg))
			continue
		}

		throw new Error(`Unknown option: ${arg}`)
	}

	return {
		command,
		options,
	}
}

function readValue(args: string[], index: number, option: string) {
	const value = args[index]

	if (!value || value.startsWith('-')) {
		throw new Error(`Missing value for ${option}`)
	}

	return value
}

function parseFormat(value: string): FormatOption {
	if (value === 'false') return false
	if (value === 'biome' || value === 'prettier') return value
	throw new Error('--format must be "biome", "prettier", or "false"')
}

function printHelp() {
	console.log(`safe-router

Usage:
  safe-router generate [options]

Options:
  -c, --config <path>       Path to tsconfig.json
  -w, --watch               Watch the routes directory and regenerate on changes
      --project-root <dir>  Project root. Defaults to the tsconfig directory
      --router <name>       Router adapter
      --src-dir <dir>       Source directory used for route autodetection
      --routes-dir <dir>    Route directory relative to the project root
      --output-file <path>  Generated file relative to the project root
      --format <name>       Run "biome" or "prettier" after generation
  -h, --help                Show this help
`)
}

if (require.main === module) {
	process.exitCode = runCli()
}
