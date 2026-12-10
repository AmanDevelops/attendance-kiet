import type { LectureListProps } from "../types/response";

export interface WrappedSubject {
	name: string;
	component: string;
	rows: LectureListProps[];
}

export interface WrappedCounts {
	/** Credited attendance: PRESENT + ADJUSTED. */
	present: number;
	attended: number;
	adjusted: number;
	absent: number;
	/** Physically missed: ADJUSTED + ABSENT. */
	bunks: number;
	total: number;
	/** Credited attendance percentage. */
	percent: number;
}
export interface WrappedCourse extends WrappedCounts {
	name: string;
	component: string;
	bunkRate: number;
}
export interface WrappedWeek extends WrappedCounts {
	/** Full calendar week, including dates outside the recap. */
	weekStart: string;
	weekEnd: string;
	/** Calendar week clipped to the requested year and today. */
	rangeStart: string;
	rangeEnd: string;
	firstDate: string;
	lastDate: string;
}
export interface WrappedWeekday extends WrappedCounts {
	/** JavaScript weekday index: Sunday = 0. */
	day: number;
	name: string;
}
export interface WrappedPersona {
	title:
		| "Caveman"
		| "Attendance Trooper"
		| "Semester Survivor"
		| "Exam Refugee";
	subtitle: string;
}
export interface WrappedReport extends WrappedCounts {
	courses: WrappedCourse[];
	highest: WrappedCourse | undefined;
	lowest: WrappedCourse | undefined;
	mostHated: WrappedCourse | undefined;
	/** Lowest bunk rate; undefined when it would just repeat mostHated. */
	mostLoved: WrappedCourse | undefined;
	atRiskCourses: WrappedCourse[];
	semesterSpectator: boolean;
	persona: WrappedPersona | null;
	months: { present: number; total: number }[];
	weeks: WrappedWeek[];
	weekdays: WrappedWeekday[];
	mostActiveWeek: WrappedWeek | undefined;
	leastActiveWeek: WrappedWeek | undefined;
	mostActiveDay: WrappedWeekday | undefined;
	earlyClasses: number;
	earlyBunks: number;
	earlyDates: number;
	sleepyOwl: boolean;
	firstDate: string | undefined;
	lastDate: string | undefined;
	unknown: number;
	bunkedDays: number;
	fullBunkDays: number;
	adjustedDays: number;
	recordedDays: number;
}

function dateKey(raw: unknown): string | null {
	if (typeof raw !== "string") return null;
	const match = raw
		.trim()
		.match(
			/^(?:(\d{4})-(\d{2})-(\d{2})|(\d{1,2})\/(\d{1,2})\/(\d{4}))(?:$|[ T])/,
		);
	if (!match) return null;
	const year = Number(match[1] || match[6]);
	const month = Number(match[2] || match[5]);
	const day = Number(match[3] || match[4]);
	const date = new Date(0);
	date.setUTCFullYear(year, month - 1, day);
	return date.getUTCFullYear() === year &&
		date.getUTCMonth() === month - 1 &&
		date.getUTCDate() === day
		? `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
		: null;
}
function shift(date: string, days: number): string {
	const value = new Date(`${date}T00:00:00Z`);
	value.setUTCDate(value.getUTCDate() + days);
	return value.toISOString().slice(0, 10);
}

/** Parse the start only; never derive a start from an end time or row order. */
function startMinutes(raw: unknown): number | null {
	if (typeof raw !== "string") return null;
	const match = raw
		.trim()
		.match(/^(\d{1,2})(?::(\d{2}))?\s*([ap]\.?m\.?)?(?=\s*(?:$|[-–—]|to\b))/i);
	if (!match) return null;
	let hour = Number(match[1]);
	const minute = Number(match[2] || 0);
	if (minute > 59) return null;
	if (match[3]) {
		if (hour < 1 || hour > 12) return null;
		hour = (hour % 12) + (/^p/i.test(match[3]) ? 12 : 0);
	} else if (hour > 23) return null;
	return hour * 60 + minute;
}
function counts(): WrappedCounts {
	return {
		present: 0,
		attended: 0,
		adjusted: 0,
		absent: 0,
		bunks: 0,
		total: 0,
		percent: 0,
	};
}
function add(target: WrappedCounts, status: string) {
	target.total++;
	if (status === "PRESENT") target.attended++;
	if (status === "ADJUSTED") target.adjusted++;
	if (status === "ABSENT") target.absent++;
	target.present = target.attended + target.adjusted;
	target.bunks = target.adjusted + target.absent;
	target.percent = (target.present / target.total) * 100;
}
const lexical = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const courseOrder = (a: WrappedCourse, b: WrappedCourse) =>
	lexical(a.name, b.name) || lexical(a.component, b.component);

export function getWrappedPersona(
	percent: number,
	total: number,
): WrappedPersona | null {
	if (
		!Number.isFinite(total) ||
		total <= 0 ||
		!Number.isFinite(percent) ||
		percent < 0 ||
		percent > 100
	)
		return null;
	if (percent > 94)
		return {
			title: "Caveman",
			subtitle: "2026 mein bhi saari classes. evolution skipped. 🗿",
		};
	if (percent >= 90)
		return {
			title: "Attendance Trooper",
			subtitle: "college hai, border posting nahi.",
		};
	if (percent >= 75)
		return {
			title: "Semester Survivor",
			subtitle: "ek bunk aur. phir calculator nikaal.",
		};
	if (percent >= 60)
		return {
			title: "Exam Refugee",
			subtitle: "ab admit card ke liye haath jod.",
		};
	return {
		title: "Exam Refugee",
		subtitle: "ID card pe photo hai, class mein nahi. 💀",
	};
}

export function calculateWrapped(
	subjects: WrappedSubject[] | null | undefined,
	year: number,
	today: string,
): WrappedReport {
	const cutoff = dateKey(today);
	const valid =
		Number.isInteger(year) && year >= 1 && year <= 9999 && cutoff !== null;
	const totals = counts();
	const months = Array.from({ length: 12 }, () => ({ present: 0, total: 0 }));
	const weekMap = new Map<string, WrappedWeek>();
	const dayMap = new Map<number, WrappedWeekday>();
	const calendarDays = new Map<string, WrappedCounts>();
	const slots = new Map<string, { start: number; bunk: boolean }[]>();
	const dates: string[] = [];
	let unknown = 0;
	const courses: WrappedCourse[] = [];
	for (const subject of subjects ?? []) {
		const course: WrappedCourse = {
			name: subject.name,
			component: subject.component,
			...counts(),
			bunkRate: 0,
		};
		for (const row of subject.rows ?? []) {
			const date = dateKey(row?.planLecDate);
			if (!date) {
				unknown++;
				continue;
			}
			if (!valid || Number(date.slice(0, 4)) !== year || date > cutoff)
				continue;
			if (!["PRESENT", "ADJUSTED", "ABSENT"].includes(row.attendance)) {
				unknown++;
				continue;
			}
			add(course, row.attendance);
			add(totals, row.attendance);
			const calendarDay = calendarDays.get(date) ?? counts();
			add(calendarDay, row.attendance);
			calendarDays.set(date, calendarDay);
			dates.push(date);
			const month = months[Number(date.slice(5, 7)) - 1];
			month.total++;
			if (row.attendance !== "ABSENT") month.present++;
			const day = new Date(`${date}T00:00:00Z`).getUTCDay();
			const weekStart = shift(date, -((day + 6) % 7));
			let week = weekMap.get(weekStart);
			if (!week) {
				const weekEnd = shift(weekStart, 6);
				week = {
					...counts(),
					weekStart,
					weekEnd,
					rangeStart: [
						weekStart,
						`${String(year).padStart(4, "0")}-01-01`,
					].sort()[1],
					rangeEnd: [
						weekEnd,
						`${String(year).padStart(4, "0")}-12-31`,
						cutoff,
					].sort()[0],
					firstDate: date,
					lastDate: date,
				};
				weekMap.set(weekStart, week);
			}
			week.firstDate = date < week.firstDate ? date : week.firstDate;
			week.lastDate = date > week.lastDate ? date : week.lastDate;
			add(week, row.attendance);
			let weekday = dayMap.get(day);
			if (!weekday) {
				weekday = {
					...counts(),
					day,
					name: [
						"Sunday",
						"Monday",
						"Tuesday",
						"Wednesday",
						"Thursday",
						"Friday",
						"Saturday",
					][day],
				};
				dayMap.set(day, weekday);
			}
			add(weekday, row.attendance);
			const start = startMinutes(row.timeSlot);
			if (start !== null) {
				const entries = slots.get(date) ?? [];
				entries.push({ start, bunk: row.attendance !== "PRESENT" });
				slots.set(date, entries);
			}
		}
		if (course.total) {
			course.bunkRate = (course.bunks / course.total) * 100;
			courses.push(course);
		}
	}
	const ranked = [...courses].sort(
		(a, b) => b.percent - a.percent || courseOrder(a, b),
	);
	const hated = [...courses].sort(
		(a, b) => b.bunkRate - a.bunkRate || b.bunks - a.bunks || courseOrder(a, b),
	);
	const loved = [...courses].sort(
		(a, b) =>
			a.bunkRate - b.bunkRate || b.attended - a.attended || courseOrder(a, b),
	);
	const weeks = [...weekMap.values()].sort((a, b) =>
		lexical(a.weekStart, b.weekStart),
	);
	// Rank only weeks where the full timetable ran (at least 80% of a typical
	// week's classes), so "least active" means classes happened and were
	// bunked, not a short semester-start or holiday week.
	const weekSizes = weeks.map((week) => week.total).sort((x, y) => x - y);
	const typical = weekSizes[Math.floor(weekSizes.length / 2)] ?? 0;
	const fullWeeks = weeks.filter((week) => week.total * 5 >= typical * 4);
	const most = [...fullWeeks].sort(
		(a, b) =>
			b.attended - a.attended ||
			b.percent - a.percent ||
			lexical(a.weekStart, b.weekStart),
	);
	const least = [...fullWeeks].sort(
		(a, b) =>
			a.attended - b.attended ||
			a.percent - b.percent ||
			lexical(a.weekStart, b.weekStart),
	);
	const weekdays = [...dayMap.values()].sort(
		(a, b) => ((a.day + 6) % 7) - ((b.day + 6) % 7),
	);
	const activeDays = [...weekdays].sort(
		(a, b) =>
			b.attended - a.attended ||
			b.percent - a.percent ||
			((a.day + 6) % 7) - ((b.day + 6) % 7),
	);
	let earlyClasses = 0;
	let earlyBunks = 0;
	for (const entries of slots.values()) {
		const starts = [...new Set(entries.map((entry) => entry.start))]
			.sort((a, b) => a - b)
			.slice(0, 2);
		for (const entry of entries)
			if (starts.includes(entry.start)) {
				earlyClasses++;
				if (entry.bunk) earlyBunks++;
			}
	}
	const atRiskCourses = courses.filter((course) => course.percent < 75);
	dates.sort();
	return {
		...totals,
		courses,
		highest: ranked[0],
		lowest: [...courses].sort(
			(a, b) => a.percent - b.percent || courseOrder(a, b),
		)[0],
		mostHated: hated[0],
		mostLoved: loved[0] && loved[0] !== hated[0] ? loved[0] : undefined,
		atRiskCourses,
		semesterSpectator: atRiskCourses.length > 0,
		persona: getWrappedPersona(totals.percent, totals.total),
		months,
		weeks,
		weekdays,
		mostActiveWeek: most[0],
		leastActiveWeek: least.find((week) => week !== most[0]),
		mostActiveDay: activeDays[0],
		earlyClasses,
		earlyBunks,
		earlyDates: slots.size,
		sleepyOwl:
			earlyClasses >= 4 && slots.size >= 3 && earlyBunks / earlyClasses > 0.5,
		firstDate: dates[0],
		lastDate: dates.at(-1),
		unknown,
		bunkedDays: [...calendarDays.values()].filter((day) => day.bunks > 0)
			.length,
		fullBunkDays: [...calendarDays.values()].filter((day) => day.attended === 0)
			.length,
		adjustedDays: [...calendarDays.values()].filter((day) => day.adjusted > 0)
			.length,
		recordedDays: calendarDays.size,
	};
}
