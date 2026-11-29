import type { SnowParticle } from "./snow";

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
