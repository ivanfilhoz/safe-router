const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { setTimeout: delay } = require('node:timers/promises')
const vscode = require('vscode')

async function waitFor(description, check) {
	const deadline = Date.now() + 30000
	do {
		if (await check()) {
			console.log(`PASS: ${description}`)
			return
		}
		await delay(200)
	} while (Date.now() < deadline)
	assert.fail(
		`Timed out: ${description}. Running tasks: ${vscode.tasks.taskExecutions.map((e) => e.task.name)}`,
	)
}

async function checkCompletions(consumer, expectProducts) {
	await vscode.window.showTextDocument(consumer)
	await waitFor(
		`autocomplete ${expectProducts ? 'includes' : 'excludes'} products`,
		async () => {
			const list = await vscode.commands.executeCommand(
				'vscode.executeCompletionItemProvider',
				consumer.uri,
				new vscode.Position(1, 'routes.'.length),
				'.',
			)
			const names = list?.items.map(({ label }) =>
				typeof label === 'string' ? label : label.label,
			)
			return (
				names?.includes('about') &&
				names.includes('products') === expectProducts
			)
		},
	)
}

exports.run = async () => {
	const root = vscode.workspace.workspaceFolders[0].uri.fsPath
	const file = path.join(root, 'routes.generated.ts')
	const output = () =>
		fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
	console.log('VS Code', vscode.version)
	// Never start the task here. Opening the workspace must be sufficient.
	await waitFor('folderOpen generates the initial route', () =>
		output().includes('"about"'),
	)
	const watchers = vscode.tasks.taskExecutions.filter(
		(e) => e.task.name === 'Watch safe-router routes',
	)
	try {
		assert.equal(watchers.length, 1, 'Expected one automatic watcher')
		const consumer = await vscode.workspace.openTextDocument(
			path.join(root, 'consumer.ts'),
		)
		await checkCompletions(consumer, false)
		const page = vscode.Uri.file(path.join(root, 'app/products/[id]/page.ts'))
		await vscode.workspace.fs.writeFile(
			page,
			Buffer.from('export default null\n'),
		)
		await waitFor('adding a dynamic route generates its parameters', () =>
			output().includes('"products.id": { id: string }'),
		)
		await checkCompletions(consumer, true)

		const document = await vscode.workspace.openTextDocument(page)
		const editor = await vscode.window.showTextDocument(document)
		assert.ok(
			await editor.edit((edit) =>
				edit.insert(
					new vscode.Position(0, 0),
					"import type { CreateSearchParams } from 'safe-router/helpers'\nexport type Query = CreateSearchParams<{ category: string }>\n",
				),
			),
		)
		assert.ok(await document.save())
		await waitFor('saving the page refreshes search parameter types', () =>
			output().includes('category: string'),
		)

		await vscode.workspace.fs.delete(page)
		await waitFor('deleting the page removes only its route', () => {
			const text = output()
			return text.includes('"about"') && !text.includes('products')
		})
		await checkCompletions(consumer, false)
	} finally {
		for (const watcher of watchers) watcher.terminate()
	}
}
