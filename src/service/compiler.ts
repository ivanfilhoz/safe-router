import type ts from 'typescript'

const workspaceCompiler: Partial<typeof ts> = require('typescript')

// Native TypeScript 7.0 ships tsc without the JavaScript compiler API.
export const compiler: typeof ts =
	typeof workspaceCompiler.createProgram === 'function'
		? (workspaceCompiler as typeof ts)
		: require('@typescript/typescript6')
