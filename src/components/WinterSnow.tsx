import { type RefObject, useEffect, useId, useRef, useState } from "react";
import {
	type Point,
	SnowBank,
	SnowScene,
	type SnowSurface,
} from "../utils/snow";
import {
	addGrain,
	createParticleSprites,
	createSnowCursor,
	createSnowGrain,
	drawParticles,
	drawSnowballs,
	drawSnowCursor,
} from "../utils/snowTextures";

const reducedMotion = "(prefers-reduced-motion: reduce)";
const dashboardCardDepth = 0.32;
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

function drawScene(
	ctx: CanvasRenderingContext2D,
	scene: SnowScene,
	cursor: Point | null,
	sprites: ReturnType<typeof createParticleSprites>,
	grain: CanvasPattern | null,
) {
	ctx.clearRect(0, 0, scene.width, scene.height);
	drawParticles(ctx, scene.particles, sprites);
	if (scene.ground.y - scene.ground.maxDepth < scene.height) {
		drawBank(ctx, scene.ground, grain);
		drawSnowballs(ctx, scene.positions, scene.assembled, grain);
	}
	for (const { bank } of scene.surfaces) {
		if (bank) drawBank(ctx, bank, grain);
	}

	if (cursor && scene.ground.y <= scene.height) {
		drawSnowCursor(ctx, cursor.x, cursor.y);
	}
}

function WinterSnow({
	cardRef,
}: {
	cardRef?: RefObject<HTMLDivElement | null>;
}) {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const fieldRef = useRef<HTMLDivElement>(null);
	const instructionsId = useId();
	const [assembled, setAssembled] = useState(false);

	useEffect(() => {
		const canvas = canvasRef.current;
		const card = cardRef?.current;
		const field = fieldRef.current;
		const host = field?.parentElement;
		const ctx = canvas?.getContext("2d");
		if (!canvas || !host || !field || !ctx || (cardRef && !card)) return;

		const scene = new SnowScene(card ? 0 : dashboardCardDepth);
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
		let layoutDirty = true;
		let dashboardCards = new Set<HTMLElement>();
		const topBank = new SnowBank(18, 2.4);

		function schedule() {
			if (!frame && !document.hidden) frame = requestAnimationFrame(render);
		}

		function invalidateLayout() {
			layoutDirty = true;
			schedule();
		}

		function measure(viewport: DOMRect) {
			if (!field) return;
			const width = Math.round(viewport.width);
			const height = Math.round(viewport.height);
			if (!width || !height) return;

			const firstFrame = scene.width === 0;
			const surfaces: SnowSurface[] = [];
			for (const element of card ? [card] : dashboardCards) {
				const bounds = element.getBoundingClientRect();
				if (
					!bounds.width ||
					!bounds.height ||
					bounds.bottom < viewport.top ||
					bounds.top > viewport.bottom + 18
				)
					continue;

				surfaces.push({
					left: bounds.left - viewport.left,
					right: bounds.right - viewport.left,
					top: bounds.top - viewport.top,
					bottom: bounds.bottom - viewport.top,
					bank:
						element === card || element.dataset.snowSurface === "collect"
							? topBank
							: undefined,
				});
			}

			// On a long dashboard the ground stays below the last row of cards.
			const floorY = field.getBoundingClientRect().bottom - viewport.top - 1;
			scene.place(width, height, surfaces, floorY);
			if (firstFrame && running) scene.seed();
			layoutDirty = false;
		}

		function render(now: number) {
			frame = 0;
			if (!canvas || !ctx) return;
			if (card || layoutDirty) measure(canvas.getBoundingClientRect());
			if (!scene.width || !scene.height) return;

			const scale = Math.min(window.devicePixelRatio || 1, 2);
			const pixelWidth = Math.round(scene.width * scale);
			const pixelHeight = Math.round(scene.height * scale);
			if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
				canvas.width = pixelWidth;
				canvas.height = pixelHeight;
			}
			ctx.setTransform(scale, 0, 0, scale, 0, 0);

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
			if (!running || !canvas || !(event.target instanceof Node)) return;
			if (card?.contains(event.target)) {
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
			if (layoutDirty && canvas) measure(canvas.getBoundingClientRect());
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
			if (dragPointer !== null || !field || !canvas) return;
			if (layoutDirty) measure(canvas.getBoundingClientRect());
			if (!scene.width) return;
			const floor = scene.ground.y;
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
				y: floor - 9,
			};
			if (offset) {
				keyboardPoint = {
					x: Math.max(6, Math.min(scene.width - 6, keyboardPoint.x + offset.x)),
					y: Math.max(
						floor - field.clientHeight + 7,
						Math.min(floor - 5, keyboardPoint.y + offset.y),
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

		const resize = new ResizeObserver(invalidateLayout);
		const refreshCards = () => {
			const next = new Set(
				host.querySelectorAll<HTMLElement>("[data-snow-surface]"),
			);
			for (const element of dashboardCards) {
				if (!next.has(element)) resize.unobserve(element);
			}
			for (const element of next) {
				if (!dashboardCards.has(element)) resize.observe(element);
			}
			dashboardCards = next;
			invalidateLayout();
		};
		const changes = card ? null : new MutationObserver(refreshCards);
		resize.observe(canvas);
		if (card) resize.observe(card);
		else {
			resize.observe(host);
			changes?.observe(host, { childList: true, subtree: true });
			refreshCards();
			window.addEventListener("scroll", invalidateLayout, { passive: true });
		}
		preference.addEventListener("change", onPreferenceChange);
		document.addEventListener("visibilitychange", onVisibilityChange);
		host.addEventListener("animationend", invalidateLayout);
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
			changes?.disconnect();
			window.removeEventListener("scroll", invalidateLayout);
			host.removeEventListener("animationend", invalidateLayout);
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

	const canvas = (
		<canvas
			ref={canvasRef}
			inert
			className={
				cardRef
					? "pointer-events-none absolute inset-0 z-0 h-full w-full"
					: "sticky top-0 block h-dvh max-h-full w-full"
			}
		/>
	);

	return (
		<>
			{cardRef ? (
				canvas
			) : (
				<div className="pointer-events-none absolute inset-0 -z-10 overflow-clip">
					{canvas}
				</div>
			)}
			<div
				ref={fieldRef}
				role="application"
				aria-label="Snow play area"
				aria-describedby={instructionsId}
				// biome-ignore lint/a11y/noNoninteractiveTabindex: The play area handles arrow keys and Space for keyboard dragging.
				tabIndex={0}
				className="absolute inset-x-0 bottom-0 z-[1] h-32 touch-none select-none cursor-grab active:cursor-grabbing focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-500"
			/>
			<p id={instructionsId} className="sr-only">
				Roll snowballs through fresh snow to make them bigger. Stack three from
				largest to smallest. Use the arrow keys to move, Space to pick up or
				drop, and Escape to cancel.
			</p>
			<output className="sr-only" aria-live="polite">
				{assembled ? "Snowman complete" : ""}
			</output>
		</>
	);
}

export default WinterSnow;
