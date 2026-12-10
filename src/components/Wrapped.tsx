import Cookies from "js-cookie";
import { ArrowRight, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useAppContext } from "../contexts/AppContext";
import { AUTH_COOKIE_NAME } from "../types/constants";
import { fetchStudentId, toDateKey } from "../types/utils";
import { toCount } from "../utils/attendanceMath";
import {
	fetchSubjectLectureBuckets,
	primaryLectureBucket,
} from "../utils/checkup";
import {
	calculateWrapped,
	type WrappedReport,
	type WrappedSubject,
} from "../utils/wrapped";
import {
	readCachedWrapped,
	shareUrl,
	toSharedWrapped,
	writeCachedWrapped,
} from "../utils/wrappedShare";
import { createShare } from "../utils/wrappedShareApi";
import WrappedDialog, { WrappedStory } from "./Wrapped/Dialog";

import "./Wrapped/wrapped.css";

const YEAR = 2026;

export default function Wrapped() {
	const { attendanceData } = useAppContext();
	const controller = useRef<AbortController | null>(null);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState("");
	const [report, setReport] = useState<WrappedReport | null>(null);
	const [isOpen, setIsOpen] = useState(false);
	const [progress, setProgress] = useState({ completed: 0, total: 0 });
	useEffect(() => () => controller.current?.abort(), []);
	if (!attendanceData) return null;

	const { registrationNumber, fullName } = attendanceData;

	function close() {
		setIsOpen(false);
	}

	async function share() {
		const token = Cookies.get(AUTH_COOKIE_NAME) || "";
		if (!token || !report) throw new Error("Please log in again to share.");
		const id = await createShare(
			token,
			toSharedWrapped(report, fullName, YEAR),
		);
		return shareUrl(id);
	}

	async function open(retry = false) {
		setIsOpen(true);
		if ((!retry && report) || loading || !attendanceData) return;
		const cached = retry ? null : readCachedWrapped(registrationNumber, YEAR);
		if (cached) {
			setReport(cached.report);
			return;
		}
		setLoading(true);
		setError("");
		setProgress({ completed: 0, total: 0 });
		const abort = new AbortController();
		controller.current = abort;
		try {
			const token = Cookies.get(AUTH_COOKIE_NAME) || "";
			if (!token) throw new Error("Please log in again to view your Wrapped.");
			const studentId = await fetchStudentId(token);
			if (abort.signal.aborted) return;
			if (!studentId)
				throw new Error(
					"Couldn't load your student details. Please try again.",
				);
			// Read server lecture rows even when dashboard totals have what-if projections.
			const tasks = attendanceData.attendanceCourseComponentInfoList.flatMap(
				(course) =>
					(course.attendanceCourseComponentNameInfoList ?? [])
						.filter(
							(component) =>
								course.courseId > 0 &&
								component.courseComponentId > 0 &&
								(component.isProjected ||
									toCount(component.numberOfPeriods) > 0 ||
									toCount(component.numberOfPresent) > 0 ||
									toCount(component.numberOfExtraAttendance) > 0),
						)
						.map((component) => ({ course, component })),
			);
			setProgress({ completed: 0, total: tasks.length });
			const subjects: WrappedSubject[] = [];
			let failures = 0;
			for (let i = 0; i < tasks.length; i += 2) {
				if (abort.signal.aborted) return;
				await Promise.all(
					tasks.slice(i, i + 2).map(async ({ course, component }) => {
						const result = await fetchSubjectLectureBuckets(
							token,
							{
								studentId,
								courseId: course.courseId,
								courseCompId: component.courseComponentId,
							},
							{ signal: abort.signal },
						);
						if (!Array.isArray(result)) {
							failures++;
							return;
						}
						subjects.push({
							name: course.courseName,
							component: component.componentName,
							rows: primaryLectureBucket(result),
						});
					}),
				);
				setProgress({
					completed: Math.min(i + 2, tasks.length),
					total: tasks.length,
				});
			}
			if (abort.signal.aborted) return;
			if (failures === tasks.length && tasks.length > 0)
				throw new Error(
					"CyberVidya couldn't load your attendance. Please try again.",
				);
			const next = calculateWrapped(subjects, YEAR, toDateKey(new Date()));
			writeCachedWrapped(registrationNumber, YEAR, next, failures);
			setReport(next);
		} catch (reason) {
			if (!abort.signal.aborted)
				setError(
					reason instanceof Error
						? reason.message
						: "Couldn't load your Wrapped.",
				);
		} finally {
			if (!abort.signal.aborted) setLoading(false);
		}
	}

	return (
		<>
			<section
				data-snow-surface="collect"
				className="style-panel style-border rounded-lg p-5 mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 wrapped-banner"
			>
				<div>
					<p className="text-xs font-black uppercase tracking-widest flex items-center gap-2">
						<Sparkles size={16} /> Attendance KIET presents
					</p>
					<h2 className="text-3xl font-black mt-2">Your {YEAR} Wrapped</h2>
					<p className="text-sm mt-2">
						Bunks, medicals, aur tumhara academic expose.
					</p>
				</div>
				<button
					type="button"
					onClick={() => void open()}
					className="style-border bg-black text-white dark:bg-white dark:text-black px-5 py-3 font-black cursor-pointer flex items-center justify-center gap-2"
				>
					Unwrap my year <ArrowRight size={18} />
				</button>
			</section>
			{isOpen ? (
				<WrappedDialog
					label={`Your ${YEAR} attendance Wrapped`}
					onClose={close}
				>
					<WrappedStory
						report={report}
						loading={loading}
						error={error}
						progress={progress}
						year={YEAR}
						name={fullName}
						onClose={close}
						onRetry={() => {
							setReport(null);
							void open(true);
						}}
						onShare={share}
					/>
				</WrappedDialog>
			) : null}
		</>
	);
}
