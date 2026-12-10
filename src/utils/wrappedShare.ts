import type { WrappedReport } from "./wrapped";

/** Only the fields the story renders. Nothing that identifies the student. */
const SHARED_FIELDS = [
	"percent",
	"present",
	"attended",
	"adjusted",
	"absent",
	"bunks",
	"total",
	"adjustedDays",
	"bunkedDays",
	"fullBunkDays",
	"recordedDays",
	"mostActiveWeek",
	"leastActiveWeek",
	"mostHated",
	"mostLoved",
	"mostActiveDay",
	"weekdays",
	"sleepyOwl",
	"earlyBunks",
	"earlyClasses",
	"persona",
	"atRiskCourses",
	"semesterSpectator",
	"firstDate",
	"lastDate",
	"unknown",
] as const satisfies readonly (keyof WrappedReport)[];

type SharedReport = Pick<WrappedReport, (typeof SHARED_FIELDS)[number]>;

export interface SharedWrapped {
	v: 1;
	name: string;
	year: number;
	report: SharedReport;
}

export function toSharedWrapped(
	report: WrappedReport,
	fullName: string,
	year: number,
): SharedWrapped {
	const shared = Object.fromEntries(
		SHARED_FIELDS.map((field) => [field, report[field]]),
	) as SharedReport;
	return {
		v: 1,
		name: fullName.trim().split(/\s+/)[0] ?? "",
		year,
		report: shared,
	};
}

/** Rebuilds a renderable report from untrusted share JSON, or null. */
export function parseSharedWrapped(
	value: unknown,
): { name: string; year: number; report: WrappedReport } | null {
	if (typeof value !== "object" || value === null) return null;
	const doc = value as Partial<SharedWrapped>;
	const report = doc.report as Partial<SharedReport> | undefined;
	if (
		doc.v !== 1 ||
		typeof doc.name !== "string" ||
		typeof doc.year !== "number" ||
		typeof report !== "object" ||
		report === null ||
		typeof report.percent !== "number" ||
		typeof report.total !== "number" ||
		!Array.isArray(report.weekdays) ||
		!Array.isArray(report.atRiskCourses)
	)
		return null;
	return {
		name: doc.name.slice(0, 40),
		year: doc.year,
		report: {
			...(report as SharedReport),
			courses: [],
			highest: undefined,
			lowest: undefined,
			months: [],
			weeks: [],
			earlyDates: 0,
		},
	};
}

export const SHARE_PARAM = "wrapped";

const SHARE_ID_PREFIX_RE = /^([A-Za-z0-9_-]{12})(?:\s|$)/;

/**
 * Extracts the 12-char share id from `?wrapped=...`, recovering the id when a
 * share sheet or messenger appends the share title after whitespace.
 */
export function parseShareParam(raw: string | null): string | null {
	if (!raw) return null;
	const trimmed = raw.trim();
	if (!trimmed) return null;
	const match = trimmed.match(SHARE_ID_PREFIX_RE);
	return match ? match[1] : trimmed;
}

export function shareUrl(id: string): string {
	const url = new URL(window.location.pathname, window.location.origin);
	url.searchParams.set(SHARE_PARAM, id);
	return url.toString();
}

// ── Browser cache ──────────────────────────────────────────────────

const CACHE_ROOT = "wrapped-report:";
// Bump when the report shape or persona names change, so stale copies refetch.
const CACHE_PREFIX = `${CACHE_ROOT}v4:`;
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;

interface CachedWrapped {
	savedAt: number;
	report: WrappedReport;
	failed: number;
}

function cacheKey(registrationNumber: string, year: number) {
	return `${CACHE_PREFIX}${registrationNumber}:${year}`;
}

export function readCachedWrapped(
	registrationNumber: string,
	year: number,
	now = Date.now(),
): Omit<CachedWrapped, "savedAt"> | null {
	try {
		const raw = localStorage.getItem(cacheKey(registrationNumber, year));
		if (!raw) return null;
		const cached = JSON.parse(raw) as CachedWrapped;
		if (
			typeof cached.savedAt !== "number" ||
			now - cached.savedAt > CACHE_TTL_MS ||
			typeof cached.report?.total !== "number"
		)
			return null;
		return { report: cached.report, failed: cached.failed ?? 0 };
	} catch {
		return null;
	}
}

export function writeCachedWrapped(
	registrationNumber: string,
	year: number,
	report: WrappedReport,
	failed: number,
	now = Date.now(),
) {
	try {
		// One entry per student: drop older years and other accounts.
		const stale: string[] = [];
		for (let i = 0; i < localStorage.length; i++) {
			const key = localStorage.key(i);
			if (key?.startsWith(CACHE_ROOT)) stale.push(key);
		}
		for (const key of stale) localStorage.removeItem(key);
		localStorage.setItem(
			cacheKey(registrationNumber, year),
			JSON.stringify({ savedAt: now, report, failed }),
		);
	} catch {
		// Storage full or blocked: Wrapped still works, just uncached.
	}
}
