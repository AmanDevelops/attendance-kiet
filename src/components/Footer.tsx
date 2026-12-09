import { ChevronLeft, ChevronRight, Moon, Sun, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { Theme } from "../utils/theme";

interface Contributor {
	id: number;
	login: string;
	avatar_url: string;
	html_url: string;
	contributions?: number;
}

const REPO_CONTRIBUTORS_API =
	"https://api.github.com/repos/AmanDevelops/attendance-kiet/contributors?per_page=100";
const REPO_CONTRIBUTORS_PAGE =
	"https://github.com/AmanDevelops/attendance-kiet/graphs/contributors";
const VISIBLE_CONTRIBUTORS_COUNT = 4;
const CONTRIBUTORS_PER_PAGE = 24;
const CONTRIBUTORS_CACHE_KEY = "kiet_attendance_contributors_v1";
const CONTRIBUTORS_CACHE_TTL_MS = 60 * 60 * 1000;

const FALLBACK_CONTRIBUTORS: Contributor[] = [
	{
		id: 1,
		login: "AmanDevelops",
		avatar_url: "https://avatars.githubusercontent.com/AmanDevelops?s=64",
		html_url: "https://github.com/AmanDevelops",
	},
	{
		id: 2,
		login: "rishav76dev",
		avatar_url: "https://avatars.githubusercontent.com/rishav76dev?s=64",
		html_url: "https://github.com/rishav76dev",
	},
	{
		id: 3,
		login: "honoursbhaduria",
		avatar_url: "https://avatars.githubusercontent.com/honoursbhaduria?s=64",
		html_url: "https://github.com/honoursbhaduria",
	},
	{
		id: 4,
		login: "dev-himanshu-x",
		avatar_url: "https://avatars.githubusercontent.com/dev-himanshu-x?s=64",
		html_url: "https://github.com/dev-himanshu-x",
	},
	{
		id: 5,
		login: "rajveer-makkar",
		avatar_url: "https://avatars.githubusercontent.com/rajveer-makkar?s=64",
		html_url: "https://github.com/rajveer-makkar",
	},
	{
		id: 6,
		login: "savenXD",
		avatar_url: "https://avatars.githubusercontent.com/savenXD?s=64",
		html_url: "https://github.com/savenXD",
	},
	{
		id: 7,
		login: "RudreshRajvansh",
		avatar_url: "https://avatars.githubusercontent.com/RudreshRajvansh?s=64",
		html_url: "https://github.com/RudreshRajvansh",
	},
	{
		id: 8,
		login: "webdevgeeks",
		avatar_url: "https://avatars.githubusercontent.com/webdevgeeks?s=64",
		html_url: "https://github.com/webdevgeeks",
	},
	{
		id: 9,
		login: "anshux1098",
		avatar_url: "https://avatars.githubusercontent.com/anshux1098?s=64",
		html_url: "https://github.com/anshux1098",
	},
	{
		id: 10,
		login: "Priti2008",
		avatar_url: "https://avatars.githubusercontent.com/Priti2008?s=64",
		html_url: "https://github.com/Priti2008",
	},
	{
		id: 11,
		login: "adisingh396",
		avatar_url: "https://avatars.githubusercontent.com/adisingh396?s=64",
		html_url: "https://github.com/adisingh396",
	},
	{
		id: 12,
		login: "tejash111",
		avatar_url: "https://avatars.githubusercontent.com/tejash111?s=64",
		html_url: "https://github.com/tejash111",
	},
	{
		id: 13,
		login: "harry2319",
		avatar_url: "https://avatars.githubusercontent.com/harry2319?s=64",
		html_url: "https://github.com/harry2319",
	},
	{
		id: 14,
		login: "K2976",
		avatar_url: "https://avatars.githubusercontent.com/K2976?s=64",
		html_url: "https://github.com/K2976",
	},
];

function readCachedContributors(): {
	data: Contributor[];
	isFresh: boolean;
} | null {
	try {
		const raw = localStorage.getItem(CONTRIBUTORS_CACHE_KEY);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as {
			timestamp?: number;
			data?: Contributor[];
		};
		if (
			typeof parsed.timestamp === "number" &&
			Array.isArray(parsed.data) &&
			parsed.data.length > 0
		) {
			return {
				data: parsed.data,
				isFresh: Date.now() - parsed.timestamp < CONTRIBUTORS_CACHE_TTL_MS,
			};
		}
	} catch {
		// Ignore malformed cache entries
	}
	return null;
}

interface FooterProps {
	theme: Theme;
	onToggleTheme: () => void;
}

function Footer({ theme, onToggleTheme }: FooterProps) {
	const [contributors, setContributors] = useState<Contributor[]>(
		() => readCachedContributors()?.data ?? FALLBACK_CONTRIBUTORS,
	);
	const [isContributorsModalOpen, setIsContributorsModalOpen] = useState(false);
	const [currentPage, setCurrentPage] = useState(0);
	const [isUsingFallback, setIsUsingFallback] = useState(false);

	useEffect(() => {
		if (!isContributorsModalOpen) return;

		const cached = readCachedContributors();
		if (cached) {
			setContributors(cached.data);
			setIsUsingFallback(false);
			if (cached.isFresh) return;
		}

		const controller = new AbortController();

		async function fetchContributors() {
			try {
				const response = await fetch(REPO_CONTRIBUTORS_API, {
					signal: controller.signal,
				});
				if (!response.ok) {
					throw new Error(`Failed to fetch contributors: ${response.status}`);
				}
				const data: unknown = await response.json();
				if (Array.isArray(data) && data.length > 0) {
					const validContributors = data.filter(
						(item): item is Contributor =>
							typeof item === "object" &&
							item !== null &&
							typeof (item as Contributor).id === "number" &&
							typeof (item as Contributor).login === "string" &&
							typeof (item as Contributor).avatar_url === "string" &&
							typeof (item as Contributor).html_url === "string",
					);
					if (validContributors.length > 0) {
						setContributors(validContributors);
						setIsUsingFallback(false);
						try {
							localStorage.setItem(
								CONTRIBUTORS_CACHE_KEY,
								JSON.stringify({
									timestamp: Date.now(),
									data: validContributors,
								}),
							);
						} catch {
							// Ignore storage quota errors
						}
					}
				}
			} catch (error) {
				if ((error as Error).name !== "AbortError" && !cached) {
					setIsUsingFallback(true);
				}
			}
		}

		fetchContributors();
		return () => controller.abort();
	}, [isContributorsModalOpen]);

	useEffect(() => {
		if (!isContributorsModalOpen) return;
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				setIsContributorsModalOpen(false);
			}
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [isContributorsModalOpen]);

	const visibleContributors = contributors.slice(0, VISIBLE_CONTRIBUTORS_COUNT);
	const totalPages = Math.ceil(contributors.length / CONTRIBUTORS_PER_PAGE);
	const paginatedContributors = contributors.slice(
		currentPage * CONTRIBUTORS_PER_PAGE,
		(currentPage + 1) * CONTRIBUTORS_PER_PAGE,
	);

	return (
		<footer className="bg-white dark:bg-gray-800 shadow-md mt-auto style-border">
			<div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
				<div className="flex flex-col md:flex-row justify-between items-center space-y-4 md:space-y-0">
					<div className="flex items-center space-x-2">
						<a
							href="https://github.com/AmanDevelops/attendance-kiet"
							target="_blank"
							rel="noopener noreferrer"
							className="inline-flex items-center space-x-2 text-gray-600 hover:text-black dark:text-gray-300 dark:hover:text-white transition-colors style-text font-extrabold"
						>
							<span>View on GitHub</span>
						</a>
					</div>

					<div className="flex items-center space-x-2">
						<span className="text-gray-600 dark:text-gray-300 style-text font-extrabold">
							Contributors:
						</span>
						<div className="flex -space-x-2">
							{visibleContributors.map((contributor) => (
								<a
									key={contributor.id}
									href={contributor.html_url}
									target="_blank"
									rel="noopener noreferrer"
									title={contributor.login}
								>
									<img
										className="inline-block h-8 w-8 rounded-full ring-2 ring-white dark:ring-gray-800 style-border transform hover:-translate-y-1 transition-transform"
										src={contributor.avatar_url}
										alt={contributor.login}
									/>
								</a>
							))}
							<button
								type="button"
								onClick={() => {
									setCurrentPage(0);
									setIsContributorsModalOpen(true);
								}}
								aria-label="Show all contributors"
								title="View all contributors"
								className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 ring-2 ring-white dark:bg-gray-700 dark:ring-gray-800 style-border transform hover:-translate-y-1 transition-transform cursor-pointer"
							>
								<span className="text-xs font-medium text-gray-500 dark:text-gray-300 style-text">
									+
								</span>
							</button>
						</div>
					</div>

					<button
						type="button"
						onClick={onToggleTheme}
						aria-pressed={theme === "dark"}
						aria-label={
							theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
						}
						className="style-border style-text inline-flex items-center gap-2 px-3 py-2 text-xs font-black cursor-pointer bg-white text-black hover:bg-gray-100 dark:bg-gray-800 dark:text-white dark:hover:bg-gray-700 transition-colors"
					>
						{theme === "dark" ? (
							<Sun className="h-4 w-4" />
						) : (
							<Moon className="h-4 w-4" />
						)}
						<span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>
					</button>
				</div>

				<div className="mt-4 text-center text-sm text-gray-500 dark:text-gray-400 style-text font-extrabold">
					Made with ❤️ by{" "}
					<a href="https://github.com/AmanDevelops">AmanDevelops</a>
				</div>
			</div>

			{isContributorsModalOpen && (
				<div className="fixed inset-0 flex items-center justify-center z-50 px-4">
					<button
						type="button"
						aria-label="Close contributors list"
						onClick={() => setIsContributorsModalOpen(false)}
						className="fixed inset-0 bg-transparent dark:bg-black/60 backdrop-blur-[3px] cursor-default"
					/>
					<div
						role="dialog"
						aria-modal="true"
						aria-labelledby="contributors-modal-title"
						className="relative z-10 bg-white dark:bg-gray-800 p-5 rounded-lg shadow-lg max-w-3xl w-full style-border"
					>
						<div className="flex justify-between items-center mb-4">
							<h2
								id="contributors-modal-title"
								className="text-lg font-extrabold text-gray-900 dark:text-gray-100 style-text"
							>
								Contributors ({contributors.length})
							</h2>
							<button
								type="button"
								className="text-red-500 text-xl font-bold cursor-pointer p-1 hover:opacity-80"
								onClick={() => setIsContributorsModalOpen(false)}
								aria-label="Close contributors list"
							>
								<X className="h-5 w-5" />
							</button>
						</div>

						<div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
							{paginatedContributors.map((contributor) => (
								<a
									key={contributor.id}
									href={contributor.html_url}
									target="_blank"
									rel="noopener noreferrer"
									className="flex flex-col items-center text-center p-3 rounded style-border bg-white dark:bg-gray-900 hover:bg-gray-100 dark:hover:bg-gray-700 hover:-translate-y-0.5 transition-all"
								>
									<img
										src={contributor.avatar_url}
										alt={contributor.login}
										className="h-12 w-12 rounded-full style-border mb-2"
									/>
									<p className="font-bold text-xs sm:text-sm text-gray-900 dark:text-gray-100 truncate w-full">
										@{contributor.login}
									</p>
									{typeof contributor.contributions === "number" && (
										<p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
											{contributor.contributions}{" "}
											{contributor.contributions === 1
												? "contribution"
												: "contributions"}
										</p>
									)}
								</a>
							))}
						</div>

						{totalPages > 1 && (
							<div className="mt-4 flex items-center justify-between">
								<button
									type="button"
									onClick={() =>
										setCurrentPage((page) => Math.max(0, page - 1))
									}
									disabled={currentPage === 0}
									aria-label="Previous contributors page"
									className="style-border inline-flex items-center justify-center p-2 bg-white text-black hover:bg-gray-100 dark:bg-gray-900 dark:text-white dark:hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
								>
									<ChevronLeft className="h-4 w-4" />
								</button>
								<span className="text-xs font-bold text-gray-600 dark:text-gray-300 style-text">
									Page {currentPage + 1} of {totalPages}
								</span>
								<button
									type="button"
									onClick={() =>
										setCurrentPage((page) => Math.min(totalPages - 1, page + 1))
									}
									disabled={currentPage >= totalPages - 1}
									aria-label="Next contributors page"
									className="style-border inline-flex items-center justify-center p-2 bg-white text-black hover:bg-gray-100 dark:bg-gray-900 dark:text-white dark:hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
								>
									<ChevronRight className="h-4 w-4" />
								</button>
							</div>
						)}

						{isUsingFallback && (
							<div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-700 text-center">
								<a
									href={REPO_CONTRIBUTORS_PAGE}
									target="_blank"
									rel="noopener noreferrer"
									className="text-xs font-bold text-gray-600 hover:text-black dark:text-gray-300 dark:hover:text-white underline"
								>
									View full contributor graph on GitHub
								</a>
							</div>
						)}
					</div>
				</div>
			)}
		</footer>
	);
}

export default Footer;
