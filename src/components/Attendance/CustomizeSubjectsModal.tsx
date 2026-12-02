import { RotateCcw, Sliders, X } from "lucide-react";
import { type CSSProperties, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useAppContext } from "../../contexts/AppContext";
import {
	MAX_TARGET_PERCENTAGE,
	MIN_TARGET_PERCENTAGE,
	resolveSubjectTarget,
	sliderProgressPercent,
} from "../../utils/attendanceMath";

interface CustomizeSubjectsModalProps {
	isOpen: boolean;
	onClose: () => void;
}

const FOCUSABLE_SELECTOR = [
	"a[href]",
	"button:not([disabled])",
	"input:not([disabled])",
	"select:not([disabled])",
	"textarea:not([disabled])",
	"[tabindex]:not([tabindex='-1'])",
].join(", ");

export default function CustomizeSubjectsModal({
	isOpen,
	onClose,
}: CustomizeSubjectsModalProps) {
	const {
		attendanceData,
		targetPercentage,
		subjectOverrides,
		setSubjectOverride,
		removeSubjectOverride,
		resetAllSubjectOverrides,
	} = useAppContext();

	const dialogRef = useRef<HTMLDivElement>(null);
	const closeButtonRef = useRef<HTMLButtonElement>(null);
	const onCloseRef = useRef(onClose);
	onCloseRef.current = onClose;

	useEffect(() => {
		if (!isOpen) return;

		const previouslyFocused =
			document.activeElement instanceof HTMLElement
				? document.activeElement
				: null;
		const originalOverflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";

		// Move keyboard focus into the dialog on open.
		const focusFrame = window.requestAnimationFrame(() => {
			closeButtonRef.current?.focus();
		});

		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				onCloseRef.current();
				return;
			}
			if (e.key !== "Tab" || !dialogRef.current) return;

			const focusable = Array.from(
				dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
			);
			if (focusable.length === 0) return;

			const first = focusable[0];
			const last = focusable[focusable.length - 1];
			if (e.shiftKey && document.activeElement === first) {
				e.preventDefault();
				last.focus();
			} else if (!e.shiftKey && document.activeElement === last) {
				e.preventDefault();
				first.focus();
			}
		};

		window.addEventListener("keydown", handleKeyDown);
		return () => {
			window.cancelAnimationFrame(focusFrame);
			window.removeEventListener("keydown", handleKeyDown);
			document.body.style.overflow = originalOverflow;
			previouslyFocused?.focus();
		};
	}, [isOpen]);

	if (!isOpen || typeof document === "undefined") return null;

	const courses = attendanceData?.attendanceCourseComponentInfoList ?? [];
	const activeOverrideCount = Object.keys(subjectOverrides).length;

	return createPortal(
		<div
			className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/60 backdrop-blur-[3px] p-3 sm:p-4"
			onClick={(e) => {
				if (e.target === e.currentTarget) onClose();
			}}
			onKeyDown={(e) => {
				if (e.key === "Escape") onClose();
			}}
			role="dialog"
			aria-modal="true"
			aria-labelledby="customize-subjects-title"
		>
			<div
				ref={dialogRef}
				className="relative bg-white dark:bg-gray-800 w-full max-w-lg max-h-[85vh] flex flex-col rounded-lg style-border style-fade-in overflow-hidden"
			>
				<div className="shrink-0 flex items-start justify-between gap-3 p-4 border-b-2 border-black dark:border-gray-600 bg-gray-50 dark:bg-gray-900">
					<div className="min-w-0">
						<div className="flex items-center gap-2">
							<Sliders className="w-4 h-4 text-black dark:text-gray-100 shrink-0" />
							<h2
								id="customize-subjects-title"
								className="text-sm sm:text-base font-black style-text text-gray-900 dark:text-gray-100"
							>
								Customize by Subject
							</h2>
						</div>
						<p className="text-[11px] sm:text-xs text-gray-600 dark:text-gray-300 mt-1">
							Set custom target criteria per course. Other subjects follow the
							global target (
							<span className="font-semibold tabular-nums">
								{targetPercentage}%
							</span>
							).
						</p>
					</div>
					<button
						ref={closeButtonRef}
						type="button"
						onClick={onClose}
						aria-label="Close customize modal"
						className="p-1.5 text-black dark:text-gray-100 bg-white dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 border-2 border-black dark:border-gray-400 rounded shadow-[2px_2px_0_#000] dark:shadow-[2px_2px_0_#fff] transition-colors cursor-pointer shrink-0"
					>
						<X className="w-4 h-4" />
					</button>
				</div>

				<div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 min-h-0">
					{courses.length === 0 ? (
						<p className="text-sm text-gray-500 dark:text-gray-400 text-center py-6">
							No course attendance records found.
						</p>
					) : (
						courses.map((course) => {
							const isCustom = Object.hasOwn(
								subjectOverrides,
								course.courseCode,
							);
							const currentTarget = resolveSubjectTarget(
								course.courseCode,
								subjectOverrides,
								targetPercentage,
							);
							const sliderId = `subject-target-${course.courseCode}`;

							return (
								<div
									key={course.courseCode}
									className={`p-3 rounded-md border-2 transition-colors ${
										isCustom
											? "bg-amber-50 border-amber-400 dark:bg-amber-950 dark:border-amber-700"
											: "bg-white border-gray-300 dark:bg-gray-800 dark:border-gray-600"
									}`}
								>
									<div className="flex items-center justify-between gap-2 mb-2.5">
										<div className="min-w-0 flex-1 flex items-baseline gap-1.5 overflow-hidden">
											<label
												htmlFor={sliderId}
												className="text-xs sm:text-sm font-bold text-gray-900 dark:text-gray-100 truncate cursor-pointer"
											>
												{course.courseName}
											</label>
											<span className="text-[10px] sm:text-[11px] font-mono text-gray-500 dark:text-gray-400 shrink-0">
												({course.courseCode})
											</span>
										</div>

										<div className="flex items-center gap-1.5 shrink-0">
											{isCustom && (
												<span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-200 bg-amber-100 dark:bg-amber-950 px-1.5 py-0.5 border border-amber-400 dark:border-amber-700 rounded-sm">
													Custom
												</span>
											)}
											<span className="inline-flex items-center justify-center min-w-12 px-1.5 py-0.5 text-xs font-black tabular-nums rounded-sm bg-black text-white dark:bg-gray-700 dark:text-gray-100 border border-black dark:border-gray-400">
												{currentTarget}%
											</span>
											{isCustom && (
												<button
													type="button"
													onClick={() =>
														removeSubjectOverride(course.courseCode)
													}
													aria-label={`Reset ${course.courseCode} to global criteria`}
													title={`Reset ${course.courseCode} to ${targetPercentage}%`}
													className="p-1.5 text-gray-700 dark:text-gray-200 hover:text-black dark:hover:text-gray-100 bg-white dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600 border-2 border-black dark:border-gray-400 rounded shadow-[2px_2px_0_#000] dark:shadow-[2px_2px_0_#fff] transition-colors cursor-pointer"
												>
													<RotateCcw className="w-3.5 h-3.5" />
												</button>
											)}
										</div>
									</div>

									<input
										id={sliderId}
										type="range"
										min={MIN_TARGET_PERCENTAGE}
										max={MAX_TARGET_PERCENTAGE}
										step={1}
										value={currentTarget}
										onChange={(e) =>
											setSubjectOverride(
												course.courseCode,
												Number(e.target.value),
											)
										}
										aria-label={`${course.courseName} attendance criteria`}
										style={
											{
												"--slider-progress": `${sliderProgressPercent(currentTarget)}%`,
											} as CSSProperties
										}
										className="criteria-slider w-full"
									/>
								</div>
							);
						})
					)}
				</div>

				<div className="shrink-0 flex items-center justify-between p-3 sm:p-4 border-t-2 border-black dark:border-gray-600 bg-gray-50 dark:bg-gray-900 gap-2">
					<button
						type="button"
						onClick={resetAllSubjectOverrides}
						disabled={activeOverrideCount === 0}
						className="style-border style-text px-3 py-1.5 text-xs font-bold bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
					>
						Reset All to Global
					</button>

					<button
						type="button"
						onClick={onClose}
						className="style-border style-text px-4 py-1.5 text-xs font-bold bg-black text-white dark:bg-gray-200 dark:text-gray-900 hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors cursor-pointer"
					>
						Done
					</button>
				</div>
			</div>
		</div>,
		document.body,
	);
}
