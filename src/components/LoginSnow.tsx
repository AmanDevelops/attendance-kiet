import { type RefObject, useEffect, useId, useRef, useState } from "react";
import { type Point, type SnowBank, SnowScene } from "../utils/snow";
import {
	createParticleSprites,
	createSnowCursor,
	createSnowGrain,
	drawParticles,
	drawSnowCursor,
} from "../utils/snowTextures";

const reducedMotion = "(prefers-reduced-motion: reduce)";
function circle(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	radius: number,
) {
	ctx.beginPath();
	ctx.arc(x, y, radius, 0, Math.PI * 2);
	ctx.fill();
}

function drawBank(
	ctx: CanvasRenderingContext2D,
	bank: SnowBank,
	grain: CanvasPattern | null,
) {
	if (!bank.depth.length) return;

	const { left, right, y, depth, columnWidth, maxDepth } = bank;
	const color = ctx.createLinearGradient(0, y - maxDepth, 0, y + 1);
	color.addColorStop(0, "#fff");
	color.addColorStop(0.66, "#fff");
	color.addColorStop(1, "rgb(255 255 255 / 80%)");
	ctx.fillStyle = color;
	ctx.strokeStyle = "rgb(255 255 255 / 70%)";
	ctx.lineWidth = 0.75;

	ctx.beginPath();
	ctx.moveTo(left, y);
	ctx.lineTo(left, y - depth[0] * 0.72);
	for (let i = 0; i < depth.length - 1; i += 1) {
		const x = left + (i + 0.5) * columnWidth;
		ctx.quadraticCurveTo(
			x,
			y - depth[i],
			x + columnWidth / 2,
			y - (depth[i] + depth[i + 1]) / 2,
		);
	}
	ctx.quadraticCurveTo(
		right - columnWidth / 2,
		y - depth[depth.length - 1],
		right,
		y - depth[depth.length - 1] * 0.72,
	);
	ctx.lineTo(right, y);
	ctx.closePath();
	ctx.fill();
	addGrain(ctx, grain, left, y - maxDepth, right - left, maxDepth + 1);
	ctx.stroke();
}

function addGrain(
	ctx: CanvasRenderingContext2D,
	grain: CanvasPattern | null,
	x: number,
	y: number,
	width: number,
	height: number,
) {
	if (!grain) return;
	ctx.save();
	ctx.clip();
	ctx.fillStyle = grain;
	ctx.fillRect(x, y, width, height);
	ctx.restore();
}

function drawBall(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	radius: number,
	index: number,
	assembled: boolean,
	grain: CanvasPattern | null,
) {
	const snow = ctx.createRadialGradient(
		x - radius * 0.33,
		y - radius * 0.48,
		1,
		x,
		y,
		radius,
	);
	snow.addColorStop(0, "#fff");
	snow.addColorStop(0.56, "#fff");
	snow.addColorStop(0.81, "rgb(255 255 255 / 91%)");
	snow.addColorStop(1, "rgb(255 255 255 / 72%)");
	ctx.fillStyle = snow;
	circle(ctx, x, y, radius);
	addGrain(ctx, grain, x - radius, y - radius, radius * 2, radius * 2);
	ctx.strokeStyle = "rgb(255 255 255 / 46%)";
	ctx.lineWidth = 0.75;
	ctx.stroke();

	if (!assembled || index === 0) return;

	ctx.fillStyle = "#314555";
	if (index === 1) {
		circle(ctx, x, y + radius * 0.12, 1.8);
		circle(ctx, x, y + radius * 0.45, 1.6);
		return;
	}

	circle(ctx, x - radius * 0.27, y - radius * 0.2, 1.35);
	circle(ctx, x + radius * 0.27, y - radius * 0.2, 1.35);
	circle(ctx, x - radius * 0.14, y + radius * 0.36, 0.85);
	circle(ctx, x + radius * 0.1, y + radius * 0.4, 0.85);
	ctx.beginPath();
	ctx.moveTo(x, y - 1);
	ctx.lineTo(x + radius * 0.88, y + radius * 0.16);
	ctx.lineTo(x, y + radius * 0.23);
	ctx.closePath();
	ctx.fillStyle = "#ed9450";
	ctx.fill();
}

function drawSnowman(
	ctx: CanvasRenderingContext2D,
	scene: SnowScene,
	grain: CanvasPattern | null,
) {
	const balls = scene.positions;
	const assembled = scene.assembled;
	if (assembled) {
		const { x, y, radius } = balls[1];
		ctx.strokeStyle = "#84654f";
		ctx.lineWidth = 2;
		ctx.lineCap = "round";
		for (const direction of [-1, 1]) {
			ctx.beginPath();
			ctx.moveTo(x + direction * radius * 0.68, y);
			ctx.lineTo(x + direction * radius * 1.48, y - radius * 0.5);
			ctx.lineTo(x + direction * radius * 1.59, y - radius * 0.83);
			ctx.moveTo(x + direction * radius * 1.48, y - radius * 0.5);
			ctx.lineTo(x + direction * radius * 1.83, y - radius * 0.56);
			ctx.stroke();
		}
		ctx.lineCap = "butt";
	}

	for (const [index, ball] of balls.entries()) {
		drawBall(ctx, ball.x, ball.y, ball.radius, index, assembled, grain);
	}

	if (assembled) {
		const { x, y, radius } = balls[2];
		const scarfY = y + radius * 0.82;
		ctx.fillStyle = "#b55057";
		ctx.fillRect(x - radius * 0.8, scarfY, radius * 1.65, radius * 0.34);
		ctx.fillRect(x + radius * 0.38, scarfY, radius * 0.38, radius * 0.95);
		ctx.fillStyle = "#de7d78";
		ctx.fillRect(x - radius * 0.75, scarfY, radius * 1.58, 1.4);
	}
}

function drawScene(
	ctx: CanvasRenderingContext2D,
	scene: SnowScene,
	cursor: Point | null,
	sprites: ReturnType<typeof createParticleSprites>,
	grain: CanvasPattern | null,
) {
	ctx.clearRect(0, 0, scene.width, scene.height);
	drawParticles(ctx, scene.particles, sprites);
	drawBank(ctx, scene.ground, grain);
	drawSnowman(ctx, scene, grain);
	drawBank(ctx, scene.roof, grain);

	if (cursor) drawSnowCursor(ctx, cursor.x, cursor.y);
}

function LoginSnow({ cardRef }: { cardRef: RefObject<HTMLDivElement | null> }) {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const fieldRef = useRef<HTMLDivElement>(null);
	const instructionsId = useId();
	const [assembled, setAssembled] = useState(false);

	useEffect(() => {
		const canvas = canvasRef.current;
		const card = cardRef.current;
		const field = fieldRef.current;
		const host = canvas?.parentElement;
		const ctx = canvas?.getContext("2d");
		if (!canvas || !card || !host || !field || !ctx) return;

		const scene = new SnowScene();
		const preference = window.matchMedia(reducedMotion);
		const sprites = createParticleSprites();
		field.style.cursor = createSnowCursor();
		const grain = createSnowGrain(ctx);
		let running = !preference.matches;
		let frame = 0;
		let lastTime: number | null = null;
		let lastPointer: { x: number; time: number } | null = null;
		let dragPointer: number | null = null;
		let keyboardPoint: Point | null = null;
		let keyboardDragging = false;

		function schedule() {
			if (!frame && !document.hidden) frame = requestAnimationFrame(render);
		}

		function render(now: number) {
			frame = 0;
			if (!canvas || !card || !ctx) return;
			const viewport = canvas.getBoundingClientRect();
			const platform = card.getBoundingClientRect();
			const width = Math.round(viewport.width);
			const height = Math.round(viewport.height);
			if (!width || !height) return;

			const scale = Math.min(window.devicePixelRatio || 1, 2);
			const pixelWidth = Math.round(width * scale);
			const pixelHeight = Math.round(height * scale);
			if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
				canvas.width = pixelWidth;
				canvas.height = pixelHeight;
			}
			ctx.setTransform(scale, 0, 0, scale, 0, 0);
			const newScene = scene.width === 0;
			scene.place(width, height, {
				left: platform.left - viewport.left,
				right: platform.right - viewport.left,
				top: platform.top - viewport.top,
				bottom: platform.bottom - viewport.top,
			});
			if (newScene && running) scene.seed();

			if (lastTime !== null) {
				const dt = Math.min((now - lastTime) / 1000, 1 / 30);
				if (running) scene.step(dt);
				scene.stepBalls(dt);
			}

			drawScene(ctx, scene, keyboardPoint, sprites, grain);
			const active = running || scene.falling;
			lastTime = active ? now : null;
			if (active) schedule();
		}

		function onPreferenceChange(event: MediaQueryListEvent) {
			running = !event.matches;
			lastTime = null;
			if (running) {
				scene.seed();
			} else {
				scene.clearParticles();
				scene.finishDrops();
			}
			schedule();
		}

		function onVisibilityChange() {
			lastTime = null;
			if (document.hidden) {
				cancelAnimationFrame(frame);
				frame = 0;
			} else schedule();
		}

		function onPointerMove(event: PointerEvent) {
			if (!running || !canvas || !card || !(event.target instanceof Node))
				return;
			if (card.contains(event.target)) {
				lastPointer = null;
				return;
			}
			const { clientX, clientY, timeStamp } = event;
			if (
				lastPointer &&
				timeStamp > lastPointer.time &&
				timeStamp - lastPointer.time < 100
			) {
				const viewport = canvas.getBoundingClientRect();
				scene.blow(
					clientX - viewport.left,
					clientY - viewport.top,
					((clientX - lastPointer.x) * 1000) / (timeStamp - lastPointer.time),
				);
			}
			lastPointer = { x: clientX, time: timeStamp };
		}

		function pointerPosition(event: PointerEvent) {
			const viewport = canvas?.getBoundingClientRect();
			return {
				x: event.clientX - (viewport?.left ?? 0),
				y: event.clientY - (viewport?.top ?? 0),
			};
		}

		function finishDrag() {
			scene.endDrag(!preference.matches);
			setAssembled(scene.assembled);
			schedule();
		}

		function startPointerDrag(event: PointerEvent) {
			if (event.button !== 0 || dragPointer !== null || keyboardDragging)
				return;
			keyboardPoint = null;
			schedule();
			if (!scene.startDrag(pointerPosition(event))) return;
			dragPointer = event.pointerId;
			field?.setPointerCapture(event.pointerId);
		}

		function movePointerDrag(event: PointerEvent) {
			if (event.pointerId !== dragPointer) return;
			scene.moveDrag(pointerPosition(event));
			schedule();
		}

		function finishPointerDrag(event: PointerEvent) {
			if (event.pointerId !== dragPointer) return;
			dragPointer = null;
			scene.moveDrag(pointerPosition(event));
			finishDrag();
		}

		function cancelPointerDrag(event: PointerEvent) {
			if (event.pointerId !== dragPointer) return;
			dragPointer = null;
			scene.cancelDrag();
			schedule();
		}

		function onKeyDown(event: KeyboardEvent) {
			if (dragPointer !== null || !scene.width || !field) return;
			const distance = event.shiftKey ? 4 : 12;
			const offsets: Record<string, Point> = {
				ArrowLeft: { x: -distance, y: 0 },
				ArrowRight: { x: distance, y: 0 },
				ArrowUp: { x: 0, y: -distance },
				ArrowDown: { x: 0, y: distance },
			};
			const offset = offsets[event.key];
			if (
				!offset &&
				event.key !== " " &&
				event.key !== "Enter" &&
				event.key !== "Escape"
			)
				return;
			event.preventDefault();
			keyboardPoint ??= {
				x: Math.round(scene.width / 4),
				y: scene.height - 10,
			};
			if (offset) {
				keyboardPoint = {
					x: Math.max(6, Math.min(scene.width - 6, keyboardPoint.x + offset.x)),
					y: Math.max(
						scene.height - field.clientHeight + 6,
						Math.min(scene.height - 6, keyboardPoint.y + offset.y),
					),
				};
				if (keyboardDragging) scene.moveDrag(keyboardPoint);
			} else if (event.key === "Escape") {
				cancelKeyboardDrag();
			} else if (!event.repeat) {
				if (keyboardDragging) {
					keyboardDragging = false;
					finishDrag();
				} else keyboardDragging = scene.startDrag(keyboardPoint);
			}
			schedule();
		}

		function cancelKeyboardDrag() {
			if (keyboardDragging) scene.cancelDrag();
			keyboardDragging = false;
			keyboardPoint = null;
			schedule();
		}

		const resize = new ResizeObserver(schedule);
		resize.observe(canvas);
		resize.observe(card);
		preference.addEventListener("change", onPreferenceChange);
		document.addEventListener("visibilitychange", onVisibilityChange);
		card.addEventListener("animationend", schedule);
		host.addEventListener("pointermove", onPointerMove, { passive: true });
		field.addEventListener("pointerdown", startPointerDrag);
		field.addEventListener("pointermove", movePointerDrag);
		field.addEventListener("pointerup", finishPointerDrag);
		field.addEventListener("pointercancel", cancelPointerDrag);
		field.addEventListener("lostpointercapture", cancelPointerDrag);
		field.addEventListener("keydown", onKeyDown);
		field.addEventListener("blur", cancelKeyboardDrag);
		schedule();

		return () => {
			cancelAnimationFrame(frame);
			resize.disconnect();
			preference.removeEventListener("change", onPreferenceChange);
			document.removeEventListener("visibilitychange", onVisibilityChange);
			card.removeEventListener("animationend", schedule);
			host.removeEventListener("pointermove", onPointerMove);
			field.removeEventListener("pointerdown", startPointerDrag);
			field.removeEventListener("pointermove", movePointerDrag);
			field.removeEventListener("pointerup", finishPointerDrag);
			field.removeEventListener("pointercancel", cancelPointerDrag);
			field.removeEventListener("lostpointercapture", cancelPointerDrag);
			field.removeEventListener("keydown", onKeyDown);
			field.removeEventListener("blur", cancelKeyboardDrag);
			field.style.removeProperty("cursor");
		};
	}, [cardRef]);

	return (
		<>
			<canvas
				ref={canvasRef}
				inert
				className="pointer-events-none absolute inset-0 z-0 h-full w-full"
			/>
			<div
				ref={fieldRef}
				role="application"
				aria-label="Snow play area"
				aria-describedby={instructionsId}
				// biome-ignore lint/a11y/noNoninteractiveTabindex: The play area handles arrow keys and Space for keyboard dragging.
				tabIndex={0}
				className="absolute inset-x-0 bottom-0 z-[1] h-24 touch-none select-none cursor-grab active:cursor-grabbing focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-500"
			/>
			<p id={instructionsId} className="sr-only">
				Roll three snowballs in the ground snow, then stack them largest to
				smallest. Use the arrow keys to move, Space to pick up or drop, and
				Escape to cancel.
			</p>
			<output className="sr-only" aria-live="polite">
				{assembled ? "Snowman complete" : ""}
			</output>
		</>
	);
}

export default LoginSnow;
