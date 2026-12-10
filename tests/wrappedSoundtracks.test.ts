import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { getWrappedSoundtrack } from "../src/utils/wrappedSoundtracks.ts";

test("each story has a separate bundled soundtrack", () => {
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
		assert.ok(
			readFileSync(new URL(`../public${track.src}`, import.meta.url)).length >
				1000,
		);
		return track.src;
	});
	assert.equal(new Set(sources).size, scenes.length);
});

test("Sleepy Owl slide always plays the supplied sleepy-owl clip", () => {
	assert.equal(
		getWrappedSoundtrack("owl")?.src,
		"/wrapped-assets/sleepy-owl.mp3",
	);
	assert.equal(getWrappedSoundtrack("owl")?.title, "Sleepy Owl");
	assert.notEqual(
		getWrappedSoundtrack("attendance")?.src,
		"/wrapped-assets/sleepy-owl.mp3",
	);
	assert.equal(getWrappedSoundtrack("missing-scene"), null);
});

test("adjusted slide uses its supplied song", () => {
	const track = getWrappedSoundtrack("adjusted");
	assert.equal(track?.title, "Sadda Haq");
	assert.equal(track?.src, "/wrapped-assets/adjusted.mp3");
});

test("intro and attendance slides use the requested songs", () => {
	assert.equal(getWrappedSoundtrack("intro")?.title, "Gentleman — PSY");
	assert.equal(
		getWrappedSoundtrack("attendance")?.title,
		"Flower In A Hurricane — Justice",
	);
});
