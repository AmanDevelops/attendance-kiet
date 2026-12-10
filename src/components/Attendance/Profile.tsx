import axios from "axios";
import { Calendar, LogOut, Palmtree, User, Wand2 } from "lucide-react";
import { useState } from "react";
import { useAppContext } from "../../contexts/AppContext";
import { clearAuthCookies } from "../../utils/jwt";
import { CalendarExportError, exportSemesterICS } from "../CalendarExport";

interface ProfileProps {
	setShowProjection: React.Dispatch<React.SetStateAction<number>>;
	showProjection: number;
	setShowHolidayPlanner: React.Dispatch<React.SetStateAction<number>>;
	showHolidayPlanner: number;
}

function getCalendarExportErrorMessage(err: unknown): string {
	if (err instanceof CalendarExportError) {
		return err.message;
	}

	if (axios.isAxiosError(err)) {
		if (
			err.code === "ECONNABORTED" ||
			err.code === "ETIMEDOUT" ||
			err.response?.status === 408
		) {
			return "The request timed out. Please try again.";
		}

		if (!err.response) {
			if (typeof navigator !== "undefined" && !navigator.onLine) {
				return "Please check your internet connection and try again.";
			}
			return "Unable to connect to CyberVidya. Please try again.";
		}

		const status = err.response.status;
		if (status === 401) {
			return "Your session has expired. Please log in again.";
		}
		if (status === 403) {
			return "You do not have permission to access this schedule.";
		}
		if (status >= 500 && status <= 599) {
			return "CyberVidya is temporarily unavailable. Please try again later.";
		}
	}

	return "Failed to export calendar. Please try again later.";
}

export default function Profile({
	setShowProjection,
	showProjection,
	setShowHolidayPlanner,
	showHolidayPlanner,
}: ProfileProps) {
	const { attendanceData, setAttendanceData, clearAttendanceCriteria } =
		useAppContext();

	const [calendarLoading, setCalendarLoading] = useState(false);
	const [calendarError, setCalendarError] = useState("");

	function handleLogout(): void {
		clearAuthCookies();
		clearAttendanceCriteria();
		setAttendanceData(null);
	}

	if (!attendanceData) return null;

	async function handleCalendarExport() {
		setCalendarLoading(true);
		setCalendarError("");

		try {
			await exportSemesterICS();
		} catch (err: unknown) {
			if (axios.isAxiosError(err)) {
				console.error("Calendar export failed:", {
					code: err.code,
					status: err.response?.status,
					message: err.message,
				});
			} else {
				console.error(
					"Calendar export failed:",
					err instanceof Error ? err.message : "Unknown error",
				);
			}
			setCalendarError(getCalendarExportErrorMessage(err));
		} finally {
			setCalendarLoading(false);
		}
	}

	return (
		<div className="flex items-center sm:gap-4 justify-between">
			<div className="flex items-center gap-responsive">
				<User className="h-14 w-14" />{" "}
				<div className="flex flex-col">
					<h1 className="text-xl font-black text-black dark:text-white mb-1 style-text">
						{attendanceData.fullName}
					</h1>
					<p className="text-xs text-black dark:text-white font-semibold style-text mb-0.5">
						{attendanceData.registrationNumber} |{" "}
						{attendanceData.branchShortName} - Section{" "}
						{attendanceData.sectionName}
					</p>
					<p className="text-xs text-black dark:text-white font-semibold style-text">
						{attendanceData.degreeName} | Semester {attendanceData.semesterName}
					</p>
				</div>
			</div>
			{calendarError && (
				<p className="text-red-600 dark:text-red-400 text-l mt-2">
					{calendarError}
				</p>
			)}
			<div className="flex flex-col md:flex-row gap-2 self-start md:self-auto">
				<button
					type="button"
					onClick={() => setShowProjection((prev) => prev + 1)}
					className="style-border style-text py-2 px-2 text-xs font-bold flex items-center gap-responsive text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950 hover:bg-blue-100 dark:hover:bg-blue-900 focus:outline-none transform hover:-translate-y-1 transition-transform w-auto"
				>
					<Wand2 className="h-4 w-4 shrink-0" />
					<span className="hide-text-below-352 text-xs">
						{showProjection % 2 === 1 ? "Hide Projection" : "Show Projection"}
					</span>
				</button>

				<button
					type="button"
					onClick={() => setShowHolidayPlanner((prev) => prev + 1)}
					className="style-border style-text py-2 px-2 text-xs font-bold flex items-center gap-responsive text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950 hover:bg-amber-100 dark:hover:bg-amber-900 focus:outline-none transform hover:-translate-y-1 transition-transform w-auto"
				>
					<Palmtree className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
					<span className="hide-text-below-352 text-xs">
						{showHolidayPlanner % 2 === 1 ? "Hide Holidays" : "Plan Holiday"}
					</span>
				</button>

				<button
					type="button"
					onClick={handleCalendarExport}
					disabled={calendarLoading}
					className="style-border style-text py-2 px-2 text-xs font-bold flex items-center gap-responsive text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950 hover:bg-blue-100 dark:hover:bg-blue-900 transition-transform hover:-translate-y-1 disabled:opacity-50"
				>
					<Calendar className="h-4 w-4 shrink-0" />
					<span className="hide-text-below-352 text-xs">
						{calendarLoading ? "Exporting..." : "Add to Calendar"}
					</span>
				</button>

				<button
					type="button"
					onClick={handleLogout}
					className="style-border style-text py-2 px-1.5 sm:px-3 text-xs font-bold flex items-center gap-1 cursor-pointer hover:text-white hover:bg-black dark:hover:text-black dark:hover:bg-white transform transition-transform duration-300 hover:-translate-y-1 focus:outline-none hover:transition-all hover:duration-300 w-auto"
				>
					<LogOut className="h-4 w-4 shrink-0" />
					<span className="hide-text-below-352">Logout</span>
				</button>
			</div>
		</div>
	);
}
