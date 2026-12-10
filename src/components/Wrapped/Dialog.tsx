import { lazy, type ReactNode, Suspense, useEffect, useRef } from "react";

import "./wrapped.css";

export const WrappedStory = lazy(() => import("./Story"));

/** Full-screen modal shell shared by your own Wrapped and a friend's link. */
export default function WrappedDialog({
	label,
	onClose,
	children,
}: {
	label: string;
	onClose: () => void;
	children: ReactNode;
}) {
	const dialog = useRef<HTMLDialogElement>(null);
	useEffect(() => {
		dialog.current?.showModal();
		const overflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		return () => {
			document.body.style.overflow = overflow;
		};
	}, []);

	return (
		<dialog
			ref={dialog}
			aria-label={label}
			className="wrapped-dialog"
			onCancel={(event) => {
				event.preventDefault();
				onClose();
			}}
		>
			<Suspense
				fallback={
					<div className="wrapped-loading">
						<output>Opening Wrapped…</output>
						<button type="button" onClick={onClose}>
							Close
						</button>
					</div>
				}
			>
				{children}
			</Suspense>
		</dialog>
	);
}
