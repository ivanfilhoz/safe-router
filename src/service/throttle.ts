export function throttle<Args extends unknown[]>(
	func: (...args: Args) => void,
	limit: number,
) {
	let timer: ReturnType<typeof setTimeout> | undefined
	let pending: Args | undefined

	function throttled(...args: Args) {
		if (timer !== undefined) {
			pending = args
			return
		}

		pending = undefined
		timer = setTimeout(() => {
			timer = undefined
			if (pending) throttled(...pending)
		}, limit)
		func(...args)
	}

	throttled.cancel = () => {
		clearTimeout(timer)
		timer = undefined
		pending = undefined
	}

	return throttled
}
