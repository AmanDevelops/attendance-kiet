import type { WrappedPersona } from "./wrapped";
import {
	PERSONA_NAMES,
	WRAPPED_LINES,
	type WrappedLineKey,
} from "./wrappedLines.ts";

function pick<T>(options: readonly T[], seed: string, slot: string): T {
	let hash = 2166136261;
	for (const char of `${seed}|${slot}`) {
		hash ^= char.codePointAt(0) ?? 0;
		hash = Math.imul(hash, 16777619);
	}
	return options[(hash >>> 0) % options.length];
}

export function pickLine(key: WrappedLineKey, seed: string): string {
	return pick(WRAPPED_LINES[key], seed, key);
}

export function personaRoast(
	title: WrappedPersona["title"] | undefined,
	seed: string,
): string {
	// Reports saved by older builds can carry a title that no longer exists.
	return title && title in WRAPPED_LINES ? pickLine(title, seed) : "";
}

/** The name shown for a persona tier, stable per student. */
export function personaName(
	title: WrappedPersona["title"] | undefined,
	seed: string,
): string {
	if (!title) return "";
	return title in PERSONA_NAMES
		? pick(PERSONA_NAMES[title], seed, `name:${title}`)
		: title;
}
