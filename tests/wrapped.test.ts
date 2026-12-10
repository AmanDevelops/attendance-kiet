import assert from "node:assert/strict";
import test from "node:test";
import { calculateWrapped } from "../src/utils/wrapped.ts";

test("Wrapped filters year, future dates and invalid dates while counting adjusted attendance", () => {
	const stats = calculateWrapped(
		[
			{
				name: "Math",
				component: "Theory",
				rows: [
					{
						planLecDate: "01/01/2026",
						attendance: "PRESENT",
						dayName: "",
						timeSlot: "",
					},
					{
						planLecDate: "2026-02-02",
						attendance: "ADJUSTED",
						dayName: "",
						timeSlot: "",
					},
					{
						planLecDate: "2026-02-03",
						attendance: "ABSENT",
						dayName: "",
						timeSlot: "",
					},
					{
						planLecDate: "2025-12-31",
						attendance: "ABSENT",
						dayName: "",
						timeSlot: "",
					},
					{
						planLecDate: "2026-12-31",
						attendance: "ABSENT",
						dayName: "",
						timeSlot: "",
					},
					{
						planLecDate: "31/02/2026",
						attendance: "PRESENT",
						dayName: "",
						timeSlot: "",
					},
				],
			},
		],
		2026,
		"2026-12-09",
	);
	assert.equal(stats.present, 2);
	assert.equal(stats.absent, 1);
	assert.equal(stats.total, 3);
	assert.equal(stats.unknown, 1);
	assert.equal(stats.firstDate, "2026-01-01");
	assert.equal(stats.lastDate, "2026-02-03");
	assert.deepEqual(stats.months[1], { present: 1, total: 2 });
});

test("Wrapped retains zero-percent subjects as the lowest and handles empty years", () => {
	const stats = calculateWrapped(
		[
			{
				name: "Math",
				component: "Theory",
				rows: [
					{
						planLecDate: "2026-01-01",
						attendance: "ABSENT",
						dayName: "",
						timeSlot: "",
					},
				],
			},
		],
		2026,
		"2026-12-09",
	);
	assert.equal(stats.lowest?.percent, 0);
	const empty = calculateWrapped([], 2026, "2026-12-09");
	assert.equal(empty.percent, 0);
	assert.equal(empty.highest, undefined);
	assert.equal(empty.firstDate, undefined);
});

const row = (
	planLecDate: string,
	attendance: "PRESENT" | "ADJUSTED" | "ABSENT",
	timeSlot = "",
) => ({ planLecDate, attendance, timeSlot, dayName: "incorrect" });
const subject = (name: string, rows: ReturnType<typeof row>[]) => ({
	name,
	component: "Theory",
	rows,
});

test("credited attendance, physical attendance, bunk rates and course badges stay independent", () => {
	const report = calculateWrapped(
		[
			subject("Adjusted", [
				row("2026-01-01", "ADJUSTED"),
				row("2026-01-02", "ADJUSTED"),
			]),
			subject("Absent", [row("2026-01-01", "ABSENT")]),
			subject("Present", [row("2026-01-01", "PRESENT")]),
		],
		2026,
		"2026-12-09",
	);
	assert.equal(report.present, 3);
	assert.equal(report.attended, 1);
	assert.equal(report.adjusted, 2);
	assert.equal(report.bunks, 3);
	assert.equal(report.percent, 75);
	assert.equal(report.mostHated?.name, "Adjusted");
	assert.equal(report.courses[0].bunkRate, 100);
	assert.equal(report.semesterSpectator, true);
	assert.deepEqual(
		report.atRiskCourses.map((c) => c.name),
		["Absent"],
	);
});

test("Monday weeks expose honest boundary ranges and rank physical counts before rate", () => {
	const report = calculateWrapped(
		[
			subject("Math", [
				row("2026-01-01", "PRESENT"),
				row("2026-01-04", "ADJUSTED"),
				row("2026-01-05", "PRESENT"),
				row("2026-01-06", "PRESENT"),
				row("2026-01-07", "ABSENT"),
				row("2026-01-12", "ADJUSTED"),
			]),
		],
		2026,
		"2026-01-13",
	);
	assert.equal(report.weeks.length, 3);
	assert.equal(report.weeks[0].weekStart, "2025-12-29");
	assert.equal(report.weeks[0].rangeStart, "2026-01-01");
	assert.equal(report.weeks[0].weekEnd, "2026-01-04");
	assert.equal(report.weeks[2].weekEnd, "2026-01-18");
	assert.equal(report.weeks[2].rangeEnd, "2026-01-13");
	assert.equal(report.weeks[2].lastDate, "2026-01-12");
	assert.equal(report.mostActiveWeek?.weekStart, "2026-01-05");
	// 12 Jan had only 1 class so far, too short to rank.
	assert.equal(report.leastActiveWeek?.weekStart, "2025-12-29");
	assert.equal(report.mostActiveDay?.name, "Monday");
});

test("week ties use credited rate then earlier date; weekday ties use Monday order", () => {
	const report = calculateWrapped(
		[
			subject("Math", [
				row("2026-01-05", "PRESENT"),
				row("2026-01-06", "ABSENT"),
				row("2026-01-12", "PRESENT"),
				row("2026-01-19", "PRESENT"),
			]),
		],
		2026,
		"2026-12-09",
	);
	assert.equal(report.mostActiveWeek?.weekStart, "2026-01-12");
	assert.equal(report.leastActiveWeek?.weekStart, "2026-01-05");
});

test("sleepy owl counts first two DISTINCT parsed starts, including simultaneous classes", () => {
	const rows = [
		row("2026-01-05", "ABSENT", "08:00 - 09:00"),
		row("2026-01-05", "ADJUSTED", "8:00 AM – 9:00 AM"),
		row("2026-01-05", "ABSENT", "09:00 to 10:00"),
		row("2026-01-05", "PRESENT", "10:00-11:00"),
		row("2026-01-06", "PRESENT", "12:00 AM - 1:00 AM"),
		row("2026-01-06", "ABSENT", "12:00 PM - 1:00 PM"),
		row("2026-01-06", "PRESENT", "13:00-14:00"),
		row("2026-01-07", "PRESENT", "9 a.m. - 10 a.m."),
		...["", "25:00", "9:99", "0 AM", "unknown", "- 09:00"].map((time) =>
			row("2026-01-08", "ABSENT", time),
		),
	];
	const report = calculateWrapped([subject("Math", rows)], 2026, "2026-12-09");
	assert.equal(report.earlyClasses, 6);
	assert.equal(report.earlyBunks, 4);
	assert.equal(report.earlyDates, 3);
	assert.equal(report.sleepyOwl, true);
	const half = calculateWrapped(
		[
			subject("Math", [
				row("2026-01-05", "ABSENT", "8 AM"),
				row("2026-01-05", "ABSENT", "9 AM"),
				row("2026-01-06", "PRESENT", "8 AM"),
				row("2026-01-07", "PRESENT", "8 AM"),
			]),
		],
		2026,
		"2026-12-09",
	);
	assert.equal(half.sleepyOwl, false);
	assert.equal(
		calculateWrapped([subject("Math", rows.slice(0, 7))], 2026, "2026-12-09")
			.sleepyOwl,
		false,
	);
});

test("persona boundaries include zero percent and exclude missing data", async () => {
	const { getWrappedPersona } = await import("../src/utils/wrapped.ts");
	for (const [percent, title] of [
		[100, "Caveman"],
		[94.01, "Caveman"],
		[94, "Attendance Trooper"],
		[90, "Attendance Trooper"],
		[89.99, "Semester Survivor"],
		[75, "Semester Survivor"],
		[74.99, "Exam Refugee"],
		[60, "Exam Refugee"],
		[59.99, "Exam Refugee"],
		[0, "Exam Refugee"],
	] as const) {
		assert.equal(getWrappedPersona(percent, 10)?.title, title);
	}
	assert.notEqual(
		getWrappedPersona(59, 10)?.subtitle,
		getWrappedPersona(60, 10)?.subtitle,
	);
	assert.equal(getWrappedPersona(0, 0), null);
	assert.equal(getWrappedPersona(Number.NaN, 10), null);
});

test("null, malformed runtime dates, empty and future years remain safe", () => {
	assert.equal(calculateWrapped(null, 2026, "2026-12-09").persona, null);
	const subjects = [
		subject("Math", [
			row("2026-01-01", "PRESENT"),
			row(null as unknown as string, "ABSENT"),
			row("2026-02-30", "ABSENT"),
		]),
	];
	const report = calculateWrapped(subjects, 2027, "2026-12-09");
	assert.equal(report.total, 0);
	assert.equal(report.unknown, 2);
	assert.equal(report.mostActiveWeek, undefined);
	assert.equal(report.sleepyOwl, false);
	assert.equal(calculateWrapped(subjects, 2026, "bad").total, 0);
	assert.equal(calculateWrapped(subjects, Number.NaN, "2026-12-09").total, 0);
});

test("bunked days count unique dates across subjects and distinguish full from partial days", () => {
	const row = (
		date: string,
		attendance: "PRESENT" | "ABSENT" | "ADJUSTED",
	) => ({
		planLecDate: date,
		attendance,
		timeSlot: "09:00 - 10:00",
		dayName: "",
	});
	const report = calculateWrapped(
		[
			{
				name: "Math",
				component: "Theory",
				rows: [
					row("2026-09-01", "ABSENT"),
					row("2026-09-01", "ABSENT"),
					row("2026-09-02", "ADJUSTED"),
					row("2026-09-03", "PRESENT"),
					row("2026-09-04", "ABSENT"),
				],
			},
			{
				name: "Physics",
				component: "Theory",
				rows: [
					row("2026-09-01", "PRESENT"),
					row("2026-09-02", "ABSENT"),
					row("2026-09-03", "PRESENT"),
					row("2026-09-04", "ADJUSTED"),
					row("2027-01-01", "ABSENT"),
				],
			},
		],
		2026,
		"2026-12-10",
	);
	assert.equal(report.recordedDays, 4);
	assert.equal(report.bunkedDays, 3);
	assert.equal(report.fullBunkDays, 2);
	assert.equal(report.adjustedDays, 2);
	const empty = calculateWrapped([], 2026, "2026-12-10");
	assert.equal(empty.bunkedDays, 0);
	assert.equal(empty.fullBunkDays, 0);
});

test("short weeks don't count as most or least active", () => {
	const week = (start: number, present: number, total: number) =>
		Array.from({ length: total }, (_, i) =>
			row(
				`2026-08-${String(start + (i % 5)).padStart(2, "0")}`,
				i < present ? "PRESENT" : "ABSENT",
			),
		);
	const report = calculateWrapped(
		[
			subject("Math", [
				...week(3, 0, 2), // 3–9 Aug: only 2 classes, all missed
				...week(10, 8, 10),
				...week(17, 9, 10),
				...week(24, 6, 10),
			]),
		],
		2026,
		"2026-08-31",
	);
	assert.equal(report.leastActiveWeek?.weekStart, "2026-08-24");
	assert.equal(report.mostActiveWeek?.weekStart, "2026-08-17");
});

test("favourite class is the lowest bunk rate and never repeats the hated one", () => {
	const two = calculateWrapped(
		[
			subject("Maths", [
				row("2026-03-02", "PRESENT"),
				row("2026-03-03", "PRESENT"),
				row("2026-03-04", "PRESENT"),
			]),
			subject("Physics", [
				row("2026-03-02", "ABSENT"),
				row("2026-03-03", "PRESENT"),
				row("2026-03-04", "ABSENT"),
			]),
		],
		2026,
		"2026-03-10",
	);
	assert.equal(two.mostHated?.name, "Physics");
	assert.equal(two.mostLoved?.name, "Maths");
	const one = calculateWrapped(
		[subject("Only", [row("2026-03-02", "PRESENT")])],
		2026,
		"2026-03-10",
	);
	assert.equal(one.mostLoved, undefined);
});

test("least active week is never the same week as most active", () => {
	const report = calculateWrapped(
		[
			subject("Math", [
				row("2026-03-02", "PRESENT"),
				row("2026-03-03", "ABSENT"),
			]),
		],
		2026,
		"2026-03-10",
	);
	assert.equal(report.mostActiveWeek?.weekStart, "2026-03-02");
	assert.equal(report.leastActiveWeek, undefined);
});

test("least active week must be a full timetable week that was bunked", () => {
	const week = (start: number, present: number, total: number) =>
		Array.from({ length: total }, (_, i) =>
			row(
				`2026-09-${String(start + (i % 5)).padStart(2, "0")}`,
				i < present ? "PRESENT" : "ABSENT",
			),
		);
	const report = calculateWrapped(
		[
			subject("Math", [
				...week(7, 10, 10),
				...week(14, 3, 6), // holiday week: only 6 classes ran
				...week(21, 4, 10), // full week, mostly bunked
				...week(28, 9, 10),
			]),
		],
		2026,
		"2026-10-05",
	);
	assert.equal(report.leastActiveWeek?.weekStart, "2026-09-21");
});
