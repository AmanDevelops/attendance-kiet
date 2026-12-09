import { Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { WrappedSoundtrack } from "../../utils/wrappedSoundtracks";

export default function Music({ track }: { track: WrappedSoundtrack | null }) {
	const audio = useRef<HTMLAudioElement>(null);
	const enabled = useRef(true);
	const [playing, setPlaying] = useState(false);
	const [error, setError] = useState("");
	const source = track?.src;

	useEffect(() => {
		const player = audio.current;
		if (!player) return;
		let active = true;
		player.pause();
		if (!source) {
			setPlaying(false);
			return;
		}
		player.src = source;
		player.volume = 0.3;
		setError("");
		if (enabled.current) {
			void player
				.play()
				.then(() => {
					if (active) setPlaying(true);
				})
				.catch(() => {
					if (active) {
						enabled.current = false;
						setPlaying(false);
						setError("Tap to play audio.");
					}
				});
		}
		return () => {
			active = false;
			player.pause();
		};
	}, [source]);

	useEffect(() => {
		const player = audio.current;
		const pause = () => {
			if (document.hidden) {
				enabled.current = false;
				player?.pause();
				setPlaying(false);
			}
		};
		document.addEventListener("visibilitychange", pause);
		return () => {
			player?.pause();
			document.removeEventListener("visibilitychange", pause);
		};
	}, []);

	async function toggle() {
		const player = audio.current;
		if (!player) return;
		if (enabled.current) {
			enabled.current = false;
			player.pause();
			setPlaying(false);
			return;
		}
		enabled.current = true;
		const requestedSource = player.src;
		try {
			await player.play();
			if (enabled.current) {
				setPlaying(true);
				setError("");
			}
		} catch {
			if (player.src !== requestedSource) return;
			enabled.current = false;
			setPlaying(false);
			setError("Audio couldn't play. Tap to retry.");
		}
	}

	return (
		<div className="wr-music">
			<audio
				ref={audio}
				preload="none"
				loop
				onError={() => {
					enabled.current = false;
					setPlaying(false);
					setError("Audio unavailable. Tap to retry.");
				}}
			>
				<track
					kind="captions"
					src={track?.captions ?? "/wrapped-assets/instrumental.vtt"}
					srcLang="en"
					label="Soundtrack"
				/>
			</audio>
			<button
				type="button"
				className="wr-icon"
				aria-label={playing ? "Mute music" : "Play music"}
				aria-pressed={playing}
				disabled={!track}
				onClick={toggle}
			>
				{playing ? <Volume2 size={15} /> : <VolumeX size={15} />}
			</button>
			{track ? (
				<a
					className="wr-music-name"
					href="/wrapped-assets/credits.txt"
					target="_blank"
					rel="noreferrer"
					aria-label={`Audio credits: ${track.title}`}
					title={track.title}
				>
					{track.title}
				</a>
			) : null}
			{error ? (
				<span role="alert" className="wr-audio-error">
					{error}
				</span>
			) : null}
		</div>
	);
}
