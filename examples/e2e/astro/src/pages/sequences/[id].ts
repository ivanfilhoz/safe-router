import type { CreateSearchParams } from 'safe-router/helpers'

type Props = {
	searchParams: CreateSearchParams<{ filter: string; sort?: string }>
}

export function GET() {
	return new Response()
}
