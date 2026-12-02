import { AlertTriangle, CheckCircle } from "lucide-react";
import { memo } from "react";
import { useAppContext } from "../../contexts/AppContext";
import type { CourseAttendanceInfo } from "../../types/response";
import {
	calculateAttendanceProjection,
	meetsAttendanceTarget,
	resolveSubjectTarget,
	toCount,
} from "../../utils/attendanceMath";
import type { SelectedComponentType } from "../Attendance";
import CourseSnowman from "./CourseSnowman";

interface CourseCardProps {
	onViewDaywiseAttendance: (
		course: SelectedComponentType["course"],
		component: SelectedComponentType["component"],
	) => void;
	course: CourseAttendanceInfo;
	showSnowman?: boolean;
}

function CourseCard({
	onViewDaywiseAttendance,
	course,
	showSnowman,
}: CourseCardProps) {
	const { targetPercentage, subjectOverrides } = useAppContext();
	const isCustom = Object.hasOwn(subjectOverrides, course.courseCode);
	const resolvedTarget = resolveSubjectTarget(
		course.courseCode,
		subjectOverrides,
		targetPercentage,
	);

	return (
		<div
			data-snow-surface
			className={`bg-white dark:bg-gray-800 rounded-lg shadow-md p-6 style-border style-fade-in${showSnowman ? " flex flex-col" : ""}`}
		>
			<div className="flex items-start justify-between gap-2 mb-2">
				<h3 className="flex-1 min-w-0 text-sm font-bold text-gray-800 dark:text-gray-100 style-text">
					{course.courseName}
				</h3>
				<span
					className={`inline-flex items-center px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider tabular-nums shrink-0 whitespace-nowrap rounded-sm border ${
						isCustom
							? "bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950 dark:text-amber-200 dark:border-amber-700"
							: "bg-gray-100 text-gray-600 border-gray-300 dark:bg-gray-700 dark:text-gray-300 dark:border-gray-600"
					}`}
					title={
						isCustom
							? `Custom target criteria applied (${resolvedTarget}%)`
							: `Following global target criteria (${resolvedTarget}%)`
					}
				>
					TARGET: {resolvedTarget}%
				</span>
			</div>
			<p className="text-sm text-gray-600 dark:text-gray-300 mb-4 style-text">
				Code: {course.courseCode}
			</p>
			<div className="space-y-4">
				{course.attendanceCourseComponentNameInfoList.map((component) => {
					const present =
						toCount(component.numberOfPresent) +
						toCount(component.numberOfExtraAttendance);
					const total = toCount(component.numberOfPeriods);
					const percent = total > 0 ? (present / total) * 100 : 0;
					const isTargetMet = meetsAttendanceTarget(
						present,
						total,
						resolvedTarget,
					);
					const projection = calculateAttendanceProjection(
						present,
						total,
						resolvedTarget,
					);

					return (
						<div
							key={`${component.courseComponentId}-${component.componentName}`}
							className="border-t-2 pt-4 border-black dark:border-gray-400"
						>
							<div className="flex justify-between items-center mb-2">
								<span className="text-sm font-medium text-gray-700 dark:text-gray-200 style-text">
									{component.componentName}
								</span>
								<span
									className={`text-sm font-semibold tabular-nums ${
										isTargetMet
											? "text-emerald-600 dark:text-emerald-400"
											: "text-red-600 dark:text-red-400"
									}`}
								>
									{`${percent.toFixed(1)}% ${component.isProjected ? "(Projected)" : ""}`}
								</span>
							</div>
							<div className="text-sm text-gray-600 dark:text-gray-300 mb-2 tabular-nums">
								Present: {present}/{total}
							</div>
							<div
								className={`flex items-center gap-2 text-sm ${
									projection.status === "safe"
										? "text-emerald-600 dark:text-emerald-400"
										: "text-amber-600 dark:text-amber-400"
								}`}
							>
								{projection.status === "safe" ? (
									<CheckCircle className="h-4 w-4 shrink-0" />
								) : (
									<AlertTriangle className="h-4 w-4 shrink-0" />
								)}
								{projection.message}
							</div>
							<div className="pt-2">
								<button
									type="button"
									onClick={() => onViewDaywiseAttendance(course, component)}
									className="style-border style-text py-2 px-3 text-xs font-bold flex items-center gap-1 cursor-pointer hover:text-white hover:bg-black dark:hover:text-black dark:hover:bg-white transform transition-transform duration-300 hover:-translate-y-1 focus:outline-none hover:transition-all hover:duration-300"
								>
									See Daywise Attendance
								</button>
							</div>
						</div>
					);
				})}
			</div>
			{showSnowman && (
				<div className="mt-auto -mb-5 flex justify-end pt-2">
					<CourseSnowman />
				</div>
			)}
		</div>
	);
}

export default memo(CourseCard);
