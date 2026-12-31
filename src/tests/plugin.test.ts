import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import ts from '@typescript/typescript6'
import init from '../service'

describe('editor plugin directory watcher', () => {
	let root: string
	let page: string
	let output: string
	let change: ts.DirectoryWatcherCallback
	const close = jest.fn()
	const log = jest.fn()
	const isClosed = jest.fn()
	const getProgram = jest.fn<ts.Program, []>()
	const generated = () => fs.readFileSync(output, 'utf8')

	beforeEach(() => {
		jest.useFakeTimers()
		root = fs.mkdtempSync(path.join(os.tmpdir(), 'safe-router-plugin-'))
		const home = path.join(root, 'app/page.ts')
		page = path.join(root, 'app/draft/page.ts')
		output = path.join(root, 'app/routes.generated.ts')
		fs.mkdirSync(path.dirname(page), { recursive: true })
		fs.writeFileSync(home, 'export default null')
		getProgram.mockReturnValue(
			ts.createProgram([home], { noLib: true, types: [] }),
		)
	})

	function startPlugin(useCaseSensitiveFileNames = true) {
		// Capture the plugin's exit handler without installing process listeners.
		const on = jest.spyOn(process, 'on').mockReturnValue(process)
		init({ typescript: ts }).create({
			config: { outputFile: 'app/routes.generated.ts' },
			project: {
				getCurrentDirectory: () => root,
				isClosed,
				projectService: { logger: { info: log } },
			},
			languageService: { getProgram },
			serverHost: {
				useCaseSensitiveFileNames,
				watchDirectory: (
					_dir: string,
					callback: ts.DirectoryWatcherCallback,
				) => {
					change = callback
					return { close }
				},
			},
		} as unknown as ts.server.PluginCreateInfo)
		const exit = on.mock.calls.find(([event]) => event === 'exit')
		if (!exit) throw new Error('Missing exit handler')
		return () => exit[1](0)
	}

	afterEach(() => {
		jest.useRealTimers()
		jest.restoreAllMocks()
		jest.resetAllMocks()
		fs.rmSync(root, { recursive: true, force: true })
	})

	test('removes a page deleted 100ms after creation in one trailing generation', () => {
		startPlugin()
		const initial = generated()
		expect(initial).toContain('"/"')
		jest.advanceTimersByTime(300)
		fs.writeFileSync(page, 'export default null')
		change(page)
		expect(generated()).toContain('"/draft"')

		jest.advanceTimersByTime(100)
		fs.unlinkSync(page)
		change(page)
		change(path.dirname(page))
		jest.advanceTimersByTime(199)
		expect(getProgram).toHaveBeenCalledTimes(2)

		jest.advanceTimersByTime(1)
		expect(generated()).toBe(initial)
		jest.advanceTimersByTime(1000)
		expect(getProgram).toHaveBeenCalledTimes(3)
	})

	test('keeps changes during startup and successive throttle windows', () => {
		startPlugin()
		fs.writeFileSync(page, 'export default null')
		change(page)
		expect(getProgram).toHaveBeenCalledTimes(1)
		jest.advanceTimersByTime(300)
		expect(generated()).toContain('"/draft"')

		fs.unlinkSync(page)
		change(page)
		expect(getProgram).toHaveBeenCalledTimes(2)
		jest.advanceTimersByTime(300)
		expect(generated()).not.toContain('"/draft"')
		expect(getProgram).toHaveBeenCalledTimes(3)
	})

	test.each([true, false])(
		'ignores only the generated file with useCaseSensitiveFileNames=%s',
		(caseSensitive) => {
			startPlugin(caseSensitive)
			change(output)
			jest.advanceTimersByTime(600)
			expect(getProgram).toHaveBeenCalledTimes(1)

			change(path.join(root, 'app/Routes.generated.ts'))
			jest.advanceTimersByTime(600)
			expect(getProgram).toHaveBeenCalledTimes(caseSensitive ? 2 : 1)
		},
	)

	test('skips pending generation when tsserver has closed the project', () => {
		startPlugin()
		change(page)
		isClosed.mockReturnValue(true)
		jest.advanceTimersByTime(300)
		expect(getProgram).toHaveBeenCalledTimes(1)
	})

	test('cancels pending work without logging after tsserver closes its log', () => {
		const shutdown = startPlugin()
		change(page)
		log.mockImplementation(() => {
			throw new Error('Log is closed')
		})
		shutdown()
		expect(close).toHaveBeenCalledTimes(1)
		jest.advanceTimersByTime(1000)
		expect(getProgram).toHaveBeenCalledTimes(1)
	})
})
