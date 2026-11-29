const FLAKE_LIMIT = 380;
const COLUMN_WIDTH = 5;
const MAX_SLOPE = 2.6;
const SNOWBALL_GRAVITY = 780;
const SNOWBALL_RADII = [22, 16, 11];
const NEW_SNOWBALL_MIN_SNOW = 10;
const NORMAL_SNOWBALL_SNOW = 78;
const EXTRA_SNOWBALL_SNOW = 180;
const MAX_SNOWBALL_SNOW = NORMAL_SNOWBALL_SNOW + EXTRA_SNOWBALL_SNOW;
const MAX_EXTRA_RADIUS = 0.3;
// Alternate which crystal slots are empty to halve crystals and keep every
// soft snowflake from the original cadence.
const PARTICLE_MIX = [
	"crystal",
	"snow",
	null,
	"crystal",
	"snow",
	null,
	"snow",
	"crystal",
	null,
	"snow",
] as const;

interface SnowBounds {
	left: number;
	right: number;
	top: number;
	bottom: number;
}

export interface SnowSurface extends SnowBounds {
	bank?: SnowBank;
}

export interface SnowParticle {
	x: number;
	y: number;
	vx: number;
	vy: number;
	radius: number;
	phase: number;
	kind: NonNullable<(typeof PARTICLE_MIX)[number]>;
	depth: number;
	behindCards: boolean;
	size: number;
	angle: number;
	spin: number;
	variant: number;
}

export interface Point {
	x: number;
	y: number;
}

export interface Snowball extends Point {
	radius: number;
}

interface Ball {
	x: number;
	packedSnow: number;
	part: number;
	support: Ball | null;
	drop: { offset: number; speed: number } | null;
}

interface Drag {
	ball: Ball;
	point: Point;
	pointer: Point;
	offset: Point;
	fromSnow: boolean;
	distance: number;
}

export class SnowBank {
	left = 0;
	right = 0;
	y = 0;
	depth = new Float32Array(0);
	columnWidth = COLUMN_WIDTH;
	readonly maxDepth: number;
	private readonly initialDepth: number;

	constructor(maxDepth: number, initialDepth = 1) {
		this.maxDepth = maxDepth;
		this.initialDepth = initialDepth;
	}

	place(left: number, right: number, y: number) {
		this.left = left;
		this.right = right;
		this.y = y;
		const count = Math.max(1, Math.ceil((right - left) / COLUMN_WIDTH));
		this.columnWidth = (right - left) / count;
		if (this.depth.length === count) return;

		const previous = this.depth;
		this.depth = Float32Array.from({ length: count }, (_, index) => {
			if (!previous.length) {
				const ripple =
					Math.sin(index * 0.41) * 0.62 + Math.sin(index * 0.12) * 1.15;
				return Math.max(0.8, this.initialDepth + ripple + Math.random() * 0.8);
			}
			return previous[Math.floor((index / count) * previous.length)];
		});
	}

	private columnAt(x: number) {
		return Math.max(
			0,
			Math.min(
				this.depth.length - 1,
				Math.floor((x - this.left) / this.columnWidth),
			),
		);
	}

	surfaceAt(x: number) {
		return this.y - (this.depth[this.columnAt(x)] ?? 0);
	}

	collect(from: number, to: number, capacity: number) {
		const left = Math.min(from, to);
		const right = Math.max(from, to);
		const direction = from <= to ? 1 : -1;
		const stop = this.columnAt(to) + direction;
		let collected = 0;

		for (
			let index = this.columnAt(from);
			index !== stop && collected < capacity;
			index += direction
		) {
			const columnLeft = this.left + index * this.columnWidth;
			const overlap = Math.max(
				0,
				Math.min(right, columnLeft + this.columnWidth) -
					Math.max(left, columnLeft),
			);
			const depth = Math.min(
				Math.max(0, this.depth[index] - 0.65),
				overlap * 0.38,
				(capacity - collected) / this.columnWidth,
			);
			this.depth[index] -= depth;
			collected += depth * this.columnWidth;
		}
		return collected;
	}

	add(x: number, amount: number) {
		const column = this.columnAt(x);
		this.depth[column] = Math.min(this.maxDepth, this.depth[column] + amount);

		// Move loose snow into neighboring columns when the slope gets steep.
		for (const direction of [-1, 1]) {
			for (let offset = 0; offset < 3; offset += 1) {
				const from = column + offset * direction;
				const to = from + direction;
				if (to < 0 || to >= this.depth.length) break;
				const excess = this.depth[from] - this.depth[to] - MAX_SLOPE;
				if (excess <= 0) break;
				this.depth[from] -= excess / 2;
				this.depth[to] += excess / 2;
			}
		}
	}
}

export class SnowScene {
	readonly ground = new SnowBank(17, 6);
	width = 0;
	height = 0;
	private readonly balls: Ball[] = [];
	private drag: Drag | null = null;
	private readonly flakes: SnowParticle[] = [];
	private nextParticle = Math.floor(Math.random() * PARTICLE_MIX.length);
	private platforms: readonly SnowSurface[] = [];
	private elapsed = 0;
	private spawnBudget = 0;
	private gust = { x: 0, y: 0, velocity: 0 };
	private readonly minPlatformDepth: number;

	constructor(minPlatformDepth = 0) {
		this.minPlatformDepth = minPlatformDepth;
	}

	place(
		width: number,
		height: number,
		platforms: readonly SnowSurface[],
		groundY = height - 1,
	) {
		this.width = width;
		this.height = height;
		this.platforms = platforms;
		for (const { left, right, top, bank } of platforms) {
			bank?.place(left, right, top + 1);
		}
		this.ground.place(0, width, groundY);
		for (const ball of this.balls) {
			ball.x = this.clampX(ball.x, this.ballRadius(ball));
		}
	}

	private spawn(y: number) {
		if (this.flakes.length >= FLAKE_LIMIT) return;
		const x = Math.random() * this.width;
		const depth = Math.random();
		const behindCards = depth < this.minPlatformDepth;
		if (
			!behindCards &&
			this.platforms.some(
				({ left, right, top, bottom }) =>
					x > left && x < right && y > top && y < bottom,
			)
		)
			return;

		const kind = PARTICLE_MIX[this.nextParticle];
		this.nextParticle = (this.nextParticle + 1) % PARTICLE_MIX.length;
		if (!kind) return;

		this.flakes.push({
			x,
			y,
			vx: (Math.random() - 0.5) * (16 + depth * 28),
			vy: 16 + depth * 37,
			radius: 0.8 + depth * 2.1,
			phase: Math.random() * Math.PI * 2,
			kind,
			depth,
			behindCards,
			size: kind === "crystal" ? 7 + depth ** 2.3 * 22 : 3 + depth ** 2 * 14,
			angle: Math.random() * Math.PI * 2,
			spin: (Math.random() - 0.5) * (0.6 + depth * 1.5),
			variant: Math.floor(Math.random() * 12),
		});
	}

	get surfaces(): readonly SnowSurface[] {
		return this.platforms;
	}

	get particles(): readonly SnowParticle[] {
		return this.flakes;
	}

	seed() {
		const count = Math.min(130, Math.round(this.width / 10));
		for (let i = 0; i < count; i += 1) {
			this.spawn(Math.random() * this.height);
		}
	}

	clearParticles() {
		this.flakes.length = 0;
		this.spawnBudget = 0;
	}

	blow(x: number, y: number, velocity: number) {
		this.gust = { x, y, velocity: Math.max(-340, Math.min(340, velocity)) };
	}

	private ballRadius(ball: Ball) {
		const normal = SNOWBALL_RADII[ball.part] * (this.width < 640 ? 0.82 : 0.87);
		const regular = Math.min(1, ball.packedSnow / NORMAL_SNOWBALL_SNOW);
		const extra = Math.max(0, ball.packedSnow - NORMAL_SNOWBALL_SNOW);
		return (
			5 +
			(normal - 5) * regular +
			normal * MAX_EXTRA_RADIUS * (extra / EXTRA_SNOWBALL_SNOW)
		);
	}

	private ballPosition(ball: Ball): Snowball {
		const radius = this.ballRadius(ball);
		if (this.drag?.ball === ball) {
			return { ...this.drag.point, radius };
		}

		const support = ball.support ? this.ballPosition(ball.support) : null;
		const x = support?.x ?? ball.x;
		const bottom = support
			? support.y - support.radius + 4
			: this.ground.surfaceAt(x);
		return {
			x,
			y: bottom - radius + (ball.drop?.offset ?? 0),
			radius,
		};
	}

	get positions(): Snowball[] {
		const settled = this.balls.map((ball) => this.ballPosition(ball));
		if (this.drag?.fromSnow && this.drag.ball.packedSnow >= 4) {
			settled.push(this.ballPosition(this.drag.ball));
		}
		return settled;
	}

	get assembled() {
		const [base, body, head] = this.balls;
		return (
			!!head &&
			body.support === base &&
			head.support === body &&
			this.drag?.ball !== body &&
			this.drag?.ball !== head
		);
	}

	get falling() {
		return this.balls.some((ball) => ball.drop !== null);
	}

	private clampX(x: number, radius: number) {
		return Math.min(this.width - radius, Math.max(radius, x));
	}

	startDrag(point: Point) {
		if (this.drag) return false;
		let ball: Ball | undefined;
		for (let index = this.balls.length - 1; index >= 0; index -= 1) {
			const candidate = this.balls[index];
			const current = this.ballPosition(candidate);
			if (
				Math.hypot(point.x - current.x, point.y - current.y) <=
				current.radius + 5
			) {
				ball = candidate;
				break;
			}
		}
		const fromSnow = !ball;
		if (!ball) {
			if (
				this.balls.length === SNOWBALL_RADII.length ||
				point.y < this.ground.surfaceAt(point.x) - 24
			) {
				return false;
			}
			ball = {
				x: point.x,
				packedSnow: 0,
				part: this.balls.length,
				support: null,
				drop: null,
			};
		}

		const position = this.ballPosition(ball);
		this.drag = {
			ball,
			point: position,
			pointer: point,
			offset: { x: position.x - point.x, y: position.y - point.y },
			fromSnow,
			distance: 0,
		};
		return true;
	}

	moveDrag(point: Point) {
		const drag = this.drag;
		if (!drag) return;
		const { ball, pointer } = drag;
		drag.distance += Math.hypot(point.x - pointer.x, point.y - pointer.y);
		const radius = this.ballRadius(ball);
		const x = this.clampX(point.x + drag.offset.x, radius);
		const surface = this.ground.surfaceAt(x);
		const rolling = drag.fromSnow
			? point.y >= surface - 24
			: point.y + drag.offset.y >= surface - radius - 5;

		if (rolling) {
			const capacity = MAX_SNOWBALL_SNOW - ball.packedSnow;
			if (capacity > 0 && x !== drag.point.x) {
				ball.packedSnow = Math.min(
					MAX_SNOWBALL_SNOW,
					ball.packedSnow + this.ground.collect(drag.point.x, x, capacity),
				);
			}
			const grownRadius = this.ballRadius(ball);
			const rolledX = this.clampX(x, grownRadius);
			drag.point = {
				x: rolledX,
				y: this.ground.surfaceAt(rolledX) - grownRadius,
			};
		} else {
			drag.point = {
				x,
				y: Math.min(surface - radius, point.y + drag.offset.y),
			};
		}
		drag.pointer = point;
	}

	endDrag(animate: boolean) {
		const drag = this.drag;
		this.drag = null;
		if (
			!drag ||
			(drag.fromSnow
				? drag.ball.packedSnow < NEW_SNOWBALL_MIN_SNOW
				: drag.distance < 3)
		)
			return;

		const { ball, point } = drag;
		const radius = this.ballRadius(ball);
		ball.support =
			this.balls.find((candidate) => {
				if (candidate.part !== ball.part - 1) return false;
				if (
					this.balls.some(
						(other) => other !== ball && other.support === candidate,
					)
				)
					return false;

				const support = this.ballPosition(candidate);
				const top = support.y - support.radius - radius + 4;
				return (
					Math.abs(point.x - support.x) <= Math.max(10, support.radius * 0.8) &&
					point.y < support.y - 3 &&
					Math.abs(point.y - top) <= radius + 12
				);
			}) ?? null;
		ball.x = point.x;
		ball.drop = null;
		if (drag.fromSnow) this.balls.push(ball);

		const offset = point.y - this.ballPosition(ball).y;
		if (animate && offset < -2) ball.drop = { offset, speed: 0 };
	}

	cancelDrag() {
		this.drag = null;
	}

	stepBalls(dt: number) {
		for (const ball of this.balls) {
			const drop = ball.drop;
			if (!drop || this.drag?.ball === ball) continue;
			drop.offset += (drop.speed + (SNOWBALL_GRAVITY * dt) / 2) * dt;
			drop.speed += SNOWBALL_GRAVITY * dt;
			if (drop.offset < 0) continue;

			drop.offset = 0;
			if (drop.speed > 52) drop.speed *= -0.24;
			else ball.drop = null;
		}
	}

	finishDrops() {
		for (const ball of this.balls) ball.drop = null;
	}

	private land(flake: SnowParticle, bank: SnowBank) {
		const surface = bank.surfaceAt(flake.x);
		const full = bank !== this.ground && surface <= bank.y - bank.maxDepth + 1;
		if ((full || Math.random() < 0.12) && flake.vy > 43) {
			flake.y = surface - flake.radius;
			flake.vy *= -0.32;
			const direction = flake.x < (bank.left + bank.right) / 2 ? -1 : 1;
			flake.vx += direction * (full ? 72 : 24);
			return false;
		}
		bank.add(flake.x, flake.radius * 1.15);
		return true;
	}

	private advance(flake: SnowParticle, dt: number, snowman: Snowball[]) {
		const beforeX = flake.x;
		const beforeY = flake.y;
		const wind =
			(9 + Math.sin(this.elapsed * 0.8 + flake.phase) * 33) *
			(0.55 + flake.depth * 0.75);
		let gust = 0;
		if (Math.abs(this.gust.velocity) >= 1) {
			const distance = Math.hypot(flake.x - this.gust.x, flake.y - this.gust.y);
			gust = this.gust.velocity * Math.max(0, 1 - distance / 95);
		}
		flake.vx += (wind + gust - flake.vx * 1.6) * dt;
		flake.vy += (62 + flake.depth * 100 - flake.vy * 1.45) * dt;
		flake.x += flake.vx * dt;
		flake.y += flake.vy * dt;
		flake.angle += flake.spin * dt;

		if (flake.x < -8 || flake.x > this.width + 8) return true;

		if (flake.y > this.height + 30) {
			// Behind the cards there are no ledges below the viewport before the footer.
			if (flake.behindCards && this.ground.y > this.height + 30) {
				this.ground.add(flake.x, flake.radius * 1.15);
			}
			return true;
		}

		if (!flake.behindCards) {
			for (const { left, right, top, bottom, bank } of this.platforms) {
				if (flake.x <= left || flake.x >= right) continue;
				const surface = (bank?.surfaceAt(flake.x) ?? top) - flake.radius;
				if (beforeY <= surface + 1 && flake.y >= surface && flake.vy > 0) {
					if (bank) return this.land(flake, bank);

					// Dashboard cards deflect flakes into the gap behind the panels.
					flake.behindCards = true;
					flake.y = surface;
					flake.vy *= -0.28;
					flake.vx += flake.x < (left + right) / 2 ? -27 : 27;
					return false;
				}
				if (
					flake.y >= top &&
					flake.y < bottom &&
					(beforeX <= left || beforeX >= right)
				) {
					flake.x =
						beforeX <= left ? left - flake.radius : right + flake.radius;
					flake.vx *= -0.45;
				}
			}
		}

		for (let i = snowman.length - 1; i >= 0; i -= 1) {
			const ball = snowman[i];
			const offset = flake.x - ball.x;
			if (Math.abs(offset) >= ball.radius) continue;
			const surface =
				ball.y - Math.sqrt(ball.radius ** 2 - offset ** 2) - flake.radius;
			if (beforeY <= surface && flake.y >= surface) {
				flake.y = surface;
				flake.vx += (offset < 0 ? -1 : 1) * 65;
				flake.vy *= -0.24;
				break;
			}
		}

		if (
			flake.vy > 0 &&
			flake.y + flake.radius >= this.ground.surfaceAt(flake.x)
		) {
			return this.land(flake, this.ground);
		}
		return false;
	}

	step(dt: number) {
		this.elapsed += dt;
		this.gust.velocity *= Math.exp(-5 * dt);

		this.spawnBudget += Math.min(42, Math.max(15, this.width / 36)) * dt;
		while (this.spawnBudget >= 1) {
			this.spawn(-22);
			this.spawnBudget -= 1;
		}

		const snowman = this.positions;
		for (let i = this.flakes.length - 1; i >= 0; i -= 1) {
			if (this.advance(this.flakes[i], dt, snowman)) {
				const last = this.flakes.pop();
				if (last && i < this.flakes.length) this.flakes[i] = last;
			}
		}
	}
}
