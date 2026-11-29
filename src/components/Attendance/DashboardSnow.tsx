import { useEffect, useRef } from "react";
import { SnowScene } from "../../utils/snow";
import { createParticleSprites, drawParticles } from "../../utils/snowTextures";

function DashboardSnow() {
	const canvasRef = useRef<HTMLCanvasElement>(null);

	useEffect(() => {
		const canvas = canvasRef.current;
		const ctx = canvas?.getContext("2d");
		if (!canvas || !ctx) return;

		const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
		const scene = new SnowScene();
		const sprites = createParticleSprites();
		let frame = 0;
		let lastTime: number | undefined;

		const render = (now: number) => {
			frame = 0;
			if (lastTime !== undefined) {
				scene.step(Math.min((now - lastTime) / 1000, 1 / 30));
			}
			lastTime = now;
			ctx.clearRect(0, 0, scene.width, scene.height);
			drawParticles(ctx, scene.particles, sprites);
			schedule();
		};

		const schedule = () => {
			if (!frame && !motion.matches && !document.hidden && scene.width) {
				frame = requestAnimationFrame(render);
			}
		};

		const resize = () => {
			const { width, height } = canvas.getBoundingClientRect();
			if (!width || !height) return;

			const scale = Math.min(window.devicePixelRatio || 1, 2);
			canvas.width = Math.round(width * scale);
			canvas.height = Math.round(height * scale);
			ctx.setTransform(scale, 0, 0, scale, 0, 0);
			scene.place(width, height);
			if (!motion.matches && !scene.particles.length) scene.seed();
			schedule();
		};

		const stop = () => {
			cancelAnimationFrame(frame);
			frame = 0;
			lastTime = undefined;
		};

		const syncMotion = () => {
			if (motion.matches) {
				stop();
				scene.clearParticles();
				ctx.clearRect(0, 0, scene.width, scene.height);
			} else {
				if (scene.width && !scene.particles.length) scene.seed();
				schedule();
			}
		};

		const syncVisibility = () => {
			if (document.hidden) stop();
			else schedule();
		};

		const observer = new ResizeObserver(resize);
		observer.observe(canvas);
		motion.addEventListener("change", syncMotion);
		document.addEventListener("visibilitychange", syncVisibility);

		return () => {
			stop();
			observer.disconnect();
			motion.removeEventListener("change", syncMotion);
			document.removeEventListener("visibilitychange", syncVisibility);
		};
	}, []);

	return (
		<div className="pointer-events-none absolute inset-0 -z-10 overflow-clip">
			<canvas
				ref={canvasRef}
				inert
				className="sticky top-0 block h-dvh max-h-full w-full"
			/>
		</div>
	);
}

export default DashboardSnow;
