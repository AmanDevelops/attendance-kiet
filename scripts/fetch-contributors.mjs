import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = resolve(__dirname, "../public/contributors.json");
const API_URL =
	"https://api.github.com/repos/AmanDevelops/attendance-kiet/contributors?per_page=100";

async function main() {
	try {
		const response = await fetch(API_URL, {
			headers: {
				Accept: "application/vnd.github+json",
				"User-Agent": "attendance-kiet-build",
			},
		});
		if (!response.ok) {
			throw new Error(`GitHub API returned ${response.status}`);
		}
		const data = await response.json();
		if (!Array.isArray(data) || data.length === 0) {
			throw new Error("GitHub API returned empty contributor list");
		}
		const contributors = data
			.filter(
				(item) =>
					item &&
					typeof item.id === "number" &&
					typeof item.login === "string" &&
					typeof item.avatar_url === "string" &&
					typeof item.html_url === "string",
			)
			.map(({ id, login, avatar_url, html_url, contributions }) => ({
				id,
				login,
				avatar_url,
				html_url,
				contributions,
			}));

		mkdirSync(dirname(OUTPUT_PATH), { recursive: true });
		writeFileSync(OUTPUT_PATH, `${JSON.stringify(contributors, null, "\t")}\n`);
		console.log(
			`Saved ${contributors.length} contributors to public/contributors.json`,
		);
	} catch (error) {
		if (existsSync(OUTPUT_PATH)) {
			console.warn(
				`Skipping contributors.json update (${error.message}); keeping existing file.`,
			);
			return;
		}
		console.warn(
			`Could not fetch contributors (${error.message}); build will use fallback.`,
		);
	}
}

main();
