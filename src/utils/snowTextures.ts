import type { Snowball, SnowParticle } from "./snow";

const SPRITE_SIZE = 128;
const ARM = 54;
const crystalPatterns = [
	[0.26, 0.43, 0.61, 0.77],
	[0.22, 0.37, 0.53, 0.68, 0.82],
	[0.34, 0.52, 0.68, 0.81],
	[0.28, 0.47, 0.65],
	[0.31, 0.46, 0.58, 0.72, 0.84],
	[0.24, 0.45, 0.63, 0.79],
];

function sprite(size: number) {
	const canvas = document.createElement("canvas");
	canvas.width = size;
	canvas.height = size;
	return canvas;
}

function crystalSprite(variant: number) {
	const canvas = sprite(SPRITE_SIZE);
	const ctx = canvas.getContext("2d");
	if (!ctx) return canvas;

	ctx.translate(SPRITE_SIZE / 2, SPRITE_SIZE / 2);
	ctx.lineCap = "round";
	ctx.lineJoin = "round";
	const branches = crystalPatterns[variant];
	const wide = variant === 2 || variant === 3;

	// Ice grows along six axes. Side branches repeat the same 60-degree angles
	// at smaller scales, including the tiny forks on each primary branch.
	ctx.beginPath();
	for (let arm = 0; arm < 6; arm += 1) {
		ctx.save();
		ctx.rotate((arm * Math.PI) / 3);
		ctx.moveTo(0, 0);
		ctx.lineTo(ARM, 0);
		for (const [index, position] of branches.entries()) {
			const base = ARM * position;
			const length =
				ARM * (1 - position) * (wide ? 0.63 : 0.48) * (index === 0 ? 0.75 : 1);
			for (const side of [-1, 1]) {
				const tipX = base + length * 0.5;
				const tipY = side * length * 0.866;
				ctx.moveTo(base, 0);
				ctx.lineTo(tipX, tipY);

				if (index < branches.length - 1) {
					const forkX = base + length * 0.28;
					const forkY = tipY * 0.56;
					ctx.moveTo(forkX, forkY);
					ctx.lineTo(forkX + length * 0.28, forkY);
					ctx.moveTo(forkX, forkY);
					ctx.lineTo(forkX - length * 0.14, forkY + tipY * 0.29);
				}

				// A short terminal fork makes the tips read as ice facets.
				if (wide || index % 2 === 1) {
					ctx.moveTo(tipX - length * 0.13, tipY * 0.76);
					ctx.lineTo(tipX + length * 0.08, tipY * 0.76);
				}
			}
		}

		if (variant % 3 === 0) {
			ctx.moveTo(ARM * 0.83, 0);
			ctx.lineTo(ARM * 0.91, -3.3);
			ctx.lineTo(ARM, 0);
			ctx.lineTo(ARM * 0.91, 3.3);
			ctx.closePath();
		}
		ctx.restore();
	}

	ctx.lineWidth = wide ? 4.5 : 3.8;
	ctx.strokeStyle = "rgb(255 255 255 / 36%)";
	ctx.stroke();

	const face = ctx.createLinearGradient(-ARM, -ARM, ARM, ARM);
	face.addColorStop(0, "#fff");
	face.addColorStop(0.46, "rgb(255 255 255 / 88%)");
	face.addColorStop(1, "rgb(255 255 255 / 60%)");
	ctx.lineWidth = wide ? 2.65 : 2.1;
	ctx.strokeStyle = face;
	ctx.stroke();

	ctx.beginPath();
	const core = wide ? 9 : 6.5;
	for (let vertex = 0; vertex < 6; vertex += 1) {
		const angle = (vertex * Math.PI) / 3;
		const x = Math.cos(angle) * core;
		const y = Math.sin(angle) * core;
		if (vertex === 0) ctx.moveTo(x, y);
		else ctx.lineTo(x, y);
	}
	ctx.closePath();
	ctx.fillStyle = "rgb(255 255 255 / 78%)";
	ctx.fill();
	ctx.lineWidth = 1.4;
	ctx.strokeStyle = face;
	ctx.stroke();
	return canvas;
}

function powderSprite(variant: number) {
	const size = 64;
	const canvas = sprite(size);
	const ctx = canvas.getContext("2d");
	if (!ctx) return canvas;

	// Overlapping, feathered lobes mimic a flake made of several snow grains.
	for (let grain = 0; grain < 6; grain += 1) {
		const angle = grain * 2.4 + variant * 1.7;
		const offset = grain === 0 ? 0 : 5 + ((grain * 7 + variant * 3) % 11);
		const x = size / 2 + offset * Math.cos(angle);
		const y = size / 2 + offset * Math.sin(angle) * 0.78;
		const radius = grain === 0 ? 19 : 9 + ((grain * 5 + variant) % 8);
		const shading = ctx.createRadialGradient(x - 2, y - 3, 0, x, y, radius);
		shading.addColorStop(0, "rgb(255 255 255 / 86%)");
		shading.addColorStop(0.5, "rgb(255 255 255 / 48%)");
		shading.addColorStop(1, "rgb(255 255 255 / 0%)");
		ctx.fillStyle = shading;
		ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
	}
	return canvas;
}

export function createParticleSprites() {
	return {
		crystal: crystalPatterns.map((_, index) => crystalSprite(index)),
		snow: Array.from({ length: 4 }, (_, index) => powderSprite(index)),
	};
}

export function drawParticles(
	ctx: CanvasRenderingContext2D,
	particles: readonly SnowParticle[],
	sprites: ReturnType<typeof createParticleSprites>,
) {
	for (const particle of particles) {
		const variants = sprites[particle.kind];
		const image = variants[particle.variant % variants.length];
		const half = particle.size / 2;

		ctx.save();
		ctx.translate(particle.x, particle.y);
		ctx.rotate(particle.angle);
		const turn = 0.72 + Math.cos(particle.angle * 1.55 + particle.phase) * 0.26;
		ctx.scale(turn, 1);
		ctx.globalAlpha =
			particle.kind === "crystal"
				? 0.45 + particle.depth * 0.49
				: 0.38 + particle.depth * 0.55;
		ctx.drawImage(image, -half, -half, particle.size, particle.size);
		ctx.restore();
	}
}

export function createSnowGrain(ctx: CanvasRenderingContext2D) {
	const size = 96;
	const canvas = sprite(size);
	const texture = canvas.getContext("2d");
	if (!texture) return null;

	const image = texture.createImageData(size, size);
	for (let index = 0; index < image.data.length; index += 4) {
		const fleck = Math.random();
		image.data[index] = 255;
		image.data[index + 1] = 255;
		image.data[index + 2] = 255;
		image.data[index + 3] = Math.round(fleck ** 2 * 82);
	}
	texture.putImageData(image, 0, 0);
	return ctx.createPattern(canvas, "repeat");
}

export function drawSnowCursor(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
) {
	ctx.save();
	ctx.strokeStyle = "rgb(0 0 0 / 72%)";
	ctx.lineWidth = 4;
	ctx.strokeRect(x - 4, y - 4, 8, 8);
	ctx.strokeStyle = "#fff";
	ctx.lineWidth = 2;
	ctx.strokeRect(x - 4, y - 4, 8, 8);
	ctx.restore();
}

export function createSnowCursor() {
	const canvas = sprite(24);
	const ctx = canvas.getContext("2d");
	if (!ctx) return "grab";

	drawSnowCursor(ctx, 12, 12);
	return `url("${canvas.toDataURL()}") 12 12, grab`;
}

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

export function addGrain(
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

export function drawSnowballs(
	ctx: CanvasRenderingContext2D,
	balls: readonly Snowball[],
	assembled: boolean,
	grain: CanvasPattern | null,
) {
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
