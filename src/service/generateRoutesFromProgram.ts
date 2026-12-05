import * as fs from 'node:fs'
import * as path from 'node:path'
import type ts from 'typescript'
import { compile } from './compile'
import type { RouterName } from './routerRegistry'

export type GenerateRoutesFromProgramOptions = {
	compiler: typeof ts
	program: ts.Program
	router: RouterName
	routesDirPath: string
	outputFilePath: string
}

export type GenerateRoutesFromProgramResult = {
	outputFilePath: string
	contents: string
}

export function generateRoutesFromProgram({
	compiler,
	program,
	router,
	routesDirPath,
	outputFilePath,
}: GenerateRoutesFromProgramOptions): GenerateRoutesFromProgramResult {
	const contents = compile(compiler, program, router, routesDirPath)

	fs.mkdirSync(path.dirname(outputFilePath), { recursive: true })
	fs.writeFileSync(outputFilePath, contents, 'utf8')

	return {
		contents,
		outputFilePath,
	}
}
