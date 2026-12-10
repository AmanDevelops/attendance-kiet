import assert from "node:assert/strict";
import test from "node:test";
import {
	personaName,
	personaRoast,
	pickLine,
} from "../src/utils/wrappedCopy.ts";
import {
	PERSONA_NAMES,
	WRAPPED_LINES,
	type WrappedLineKey,
} from "../src/utils/wrappedLines.ts";

test("every slot has options and no line repeats across slots", () => {
	const all = Object.values(WRAPPED_LINES).flat();
	assert.ok(Object.values(WRAPPED_LINES).every((lines) => lines.length > 0));
	assert.equal(new Set(all).size, all.length);
});

test("picks are stable per user and come from the slot's pool", () => {
	for (const key of Object.keys(WRAPPED_LINES) as WrappedLineKey[]) {
		const line = pickLine(key, "Tejash Singh");
		assert.equal(line, pickLine(key, "Tejash Singh"));
		assert.ok((WRAPPED_LINES[key] as readonly string[]).includes(line));
	}
});

test("different users can get different lines", () => {
	const names = Array.from({ length: 40 }, (_, i) => `Student ${i}`);
	assert.ok(new Set(names.map((n) => pickLine("bunks", n))).size > 1);
});

test("persona roast is empty without a persona", () => {
	assert.equal(personaRoast(undefined, "x"), "");
	assert.ok(
		(WRAPPED_LINES["Exam Refugee"] as readonly string[]).includes(
			personaRoast("Exam Refugee", "x"),
		),
	);
});

test("persona names keep the tier's own name and pick a stable display name", () => {
	for (const [title, names] of Object.entries(PERSONA_NAMES) as [
		keyof typeof PERSONA_NAMES,
		readonly string[],
	][]) {
		assert.equal(names[0], title);
		const shown = personaName(title, "Asha");
		assert.ok(names.includes(shown));
		assert.equal(shown, personaName(title, "Asha"));
	}
	assert.equal(personaName(undefined, "Asha"), "");
	const shownForMany = new Set(
		Array.from({ length: 40 }, (_, i) => personaName("Caveman", `S${i}`)),
	);
	assert.ok(shownForMany.size > 1);
});

test("titles from older builds don't crash the story", () => {
	const old = "75% Edgelord" as Parameters<typeof personaName>[0];
	assert.equal(personaName(old, "Asha"), "75% Edgelord");
	assert.equal(personaRoast(old, "Asha"), "");
});
