import type {
	AttendanceComponentInfo,
	LectureListProps,
} from "../types/response";

export interface RowAttendance {
	/** Slots with a PRESENT or ADJUSTED row. */
	attended: number;
	/** Distinct lecture slots the ERP returned. */
	held: number;
	/** Slots with at least one ADJUSTED row. */
	adjusted: number;
	/** Slots whose attendance value is not one of the three known statuses. */
	unknown: number;
}

export interface CachedCorrection {
	fingerprint: string;
	/** Fingerprint after applying this correction; lets reloads skip a fetch. */
	resultFingerprint?: string;
	stats: RowAttendance;
	expiresAt: number;
}

export type AttendanceStatus = "PRESENT" | "ADJUSTED" | "ABSENT";

export function toCount(value: unknown): number {
	const count = typeof value === "number" ? value : Number(value);
	return Number.isFinite(count) && count > 0 ? count : 0;
}

export function normalizeAttendanceStatus(
	value: unknown,
): AttendanceStatus | null {
	const status = String(value ?? "")
		.trim()
		.toUpperCase();
	if (status === "PRESENT" || status === "ADJUSTED" || status === "ABSENT") {
		return status;
	}
	return null;
}

/** "2026-11-10" or "10/11/2026" -> "2026-11-10"; other values are kept. */
export function normalizeLectureDate(value: unknown): string {
	const raw = String(value ?? "").trim();
	if (!raw) return "";
	const ymd = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
	if (ymd) return `${ymd[1]}-${ymd[2]}-${ymd[3]}`;
	const dmy = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
	if (dmy) {
		return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
	}
	return raw.toLowerCase().replace(/\s+/g, " ");
}

/** First HH:MM in a free-text slot -> minute of day; other values are kept. */
export function normalizeTimeSlot(value: unknown): string {
	const raw = String(value ?? "").trim();
	if (!raw) return "";
	const match = raw.match(/(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i);
	if (!match) return raw.toLowerCase().replace(/\s+/g, " ");

	let hours = Number.parseInt(match[1], 10);
	const minutes = Number.parseInt(match[2], 10);
	const meridiem = match[3]?.toUpperCase();
	if (hours > 23 || minutes > 59) {
		return raw.toLowerCase().replace(/\s+/g, " ");
	}

	if (meridiem === "PM" && hours < 12) {
		hours += 12;
	} else if (meridiem === "AM" && hours === 12) {
		hours = 0;
	} else if (!meridiem && hours >= 1 && hours <= 6) {
		// Same assumption as the checkup: 1-6 without AM/PM is afternoon.
		hours += 12;
	}

	return String(hours * 60 + minutes);
}

function lectureKey(row: LectureListProps, index: number): string {
	const date = normalizeLectureDate(row.planLecDate);
	const slot = normalizeTimeSlot(row.timeSlot);
	// Without both parts there is no safe way to tell a duplicate from a
	// genuinely separate lecture, so let each row stand on its own.
	if (!date || !slot) return `row:${index}`;
	return `${date}|${slot}`;
}

interface MergedRow {
	attended: boolean;
	adjusted: boolean;
	unknown: boolean;
}

/**
 * Collapses duplicate rows for the same day and slot.
 *
 * Duplicates are treated as corrections, not independent lectures: if any
 * copy is attended, the merged slot is attended. This makes the result
 * independent of the order the ERP returns the rows in. ADJUSTED is also
 * remembered separately so extra/special attendance can be de-duplicated
 * against the ERP's aggregate later.
 */
export function countRowAttendance(
	lectures: LectureListProps[],
): RowAttendance {
	const merged = new Map<string, MergedRow>();

	lectures.forEach((lecture, index) => {
		const status = normalizeAttendanceStatus(lecture.attendance);
		const candidate: MergedRow = {
			attended: status === "PRESENT" || status === "ADJUSTED",
			adjusted: status === "ADJUSTED",
			unknown: status === null,
		};
		const key = lectureKey(lecture, index);
		const existing = merged.get(key);

		if (!existing) {
			merged.set(key, candidate);
			return;
		}

		// A known status is always better than an unrecognized one.
		if (existing.unknown && !candidate.unknown) {
			merged.set(key, candidate);
			return;
		}
		if (candidate.unknown) return;

		existing.attended = existing.attended || candidate.attended;
		existing.adjusted = existing.adjusted || candidate.adjusted;
		existing.unknown = false;
	});

	let attended = 0;
	let adjusted = 0;
	let unknown = 0;
	for (const row of merged.values()) {
		if (row.unknown) {
			unknown += 1;
			continue;
		}
		if (row.attended) attended += 1;
		if (row.adjusted) adjusted += 1;
	}

	return { attended, held: merged.size, adjusted, unknown };
}

/**
 * Fingerprint of the ERP's own numbers. When these change, the cached row
 * correction is stale and the subject is worth re-checking.
 */
export function componentFingerprint(
	component: AttendanceComponentInfo,
): string {
	return [
		toCount(component.numberOfPeriods),
		toCount(component.numberOfPresent),
		toCount(component.numberOfExtraAttendance),
		component.presentPercentage ?? "null",
	].join("|");
}

export function needsRowFetch(
	component: AttendanceComponentInfo,
	entry: CachedCorrection | undefined,
	now = Date.now(),
): boolean {
	if (!entry) return true;
	if (entry.expiresAt <= now) return true;
	const fingerprint = componentFingerprint(component);
	// Accept either the raw ERP aggregate or the already-corrected result.
	// Callers that display cached corrections before scheduling should not
	// trigger a fresh sweep just because the numbers have already been fixed.
	return (
		entry.fingerprint !== fingerprint && entry.resultFingerprint !== fingerprint
	);
}

function withCounts(
	component: AttendanceComponentInfo,
	present: number,
	periods: number,
	extra: number,
): AttendanceComponentInfo {
	const percentage = periods > 0 ? (present / periods) * 100 : null;
	return {
		...component,
		numberOfPeriods: periods,
		numberOfPresent: present,
		numberOfExtraAttendance: extra,
		presentPercentage: percentage,
		presentPercentageWith:
			percentage === null ? "" : `${Math.round(percentage)}%`,
	};
}

/** Largest gap, in percentage points, still treated as ERP rounding. */
const ERP_PERCENTAGE_TOLERANCE = 0.5;

/**
 * True when the ERP's own `presentPercentage` agrees with its counts, i.e.
 * (present + extra) / periods. In that case the ERP has already decided what
 * the subject's attendance is, and the rows must not override it.
 */
export function isErpAggregateConsistent(
	component: AttendanceComponentInfo,
): boolean {
	const periods = toCount(component.numberOfPeriods);
	if (periods === 0) return false;
	const reported =
		component.presentPercentage === null ||
		component.presentPercentage === undefined
			? Number.NaN
			: Number(component.presentPercentage);
	if (!Number.isFinite(reported)) return false;
	const present =
		toCount(component.numberOfPresent) +
		toCount(component.numberOfExtraAttendance);
	return (
		Math.abs(reported - (present / periods) * 100) <= ERP_PERCENTAGE_TOLERANCE
	);
}

/**
 * Reconciles one component's ERP aggregate with its daywise rows.
 *
 * The ERP aggregate is what counts for eligibility, so the rules only let the
 * rows replace it when the ERP contradicts itself:
 *
 * - If the ERP's `presentPercentage` matches its own counts, the aggregate is
 *   kept as is. Otherwise ADJUSTED rows the ERP deliberately leaves out would
 *   inflate the subject.
 * - Rows only replace the aggregate when they cover at least as many slots as
 *   the ERP has charged for. Partial row lists (or a lab row that stands for
 *   two periods) leave the ERP numbers untouched in both directions.
 * - Special/extra attendance is kept, but any ADJUSTED row is treated as the
 *   same credit, so adjusted lectures are not counted twice.
 * - An unrecognized attendance status leaves the component untouched rather
 *   than silently counting it as absent.
 */
export function reconcileComponentWithRows(
	component: AttendanceComponentInfo,
	stats: RowAttendance,
): AttendanceComponentInfo {
	const erpPresent = toCount(component.numberOfPresent);
	const erpExtra = toCount(component.numberOfExtraAttendance);
	const erpPeriods = toCount(component.numberOfPeriods);
	const base = withCounts(component, erpPresent, erpPeriods, erpExtra);

	if (stats.held === 0 || stats.unknown > 0) return base;
	if (isErpAggregateConsistent(component)) return base;

	const rowsCoverErpPeriods = erpPeriods > 0 && stats.held >= erpPeriods;
	if (!rowsCoverErpPeriods) return base;

	// ADJUSTED rows already represent the special credit. Keep only the part
	// of numberOfExtraAttendance that the rows do not account for.
	const remainingExtra = Math.max(0, erpExtra - stats.adjusted);
	const present = stats.attended + remainingExtra;

	return withCounts(component, present, stats.held, 0);
}

export const DEFAULT_TARGET_PERCENTAGE = 75;
export const MIN_TARGET_PERCENTAGE = 60;
export const MAX_TARGET_PERCENTAGE = 90;

/** Clamps and rounds a percentage value into `[min, max]`, falling back safely. */
export function clampTargetPercentage(
	value: unknown,
	fallback: number = DEFAULT_TARGET_PERCENTAGE,
	min: number = 0,
	max: number = 100,
): number {
	const clamp = (n: number) => Math.max(min, Math.min(max, Math.round(n)));
	if (typeof value === "number" && Number.isFinite(value)) {
		return clamp(value);
	}
	if (typeof fallback === "number" && Number.isFinite(fallback)) {
		return clamp(fallback);
	}
	return clamp(DEFAULT_TARGET_PERCENTAGE);
}

/** Converts a target percentage within `[MIN, MAX]` to a `[0, 100]` slider fill percentage. */
export function sliderProgressPercent(
	value: number,
	min: number = MIN_TARGET_PERCENTAGE,
	max: number = MAX_TARGET_PERCENTAGE,
): number {
	if (max <= min) return 0;
	const clamped = clampTargetPercentage(
		value,
		DEFAULT_TARGET_PERCENTAGE,
		min,
		max,
	);
	return ((clamped - min) / (max - min)) * 100;
}

export interface AttendanceProjection {
	status: "safe" | "warning";
	message: string;
}

/**
 * Resolves the target attendance percentage for a subject: returns the clamped
 * per-course override when present, otherwise falls back to the global target.
 */
export function resolveSubjectTarget(
	courseCode: string,
	subjectOverrides: Record<string, number> = {},
	globalCriteria: number = DEFAULT_TARGET_PERCENTAGE,
): number {
	const fallback = clampTargetPercentage(
		globalCriteria,
		DEFAULT_TARGET_PERCENTAGE,
	);
	if (!Object.hasOwn(subjectOverrides, courseCode)) {
		return fallback;
	}
	return clampTargetPercentage(subjectOverrides[courseCode], fallback);
}

/**
 * Exact check for whether `present / total` meets `targetPercentage` without
 * IEEE-754 floating-point boundary drift (e.g. `29 / 100 * 100 < 29`).
 */
export function meetsAttendanceTarget(
	present: number,
	total: number,
	targetPercentage: number = DEFAULT_TARGET_PERCENTAGE,
): boolean {
	const safeTotal = toCount(total);
	if (safeTotal <= 0) return false;
	const safePresent = toCount(present);
	const target = clampTargetPercentage(
		targetPercentage,
		DEFAULT_TARGET_PERCENTAGE,
	);
	return safePresent * 100 >= target * safeTotal;
}

/**
 * Computes how many classes can still be missed or must be attended next to
 * meet `targetPercentage`, using scaled integer arithmetic at boundaries.
 */
export function calculateAttendanceProjection(
	present: number,
	total: number,
	targetPercentage: number = DEFAULT_TARGET_PERCENTAGE,
): AttendanceProjection {
	const safeTotal = toCount(total);
	if (safeTotal === 0) {
		return { status: "safe", message: "No classes held yet." };
	}

	const safePresent = toCount(present);
	const target = clampTargetPercentage(
		targetPercentage,
		DEFAULT_TARGET_PERCENTAGE,
	);

	if (target <= 0) {
		return {
			status: "safe",
			message:
				"You can miss all remaining classes without dropping below target",
		};
	}

	if (target >= 100) {
		if (safePresent < safeTotal) {
			return {
				status: "warning",
				message: "100% attendance is no longer mathematically achievable",
			};
		}
		return {
			status: "safe",
			message: "Try not to miss any more classes",
		};
	}

	const scaledPresent = safePresent * 100;
	const scaledTarget = target * safeTotal;

	if (scaledPresent >= scaledTarget) {
		const canMiss = Math.max(
			0,
			Math.floor((scaledPresent - scaledTarget) / target),
		);
		return {
			status: "safe",
			message:
				canMiss > 0
					? `You can miss ${canMiss} class${canMiss === 1 ? "" : "es"} only`
					: "Try not to miss any more classes",
		};
	}

	const needToAttend = Math.max(
		1,
		Math.ceil((scaledTarget - scaledPresent) / (100 - target)),
	);
	return {
		status: "warning",
		message: `Need to attend next ${needToAttend} class${
			needToAttend === 1 ? "" : "es"
		}`,
	};
}
