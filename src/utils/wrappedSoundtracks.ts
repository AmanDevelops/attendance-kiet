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
	hated: "We Don't Talk Anymore — Charlie Puth",
	loved: "I Think They Call This Love",
	day: "Zinda — Bhaag Milkha Bhaag",
	owl: "Sleepy Owl",
	persona: "Highway to Hell — AC/DC",
	spectator: "Beat It — Michael Jackson",
	summary: "No Church in the Wild — JAŸ-Z, Kanye West",
};

export function getWrappedSoundtrack(scene: string): WrappedSoundtrack | null {
	const title = TITLES[scene];
	if (!title) return null;
	// The Sleepy Owl slide always plays the project's own sleepy-owl clip.
	const file = scene === "owl" ? "sleepy-owl" : scene;
	return { src: `/wrapped-assets/${file}.mp3`, title };
}
