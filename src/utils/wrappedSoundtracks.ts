export interface WrappedSoundtrack {
	src: string;
	title: string;
	artist: string;
	license: string;
}

const TRACK_TITLES: Record<string, string> = {
	intro: "Voxel Revolution",
	attendance: "C-Funk",
	adjusted: "Exhilarate",
	bunks: "Carefree",
	days: "Naraina",
	weeks: "Ethernight Club",
	hated: "Past Sadness",
	loved: "What Is Love",
	day: "Nonstop",
	owl: "Late Night Radio",
	persona: "Big Rock",
	spectator: "Rocket Power",
	summary: "Newer Wave",
};

export function getWrappedSoundtrack(scene: string): WrappedSoundtrack | null {
	const title = TRACK_TITLES[scene];
	if (!title) return null;
	return {
		src: `/wrapped-assets/${scene}.mp3`,
		title,
		artist: "Kevin MacLeod",
		license: "CC BY 4.0",
	};
}
