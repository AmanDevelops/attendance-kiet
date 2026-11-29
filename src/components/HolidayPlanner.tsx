import axios from "axios";
import Cookies from "js-cookie";
import {
	AlertCircle,
	AlertTriangle,
	CalendarPlus,
	Check,
	ChevronDown,
	ChevronUp,
	Clock,
	Loader2,
	Palmtree,
	Play,
	Plus,
	RefreshCw,
	Sparkles,
	Trash2,
	Undo2,
	X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAppContext } from "../contexts/AppContext";
import {
	AUTH_COOKIE_NAME,
	getBaseUrl,
	NON_WORKING_DAYS,
	STUDENT_ID_COOKIE_NAME,
} from "../types/constants";
import type { PlannedClass, SavedHoliday } from "../types/holiday";
import type { ScheduleEntry, ScheduleResponse } from "../types/response";
import {
	fetchStudentId,
	formatAuthHeader,
	formatNonWorkingDay,
	getWeekRange,
	isNonWorkingDayKey,
	parseScheduleDate,
	toDateKey,
} from "../types/utils";
import {
	calculateProjectedAbsenceCounts,
	reconcileHolidayClasses,
} from "../utils/holiday";

// --------------- Re-export Types ---------------

export type { PlannedClass, SavedHoliday } from "../types/holiday";

// --------------- Local Storage ---------------

const STORAGE_KEY = "kiet_attendance_saved_holidays";

function loadHolidays(): SavedHoliday[] {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		return raw ? JSON.parse(raw) : [];
	} catch {
		return [];
	}
}

function saveHolidays(holidays: SavedHoliday[]) {
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(holidays));
	} catch (err) {
		console.error("Failed to save holidays to localStorage", err);
	}
}

// --------------- Helpers ---------------

function parseDateInput(s: string): Date {
	const [y, m, d] = s.split("-").map(Number);
	return new Date(y, m - 1, d);
}

function eachDayBetween(start: string, end: string): Date[] {
	const days: Date[] = [];
	const s = parseDateInput(start);
	const e = parseDateInput(end);
	const cur = new Date(s);
	while (cur <= e) {
		days.push(new Date(cur));
		cur.setDate(cur.getDate() + 1);
	}
	return days;
}

function formatShortDate(d: Date): string {
	return d.toLocaleDateString("en-US", {
		weekday: "short",
		month: "short",
		day: "numeric",
	});
}

function formatReadableRange(start: string, end: string): string {
	const s = parseDateInput(start);
	const e = parseDateInput(end);
	const opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" };
	return `${s.toLocaleDateString("en-US", opts)} – ${e.toLocaleDateString("en-US", opts)}`;
}

function formatDisplayTime(timeString: string): string {
	if (!timeString) return "";
	const timePart = timeString.includes(" ")
		? timeString.split(" ")[1]
		: timeString;
	const parts = timePart.split(":");
	if (parts.length < 2) return timeString;
	const hour = Number.parseInt(parts[0], 10);
	const min = parts[1];
	if (Number.isNaN(hour)) return timeString;
	const ampm = hour >= 12 ? "PM" : "AM";
	const formattedHour = hour % 12 || 12;
	return `${formattedHour}:${min} ${ampm}`;
}

// --------------- Schedule Generation ---------------

async function fetchScheduleForHoliday(
	startDate: string,
	endDate: string,
): Promise<{
	classes: PlannedClass[];
	fromWeeklyTemplate: boolean;
}> {
	const token = Cookies.get(AUTH_COOKIE_NAME) || "";
	if (!token) {
		return { classes: [], fromWeeklyTemplate: false };
	}

	const days = eachDayBetween(startDate, endDate);
	const dateKeySet = new Set(days.map(toDateKey));

	// 1. Try to fetch schedule directly for this date range
	try {
		const res = await axios.get<ScheduleResponse>(
			`${getBaseUrl()}/api/student/schedule/class`,
			{
				params: {
					weekStartDate: startDate,
					weekEndDate: endDate,
				},
				headers: { Authorization: formatAuthHeader(token) },
				timeout: 10000,
			},
		);

		const rawEntries = res.data?.data ?? [];
		const matchedClasses: PlannedClass[] = [];
		const seen = new Set<string>();

		for (const entry of rawEntries) {
			if (entry.type !== "CLASS") continue;
			const parsed = parseScheduleDate(
				entry.lectureDate || entry.start?.split(" ")[0] || "",
			);
			if (!parsed) continue;

			const dateKey = toDateKey(parsed);
			if (!dateKeySet.has(dateKey)) continue;
			if (isNonWorkingDayKey(dateKey)) continue;

			const dedupeKey = `${entry.courseCode}-${dateKey}-${entry.start}`;
			if (seen.has(dedupeKey)) continue;
			seen.add(dedupeKey);

			matchedClasses.push({
				id: dedupeKey,
				dateKey,
				courseName: entry.courseName,
				courseCode: entry.courseCode,
				courseCompName: entry.courseCompName,
				startTime: formatDisplayTime(entry.start),
				endTime: formatDisplayTime(entry.end),
				rawStart: entry.start,
				rawEnd: entry.end,
				dateLabel: formatShortDate(parsed),
				isAbsent: true,
			});
		}

		if (matchedClasses.length > 0) {
			matchedClasses.sort((a, b) => {
				if (a.dateKey !== b.dateKey) return a.dateKey.localeCompare(b.dateKey);
				return a.rawStart.localeCompare(b.rawStart);
			});
			return { classes: matchedClasses, fromWeeklyTemplate: false };
		}
	} catch (err) {
		console.warn("Direct holiday schedule query returned no classes", err);
	}

	// 2. Fallback: query standard weekly timetable & map to dates between startDate and endDate
	try {
		const { startDate: wStart, endDate: wEnd } = getWeekRange();
		const weekRes = await axios.get<ScheduleResponse>(
			`${getBaseUrl()}/api/student/schedule/class`,
			{
				params: {
					weekStartDate: wStart,
					weekEndDate: wEnd,
				},
				headers: { Authorization: formatAuthHeader(token) },
				timeout: 10000,
			},
		);

		const weekEntries = weekRes.data?.data ?? [];
		// Group week template classes by day of week (0=Sun, 1=Mon, ..., 6=Sat)
		const classesByDayOfWeek = new Map<number, ScheduleEntry[]>();
		const seenWeekly = new Set<string>();

		for (const entry of weekEntries) {
			if (entry.type !== "CLASS") continue;
			const parsed = parseScheduleDate(
				entry.lectureDate || entry.start?.split(" ")[0] || "",
			);
			if (!parsed) continue;

			const dow = parsed.getDay();
			const dedupeKey = `${entry.courseCode}-${dow}-${entry.start?.split(" ")[1] || entry.start}`;
			if (seenWeekly.has(dedupeKey)) continue;
			seenWeekly.add(dedupeKey);

			const list = classesByDayOfWeek.get(dow) || [];
			list.push(entry);
			classesByDayOfWeek.set(dow, list);
		}

		// Now project for every day in the holiday range
		const projectedClasses: PlannedClass[] = [];
		for (const day of days) {
			const dow = day.getDay();
			if (dow === 0) continue; // Skip Sundays

			const dateKey = toDateKey(day);
			if (isNonWorkingDayKey(dateKey)) continue;

			const templateClasses = classesByDayOfWeek.get(dow) || [];
			const label = formatShortDate(day);

			for (const t of templateClasses) {
				const startPart = t.start?.split(" ")[1] || t.start;
				const endPart = t.end?.split(" ")[1] || t.end;
				projectedClasses.push({
					id: `${dateKey}-${t.courseCode}-${startPart}`,
					dateKey,
					courseName: t.courseName,
					courseCode: t.courseCode,
					courseCompName: t.courseCompName,
					startTime: formatDisplayTime(t.start),
					endTime: formatDisplayTime(t.end),
					rawStart: `${dateKey} ${startPart}`,
					rawEnd: `${dateKey} ${endPart}`,
					dateLabel: label,
					isAbsent: true,
				});
			}
		}

		projectedClasses.sort((a, b) => {
			if (a.dateKey !== b.dateKey) return a.dateKey.localeCompare(b.dateKey);
			return a.rawStart.localeCompare(b.rawStart);
		});

		return { classes: projectedClasses, fromWeeklyTemplate: true };
	} catch (err) {
		console.error("Failed to generate holiday schedule template", err);
		return { classes: [], fromWeeklyTemplate: false };
	}
}

// --------------- Loading & Progress Feedback ---------------

export type HolidayWaitStage = "loading" | "slow" | "stalled";

export interface HolidayActionStatus {
	type: "apply" | "refresh" | "preview";
	holidayId?: string;
	completed: number;
	total: number;
	currentSubject?: string;
}

function HolidayProgressIndicator({
	status,
	waitStage = "loading",
}: {
	status: HolidayActionStatus;
	waitStage?: HolidayWaitStage;
}) {
	const completed = status.completed;
	const total = status.total;
	const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
	const isSlow = waitStage === "slow";
	const isStalled = waitStage === "stalled";

	if (isSlow || isStalled) {
		return (
			<output
				aria-live="polite"
				className={`block border p-3 rounded-lg mb-3 ${
					isStalled
						? "border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950"
						: "border-amber-200 dark:border-amber-800 bg-[#fffbeb] dark:bg-amber-950"
				}`}
			>
				<div className="flex items-start gap-2.5">
					<span
						className={`mt-0.5 shrink-0 ${
							isStalled
								? "text-amber-700 dark:text-amber-300"
								: "text-amber-600 dark:text-amber-400"
						}`}
					>
						{isStalled ? (
							<AlertTriangle className="h-4 w-4" />
						) : (
							<Clock className="h-4 w-4 animate-pulse" />
						)}
					</span>
					<div className="min-w-0 flex-1">
						<p className="text-xs font-bold text-amber-900 dark:text-amber-100">
							{isStalled
								? "CyberVidya is still not responding"
								: "CyberVidya is taking longer than usual"}
						</p>
						<p className="text-[11px] text-amber-800 dark:text-amber-200 mt-0.5">
							{isStalled
								? "CyberVidya attendance service is under heavy load right now. Reconciling past attendance and will complete as soon as CyberVidya responds."
								: "CyberVidya attendance service is responding slowly right now. Results will appear automatically as each subject is verified."}
						</p>
						<p className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 mt-1">
							This delay is on CyberVidya&apos;s side — your account is fine.
						</p>
						<div className="mt-2">
							<div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-200">
								<span>
									{total > 0
										? `${completed} of ${total} subjects checked${
												status.currentSubject
													? ` · ${status.currentSubject}`
													: ""
											}`
										: "Checking timetable and marked attendance…"}
								</span>
								<span>{percent}%</span>
							</div>
							<div className="mt-1 h-1.5 w-full bg-amber-200/80 dark:bg-amber-800/80 rounded-full overflow-hidden">
								<div
									className="h-full bg-amber-600 transition-all duration-300 rounded-full"
									style={{ width: `${percent}%` }}
								/>
							</div>
						</div>
					</div>
				</div>
			</output>
		);
	}

	return (
		<output
			aria-live="polite"
			className="block border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/70 p-3 rounded-lg mb-3"
		>
			<div className="flex items-center justify-between gap-2">
				<span className="flex items-center gap-2 text-xs font-medium text-amber-950 dark:text-amber-100">
					<Loader2 className="h-4 w-4 animate-spin text-amber-600 dark:text-amber-400 shrink-0" />
					<span className="truncate">
						{total > 0
							? `${completed} of ${total} subjects checked${
									status.currentSubject ? ` · ${status.currentSubject}` : ""
								}`
							: "Checking schedule & marked attendance with CyberVidya…"}
					</span>
				</span>
				{total > 0 && (
					<span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 shrink-0">
						{percent}%
					</span>
				)}
			</div>
			{total > 0 && (
				<div className="mt-2 h-1.5 w-full bg-amber-100 dark:bg-amber-900 rounded-full overflow-hidden">
					<div
						className="h-full bg-amber-500 transition-all duration-300 rounded-full"
						style={{ width: `${percent}%` }}
					/>
				</div>
			)}
		</output>
	);
}

// --------------- Component ---------------

interface HolidayPlannerProps {
	showPlanner: number;
	setShowPlanner?: React.Dispatch<React.SetStateAction<number>>;
	studentId?: number | null;
}

export default function HolidayPlanner({
	showPlanner,
	setShowPlanner,
	studentId: propStudentId,
}: HolidayPlannerProps) {
	const { attendanceData, setAttendanceData } = useAppContext();
	const [holidays, setHolidays] = useState<SavedHoliday[]>(loadHolidays);
	const [isCreating, setIsCreating] = useState(false);
	const [expandedId, setExpandedId] = useState<string | null>(null);

	// Action & UX progress state
	const [actionStatus, setActionStatus] = useState<HolidayActionStatus | null>(
		null,
	);
	const [waitStage, setWaitStage] = useState<HolidayWaitStage>("loading");
	const [isAutoReconciling, setIsAutoReconciling] = useState(false);

	// Form state
	const [formName, setFormName] = useState("");
	const [formStart, setFormStart] = useState("");
	const [formEnd, setFormEnd] = useState("");
	const [isFetchingSchedule, setIsFetchingSchedule] = useState(false);
	const [previewClasses, setPreviewClasses] = useState<PlannedClass[] | null>(
		null,
	);
	const [fromWeeklyTemplate, setFromWeeklyTemplate] = useState(false);
	const [formError, setFormError] = useState("");

	// Persist holidays whenever modified
	useEffect(() => {
		saveHolidays(holidays);
	}, [holidays]);

	// Transition slow/stalled wait stages for live feedback during slow network
	useEffect(() => {
		if (!isFetchingSchedule) {
			setWaitStage("loading");
			return;
		}

		setWaitStage("loading");
		const slowTimer = window.setTimeout(() => setWaitStage("slow"), 4000);
		const stalledTimer = window.setTimeout(
			() => setWaitStage("stalled"),
			14000,
		);

		return () => {
			window.clearTimeout(slowTimer);
			window.clearTimeout(stalledTimer);
		};
	}, [isFetchingSchedule]);

	const getEffectiveStudentId = useCallback(async (): Promise<number> => {
		if (propStudentId && propStudentId > 0) return propStudentId;
		const raw = (Cookies.get(STUDENT_ID_COOKIE_NAME) || "")
			.replace(/^"|"$/g, "")
			.trim();
		const parsed = Number(raw);
		if (parsed && !Number.isNaN(parsed) && parsed > 0) return parsed;
		const token = Cookies.get(AUTH_COOKIE_NAME) || "";
		if (token) {
			const fetched = await fetchStudentId(token);
			if (fetched && fetched > 0) return fetched;
		}
		return 0;
	}, [propStudentId]);

	// Auto-reconcile applied holiday projections against ERP to avoid duplicate absences
	const isReconcilingRef = useRef(false);
	const lastReconciledKeyRef = useRef<string>("");

	useEffect(() => {
		if (!attendanceData) return;
		const token = Cookies.get(AUTH_COOKIE_NAME) || "";
		if (!token) return;

		const appliedHoliday = holidays.find((h) => h.applied);
		if (!appliedHoliday) return;

		// Fingerprint course periods so newly marked attendance triggers reconciliation
		const periodsFingerprint = attendanceData.attendanceCourseComponentInfoList
			.map((c) => {
				const comp = c.attendanceCourseComponentNameInfoList[0];
				return `${c.courseCode}:${comp?.numberOfPeriods ?? 0}:${comp?.isProjected ?? false}`;
			})
			.join(",");

		const reconcileKey = `${appliedHoliday.id}-${appliedHoliday.classes.length}-${periodsFingerprint}-${propStudentId}`;
		if (
			lastReconciledKeyRef.current === reconcileKey ||
			isReconcilingRef.current
		) {
			return;
		}

		let isCancelled = false;

		const runReconcile = async () => {
			const effStudentId = await getEffectiveStudentId();
			if (isCancelled || !effStudentId || effStudentId <= 0) return;

			isReconcilingRef.current = true;
			setIsAutoReconciling(true);
			try {
				const updatedClasses = await reconcileHolidayClasses({
					classes: appliedHoliday.classes,
					courses: attendanceData.attendanceCourseComponentInfoList,
					token,
					studentId: effStudentId,
				});

				if (isCancelled) return;

				const newCounts = calculateProjectedAbsenceCounts(updatedClasses);
				lastReconciledKeyRef.current = reconcileKey;

				// Update holiday state and localStorage
				setHolidays((prev) =>
					prev.map((h) =>
						h.id === appliedHoliday.id
							? { ...h, classes: updatedClasses, appliedCounts: newCounts }
							: h,
					),
				);

				// Update attendanceData to project only the reconciled (unmarked) absences
				setAttendanceData((prev) => {
					if (!prev) return prev;
					const oldCounts = appliedHoliday.appliedCounts || {};
					const updatedList = prev.attendanceCourseComponentInfoList.map(
						(course) => {
							const oldCount = oldCounts[course.courseCode] || 0;
							const newCount = newCounts[course.courseCode] || 0;

							const compList = [
								...course.attendanceCourseComponentNameInfoList,
							];
							const firstComp = compList[0];
							if (!firstComp) return course;

							// If isProjected is true, oldCount was part of numberOfPeriods
							const basePeriods = firstComp.isProjected
								? Math.max(0, firstComp.numberOfPeriods - oldCount)
								: firstComp.numberOfPeriods;

							const finalPeriods = basePeriods + newCount;
							compList[0] = {
								...firstComp,
								numberOfPeriods: finalPeriods,
								isProjected: newCount > 0,
							};
							return {
								...course,
								attendanceCourseComponentNameInfoList: compList,
							};
						},
					);
					return {
						...prev,
						attendanceCourseComponentInfoList: updatedList,
					};
				});
			} catch (err) {
				console.error("Auto-reconcile holiday with ERP failed:", err);
			} finally {
				isReconcilingRef.current = false;
				setIsAutoReconciling(false);
			}
		};

		runReconcile();

		return () => {
			isCancelled = true;
		};
	}, [
		attendanceData,
		holidays,
		propStudentId,
		getEffectiveStudentId,
		setAttendanceData,
	]);

	// Preset button for Diwali
	const handlePresetDiwali = () => {
		const currentYear = new Date().getFullYear();
		setFormName("Diwali Break");
		// Formats "YYYY-11-04" and "YYYY-11-17"
		setFormStart(`${currentYear}-11-04`);
		setFormEnd(`${currentYear}-11-17`);
		setPreviewClasses(null);
		setFormError("");
	};

	// Fetch schedule preview for the form
	const handleFetchPreview = async () => {
		if (!formName.trim()) {
			setFormError("Please enter a holiday name.");
			return;
		}
		if (!formStart || !formEnd) {
			setFormError("Please select both start and end dates.");
			return;
		}
		if (formStart > formEnd) {
			setFormError("End date cannot be earlier than start date.");
			return;
		}

		setFormError("");
		setIsFetchingSchedule(true);
		setActionStatus({
			type: "preview",
			completed: 0,
			total: 0,
		});

		try {
			const { classes, fromWeeklyTemplate } = await fetchScheduleForHoliday(
				formStart,
				formEnd,
			);

			let finalClasses = classes;
			const token = Cookies.get(AUTH_COOKIE_NAME) || "";
			const effStudentId = await getEffectiveStudentId();

			if (token && effStudentId > 0 && attendanceData) {
				const reconciled = await reconcileHolidayClasses({
					classes,
					courses: attendanceData.attendanceCourseComponentInfoList,
					token,
					studentId: effStudentId,
					onProgress: (p) => {
						setActionStatus((prev) =>
							prev && prev.type === "preview"
								? {
										...prev,
										completed: p.completed,
										total: p.total,
										currentSubject: p.currentSubject,
									}
								: prev,
						);
					},
				});
				finalClasses = reconciled.map((c) => ({
					...c,
					isAbsent: c.markedInErp ? false : c.isAbsent,
				}));
			}

			setPreviewClasses(finalClasses);
			setFromWeeklyTemplate(fromWeeklyTemplate);
		} catch {
			setFormError("Failed to fetch schedule for the given dates.");
		} finally {
			setIsFetchingSchedule(false);
			setActionStatus(null);
		}
	};

	// Toggle individual class in preview (only if not already marked in ERP)
	const togglePreviewClass = (classId: string) => {
		setPreviewClasses((prev) =>
			prev
				? prev.map((c) =>
						c.id === classId && !c.markedInErp
							? { ...c, isAbsent: !c.isAbsent }
							: c,
					)
				: null,
		);
	};

	// Toggle all classes for a specific date in preview (only unmarked)
	const togglePreviewDate = (dateKey: string, forceAbsent?: boolean) => {
		setPreviewClasses((prev) => {
			if (!prev) return null;
			const targetClasses = prev.filter(
				(c) => c.dateKey === dateKey && !c.markedInErp,
			);
			if (targetClasses.length === 0) return prev;
			const allAbsent = targetClasses.every((c) => c.isAbsent);
			const nextState = forceAbsent !== undefined ? forceAbsent : !allAbsent;
			return prev.map((c) =>
				c.dateKey === dateKey && !c.markedInErp
					? { ...c, isAbsent: nextState }
					: c,
			);
		});
	};

	// Save the new holiday
	const handleSaveNewHoliday = () => {
		if (!previewClasses || previewClasses.length === 0) return;

		const holiday: SavedHoliday = {
			id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
			name: formName.trim(),
			startDate: formStart,
			endDate: formEnd,
			applied: false,
			appliedCounts: {},
			classes: previewClasses,
			isGeneratedFromWeeklyTemplate: fromWeeklyTemplate,
		};

		setHolidays((prev) => [...prev, holiday]);
		setExpandedId(holiday.id);
		setIsCreating(false);
		setFormName("");
		setFormStart("");
		setFormEnd("");
		setPreviewClasses(null);
		setFormError("");
	};

	// Toggle a class in an already saved holiday (only if not already marked in ERP)
	const toggleSavedClass = (holidayId: string, classId: string) => {
		setHolidays((prev) =>
			prev.map((h) => {
				if (h.id !== holidayId) return h;
				if (h.applied) return h; // Can't toggle when applied; must undo first
				return {
					...h,
					classes: h.classes.map((c) =>
						c.id === classId && !c.markedInErp
							? { ...c, isAbsent: !c.isAbsent }
							: c,
					),
				};
			}),
		);
	};

	// Apply holiday in one click (reconciling with ERP to exclude already marked classes)
	const handleApplyHoliday = useCallback(
		async (holidayId: string) => {
			const holiday = holidays.find((h) => h.id === holidayId);
			if (!holiday) return;

			setExpandedId(holidayId);
			setIsFetchingSchedule(true);
			setActionStatus({
				type: "apply",
				holidayId,
				completed: 0,
				total: 0,
			});

			try {
				let classesToApply = holiday.classes;
				const token = Cookies.get(AUTH_COOKIE_NAME) || "";
				const effStudentId = await getEffectiveStudentId();

				if (token && effStudentId > 0 && attendanceData) {
					try {
						classesToApply = await reconcileHolidayClasses({
							classes: holiday.classes,
							courses: attendanceData.attendanceCourseComponentInfoList,
							token,
							studentId: effStudentId,
							onProgress: (p) => {
								setActionStatus((prev) =>
									prev && prev.holidayId === holidayId
										? {
												...prev,
												completed: p.completed,
												total: p.total,
												currentSubject: p.currentSubject,
											}
										: prev,
								);
							},
						});
					} catch (err) {
						console.warn("Reconciliation before apply failed:", err);
					}
				}

				// Calculate absent count by courseCode, strictly excluding already marked in ERP
				const counts = calculateProjectedAbsenceCounts(classesToApply);

				// Update attendance data
				setAttendanceData((prevData) => {
					if (!prevData) return prevData;
					const updatedList = prevData.attendanceCourseComponentInfoList.map(
						(course) => {
							const absentCount = counts[course.courseCode] || 0;
							if (absentCount === 0) return course;

							const updatedComp = [
								...course.attendanceCourseComponentNameInfoList,
							];
							updatedComp[0] = {
								...updatedComp[0],
								numberOfPeriods: updatedComp[0].numberOfPeriods + absentCount,
								isProjected: true,
							};
							return {
								...course,
								attendanceCourseComponentNameInfoList: updatedComp,
							};
						},
					);
					return {
						...prevData,
						attendanceCourseComponentInfoList: updatedList,
					};
				});

				setHolidays((prev) =>
					prev.map((h) =>
						h.id === holidayId
							? {
									...h,
									classes: classesToApply,
									applied: true,
									appliedCounts: counts,
								}
							: h,
					),
				);
			} finally {
				setIsFetchingSchedule(false);
				setActionStatus(null);
			}
		},
		[holidays, attendanceData, getEffectiveStudentId, setAttendanceData],
	);

	// Undo / unapply holiday
	const handleUnapplyHoliday = useCallback(
		(holidayId: string) => {
			const holiday = holidays.find((h) => h.id === holidayId);
			if (!holiday || !holiday.applied) return;

			const counts = holiday.appliedCounts;

			setAttendanceData((prevData) => {
				if (!prevData) return prevData;
				const updatedList = prevData.attendanceCourseComponentInfoList.map(
					(course) => {
						const absentCount = counts[course.courseCode] || 0;
						if (absentCount === 0) return course;

						const updatedComp = [
							...course.attendanceCourseComponentNameInfoList,
						];
						const newPeriods = Math.max(
							0,
							updatedComp[0].numberOfPeriods - absentCount,
						);
						updatedComp[0] = {
							...updatedComp[0],
							numberOfPeriods: newPeriods,
							isProjected: false,
						};
						return {
							...course,
							attendanceCourseComponentNameInfoList: updatedComp,
						};
					},
				);
				return {
					...prevData,
					attendanceCourseComponentInfoList: updatedList,
				};
			});

			setHolidays((prev) =>
				prev.map((h) =>
					h.id === holidayId ? { ...h, applied: false, appliedCounts: {} } : h,
				),
			);
		},
		[holidays, setAttendanceData],
	);

	// Delete a holiday
	const handleDeleteHoliday = (holidayId: string) => {
		const holiday = holidays.find((h) => h.id === holidayId);
		if (holiday?.applied) {
			handleUnapplyHoliday(holidayId);
		}
		setHolidays((prev) => prev.filter((h) => h.id !== holidayId));
		if (expandedId === holidayId) {
			setExpandedId(null);
		}
	};

	// Refresh/re-sync holiday schedule & marked attendance from ERP
	const handleRefreshHolidaySchedule = async (holidayId: string) => {
		const holiday = holidays.find((h) => h.id === holidayId);
		if (!holiday) return;

		setExpandedId(holidayId);
		setIsFetchingSchedule(true);
		setActionStatus({
			type: "refresh",
			holidayId,
			completed: 0,
			total: 0,
		});

		try {
			const { classes, fromWeeklyTemplate } = await fetchScheduleForHoliday(
				holiday.startDate,
				holiday.endDate,
			);

			let processedClasses = classes;
			const token = Cookies.get(AUTH_COOKIE_NAME) || "";
			const effStudentId = await getEffectiveStudentId();

			if (token && effStudentId > 0 && attendanceData) {
				processedClasses = await reconcileHolidayClasses({
					classes,
					courses: attendanceData.attendanceCourseComponentInfoList,
					token,
					studentId: effStudentId,
					onProgress: (p) => {
						setActionStatus((prev) =>
							prev && prev.holidayId === holidayId
								? {
										...prev,
										completed: p.completed,
										total: p.total,
										currentSubject: p.currentSubject,
									}
								: prev,
						);
					},
				});
			}

			// Preserve existing user customization for unmarked classes
			const prevAbsentMap = new Map(
				holiday.classes.map((c) => [c.id, c.isAbsent]),
			);
			processedClasses = processedClasses.map((c) => {
				if (c.markedInErp) {
					return { ...c, isAbsent: false };
				}
				const prevVal = prevAbsentMap.get(c.id);
				return prevVal !== undefined ? { ...c, isAbsent: prevVal } : c;
			});

			const newCounts = calculateProjectedAbsenceCounts(processedClasses);

			if (holiday.applied && attendanceData) {
				const oldCounts = holiday.appliedCounts;
				setAttendanceData((prev) => {
					if (!prev) return prev;
					const updatedList = prev.attendanceCourseComponentInfoList.map(
						(course) => {
							const oldCount = oldCounts[course.courseCode] || 0;
							const newCount = newCounts[course.courseCode] || 0;
							const updatedComp = [
								...course.attendanceCourseComponentNameInfoList,
							];
							const firstComp = updatedComp[0];
							if (!firstComp) return course;

							const basePeriods = firstComp.isProjected
								? Math.max(0, firstComp.numberOfPeriods - oldCount)
								: firstComp.numberOfPeriods;
							const finalPeriods = basePeriods + newCount;

							updatedComp[0] = {
								...firstComp,
								numberOfPeriods: finalPeriods,
								isProjected: newCount > 0,
							};
							return {
								...course,
								attendanceCourseComponentNameInfoList: updatedComp,
							};
						},
					);
					return {
						...prev,
						attendanceCourseComponentInfoList: updatedList,
					};
				});
			}

			setHolidays((prev) =>
				prev.map((h) =>
					h.id === holidayId
						? {
								...h,
								classes: processedClasses,
								appliedCounts: holiday.applied ? newCounts : h.appliedCounts,
								isGeneratedFromWeeklyTemplate: fromWeeklyTemplate,
							}
						: h,
				),
			);
		} finally {
			setIsFetchingSchedule(false);
			setActionStatus(null);
		}
	};

	// Active holiday applied banner
	const appliedHoliday = useMemo(
		() => holidays.find((h) => h.applied),
		[holidays],
	);

	const isVisible = showPlanner % 2 === 1;

	return (
		<div>
			{/* Persistent Active Holiday Notification Banner */}
			{appliedHoliday &&
				(() => {
					const appliedProjectedCount = Object.values(
						appliedHoliday.appliedCounts,
					).reduce((a, b) => a + b, 0);
					const appliedMarkedCount = appliedHoliday.classes.filter(
						(c) => c.markedInErp,
					).length;

					return (
						<div className="bg-amber-100 dark:bg-amber-900 border-2 border-amber-600 rounded-lg p-3 mb-4 style-fade-in flex flex-wrap items-center justify-between gap-3 shadow-sm">
							<div className="flex items-center gap-2">
								<Palmtree className="h-5 w-5 text-amber-700 dark:text-amber-300 shrink-0" />
								<div>
									<span className="font-bold text-xs text-amber-950 dark:text-amber-100 uppercase tracking-wide">
										Holiday Plan Active: {appliedHoliday.name}
									</span>
									<p className="text-xs text-amber-800 dark:text-amber-200">
										{appliedProjectedCount} classes marked absent (projected)
										{appliedMarkedCount > 0 && (
											<span className="font-semibold text-amber-900 dark:text-amber-100">
												{" "}
												· {appliedMarkedCount} already marked in college
												(excluded)
											</span>
										)}{" "}
										(
										{formatReadableRange(
											appliedHoliday.startDate,
											appliedHoliday.endDate,
										)}
										). Projections are active below.
									</p>
									{isAutoReconciling && (
										<div className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold text-amber-900 dark:text-amber-100">
											<Loader2 className="h-3.5 w-3.5 animate-spin text-amber-700 dark:text-amber-300 shrink-0" />
											<span>Syncing attendance updates with CyberVidya…</span>
										</div>
									)}
								</div>
							</div>
							<div className="flex items-center gap-2">
								{setShowPlanner && !isVisible && (
									<button
										type="button"
										onClick={() => setShowPlanner((prev) => prev + 1)}
										className="text-xs font-bold text-amber-900 dark:text-amber-100 bg-amber-200/80 dark:bg-amber-800/80 hover:bg-amber-300 dark:hover:bg-amber-700 px-2.5 py-1 rounded cursor-pointer transition-colors"
									>
										View Plan
									</button>
								)}
								<button
									type="button"
									onClick={() => handleUnapplyHoliday(appliedHoliday.id)}
									className="text-xs font-bold text-white bg-red-600 hover:bg-red-700 px-3 py-1 rounded cursor-pointer transition-colors flex items-center gap-1"
								>
									<Undo2 className="h-3 w-3" />
									Undo Holiday
								</button>
							</div>
						</div>
					);
				})()}

			{/* Main Holiday Planner Card */}
			<div className={`${isVisible ? "block" : "hidden"}`}>
				<div
					data-snow-surface
					className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6 mb-8 style-border style-fade-in"
				>
					{/* Header */}
					<div className="flex flex-wrap items-center justify-between gap-3 mb-4">
						<div className="flex items-center gap-2">
							<Palmtree className="h-6 w-6 text-amber-600 dark:text-amber-400" />
							<div>
								<h3 className="style-text text-md font-semibold text-black dark:text-white">
									Pre-Plan Holidays
								</h3>
								<p className="text-xs text-gray-500 dark:text-gray-400">
									Plan holidays like Diwali in advance, see all classes, and
									apply absences in one click.
								</p>
								{NON_WORKING_DAYS.length > 0 && (
									<div className="flex flex-wrap items-center gap-1.5 mt-1.5">
										<span className="text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
											Non-working day
											{NON_WORKING_DAYS.length > 1 ? "s" : ""}:
										</span>
										{NON_WORKING_DAYS.map((dateKey) => (
											<span
												key={dateKey}
												className="text-[10px] font-semibold text-amber-800 dark:text-amber-200 bg-amber-100 dark:bg-amber-900 border border-amber-300 dark:border-amber-700 rounded px-1.5 py-0.5"
											>
												{formatNonWorkingDay(dateKey)}
											</span>
										))}
									</div>
								)}
							</div>
						</div>
						<button
							type="button"
							onClick={() => {
								setIsCreating(!isCreating);
								setPreviewClasses(null);
								setFormError("");
							}}
							className="style-border style-text py-1.5 px-3 text-xs font-bold flex items-center gap-1.5 cursor-pointer text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950 hover:bg-amber-100 dark:hover:bg-amber-900 transition-colors"
						>
							{isCreating ? (
								<X className="h-3.5 w-3.5" />
							) : (
								<Plus className="h-3.5 w-3.5" />
							)}
							{isCreating ? "Cancel" : "New Holiday"}
						</button>
					</div>

					{/* Create Holiday Menu */}
					{isCreating && (
						<div className="border-2 border-black dark:border-gray-400 rounded-lg p-4 mb-6 bg-amber-50/40 dark:bg-gray-900/60 style-fade-in">
							<div className="flex items-center justify-between mb-3">
								<span className="style-text text-xs font-bold text-black dark:text-white flex items-center gap-1.5">
									<Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-400" />
									Configure Holiday Schedule
								</span>
								<button
									type="button"
									onClick={handlePresetDiwali}
									className="text-xs font-bold text-amber-800 dark:text-amber-200 bg-amber-200/70 dark:bg-amber-800/70 hover:bg-amber-200 dark:hover:bg-amber-800 px-2 py-0.5 rounded cursor-pointer transition-colors flex items-center gap-1"
								>
									✨ Use Diwali Preset (4 Nov – 17 Nov)
								</button>
							</div>

							<div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
								<div>
									<label
										htmlFor="holiday-name"
										className="style-text text-[11px] font-bold text-gray-700 dark:text-gray-200 block mb-1"
									>
										Holiday Name
									</label>
									<input
										id="holiday-name"
										type="text"
										value={formName}
										onChange={(e) => setFormName(e.target.value)}
										placeholder="e.g. Diwali Break"
										className="w-full px-3 py-2 text-sm border-2 border-black dark:border-gray-400 rounded bg-white dark:bg-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
									/>
								</div>
								<div>
									<label
										htmlFor="holiday-start"
										className="style-text text-[11px] font-bold text-gray-700 dark:text-gray-200 block mb-1"
									>
										Start Date
									</label>
									<input
										id="holiday-start"
										type="date"
										value={formStart}
										onChange={(e) => setFormStart(e.target.value)}
										className="w-full px-3 py-2 text-sm border-2 border-black dark:border-gray-400 rounded bg-white dark:bg-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
									/>
								</div>
								<div>
									<label
										htmlFor="holiday-end"
										className="style-text text-[11px] font-bold text-gray-700 dark:text-gray-200 block mb-1"
									>
										End Date
									</label>
									<input
										id="holiday-end"
										type="date"
										value={formEnd}
										min={formStart || undefined}
										onChange={(e) => setFormEnd(e.target.value)}
										className="w-full px-3 py-2 text-sm border-2 border-black dark:border-gray-400 rounded bg-white dark:bg-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
									/>
								</div>
							</div>

							{formError && (
								<p className="text-xs text-red-600 dark:text-red-400 font-semibold mb-3 flex items-center gap-1">
									<AlertCircle className="h-3.5 w-3.5" />
									{formError}
								</p>
							)}

							{/* Fetch schedule button */}
							{!previewClasses && (
								<>
									{actionStatus?.type === "preview" && (
										<HolidayProgressIndicator
											status={actionStatus}
											waitStage={waitStage}
										/>
									)}
									<button
										type="button"
										onClick={handleFetchPreview}
										disabled={
											isFetchingSchedule ||
											!formName.trim() ||
											!formStart ||
											!formEnd
										}
										className="style-border style-text w-full py-2.5 px-4 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer bg-amber-500 text-white hover:bg-amber-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed dark:disabled:bg-gray-700 dark:disabled:text-gray-400 dark:disabled:opacity-100"
									>
										{isFetchingSchedule ? (
											<Loader2 className="h-4 w-4 animate-spin" />
										) : (
											<CalendarPlus className="h-4 w-4" />
										)}
										{isFetchingSchedule
											? actionStatus?.total && actionStatus.total > 0
												? `Checking CyberVidya (${actionStatus.completed}/${actionStatus.total})…`
												: "Building Holiday Schedule…"
											: "Load Schedule For These Dates"}
									</button>
								</>
							)}

							{/* Preview of schedule for given dates and all in between */}
							{previewClasses && (
								<div className="mt-4 pt-4 border-t-2 border-black/10 dark:border-white/10">
									<div className="flex flex-wrap items-center justify-between gap-2 mb-3">
										<div>
											<span className="font-bold text-xs text-black dark:text-white uppercase">
												Schedule for {formName} (
												{formatReadableRange(formStart, formEnd)})
											</span>
											{(() => {
												const previewAbsentCount = previewClasses.filter(
													(c) => c.isAbsent && !c.markedInErp,
												).length;
												const previewMarkedCount = previewClasses.filter(
													(c) => c.markedInErp,
												).length;

												return (
													<p className="text-[11px] text-gray-500 dark:text-gray-400">
														{previewClasses.length} total classes found.{" "}
														{previewAbsentCount} marked absent (projected).
														{previewMarkedCount > 0 && (
															<span className="text-amber-800 dark:text-amber-200 font-semibold">
																{" "}
																· {previewMarkedCount} already marked in college
																(excluded from projection).
															</span>
														)}{" "}
														Click any class to toggle.
													</p>
												);
											})()}
										</div>
										{fromWeeklyTemplate && (
											<span className="text-[10px] bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 font-semibold px-2 py-0.5 rounded border border-blue-200 dark:border-blue-800">
												Based on regular timetable template
											</span>
										)}
									</div>

									{previewClasses.length === 0 ? (
										<p className="text-xs text-gray-500 dark:text-gray-400 py-3 text-center">
											No classes scheduled on these dates (e.g. weekend or
											holidays).
										</p>
									) : (
										<ScheduleTableView
											classes={previewClasses}
											onToggleClass={togglePreviewClass}
											onToggleDate={togglePreviewDate}
										/>
									)}

									<div className="mt-3 flex gap-2">
										<button
											type="button"
											onClick={handleSaveNewHoliday}
											disabled={previewClasses.length === 0}
											className="style-border style-text flex-1 py-2 px-4 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer bg-green-600 text-white hover:bg-green-700 transition-colors disabled:opacity-50"
										>
											<Check className="h-4 w-4" />
											Save Holiday Locally
										</button>
										<button
											type="button"
											onClick={() => setPreviewClasses(null)}
											className="style-border style-text py-2 px-3 text-xs font-bold bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
										>
											Back
										</button>
									</div>
								</div>
							)}
						</div>
					)}

					{/* Saved Holidays List */}
					{holidays.length === 0 && !isCreating && (
						<div className="text-center py-8 text-gray-400 dark:text-gray-500">
							<Palmtree className="h-10 w-10 mx-auto mb-2 opacity-30 text-amber-600 dark:text-amber-400" />
							<p className="style-text text-sm">No holidays planned yet</p>
							<p className="text-xs mt-1 text-gray-500 dark:text-gray-400">
								Click &quot;New Holiday&quot; or use the Diwali preset to
								pre-plan your holidays.
							</p>
						</div>
					)}

					{holidays.length > 0 && (
						<div className="space-y-4">
							{holidays.map((holiday) => {
								const isExpanded = expandedId === holiday.id;
								const absentClassesCount = holiday.classes.filter(
									(c) => c.isAbsent && !c.markedInErp,
								).length;
								const markedClassesCount = holiday.classes.filter(
									(c) => c.markedInErp,
								).length;

								const isThisHolidayBusy =
									isFetchingSchedule && actionStatus?.holidayId === holiday.id;
								const isThisHolidayApplying =
									isThisHolidayBusy && actionStatus?.type === "apply";
								const isThisHolidayRefreshing =
									isThisHolidayBusy && actionStatus?.type === "refresh";

								return (
									<div
										key={holiday.id}
										className={`border-2 rounded-lg overflow-hidden transition-colors ${
											holiday.applied
												? "border-amber-600 bg-amber-50/30 dark:bg-amber-950/30"
												: "border-black dark:border-gray-400 bg-white dark:bg-gray-800"
										}`}
									>
										{/* Row Header */}
										<div className="flex items-center justify-between gap-3 p-4">
											<button
												type="button"
												onClick={() =>
													setExpandedId(isExpanded ? null : holiday.id)
												}
												className="flex items-center gap-3 text-left cursor-pointer bg-transparent border-none p-0 flex-1 min-w-0"
											>
												<Palmtree
													className={`h-6 w-6 shrink-0 ${
														holiday.applied
															? "text-amber-600 dark:text-amber-400"
															: "text-gray-400 dark:text-gray-500"
													}`}
												/>
												<div className="min-w-0">
													<div className="flex items-center gap-2">
														<span className="style-text text-sm font-bold text-black dark:text-white truncate">
															{holiday.name}
														</span>
														{holiday.applied ? (
															<span className="style-text text-[10px] font-bold text-white bg-green-600 px-2 py-0.5 rounded-full">
																Applied ✓
															</span>
														) : (
															<span className="text-[10px] font-semibold text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-700 px-2 py-0.5 rounded-full">
																Saved locally
															</span>
														)}
													</div>
													<div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
														{formatReadableRange(
															holiday.startDate,
															holiday.endDate,
														)}
														{" · "}
														<span className="font-semibold text-gray-700 dark:text-gray-200">
															{absentClassesCount} of {holiday.classes.length}{" "}
															classes absent (projected)
															{markedClassesCount > 0 && (
																<span className="text-amber-800 dark:text-amber-200">
																	{" "}
																	· {markedClassesCount} already marked in ERP
																	(excluded)
																</span>
															)}
														</span>
													</div>
												</div>
												{isExpanded ? (
													<ChevronUp className="h-5 w-5 text-gray-400 dark:text-gray-500 shrink-0" />
												) : (
													<ChevronDown className="h-5 w-5 text-gray-400 dark:text-gray-500 shrink-0" />
												)}
											</button>

											{/* Action Buttons */}
											<div className="flex items-center gap-2 shrink-0">
												{holiday.applied ? (
													<button
														type="button"
														onClick={() => handleUnapplyHoliday(holiday.id)}
														className="style-border style-text py-1.5 px-3 text-xs font-bold flex items-center gap-1 cursor-pointer bg-gray-600 text-white hover:bg-gray-700 transition-colors"
													>
														<Undo2 className="h-3.5 w-3.5" />
														<span className="hide-text-below-352">Undo</span>
													</button>
												) : (
													<button
														type="button"
														onClick={() => handleApplyHoliday(holiday.id)}
														disabled={
															absentClassesCount === 0 || isFetchingSchedule
														}
														className={`style-border style-text py-1.5 px-3 text-xs font-bold flex items-center gap-1.5 cursor-pointer text-white transition-colors disabled:opacity-40 ${
															isThisHolidayApplying
																? "bg-amber-600 cursor-wait"
																: "bg-amber-500 hover:bg-amber-600"
														}`}
													>
														{isThisHolidayApplying ? (
															<>
																<Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
																<span>
																	Applying
																	{actionStatus.total > 0
																		? ` (${Math.round((actionStatus.completed / actionStatus.total) * 100)}%)`
																		: "…"}
																</span>
															</>
														) : (
															<>
																<Play className="h-3.5 w-3.5 shrink-0" />
																<span>Apply</span>
															</>
														)}
													</button>
												)}

												<button
													type="button"
													onClick={() => handleDeleteHoliday(holiday.id)}
													className="p-1.5 text-red-500 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-950 rounded transition-colors cursor-pointer"
													title="Delete holiday"
												>
													<Trash2 className="h-4 w-4" />
												</button>
											</div>
										</div>

										{/* Expanded Schedule for this holiday */}
										{isExpanded && (
											<div className="border-t-2 border-black/10 dark:border-white/10 bg-gray-50/70 dark:bg-gray-900/70 p-4 style-fade-in">
												{isThisHolidayBusy && (
													<HolidayProgressIndicator
														status={actionStatus}
														waitStage={waitStage}
													/>
												)}

												<div className="flex flex-wrap items-center justify-between gap-2 mb-3">
													<p className="text-xs text-gray-700 dark:text-gray-200 font-semibold">
														Schedule for all dates in {holiday.name}:
													</p>
													<div className="flex items-center gap-2">
														{holiday.isGeneratedFromWeeklyTemplate && (
															<span className="text-[10px] bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-800">
																From weekly timetable
															</span>
														)}
														<button
															type="button"
															onClick={() =>
																handleRefreshHolidaySchedule(holiday.id)
															}
															disabled={isFetchingSchedule}
															className="text-[11px] font-semibold text-gray-600 dark:text-gray-300 hover:text-black dark:hover:text-white flex items-center gap-1 cursor-pointer disabled:opacity-50"
															title="Re-check timetable and ERP marked attendance"
														>
															<RefreshCw
																className={`h-3 w-3 ${isThisHolidayRefreshing ? "animate-spin text-amber-600 dark:text-amber-400" : ""}`}
															/>
															{isThisHolidayRefreshing
																? actionStatus.total > 0
																	? `Checking CyberVidya (${actionStatus.completed}/${actionStatus.total})…`
																	: "Checking CyberVidya…"
																: "Re-sync with ERP"}
														</button>
													</div>
												</div>

												{holiday.classes.length === 0 ? (
													<p className="text-xs text-gray-500 dark:text-gray-400 py-2">
														No classes found for these dates.
													</p>
												) : (
													<ScheduleTableView
														classes={holiday.classes}
														disabled={holiday.applied}
														onToggleClass={(classId) =>
															toggleSavedClass(holiday.id, classId)
														}
													/>
												)}

												{/* One-click Action button inside card */}
												<div className="mt-4">
													{holiday.applied ? (
														<button
															type="button"
															onClick={() => handleUnapplyHoliday(holiday.id)}
															className="style-border style-text w-full py-2.5 px-4 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer bg-gray-700 text-white hover:bg-gray-800 transition-colors"
														>
															<Undo2 className="h-4 w-4" />
															Remove from Projections (Undo Absences)
														</button>
													) : (
														<button
															type="button"
															onClick={() => handleApplyHoliday(holiday.id)}
															disabled={
																absentClassesCount === 0 || isFetchingSchedule
															}
															className={`style-border style-text w-full py-2.5 px-4 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer text-white transition-colors disabled:opacity-40 ${
																isThisHolidayApplying
																	? "bg-amber-600 cursor-wait"
																	: "bg-amber-500 hover:bg-amber-600"
															}`}
														>
															{isThisHolidayApplying ? (
																<>
																	<Loader2 className="h-4 w-4 animate-spin shrink-0" />
																	<span>
																		Checking CyberVidya & Applying Holiday…
																		{actionStatus.total > 0
																			? ` (${actionStatus.completed}/${actionStatus.total} · ${Math.round((actionStatus.completed / actionStatus.total) * 100)}%)`
																			: ""}
																	</span>
																</>
															) : (
																<>
																	<Play className="h-4 w-4 shrink-0" />
																	{absentClassesCount === 0 &&
																	markedClassesCount > 0
																		? "All Holiday Classes Already Marked in ERP"
																		: `Apply Holiday — Mark ${absentClassesCount} Classes Absent in 1-Click`}
																</>
															)}
														</button>
													)}
												</div>
											</div>
										)}
									</div>
								);
							})}
						</div>
					)}
				</div>
			</div>
		</div>
	);
}

// --------------- Schedule Table View Sub-component ---------------

interface ScheduleTableViewProps {
	classes: PlannedClass[];
	onToggleClass: (classId: string) => void;
	onToggleDate?: (dateKey: string) => void;
	disabled?: boolean;
}

function ScheduleTableView({
	classes,
	onToggleClass,
	onToggleDate,
	disabled = false,
}: ScheduleTableViewProps) {
	// Group classes by date
	const grouped = useMemo(() => {
		const map = new Map<string, PlannedClass[]>();
		for (const c of classes) {
			const list = map.get(c.dateKey) || [];
			list.push(c);
			map.set(c.dateKey, list);
		}
		return map;
	}, [classes]);

	return (
		<div className="w-full border border-gray-200 dark:border-gray-700 rounded-lg overflow-x-auto custom-table-scroll bg-white dark:bg-gray-800">
			<table className="w-full min-w-[500px] table-fixed border-collapse bg-white dark:bg-gray-800 text-xs">
				<thead>
					<tr className="bg-gray-50 dark:bg-gray-900 text-gray-700 dark:text-gray-200 font-semibold border-b border-gray-200 dark:border-gray-700">
						<th className="p-2 text-left w-32 border-r border-gray-200 dark:border-gray-700 text-[10px]">
							Date
						</th>
						<th className="p-2 text-left border-r border-gray-200 dark:border-gray-700 text-[10px]">
							Class / Component
						</th>
						<th className="p-2 text-center w-28 border-r border-gray-200 dark:border-gray-700 text-[10px]">
							Time
						</th>
						<th className="p-2 text-center w-28 text-[10px]">Attendance</th>
					</tr>
				</thead>
				<tbody>
					{Array.from(grouped.entries()).map(([dateKey, dayClasses]) => {
						const hasToggleableClasses = dayClasses.some((c) => !c.markedInErp);

						return dayClasses.map((cls, idx) => {
							const isAbsent = cls.isAbsent;
							const isMarkedInErp = cls.markedInErp;
							const isRowClickable = !disabled && !isMarkedInErp;

							return (
								<tr
									key={cls.id}
									onClick={() => isRowClickable && onToggleClass(cls.id)}
									className={`transition-colors ${
										!isRowClickable
											? "cursor-default"
											: "cursor-pointer hover:bg-amber-50/40 dark:hover:bg-amber-950/40"
									} ${
										isMarkedInErp
											? cls.erpAttendance === "ABSENT"
												? "bg-amber-50/50 dark:bg-amber-950/50"
												: cls.erpAttendance === "PRESENT"
													? "bg-emerald-50/40 dark:bg-emerald-950/40"
													: "bg-gray-50/60 dark:bg-gray-900/60"
											: isAbsent
												? "bg-red-50/20 dark:bg-red-950/20"
												: "bg-gray-50/30 dark:bg-gray-900/30"
									}`}
								>
									{idx === 0 && (
										<td
											className="p-2 py-3 border-b border-r border-gray-200 dark:border-gray-700 bg-gray-100/70 dark:bg-gray-700/70 text-left align-middle"
											rowSpan={dayClasses.length}
										>
											<div className="font-bold text-xs text-black dark:text-white">
												{cls.dateLabel}
											</div>
											{onToggleDate && !disabled && hasToggleableClasses && (
												<button
													type="button"
													onClick={(e) => {
														e.stopPropagation();
														onToggleDate(dateKey);
													}}
													className="text-[10px] text-amber-700 dark:text-amber-300 underline font-semibold mt-1 block"
												>
													Toggle all
												</button>
											)}
										</td>
									)}
									<td className="p-2 py-2.5 border-b border-r border-gray-100 dark:border-gray-700 align-middle">
										<div className="font-bold text-xs text-gray-900 dark:text-gray-100 leading-snug line-clamp-2">
											{cls.courseName}
										</div>
										<div className="text-[10px] text-gray-500 dark:text-gray-400 font-medium">
											{cls.courseCode} · {cls.courseCompName}
										</div>
									</td>
									<td className="p-2 py-2.5 border-b border-r border-gray-100 dark:border-gray-700 text-center align-middle text-[11px] text-gray-600 dark:text-gray-300 font-medium">
										{cls.startTime} – {cls.endTime}
									</td>
									<td className="p-2 py-2.5 border-b border-gray-100 dark:border-gray-700 text-center align-middle">
										{isMarkedInErp ? (
											<div className="flex flex-col items-center gap-0.5">
												<span
													className={`text-[9px] font-bold px-2 py-0.5 rounded-full inline-block ${
														cls.erpAttendance === "ABSENT"
															? "text-red-700 dark:text-red-300 bg-red-100 dark:bg-red-900 border border-red-200 dark:border-red-800"
															: cls.erpAttendance === "PRESENT"
																? "text-emerald-700 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-900 border border-emerald-200 dark:border-emerald-800"
																: "text-amber-800 dark:text-amber-200 bg-amber-100 dark:bg-amber-900 border border-amber-300 dark:border-amber-700"
													}`}
													title="Already marked in college ERP (excluded from holiday projection)"
												>
													{cls.erpAttendance
														? `MARKED: ${cls.erpAttendance}`
														: "MARKED IN ERP"}
												</span>
												<span className="text-[9px] text-gray-500 dark:text-gray-400 font-medium">
													(Excluded)
												</span>
											</div>
										) : (
											<span
												className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-block ${
													isAbsent
														? "text-red-700 dark:text-red-300 bg-red-100 dark:bg-red-900 border border-red-200 dark:border-red-800"
														: "text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-700 border border-gray-200 dark:border-gray-700"
												}`}
											>
												{isAbsent ? "ABSENT" : "ATTEND"}
											</span>
										)}
									</td>
								</tr>
							);
						});
					})}
				</tbody>
			</table>
		</div>
	);
}
