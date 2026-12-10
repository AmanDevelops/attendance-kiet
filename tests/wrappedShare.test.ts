import assert from "node:assert/strict";
import test from "node:test";
import { calculateWrapped } from "../src/utils/wrapped.ts";
import {
	parseSharedWrapped,
	parseShareParam,
	readCachedWrapped,
	toSharedWrapped,
	writeCachedWrapped,
} from "../src/utils/wrappedShare.ts";

const report = calculateWrapped(
	["Math", "Physics Lab"].map((name, i) => ({
		name,
		component: "Theory",
		rows: ["PRESENT", "ABSENT", "ADJUSTED", "PRESENT"].map((attendance, d) => ({
			planLecDate: `2026-03-0${d + 2 + i}`,
			attendance,
			dayName: "",
			timeSlot: "09:00 - 10:00",
		})),
	})),
	2026,
	"2026-12-10",
);

test("shared snapshot keeps only the first name and the rendered fields", () => {
	const shared = toSharedWrapped(report, "  Asha  Kumari Singh ", 2026);
	assert.equal(shared.name, "Asha");
	assert.equal(shared.v, 1);
	const json = JSON.stringify(shared);
	assert.ok(!json.includes("Kumari"));
	for (const field of ["courses", "weeks", "months", "highest", "lowest"])
		assert.ok(!(field in shared.report), `${field} should not be shared`);
	assert.ok(json.length < 16 * 1024, "fits the backend size limit");
});

test("shared snapshot round-trips into a renderable report", () => {
	const parsed = parseSharedWrapped(
		JSON.parse(JSON.stringify(toSharedWrapped(report, "Asha", 2026))),
	);
	assert.ok(parsed);
	assert.equal(parsed.name, "Asha");
	assert.equal(parsed.report.percent, report.percent);
	assert.deepEqual(parsed.report.weekdays, report.weekdays);
	assert.deepEqual(parsed.report.courses, []);
});

test("broken or foreign share JSON is rejected", () => {
	for (const value of [
		null,
		"x",
		[],
		{ v: 2, name: "a", year: 2026, report: {} },
		{ v: 1, name: "a", year: 2026 },
		{ v: 1, name: 5, year: 2026, report: { percent: 1, total: 1 } },
		{ v: 1, name: "a", year: 2026, report: { percent: "1", total: 1 } },
	])
		assert.equal(parseSharedWrapped(value), null);
});

test("report cache is per student, expires after 12 hours and keeps one entry", () => {
	const store = new Map<string, string>();
	globalThis.localStorage = {
		getItem: (k: string) => store.get(k) ?? null,
		setItem: (k: string, v: string) => void store.set(k, v),
		removeItem: (k: string) => void store.delete(k),
		clear: () => store.clear(),
		key: (i: number) => [...store.keys()][i] ?? null,
		get length() {
			return store.size;
		},
	} as Storage;

	const now = 1_000_000;
	writeCachedWrapped("A1", 2026, report, 1, now);
	assert.equal(readCachedWrapped("A1", 2026, now + 1000)?.failed, 1);
	assert.equal(readCachedWrapped("B2", 2026, now), null);
	assert.equal(readCachedWrapped("A1", 2026, now + 12 * 3600 * 1000 + 1), null);

	writeCachedWrapped("B2", 2026, report, 0, now);
	assert.equal(
		readCachedWrapped("A1", 2026, now),
		null,
		"other student dropped",
	);
	assert.equal(store.size, 1);
});

test("cache entries from older versions are ignored and cleaned up", () => {
	const store = new Map<string, string>([
		[
			"wrapped-report:v1:A1:2026",
			JSON.stringify({ savedAt: 1, report, failed: 0 }),
		],
	]);
	globalThis.localStorage = {
		getItem: (k: string) => store.get(k) ?? null,
		setItem: (k: string, v: string) => void store.set(k, v),
		removeItem: (k: string) => void store.delete(k),
		clear: () => store.clear(),
		key: (i: number) => [...store.keys()][i] ?? null,
		get length() {
			return store.size;
		},
	} as Storage;
	assert.equal(readCachedWrapped("A1", 2026, 2), null);
	writeCachedWrapped("A1", 2026, report, 0, 2);
	assert.deepEqual([...store.keys()], ["wrapped-report:v4:A1:2026"]);
});

test("parseShareParam recovers 12-char id when share text is appended", () => {
	assert.equal(parseShareParam("JeMZb-qw5wNi"), "JeMZb-qw5wNi");
	assert.equal(
		parseShareParam("JeMZb-qw5wNi Abhay's 2026 Attendance Wrapped 👀"),
		"JeMZb-qw5wNi",
	);
	assert.equal(parseShareParam("  JeMZb-qw5wNi \n"), "JeMZb-qw5wNi");
	assert.equal(parseShareParam("bad-id"), "bad-id");
	assert.equal(parseShareParam("   "), null);
	assert.equal(parseShareParam(null), null);
});
