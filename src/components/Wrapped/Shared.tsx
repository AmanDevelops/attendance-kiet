import { useEffect, useState } from "react";
import type { WrappedReport } from "../../utils/wrapped";
import { fetchShare } from "../../utils/wrappedShareApi";
import WrappedDialog, { WrappedStory } from "./Dialog";

const NO_PROGRESS = { completed: 0, total: 0 };

/** A friend's Wrapped, opened from a share link. No login needed. */
export default function SharedWrapped({
	id,
	onExit,
}: {
	id: string;
	onExit: () => void;
}) {
	const [shared, setShared] = useState<{
		name: string;
		year: number;
		report: WrappedReport;
	} | null>(null);
	const [error, setError] = useState("");
	const [attempt, setAttempt] = useState(0);

	// biome-ignore lint/correctness/useExhaustiveDependencies: attempt re-runs the fetch on retry.
	useEffect(() => {
		const abort = new AbortController();
		setError("");
		fetchShare(id, abort.signal)
			.then(setShared)
			.catch((reason) => {
				if (!abort.signal.aborted)
					setError(
						reason instanceof Error
							? reason.message
							: "Couldn't open this Wrapped.",
					);
			});
		return () => abort.abort();
	}, [id, attempt]);

	return (
		<WrappedDialog label="Shared attendance Wrapped" onClose={onExit}>
			<WrappedStory
				report={shared?.report ?? null}
				loading={!shared && !error}
				error={error}
				failed={0}
				progress={NO_PROGRESS}
				year={shared?.year ?? new Date().getFullYear()}
				name={shared?.name ?? ""}
				onClose={onExit}
				onRetry={() => setAttempt((n) => n + 1)}
				onMakeYourOwn={onExit}
			/>
		</WrappedDialog>
	);
}
