import Cookies from "js-cookie";
import { X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useAppContext } from "../contexts/AppContext";
import {
	AUTH_COOKIE_NAME,
	COOKIE_EXPIRY,
	STUDENT_ID_COOKIE_NAME,
} from "../types/constants";
import type {
	AttendanceComponentInfo,
	CourseAttendanceInfo,
} from "../types/response";
import { fetchStudentId } from "../types/utils";
import CourseCard from "./Attendance/CourseCard";
import Profile from "./Attendance/Profile";
import Projections from "./Attendance/Projections";
import DaywiseReport from "./Daywise";
import HolidayPlanner from "./HolidayPlanner";
import OverallAtt from "./OverallAtt";
import TodayCheckup from "./TodayCheckup";
import WinterSnow from "./WinterSnow";
import Wrapped from "./Wrapped";

export interface SelectedComponentType {
	course: CourseAttendanceInfo;
	component: AttendanceComponentInfo;
}

function Attendance() {
	const { attendanceData } = useAppContext();
	const [studentId, setStudentId] = useState<number | null>(() => {
		const cookieStudentId = (Cookies.get(STUDENT_ID_COOKIE_NAME) || "")
			.replace(/^"|"$/g, "")
			.trim();
		const parsed = Number(cookieStudentId);
		return parsed && !Number.isNaN(parsed) && parsed > 0 ? parsed : null;
	});

	useEffect(() => {
		if (attendanceData === null) {
			setStudentId(null);
		}
	}, [attendanceData]);

	const [selectedComponent, setSelectedComponent] =
		useState<SelectedComponentType | null>(null);
	const [isDaywiseModalOpen, setIsDaywiseModalOpen] = useState(false);

	const [showProjection, setShowProjection] = useState<number>(0);
	const [showHolidayPlanner, setShowHolidayPlanner] = useState<number>(0);

	const handleViewDaywiseAttendance = useCallback(
		(
			course: SelectedComponentType["course"],
			component: SelectedComponentType["component"],
		) => {
			setSelectedComponent({ course, component });
			setIsDaywiseModalOpen(true);
		},
		[],
	);

	useEffect(() => {
		if (isDaywiseModalOpen) {
			document.body.style.overflow = "hidden";
		} else {
			document.body.style.overflow = "auto";
		}
	}, [isDaywiseModalOpen]);

	useEffect(() => {
		//  Scroll to the top after login
		window.scrollTo({ top: 0, behavior: "instant" });
	}, []);

	useEffect(() => {
		const token = Cookies.get(AUTH_COOKIE_NAME) || "";
		if (token) {
			fetchStudentId(token).then((id) => {
				if (id) {
					setStudentId(id);
					Cookies.set(STUDENT_ID_COOKIE_NAME, String(id), {
						expires: COOKIE_EXPIRY,
					});
				}
			});
		}
	}, []);

	if (!attendanceData) return null;

	return (
		<div className="relative isolate flex grow flex-col">
			<div className="container mx-auto grow px-4 pt-8 pb-32">
				<Wrapped />
				<div
					data-snow-surface="collect"
					className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-4 mb-8 style-border style-fade-in"
				>
					<div className="flex flex-col  gap-4">
						<Profile
							setShowProjection={setShowProjection}
							showProjection={showProjection}
							setShowHolidayPlanner={setShowHolidayPlanner}
							showHolidayPlanner={showHolidayPlanner}
						/>
					</div>
				</div>
				<div>
					<div className={`${showProjection % 2 === 1 ? "block" : "hidden"}`}>
						{showProjection > 0 && <Projections />}
					</div>
					<HolidayPlanner
						showPlanner={showHolidayPlanner}
						setShowPlanner={setShowHolidayPlanner}
						studentId={studentId}
					/>
					<TodayCheckup studentId={studentId} />
					<OverallAtt />
				</div>

				<div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
					{attendanceData.attendanceCourseComponentInfoList.map(
						(course, index) => (
							<CourseCard
								key={course.courseCode}
								onViewDaywiseAttendance={handleViewDaywiseAttendance}
								course={course}
								showSnowman={index === 0}
							/>
						),
					)}
				</div>

				{/*  Modal to Show Daywise Attendance */}
				{isDaywiseModalOpen && selectedComponent && (
					<div className="fixed inset-0 bg-transparent dark:bg-black/60 backdrop-blur-[3px]  flex items-center justify-center z-50 px-4">
						<div className="relative bg-white dark:bg-gray-800 bg-opacity-90 backdrop-blur-md p-4 rounded-lg shadow-lg max-w-3xl w-full style-border">
							<div className="flex justify-between items-center mb-4 ">
								<h2 className="text-lg">
									Daywise Attendance for{" "}
									<span className="font-bold">
										{selectedComponent.course.courseName} -{" "}
										{selectedComponent.component.componentName}
									</span>
								</h2>

								<button
									type="button"
									className="text-red-500 text-xl font-bold cursor-pointer"
									onClick={() => setIsDaywiseModalOpen(false)}
								>
									<X />
								</button>
							</div>

							{studentId ? (
								<DaywiseReport
									token={Cookies.get(AUTH_COOKIE_NAME) || ""}
									payload={{
										courseCompId: selectedComponent.component.courseComponentId,
										courseId: selectedComponent.course.courseId,
										sessionId: null,
										studentId,
									}}
								/>
							) : (
								<p className="text-gray-500 dark:text-gray-400 text-sm">
									Loading student attendance data...
								</p>
							)}
						</div>
					</div>
				)}
			</div>
			<WinterSnow />
		</div>
	);
}

export default Attendance;
