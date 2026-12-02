import ProgressBar from "@ramonak/react-progress-bar";
import { Settings, Sliders } from "lucide-react";
import { type CSSProperties, memo, useCallback, useState } from "react";
import { useAppContext } from "../contexts/AppContext";
import {
	MAX_TARGET_PERCENTAGE,
	MIN_TARGET_PERCENTAGE,
	meetsAttendanceTarget,
	sliderProgressPercent,
	toCount,
} from "../utils/attendanceMath";
import CustomizeSubjectsModal from "./Attendance/CustomizeSubjectsModal";

const attendanceColour = {
	above80: "22c55e",
	aboveTarget: "eab308",
	belowTarget: "dc2626",
};

const OverallAtt = memo(function OverallAtt() {
	const {
		attendanceData,
		targetPercentage,
		setTargetPercentage,
		subjectOverrides,
	} = useAppContext();
	const [isSettingsOpen, setIsSettingsOpen] = useState(false);
	const [isCustomizeOpen, setIsCustomizeOpen] = useState(false);

	const handleCloseCustomize = useCallback(() => {
		setIsCustomizeOpen(false);
	}, []);

	if (!attendanceData) return null;

	const activeOverrideCount = Object.keys(subjectOverrides).length;

	let totalClasses = 0;
	let presentClasses = 0;

	// Every component counts: a course can have separate theory and lab rows,
	// and the overall bar used to silently ignore everything after the first.
	for (const course of attendanceData.attendanceCourseComponentInfoList ?? []) {
		const components = course.attendanceCourseComponentNameInfoList;
		if (!Array.isArray(components)) continue;

		for (const component of components) {
			if (!component) continue;
			totalClasses += toCount(component.numberOfPeriods);
			presentClasses +=
				toCount(component.numberOfExtraAttendance) +
				toCount(component.numberOfPresent);
		}
	}

	const isTargetMet = meetsAttendanceTarget(
		presentClasses,
		totalClasses,
		targetPercentage,
	);
	const rawPercentage =
		totalClasses > 0 ? (presentClasses / totalClasses) * 100 : 0;
	const percentage = totalClasses > 0 ? Number(rawPercentage.toFixed(1)) : 0;

	function handleAttendanceSliderColour(): string {
		if (!isTargetMet) {
			return attendanceColour.belowTarget;
		}
		if (rawPercentage >= 80) {
			return attendanceColour.above80;
		}
		return attendanceColour.aboveTarget;
	}

	function handleLabelSize(): number {
		if (window.innerWidth > 476) {
			return 35;
		}
		return 15;
	}

	function handleProgressBarSize(): number {
		if (window.innerWidth > 476) {
			return 50;
		}
		return 25;
	}

	const toggleCriteria = () => {
		setTargetPercentage(targetPercentage === 75 ? 60 : 75);
	};

	const isPresetActive = targetPercentage === 75 || targetPercentage === 60;
	const hasCustomSettings = !isPresetActive || activeOverrideCount > 0;

	return (
		<div
			data-snow-surface
			className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-4 sm:p-6 mb-8 style-border style-fade-in m-auto"
		>
			<div className="flex flex-wrap items-center justify-between gap-3 mb-3">
				<div>
					<h1 className="text-xl sm:text-2xl font-bold style-text">
						Overall Attendance
					</h1>
					<p className="text-[11px] sm:text-xs text-gray-500 dark:text-gray-400 font-medium mt-0.5">
						Target Criteria:{" "}
						<span
							className={`font-bold tabular-nums ${
								isTargetMet
									? "text-emerald-600 dark:text-emerald-400"
									: "text-red-600 dark:text-red-400"
							}`}
						>
							{targetPercentage}%
						</span>
						{isTargetMet ? " (Target Met ✓)" : " (Below Target)"}
						{activeOverrideCount > 0 && (
							<span className="text-amber-700 dark:text-amber-300 font-semibold">
								{" "}
								· {activeOverrideCount} custom
							</span>
						)}
					</p>
				</div>

				{/* Criteria Toggle (75% <-> 60%) + Collapsible Settings Button */}
				<div className="flex items-center gap-2 self-start sm:self-center">
					<span className="text-[11px] sm:text-xs font-bold text-gray-700 dark:text-gray-200 style-text">
						Criteria:
					</span>
					<button
						type="button"
						onClick={toggleCriteria}
						role="switch"
						aria-checked={targetPercentage === 60}
						aria-label={`Toggle attendance criteria (currently ${targetPercentage}%)`}
						title={`Click to switch criteria to ${targetPercentage === 75 ? "60%" : "75%"}`}
						className="relative inline-flex items-center bg-gray-100 dark:bg-gray-700 p-1 rounded-md border-2 border-black dark:border-gray-400 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] dark:shadow-[2px_2px_0px_0px_rgba(255,255,255,1)] select-none cursor-pointer focus:outline-none transition-transform active:scale-95"
					>
						{/* Sliding animated indicator */}
						<div
							className={`absolute top-1 bottom-1 left-1 w-12 sm:w-14 bg-black dark:bg-white rounded-sm shadow-sm transition-all duration-300 ease-in-out pointer-events-none ${
								targetPercentage === 60 ? "translate-x-full" : "translate-x-0"
							} ${isPresetActive ? "opacity-100" : "opacity-0"}`}
						/>

						<span
							className={`relative z-10 w-12 sm:w-14 py-1 text-xs font-black text-center transition-colors duration-200 pointer-events-none ${
								targetPercentage === 75
									? "text-white dark:text-black"
									: "text-gray-600 dark:text-gray-300 hover:text-black dark:hover:text-white"
							}`}
						>
							75%
						</span>
						<span
							className={`relative z-10 w-12 sm:w-14 py-1 text-xs font-black text-center transition-colors duration-200 pointer-events-none ${
								targetPercentage === 60
									? "text-white dark:text-black"
									: "text-gray-600 dark:text-gray-300 hover:text-black dark:hover:text-white"
							}`}
						>
							60%
						</span>
					</button>

					<button
						type="button"
						onClick={() => setIsSettingsOpen((prev) => !prev)}
						aria-expanded={isSettingsOpen}
						aria-controls="criteria-settings-panel"
						aria-label="Toggle custom target percentage settings"
						title="Custom target percentage & per-subject settings"
						className={`relative inline-flex items-center justify-center p-2 rounded-md border-2 border-black dark:border-gray-400 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] dark:shadow-[2px_2px_0px_0px_rgba(255,255,255,1)] select-none cursor-pointer transition-colors active:scale-95 ${
							isSettingsOpen
								? "bg-black text-white dark:bg-gray-200 dark:text-gray-900"
								: "bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200"
						}`}
					>
						<Settings className="w-4 h-4" />
						{hasCustomSettings && !isSettingsOpen && (
							<span
								aria-hidden="true"
								className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-500 border border-black dark:border-gray-900"
							/>
						)}
					</button>
				</div>
			</div>

			{isSettingsOpen && (
				<div
					id="criteria-settings-panel"
					className="mb-4 p-3 rounded-md border-2 border-black dark:border-gray-600 bg-gray-50 dark:bg-gray-900 flex flex-col sm:flex-row sm:items-center gap-3 style-fade-opacity"
				>
					<div className="flex-1 min-w-0">
						<div className="flex items-center justify-between gap-2 mb-1.5">
							<label
								htmlFor="global-criteria-slider"
								className="text-[11px] font-bold text-gray-700 dark:text-gray-200 style-text"
							>
								Custom Target ({MIN_TARGET_PERCENTAGE}%–{MAX_TARGET_PERCENTAGE}
								%)
							</label>
							<span className="text-xs font-black tabular-nums text-gray-900 dark:text-gray-100">
								{targetPercentage}%
							</span>
						</div>
						<input
							id="global-criteria-slider"
							type="range"
							min={MIN_TARGET_PERCENTAGE}
							max={MAX_TARGET_PERCENTAGE}
							step={1}
							value={targetPercentage}
							onChange={(e) => setTargetPercentage(Number(e.target.value))}
							aria-label="Global attendance target percentage"
							style={
								{
									"--slider-progress": `${sliderProgressPercent(targetPercentage)}%`,
								} as CSSProperties
							}
							className="criteria-slider w-full"
						/>
						<div className="flex justify-between text-[10px] font-semibold tabular-nums text-gray-500 dark:text-gray-400 mt-1">
							<span>{MIN_TARGET_PERCENTAGE}%</span>
							<span>{MAX_TARGET_PERCENTAGE}%</span>
						</div>
					</div>

					<button
						type="button"
						onClick={() => setIsCustomizeOpen(true)}
						className="style-border style-text shrink-0 py-2 px-3 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer bg-white text-black hover:text-white hover:bg-black dark:bg-gray-800 dark:text-gray-100 dark:hover:text-gray-900 dark:hover:bg-gray-200 transition-colors select-none"
					>
						<Sliders className="w-3.5 h-3.5 shrink-0" />
						<span>Customize Subjects</span>
						{activeOverrideCount > 0 && (
							<span className="inline-flex items-center justify-center min-w-5 px-1.5 py-0.5 text-[10px] font-black tabular-nums rounded-full bg-amber-100 text-amber-800 border border-amber-400 dark:bg-amber-950 dark:text-amber-200 dark:border-amber-700">
								{activeOverrideCount}
							</span>
						)}
					</button>
				</div>
			)}

			<CustomizeSubjectsModal
				isOpen={isCustomizeOpen}
				onClose={handleCloseCustomize}
			/>

			<ProgressBar
				completed={percentage}
				bgColor={`#${handleAttendanceSliderColour()}`}
				baseBgColor="var(--progress-track)"
				height={`${handleProgressBarSize()}px`}
				labelAlignment="center"
				labelColor="#ffffff"
				labelSize={`${handleLabelSize()}px`}
				animateOnRender
				customLabel={`${percentage}%`}
			/>
		</div>
	);
});

export default OverallAtt;
