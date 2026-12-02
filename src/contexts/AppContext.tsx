import {
	createContext,
	type Dispatch,
	type SetStateAction,
	useCallback,
	useContext,
	useEffect,
	useState,
} from "react";
import { TARGET_PERCENTAGE } from "../types/constants";
import type { StudentDetails } from "../types/response";
import {
	clampTargetPercentage,
	MAX_TARGET_PERCENTAGE,
	MIN_TARGET_PERCENTAGE,
} from "../utils/attendanceMath";

const LEGACY_CRITERIA_STORAGE_KEYS = [
	"attendance_target_percentage",
	"attendance_subject_overrides",
] as const;

export type AttendanceDataContextType = {
	attendanceData: StudentDetails | null;
	setAttendanceData: Dispatch<SetStateAction<StudentDetails | null>>;
	targetPercentage: number;
	setTargetPercentage: (val: number) => void;
	subjectOverrides: Record<string, number>;
	setSubjectOverride: (courseCode: string, target: number) => void;
	removeSubjectOverride: (courseCode: string) => void;
	resetAllSubjectOverrides: () => void;
	clearAttendanceCriteria: () => void;
};

export const AttendanceDataContext = createContext<
	AttendanceDataContextType | undefined
>(undefined);

/**
 * In-memory global and per-subject attendance criteria state. Always resets to
 * `TARGET_PERCENTAGE` with no overrides on fresh page load, login, or logout.
 */
export function useAttendanceCriteria() {
	const [targetPercentage, setTargetPercentageState] =
		useState<number>(TARGET_PERCENTAGE);
	const [subjectOverrides, setSubjectOverrides] = useState<
		Record<string, number>
	>({});

	useEffect(() => {
		try {
			for (const key of LEGACY_CRITERIA_STORAGE_KEYS) {
				localStorage.removeItem(key);
			}
		} catch {
			// Ignore storage errors
		}
	}, []);

	const setTargetPercentage = useCallback((val: number) => {
		setTargetPercentageState(
			clampTargetPercentage(
				val,
				TARGET_PERCENTAGE,
				MIN_TARGET_PERCENTAGE,
				MAX_TARGET_PERCENTAGE,
			),
		);
	}, []);

	const setSubjectOverride = useCallback(
		(courseCode: string, target: number) => {
			if (!courseCode) return;
			const clamped = clampTargetPercentage(
				target,
				TARGET_PERCENTAGE,
				MIN_TARGET_PERCENTAGE,
				MAX_TARGET_PERCENTAGE,
			);
			setSubjectOverrides((prev) =>
				prev[courseCode] === clamped
					? prev
					: { ...prev, [courseCode]: clamped },
			);
		},
		[],
	);

	const removeSubjectOverride = useCallback((courseCode: string) => {
		setSubjectOverrides((prev) => {
			if (!Object.hasOwn(prev, courseCode)) return prev;
			const next = { ...prev };
			delete next[courseCode];
			return next;
		});
	}, []);

	const resetAllSubjectOverrides = useCallback(() => {
		setSubjectOverrides((prev) => (Object.keys(prev).length === 0 ? prev : {}));
	}, []);

	const clearAttendanceCriteria = useCallback(() => {
		setTargetPercentageState(TARGET_PERCENTAGE);
		setSubjectOverrides((prev) => (Object.keys(prev).length === 0 ? prev : {}));
	}, []);

	return {
		targetPercentage,
		setTargetPercentage,
		subjectOverrides,
		setSubjectOverride,
		removeSubjectOverride,
		resetAllSubjectOverrides,
		clearAttendanceCriteria,
	};
}

export const useAppContext = (): AttendanceDataContextType => {
	const context = useContext(AttendanceDataContext);
	if (context === undefined) {
		throw new Error("useAppContext must be used within an AppProvider");
	}
	return context;
};
