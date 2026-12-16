import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { getWrappedSoundtrack } from "../src/utils/wrappedSoundtracks.ts";

test("each story has a separate bundled CC BY 4.0 soundtrack", () => {
	const scenes = [
		"intro",
		"attendance",
		"adjusted",
		"bunks",
		"days",
		"weeks",
		"hated",
		"loved",
		"day",
		"owl",
		"persona",
		"spectator",
		"summary",
	];
	const sources = scenes.map((scene) => {
		const track = getWrappedSoundtrack(scene);
		assert.ok(track);
		assert.equal(track.artist, "Kevin MacLeod");
		assert.equal(track.license, "CC BY 4.0");
		assert.ok(
			readFileSync(new URL(`../public${track.src}`, import.meta.url)).length >
				1000,
		);
		return track.src;
	});
	assert.equal(new Set(sources).size, scenes.length);
});

test("unknown scene returns null soundtrack", () => {
	assert.equal(getWrappedSoundtrack("missing-scene"), null);
});

test("credits file attributes every bundled soundtrack under CC BY 4.0", () => {
	const credits = readFileSync(
		new URL("../public/wrapped-assets/credits.txt", import.meta.url),
		"utf8",
	);
	assert.match(credits, /creativecommons\.org\/licenses\/by\/4\.0\//);
	assert.match(credits, /Kevin MacLeod \(incompetech\.com\)/);
	assert.match(credits, /Voxel Revolution/);
	assert.match(credits, /C-Funk/);
	assert.match(credits, /Exhilarate/);
	assert.match(credits, /Carefree/);
	assert.match(credits, /Naraina/);
	assert.match(credits, /Ethernight Club/);
	assert.match(credits, /Past Sadness/);
	assert.match(credits, /What Is Love/);
	assert.match(credits, /Nonstop/);
	assert.match(credits, /Late Night Radio/);
	assert.match(credits, /Big Rock/);
	assert.match(credits, /Rocket Power/);
	assert.match(credits, /Newer Wave/);
});
