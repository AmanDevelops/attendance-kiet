export interface WrappedSoundtrack {
	src: string;
	title: string;
}

const TITLES: Record<string, string> = {
	intro: "Gentleman — PSY",
	attendance: "Flower In A Hurricane — Justice",
	adjusted: "Sadda Haq",
	bunks: "Aal Izz Well — 3 Idiots",
	days: "Sheila Ki Jawani — Tees Maar Khan",
	weeks: "São Paulo — The Weeknd",
	hated: "Mood — 24kGoldn, iann dior",
	day: "Zinda — Bhaag Milkha Bhaag",
	owl: "Drum and Bass Vibes",
	persona: "Highway to Hell — AC/DC",
	spectator: "Beat It — Michael Jackson",
	summary: "No Church in the Wild — JAŸ-Z, Kanye West",
};

export function getWrappedSoundtrack(
	scene: string,
	sleepy: boolean,
): WrappedSoundtrack | null {
	if (scene === "owl" && sleepy)
		return {
			src: "/wrapped-assets/sleepy-owl.mp3",
			title: "Sleepy Owl",
		};
	const title = TITLES[scene];
	return title
		? {
				src: `/wrapped-assets/${scene}.mp3`,
				title,
			}
		: null;
}
