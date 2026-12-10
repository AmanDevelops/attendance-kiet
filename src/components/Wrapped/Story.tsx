import {
	ArrowLeft,
	ArrowRight,
	Check,
	ImageDown,
	Pause,
	Play,
	RotateCcw,
	Share2,
	Sparkles,
	X,
} from "lucide-react";
import {
	type CSSProperties,
	type ReactNode,
	useEffect,
	useRef,
	useState,
} from "react";
import type { WrappedReport } from "../../utils/wrapped";
import { personaName, personaRoast, pickLine } from "../../utils/wrappedCopy";
import { getWrappedSoundtrack } from "../../utils/wrappedSoundtracks";
import Credits from "./Credits";
import Music from "./Music";
import { copyRecapImage } from "./recapImage";

interface Props {
	report: WrappedReport | null;
	loading: boolean;
	error: string;
	progress: { completed: number; total: number };
	year: number;
	name: string;
	onClose: () => void;
	onRetry: () => void;
	/** Own Wrapped: publishes it and resolves to the share link. */
	onShare?: () => Promise<string>;
	/** A friend's shared Wrapped: leads the viewer to make their own. */
	onMakeYourOwn?: () => void;
}

type ShareState =
	| { status: "idle" | "sharing" }
	| { status: "shared"; url: string; copied: boolean }
	| { status: "error"; message: string };

function Count({
	value,
	percent = false,
}: {
	value: number;
	percent?: boolean;
}) {
	const [shown, setShown] = useState(value);
	useEffect(() => {
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			setShown(value);
			return;
		}
		let frame = 0;
		const start = performance.now();
		const tick = (now: number) => {
			const progress = Math.min((now - start) / 850, 1);
			setShown(value * (1 - (1 - progress) ** 3));
			if (progress < 1) frame = requestAnimationFrame(tick);
		};
		frame = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(frame);
	}, [value]);
	return (
		<span
			role="img"
			aria-label={percent ? `${value.toFixed(1)} percent` : String(value)}
		>
			<span aria-hidden="true">
				{percent ? shown.toFixed(1) : Math.round(shown).toLocaleString("en-IN")}
				{percent ? <small>%</small> : null}
			</span>
		</span>
	);
}

function Meme({
	file,
	alt,
	caption,
}: {
	file: string;
	alt: string;
	caption: string;
}) {
	return (
		<figure className="wr-meme">
			<img
				src={`/wrapped-assets/${file}.webp`}
				alt={alt}
				width="300"
				height="220"
			/>
			<figcaption>{caption}</figcaption>
		</figure>
	);
}

function Blocks({ filled, total }: { filled: number; total: number }) {
	const count = 40;
	return (
		<div className="wr-blocks" aria-hidden="true">
			{Array.from({ length: count }, (_, index) => (
				<i
					key={`block-${index + 1}`}
					className="wr-block"
					data-filled={
						index < Math.round((filled / Math.max(total, 1)) * count)
					}
					style={{ animationDelay: `${index * 13}ms` }}
				/>
			))}
		</div>
	);
}

// [left %, top %, twinkle delay s] for the Sleepy Owl night sky.
const NIGHT_STARS = [
	[8, 14, 0],
	[30, 9, 1.1],
	[52, 16, 0.5],
	[88, 22, 1.7],
	[6, 46, 0.8],
	[94, 52, 2.2],
	[14, 72, 1.4],
	[84, 78, 0.3],
	[46, 88, 1.9],
	[70, 64, 2.6],
] as const;

/** Sleepy Owl background: rocking moon, twinkling stars, drifting clouds. */
function NightSky() {
	return (
		<div className="wr-night" aria-hidden="true">
			<span className="wr-moon" />
			{NIGHT_STARS.map(([left, top, delay]) => (
				<i
					key={`${left}-${top}`}
					className="wr-twinkle"
					style={{
						left: `${left}%`,
						top: `${top}%`,
						animationDelay: `${delay}s`,
					}}
				/>
			))}
			<span className="wr-cloud" />
			<span className="wr-cloud" data-slow="true" />
		</div>
	);
}

const CONFETTI_COLORS = ["#d7ff3f", "#ff6a1f", "#c9b3ff", "#ff8ac9", "#f6f4ee"];

function Confetti() {
	return (
		<div className="wr-confetti" aria-hidden="true">
			{Array.from({ length: 90 }, (_, i) => (
				<i
					key={`rain-${i + 1}`}
					style={{
						left: `${(i * 37) % 100}%`,
						background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
						animationDelay: `${(i % 9) * 110 + Math.floor(i / 9) * 70}ms`,
						animationDuration: `${2200 + ((i * 53) % 1600)}ms`,
						rotate: `${(i * 47) % 360}deg`,
					}}
				/>
			))}
			{Array.from({ length: 48 }, (_, i) => {
				const side = i % 2 ? -1 : 1;
				const spread = Math.floor(i / 2);
				return (
					<b
						key={`burst-${i + 1}`}
						data-side={side > 0 ? "left" : "right"}
						style={
							{
								background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
								animationDelay: `${(spread % 4) * 40}ms`,
								"--wr-burst-x": `${side * (60 + ((spread * 29) % 240))}px`,
								"--wr-burst-y": `${120 + ((spread * 41) % 420)}px`,
								"--wr-burst-spin": `${side * (360 + spread * 30)}deg`,
							} as CSSProperties
						}
					/>
				);
			})}
		</div>
	);
}

function formatDate(key: string | undefined) {
	if (!key) return "—";
	const [year, month, day] = key.split("-").map(Number);
	return new Date(year, month - 1, day).toLocaleDateString("en-IN", {
		day: "numeric",
		month: "short",
	});
}

export default function WrappedStory({
	report,
	loading,
	error,
	progress,
	year,
	name,
	onClose,
	onRetry,
	onShare,
	onMakeYourOwn,
}: Props) {
	const [slide, setSlide] = useState(0);
	const [direction, setDirection] = useState("forward");
	const [autoplay, setAutoplay] = useState(false);
	const [imageState, setImageState] = useState<
		"idle" | "working" | "copied" | "saved" | "error"
	>("idle");
	const [shareState, setShareState] = useState<ShareState>({ status: "idle" });
	const content = useRef<HTMLDivElement>(null);
	const ready = !loading && !error && report && report.total > 0;
	const screens = [
		{ id: "intro", label: "Your year", color: "lime" },
		{ id: "attendance", label: "Total attendance", color: "purple" },
		{ id: "adjusted", label: "Adjusted classes", color: "paper" },
		{ id: "bunks", label: "Total bunks", color: "orange" },
		{ id: "days", label: "Days bunked", color: "purple" },
		{ id: "weeks", label: "Most and least active weeks", color: "purple" },
		{ id: "hated", label: "Most hated class", color: "pink" },
		...(report?.mostLoved
			? [{ id: "loved", label: "Most favourite class", color: "lime" }]
			: []),
		{ id: "day", label: "Most active day", color: "orange" },
		{ id: "owl", label: "Morning habits", color: "night" },
		{ id: "persona", label: "Attendance personality", color: "lime" },
		...(report?.semesterSpectator
			? [{ id: "spectator", label: "Semester Spectator", color: "pink" }]
			: []),
		{ id: "summary", label: "Your recap", color: "ink" },
	];
	const screen = screens[slide] ?? screens[0];
	const last = slide === screens.length - 1;
	const firstName = name.split(" ")[0];
	const personaLabel = personaName(report?.persona?.title, firstName);
	const nextColor = ready ? screen.color : "ink";
	const [palette, setPalette] = useState({
		current: nextColor,
		previous: "ink",
	});
	if (palette.current !== nextColor)
		setPalette({ current: nextColor, previous: palette.current });
	const colors: Record<string, string> = {
		ink: "#0b0b0b",
		paper: "#f6f4ee",
		lime: "#d7ff3f",
		orange: "#ff6a1f",
		purple: "#c9b3ff",
		pink: "#ff8ac9",
		night: "#1d2552",
	};

	function go(next: number) {
		if (next < 0 || next >= screens.length) return;
		setDirection(next < slide ? "back" : "forward");
		setSlide(next);
		content.current?.scrollTo({ top: 0 });
	}

	useEffect(() => {
		if (!ready) return;
		const handler = (event: KeyboardEvent) => {
			if (event.altKey || event.ctrlKey || event.metaKey) return;
			if (event.key === "ArrowRight") {
				event.preventDefault();
				setDirection("forward");
				setSlide((s) => Math.min(s + 1, screens.length - 1));
			}
			if (event.key === "ArrowLeft") {
				event.preventDefault();
				setDirection("back");
				setSlide((s) => Math.max(s - 1, 0));
			}
		};
		window.addEventListener("keydown", handler);
		return () => window.removeEventListener("keydown", handler);
	}, [ready, screens.length]);

	useEffect(() => {
		if (!ready || !autoplay || last) return;
		const timer = setTimeout(() => {
			setDirection("forward");
			setSlide(slide + 1);
		}, 9000);
		return () => clearTimeout(timer);
	}, [ready, autoplay, last, slide]);

	useEffect(() => {
		const pause = () => {
			if (document.hidden) setAutoplay(false);
		};
		document.addEventListener("visibilitychange", pause);
		return () => document.removeEventListener("visibilitychange", pause);
	}, []);

	useEffect(() => {
		const node = content.current;
		if (!node || !ready) return;
		let startX = 0;
		let startY = 0;
		const start = (event: TouchEvent) => {
			startX = event.changedTouches[0].clientX;
			startY = event.changedTouches[0].clientY;
		};
		const end = (event: TouchEvent) => {
			const dx = event.changedTouches[0].clientX - startX;
			const dy = event.changedTouches[0].clientY - startY;
			if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
			setDirection(dx > 0 ? "back" : "forward");
			setSlide((s) =>
				Math.max(0, Math.min(s + (dx > 0 ? -1 : 1), screens.length - 1)),
			);
		};
		node.addEventListener("touchstart", start, { passive: true });
		node.addEventListener("touchend", end, { passive: true });
		return () => {
			node.removeEventListener("touchstart", start);
			node.removeEventListener("touchend", end);
		};
	}, [ready, screens.length]);

	useEffect(() => {
		content.current
			?.querySelector<HTMLElement>(`[data-story="${screen.id}"]`)
			?.focus({ preventScroll: true });
		content.current?.scrollTo({ top: 0 });
	}, [screen.id]);

	function retry() {
		setSlide(0);
		setDirection("forward");
		setAutoplay(false);
		onRetry();
	}

	async function copyImage() {
		if (!report || imageState === "working") return;
		setImageState("working");
		try {
			setImageState(
				await copyRecapImage({
					name: firstName,
					year,
					persona: personaLabel || "Wrapped",
					percent: report.percent,
					bunks: report.bunks,
					adjusted: report.adjusted,
					daysBunked: report.bunkedDays,
					bestDay: report.mostActiveDay?.attended
						? report.mostActiveDay.name
						: "—",
					earlyBunks: report.earlyClasses
						? `${report.earlyBunks}/${report.earlyClasses}`
						: "—",
					hated: report.mostHated?.bunks ? report.mostHated.name : undefined,
					loved: report.mostLoved?.name,
				}),
			);
		} catch {
			setImageState("error");
		}
	}

	async function share() {
		if (!onShare || shareState.status === "sharing") return;
		setShareState({ status: "sharing" });
		try {
			const url = await onShare();
			const title = `${firstName}'s ${year} Attendance Wrapped`;
			if (navigator.share) {
				try {
					await navigator.share({ title, text: `${title} 👀`, url });
					setShareState({ status: "shared", url, copied: false });
					return;
				} catch (reason) {
					if (reason instanceof DOMException && reason.name === "AbortError") {
						setShareState({ status: "shared", url, copied: false });
						return;
					}
				}
			}
			// Clipboard and share sheet only exist on https pages; without them
			// the link is still shown for copying by hand.
			const copied = navigator.clipboard
				? await navigator.clipboard
						.writeText(url)
						.then(() => true)
						.catch(() => false)
				: false;
			setShareState({ status: "shared", url, copied });
		} catch (reason) {
			// Server messages are user-facing; never show raw script errors.
			setShareState({
				status: "error",
				message:
					reason instanceof Error && !(reason instanceof TypeError)
						? reason.message
						: "Couldn't share right now. Try again.",
			});
		}
	}

	function body(): ReactNode {
		if (!report) return null;
		const best = report.mostActiveWeek;
		const least = report.leastActiveWeek;
		const hated = report.mostHated;
		const day = report.mostActiveDay;
		const persona = report.persona;
		switch (screen.id) {
			case "intro":
				return (
					<>
						<div className="wr-intro-year">
							{year}
							<span>wrapped.</span>
						</div>
						<div className="wr-sticker" aria-hidden="true">
							<svg
								className="wr-sticker-ring"
								viewBox="0 0 120 120"
								aria-hidden="true"
							>
								<defs>
									<path
										id="wr-ring"
										d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0"
									/>
								</defs>
								<text>
									<textPath href="#wr-ring" textLength="274">
										BUNK • ATTEND • REPEAT • BUNK • ATTEND • REPEAT •
									</textPath>
								</text>
							</svg>
							<span className="wr-sticker-core">75%</span>
						</div>
						<div>
							<h2 className="wr-intro-name">
								{firstName}, your attendance receipts just dropped.
							</h2>
							<p className="wr-description">
								swipe on. we counted every bunk so you don't have to.
							</p>
						</div>
						<p className="wr-note">
							{formatDate(report.firstDate)}–{formatDate(report.lastDate)}
						</p>
					</>
				);
			case "attendance":
				return (
					<>
						<h2 className="wr-title">Total Attendance</h2>
						<div className="wr-number">
							<Count value={report.percent} percent />
						</div>
						<p className="wr-description">
							{report.percent >= 90
								? pickLine("attendanceHigh", firstName)
								: report.percent >= 80 && report.percent < 85
									? "“bhai proxy laga de” worked too well. 🤝"
									: report.percent >= 75
										? pickLine("attendanceMid", firstName)
										: pickLine("attendanceLow", firstName)}
						</p>
						<Blocks filled={report.present} total={report.total} />
						<div className="wr-breakdown">
							<div data-tone="present">
								<strong>{report.attended}</strong>
								<span>Present</span>
							</div>
							<div data-tone="adjusted">
								<strong>{report.adjusted}</strong>
								<span>Adjusted</span>
							</div>
							<div data-tone="absent">
								<strong>{report.absent}</strong>
								<span>Absent</span>
							</div>
						</div>
						<p className="wr-note wr-push">
							{report.present}/{report.total} classes credited
						</p>
					</>
				);
			case "adjusted":
				return (
					<>
						<h2 className="wr-title">
							How “Sick”
							<br />
							Were You?
						</h2>
						<div className="wr-number">
							<Count value={report.adjusted} />
						</div>
						<p className="wr-description">
							{report.adjusted
								? "bhai ka redemption arc Andy Dufresne se bhi powerful hai. 🔨"
								: pickLine("adjustedNone", firstName)}
						</p>
						<span className="wr-chip" data-tone="adjusted">
							{report.adjustedDays} days with adjustments
						</span>
						<p className="wr-note wr-push">
							Adjusted classes. Not actual sick days.
						</p>
					</>
				);
			case "bunks":
				return (
					<>
						<h2 className="wr-title">Total Bunks</h2>
						<div className="wr-number">
							<Count value={report.bunks} />
						</div>
						<p className="wr-description">
							{report.bunks
								? pickLine("bunks", firstName)
								: pickLine("bunksNone", firstName)}
						</p>
						<div className="wr-breakdown">
							<div data-tone="absent">
								<strong>{report.absent}</strong>
								<span>Absent</span>
							</div>
							<div data-tone="adjusted">
								<strong>+ {report.adjusted}</strong>
								<span>Adjusted</span>
							</div>
							<div data-tone="total">
								<strong>= {report.bunks}</strong>
								<span>Bunks</span>
							</div>
						</div>
						<p className="wr-note wr-push">
							Absent + adjusted. Medical lagane se bunk undo nahi hota.
						</p>
					</>
				);
			case "days":
				return (
					<>
						<h2 className="wr-title">Days Bunked</h2>
						<div className="wr-number">
							<Count value={report.bunkedDays} />
						</div>
						<p className="wr-description">
							{report.bunkedDays
								? `${report.bunkedDays} din se gayab! Sheila se zyada attitude toh tumhara hai. 💅`
								: pickLine("daysNone", firstName)}
						</p>
						<div className="wr-breakdown">
							<div data-tone="absent">
								<strong>{report.fullBunkDays}</strong>
								<span>Full days away</span>
							</div>
							<div data-tone="adjusted">
								<strong>{report.bunkedDays - report.fullBunkDays}</strong>
								<span>Partial days</span>
							</div>
							<div data-tone="total">
								<strong>{report.recordedDays}</strong>
								<span>Recorded days</span>
							</div>
						</div>
					</>
				);
			case "weeks":
				return (
					<>
						<h2 className="wr-title">
							Most & Least
							<br />
							Active Weeks
						</h2>
						{best ? (
							<div className="wr-week">
								<span className="wr-eyebrow">Most active</span>
								<h3>
									{formatDate(best.rangeStart)}–{formatDate(best.rangeEnd)}
								</h3>
								<p>
									<strong>
										{best.attended}/{best.total}
									</strong>{" "}
									attended · ghar se daant padi thi?
								</p>
							</div>
						) : null}
						{least ? (
							<div className="wr-week" data-muted="true">
								<span className="wr-eyebrow">Least active</span>
								<h3>
									{formatDate(least.rangeStart)}–{formatDate(least.rangeEnd)}
								</h3>
								<p>
									<strong>
										{least.attended}/{least.total}
									</strong>{" "}
									attended · college bhool gaya tha?
								</p>
							</div>
						) : null}
					</>
				);
			case "hated":
				return (
					<>
						<h2 className="wr-title">Most Hated Class</h2>
						<p className="wr-subject" title={hated?.name}>
							{hated?.bunks ? hated.name : "Kisi se beef nahi?"}
						</p>
						{hated?.bunks ? (
							<>
								<div className="wr-number">
									<Count value={hated.bunks} />
								</div>
								<p className="wr-description">
									iss class se zyada toh tum terms & conditions padhte ho.
								</p>
								<p className="wr-note wr-push">
									{hated.bunkRate.toFixed(1)}% bunk rate
								</p>
							</>
						) : (
							<p className="wr-description">
								kisi subject ko ghost nahi kiya. green flag behaviour. 🟢
							</p>
						)}
					</>
				);
			case "loved": {
				const loved = report.mostLoved;
				if (!loved) return null;
				return (
					<>
						<h2 className="wr-title">Most Favourite Class</h2>
						<p className="wr-subject" title={loved.name}>
							{loved.name}
						</p>
						<div className="wr-number">
							<Count value={loved.attended} />
						</div>
						<p className="wr-description">{pickLine("loved", firstName)}</p>
						<p className="wr-note wr-push">
							{(100 - loved.bunkRate).toFixed(1)}% showed up
						</p>
					</>
				);
			}
			case "day":
				return (
					<>
						<h2 className="wr-title">Most Active Day</h2>
						<p className="wr-word">{day?.attended ? day.name : "404"}</p>
						<p className="wr-description">
							{day?.attended
								? `${day.attended} classes. ${day.name} pe tum full main character mode mein hote ho. ✨`
								: `bhai is a campus urban legend. nobody’s seen them. 💀`}
						</p>
						<div
							className="wr-chart"
							role="img"
							aria-label={report.weekdays
								.map((d) => `${d.name}: ${d.attended} attended`)
								.join(", ")}
						>
							{report.weekdays.map((d) => (
								<div className="wr-chart-column" key={d.day}>
									<span className="wr-chart-label">{d.attended}</span>
									<div className="wr-chart-track">
										<div
											className="wr-chart-bar"
											data-highlight={d.day === day?.day}
											style={{
												height: `${Math.max(2, (d.attended / Math.max(1, ...report.weekdays.map((w) => w.attended))) * 100)}%`,
											}}
										/>
									</div>
									<span className="wr-chart-label">{d.name.slice(0, 3)}</span>
								</div>
							))}
						</div>
					</>
				);
			case "owl":
				return (
					<>
						<h2 className="wr-persona-name">
							{report.sleepyOwl ? "Sleepy Owl" : "Sleepy Owl?"}
						</h2>
						<div className="wr-snooze">
							<Meme
								file="sleepy-owl"
								alt="A sleep-deprived character in bed staring at an 11 AM alarm clock"
								caption={
									report.sleepyOwl
										? pickLine("owlSleepy", firstName)
										: pickLine("owlAwake", firstName)
								}
							/>
							<span className="wr-zzz" aria-hidden="true">
								<i>z</i>
								<i>z</i>
								<i>Z</i>
							</span>
						</div>
						<p className="wr-description">
							{report.earlyClasses
								? `${report.earlyBunks}/${report.earlyClasses} early classes bunked.`
								: "evidence? what evidence? 🗿"}
						</p>
					</>
				);
			case "persona":
				return (
					<>
						<h2 className="wr-persona-name">{personaLabel}</h2>
						{persona?.title === "Caveman" ? (
							<Meme
								file="caveman"
								alt="A caveman beside people in suits"
								caption={`taking classes in 2026. bro is the fossil. 🗿`}
							/>
						) : persona?.title === "Attendance Trooper" ? (
							<Meme
								file="attendance-trooper"
								alt="A uniformed trooper"
								caption="HOD’s strongest soldier reporting for unpaid duty. 🫡"
							/>
						) : persona?.title === "Semester Survivor" ? (
							<Meme
								file="borderline-head"
								alt="A soldier with a thousand-yard stare"
								caption="bhagwan ka diya sab kuch hai… bas attendance nahi. 🙏"
							/>
						) : (
							<div className="wr-ticket">
								EXAM ENTRY
								<br />
								BHAGWAN BHAROSE
							</div>
						)}
						<p className="wr-description">
							{personaRoast(persona?.title, firstName)}
						</p>
						<span
							className="wr-chip"
							data-tone={report.percent >= 75 ? "present" : "absent"}
						>
							{report.percent.toFixed(1)}% attendance
						</span>
					</>
				);
			case "spectator":
				return (
					<>
						<h2 className="wr-persona-name">Semester Spectator</h2>
						<Meme
							file="semester-spectator"
							alt="A pleading smiley holding out a plate"
							caption="sir bas 5% de do, EMI pe chuka dunga 🙏"
						/>
						<p className="wr-description">
							{report.atRiskCourses.length} subject
							{report.atRiskCourses.length === 1 ? "" : "s"} below 75% —{" "}
							{pickLine("spectator", firstName)}
						</p>
						<div className="wr-risk-list">
							{report.atRiskCourses.map((c) => (
								<div key={`${c.name}-${c.component}`} title={c.name}>
									<span>{c.name}</span>
									<strong>{c.percent.toFixed(1)}%</strong>
								</div>
							))}
						</div>
					</>
				);
			case "summary": {
				const hatedName = hated?.bunks ? hated.name : undefined;
				const lovedName = report.mostLoved?.name;
				return (
					<>
						<h2 className="wr-title">
							{firstName}'s
							<br />
							{year} Wrapped.
						</h2>
						<div className="wr-summary">
							<div className="wr-tile" data-color="lime" data-wide="true">
								<strong className="wr-summary-name">{personaLabel}</strong>
							</div>
							<div className="wr-tile">
								<span className="wr-tile-label">Attendance</span>
								<strong>{report.percent.toFixed(1)}%</strong>
							</div>
							<div className="wr-tile" data-color="orange">
								<span className="wr-tile-label">Bunks</span>
								<strong>{report.bunks}</strong>
							</div>
							<div className="wr-tile" data-color="purple">
								<span className="wr-tile-label">Adjusted</span>
								<strong>{report.adjusted}</strong>
							</div>
							<div className="wr-tile">
								<span className="wr-tile-label">Best day</span>
								<strong className="wr-summary-name">
									{day?.attended ? day.name : "—"}
								</strong>
							</div>
							{hatedName ? (
								<div
									className="wr-tile"
									data-color="pink"
									data-wide={!lovedName}
								>
									<span className="wr-tile-label">Most hated</span>
									<strong className="wr-summary-name wr-tile-clip">
										{hatedName}
									</strong>
								</div>
							) : null}
							{lovedName ? (
								<div
									className="wr-tile"
									data-color="lime"
									data-wide={!hatedName}
								>
									<span className="wr-tile-label">Favourite</span>
									<strong className="wr-summary-name wr-tile-clip">
										{lovedName}
									</strong>
								</div>
							) : null}
						</div>
						{onMakeYourOwn ? (
							<button
								type="button"
								className="wr-button wr-button-primary"
								onClick={onMakeYourOwn}
							>
								<Sparkles size={16} /> Make your own Wrapped
							</button>
						) : null}
						{onShare ? (
							<button
								type="button"
								className="wr-button wr-button-primary"
								onClick={share}
								disabled={shareState.status === "sharing"}
							>
								<Share2 size={16} />
								{shareState.status === "sharing"
									? "Creating link…"
									: shareState.status === "shared"
										? "Share again"
										: "Share my Wrapped"}
							</button>
						) : null}
						{shareState.status === "shared" ? (
							<output className="wr-share-link">
								{shareState.copied ? "Link copied · " : ""}
								<a href={shareState.url} target="_blank" rel="noreferrer">
									{shareState.url.replace(/^https?:\/\//, "")}
								</a>
							</output>
						) : shareState.status === "error" ? (
							<p className="wr-note" role="alert">
								{shareState.message}
							</p>
						) : null}
						{onMakeYourOwn ? null : (
							<div className="wr-actions">
								<button
									type="button"
									className="wr-button"
									onClick={copyImage}
									disabled={imageState === "working"}
								>
									{imageState === "copied" || imageState === "saved" ? (
										<Check size={16} />
									) : (
										<ImageDown size={16} />
									)}
									{imageState === "copied"
										? "Image copied"
										: imageState === "saved"
											? "Image saved"
											: "Copy image"}
								</button>
							</div>
						)}
						{imageState === "error" ? (
							<p className="wr-note" role="alert">
								Couldn't make the image. Take a screenshot instead.
							</p>
						) : null}
					</>
				);
			}
		}
	}

	return (
		<div className="wr-stage">
			<div
				className="wr-phone"
				data-scene={screen.id}
				data-color={nextColor}
				style={{ backgroundColor: colors[palette.previous] }}
			>
				<div
					key={`color-${screen.id}-${Boolean(ready)}`}
					className="wr-color-wipe"
					style={{ backgroundColor: colors[nextColor] }}
					aria-hidden="true"
				/>
				{ready && last ? <Confetti key={`confetti-${slide}`} /> : null}
				{ready && screen.id === "owl" ? <NightSky /> : null}
				<header className="wr-header">
					{ready ? (
						<fieldset className="wr-progress" aria-label="Wrapped stories">
							{screens.map((s, index) => (
								<button
									type="button"
									key={s.id}
									aria-label={`View ${s.label}`}
									aria-current={slide === index ? "step" : undefined}
									data-seen={index <= slide}
									onClick={() => go(index)}
								/>
							))}
						</fieldset>
					) : null}
					<div className="wr-topline">
						<Music track={ready ? getWrappedSoundtrack(screen.id) : null} />
						<div className="wr-tools">
							{ready ? (
								<button
									type="button"
									className="wr-icon"
									aria-label={
										autoplay ? "Pause stories" : "Play stories automatically"
									}
									aria-pressed={autoplay}
									onClick={() => setAutoplay((a) => !a)}
								>
									{autoplay ? <Pause size={13} /> : <Play size={13} />}
								</button>
							) : null}
							<button
								type="button"
								className="wr-icon"
								aria-label="Close Wrapped"
								onClick={onClose}
							>
								<X size={16} />
							</button>
						</div>
					</div>
				</header>
				<div ref={content} className="wr-content">
					{loading ? (
						<div className="wr-slide">
							<div className="wr-loading-grid" aria-hidden="true">
								{Array.from({ length: 30 }, (_, i) => (
									<i
										key={`cell-${i + 1}`}
										style={{ animationDelay: `${i * 35}ms` }}
									/>
								))}
							</div>
							<output>
								<p className="wr-eyebrow">
									Fetching {year} · {progress.completed}/{progress.total || "…"}{" "}
									subjects
								</p>
								<h2 className="wr-title">ruko zara, sabar karo. ✋</h2>
							</output>
							<p className="wr-description wr-muted">attendance aa rahi hai.</p>
							<progress
								className="wr-loading-progress"
								aria-label="Attendance loading progress"
								value={progress.completed}
								max={progress.total || 1}
							/>
						</div>
					) : error ? (
						<div className="wr-slide">
							<h2 className="wr-title">CyberVidya fumbled.</h2>
							<p className="wr-description" role="alert">
								{error}
							</p>
							<button
								type="button"
								className="wr-button wr-button-primary"
								onClick={retry}
							>
								Try again
							</button>
						</div>
					) : ready ? (
						<section
							data-story={screen.id}
							tabIndex={-1}
							key={screen.id}
							className={`wr-slide ${screen.id === "intro" ? "wr-intro" : ""}`}
							data-direction={direction}
							aria-label={screen.label}
							aria-live={autoplay ? "off" : "polite"}
						>
							{body()}
						</section>
					) : (
						<div className="wr-slide">
							<p className="wr-eyebrow">No receipts yet</p>
							<h2 className="wr-title">
								Your story is
								<br />
								still loading.
							</h2>
							<p className="wr-description">
								No {year} records for your current courses yet.
							</p>
							<button
								type="button"
								className="wr-button wr-button-primary"
								onClick={retry}
							>
								Check again
							</button>
						</div>
					)}
				</div>
				{ready ? (
					<footer className="wr-footer">
						<button
							type="button"
							className="wr-nav-circle"
							disabled={slide === 0}
							aria-label="Previous story"
							onClick={() => go(slide - 1)}
						>
							<ArrowLeft size={20} />
						</button>
						{last ? <Credits /> : null}
						<button
							type="button"
							className="wr-nav-circle wr-nav-next"
							aria-label={last ? "Replay Wrapped" : "Next story"}
							onClick={() => {
								if (last) {
									setAutoplay(false);
									go(0);
								} else go(slide + 1);
							}}
						>
							{last ? <RotateCcw size={20} /> : <ArrowRight size={20} />}
						</button>
					</footer>
				) : null}
			</div>
		</div>
	);
}
