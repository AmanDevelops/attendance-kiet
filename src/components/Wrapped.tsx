import Cookies from "js-cookie";
import { ArrowRight, Sparkles } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useAppContext } from "../contexts/AppContext";
import { AUTH_COOKIE_NAME } from "../types/constants";
import { fetchStudentId, toDateKey } from "../types/utils";
import {
	fetchSubjectLectureBuckets,
	primaryLectureBucket,
} from "../utils/checkup";
import {
	calculateWrapped,
	type WrappedReport,
	type WrappedSubject,
} from "../utils/wrapped";

import "./Wrapped/wrapped.css";

const WrappedStory = lazy(() => import("./Wrapped/Story"));
const YEAR = 2026;

export default function Wrapped() {
	const { attendanceData } = useAppContext();
	const dialog = useRef<HTMLDialogElement>(null);
	const controller = useRef<AbortController | null>(null);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState("");
	const [report, setReport] = useState<WrappedReport | null>(null);
	const [failed, setFailed] = useState(0);
	const [isOpen, setIsOpen] = useState(false);
	const [progress, setProgress] = useState({ completed: 0, total: 0 });
	useEffect(() => {
		if (!isOpen) return;
		const overflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		return () => {
			document.body.style.overflow = overflow;
		};
	}, [isOpen]);
	useEffect(() => () => controller.current?.abort(), []);
	if (!attendanceData) return null;

	function close() {
		for (const player of dialog.current?.querySelectorAll("audio") ?? [])
			player.pause();
		dialog.current?.close();
		setIsOpen(false);
	}

	async function open(retry = false) {
		dialog.current?.showModal();
		setIsOpen(true);
		if ((!retry && report) || loading || !attendanceData) return;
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
								course.courseId > 0 && component.courseComponentId > 0,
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
			setFailed(failures);
			setReport(calculateWrapped(subjects, YEAR, toDateKey(new Date())));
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
			<section className="style-panel style-border p-5 mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 wrapped-banner">
				<div>
					<p className="text-xs font-black uppercase tracking-widest flex items-center gap-2">
						<Sparkles size={16} /> Attendance KIET presents
					</p>
					<h2 className="text-3xl font-black mt-2">
						Your {YEAR} Wrapped
						<span className="wrapped-banner-dot" aria-hidden="true">
							✳
						</span>
					</h2>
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
			<dialog
				ref={dialog}
				aria-label="Your 2026 attendance Wrapped"
				className="wrapped-dialog"
				onClose={() => setIsOpen(false)}
				onCancel={(event) => {
					event.preventDefault();
					close();
				}}
			>
				{isOpen ? (
					<Suspense
						fallback={
							<div className="wrapped-loading">
								<output>Opening your Wrapped…</output>
								<button type="button" onClick={close}>
									Close
								</button>
							</div>
						}
					>
						<WrappedStory
							report={report}
							loading={loading}
							error={error}
							failed={failed}
							progress={progress}
							year={YEAR}
							name={attendanceData.fullName}
							onClose={close}
							onRetry={() => {
								setReport(null);
								void open(true);
							}}
						/>
					</Suspense>
				) : null}
			</dialog>
		</>
	);
}
