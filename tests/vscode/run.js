const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { runTests } = require('@vscode/test-electron')

function write(file, content) {
	fs.mkdirSync(path.dirname(file), { recursive: true })
	fs.writeFileSync(file, content)
}

function npm(cwd, ...args) {
	return execFileSync(process.execPath, [process.env.npm_execpath, ...args], {
		cwd,
		encoding: 'utf8',
	}).trim()
}

async function main() {
	// npm rejects inherited allow-scripts as a CLI override on nested installs.
	delete process.env.npm_config_allow_scripts
	const root = path.resolve(__dirname, '../..')
	const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'safe-router-vscode-'))
	const workspace = path.join(temp, 'workspace')
	const profile = path.join(temp, 'profile')
	try {
		const tarball = npm(root, 'pack', '--silent', '--pack-destination', temp)
		write(path.join(workspace, 'package.json'), '{"private":true}')
		npm(
			workspace,
			'install',
			'--ignore-scripts',
			'--no-audit',
			'--no-fund',
			path.join(temp, tarball),
			'typescript@7.0.2',
		)
		assert.equal(
			npm(workspace, 'exec', '--offline', '--', 'tsc', '--version'),
			'Version 7.0.2',
		)

		// Exercise the exact task users copy, including its folderOpen trigger.
		const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8')
		const task = readme.match(/```json\s*([^`]*"folderOpen"[^`]*)```/)
		assert.ok(task, 'Missing VS Code task in README')
		write(path.join(workspace, '.vscode/tasks.json'), task[1])
		write(
			path.join(workspace, 'tsconfig.json'),
			JSON.stringify({
				compilerOptions: { strict: true, module: 'NodeNext', target: 'ES2022' },
			}),
		)
		write(path.join(workspace, 'app/about/page.ts'), 'export default null\n')
		write(
			path.join(workspace, 'consumer.ts'),
			"import { routes } from './routes.generated'\nroutes.about.get()\n",
		)
		write(
			path.join(profile, 'User/settings.json'),
			JSON.stringify({
				'task.allowAutomaticTasks': 'on',
				'terminal.integrated.enablePersistentSessions': false,
				'telemetry.telemetryLevel': 'off',
			}),
		)

		await runTests({
			cachePath: path.join(root, 'node_modules/.cache/vscode-test'),
			vscodeExecutablePath: process.env.VSCODE_EXECUTABLE_PATH,
			extensionDevelopmentPath: __dirname,
			extensionTestsPath: path.join(__dirname, 'suite.js'),
			extensionTestsEnv: { npm_config_offline: 'true' },
			launchArgs: [
				workspace,
				'--disable-extensions',
				`--user-data-dir=${profile}`,
				`--extensions-dir=${path.join(temp, 'extensions')}`,
			],
		})
		npm(workspace, 'exec', '--offline', '--', 'tsc', '--noEmit')
		console.log(
			'PASS: TypeScript 7.0.2 checks the generated routes and consumer',
		)
	} finally {
		fs.rmSync(temp, { recursive: true, force: true, maxRetries: 3 })
	}
}

main().catch((error) => {
	console.error(error)
	process.exitCode = 1
})
