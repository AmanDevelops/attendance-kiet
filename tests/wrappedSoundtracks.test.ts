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
		"day",
		"owl",
		"persona",
		"spectator",
		"summary",
	];
	const sources = scenes.map((scene) => {
		const track = getWrappedSoundtrack(scene, false);
		assert.ok(track);
		assert.ok(
			readFileSync(new URL(`../public${track.src}`, import.meta.url)).length >
				1000,
		);
		return track.src;
	});
	assert.equal(new Set(sources).size, scenes.length);
});

test("user-supplied meme audio is exclusive to a qualifying sleepy slide", () => {
	assert.equal(
		getWrappedSoundtrack("owl", true)?.src,
		"/wrapped-assets/sleepy-owl.mp3",
	);
	assert.equal(getWrappedSoundtrack("owl", true)?.title, "Sleepy Owl");
	assert.notEqual(
		getWrappedSoundtrack("owl", false)?.src,
		"/wrapped-assets/sleepy-owl.mp3",
	);
	assert.notEqual(
		getWrappedSoundtrack("attendance", true)?.src,
		"/wrapped-assets/sleepy-owl.mp3",
	);
	assert.equal(getWrappedSoundtrack("missing-scene", true), null);
});

test("adjusted slide uses its supplied song and vocal captions", () => {
	const track = getWrappedSoundtrack("adjusted", false);
	assert.equal(track?.title, "Sadda Haq");
	assert.equal(track?.src, "/wrapped-assets/adjusted.mp3");
	assert.equal(track?.captions, "/wrapped-assets/adjusted.vtt");
});

test("intro and attendance slides use the requested songs", () => {
	assert.equal(getWrappedSoundtrack("intro", false)?.title, "Gentleman — PSY");
	assert.equal(
		getWrappedSoundtrack("attendance", false)?.title,
		"Flower In A Hurricane — Justice",
	);
});
