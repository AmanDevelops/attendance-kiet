import type { WrappedPersona } from "./wrapped";
import { WRAPPED_LINES, type WrappedLineKey } from "./wrappedLines.ts";

export function pickLine(key: WrappedLineKey, seed: string): string {
	const lines = WRAPPED_LINES[key];
	let hash = 2166136261;
	for (const char of `${seed}|${key}`) {
		hash ^= char.codePointAt(0) ?? 0;
		hash = Math.imul(hash, 16777619);
	}
	return lines[(hash >>> 0) % lines.length];
}

export function personaRoast(
	title: WrappedPersona["title"] | undefined,
	seed: string,
): string {
	return title ? pickLine(title, seed) : "";
}
