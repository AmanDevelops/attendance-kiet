export interface RecapCard {
	name: string;
	year: number;
	persona: string;
	percent: number;
	bunks: number;
	adjusted: number;
	daysBunked: number;
	bestDay: string;
	earlyBunks: string;
	hated?: string;
	loved?: string;
}

// Instagram/WhatsApp story size.
const W = 1080;
const H = 1920;
const PAD = 72;
const GAP = 24;
const INK = "#0b0b0b";
const PAPER = "#f6f4ee";
const LIME = "#d7ff3f";
const ORANGE = "#ff6a1f";
const PURPLE = "#c9b3ff";
const PINK = "#ff8ac9";
const DISPLAY = '"Wrapped Archivo", system-ui, sans-serif';
const MONO = "ui-monospace, SFMono-Regular, Consolas, monospace";

/** Shrinks text to fit, then ellipsizes, instead of squashing letters. */
function fitText(
	ctx: CanvasRenderingContext2D,
	text: string,
	x: number,
	y: number,
	maxWidth: number,
	size: number,
	minSize: number,
) {
	let current = size;
	ctx.font = `900 ${current}px ${DISPLAY}`;
	while (current > minSize && ctx.measureText(text).width > maxWidth) {
		current -= 2;
		ctx.font = `900 ${current}px ${DISPLAY}`;
	}
	let shown = text;
	while (shown.length > 1 && ctx.measureText(shown).width > maxWidth)
		shown = `${shown.slice(0, -2).trimEnd()}…`;
	ctx.fillText(shown, x, y);
}

function tile(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	w: number,
	h: number,
	color: string,
	label: string,
	value: string,
	size = 84,
) {
	ctx.fillStyle = color;
	ctx.beginPath();
	ctx.roundRect(x, y, w, h, 28);
	ctx.fill();
	ctx.fillStyle = INK;
	ctx.font = `700 26px ${MONO}`;
	ctx.fillText(label.toUpperCase(), x + 36, y + 58);
	fitText(ctx, value, x + 34, y + h - 40, w - 68, size, 36);
}

/** Draws the full Wrapped recap as a 9:16 PNG, ready for stories. */
export async function renderRecapImage(card: RecapCard): Promise<Blob> {
	await document.fonts.load(`900 84px ${DISPLAY}`).catch(() => undefined);
	const canvas = document.createElement("canvas");
	canvas.width = W;
	canvas.height = H;
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Canvas is not available.");

	ctx.fillStyle = INK;
	ctx.fillRect(0, 0, W, H);
	const inner = W - PAD * 2;
	const half = (inner - GAP) / 2;

	ctx.fillStyle = PAPER;
	fitText(ctx, `${card.name}'s`, PAD, 200, inner, 112, 64);
	fitText(ctx, `${card.year} Wrapped.`, PAD, 318, inner, 112, 64);

	let y = 384;
	tile(
		ctx,
		PAD,
		y,
		inner,
		170,
		LIME,
		"Attendance personality",
		card.persona,
		76,
	);
	y += 170 + GAP;

	const rows: [string, string, string, string, string, string][] = [
		[
			PAPER,
			"Attendance",
			`${card.percent.toFixed(1)}%`,
			ORANGE,
			"Bunks",
			String(card.bunks),
		],
		[
			PURPLE,
			"Adjusted",
			String(card.adjusted),
			PAPER,
			"Days bunked",
			String(card.daysBunked),
		],
		[PAPER, "Best day", card.bestDay, PURPLE, "Early bunks", card.earlyBunks],
	];
	for (const [c1, l1, v1, c2, l2, v2] of rows) {
		tile(ctx, PAD, y, half, 220, c1, l1, v1);
		tile(ctx, PAD + half + GAP, y, half, 220, c2, l2, v2);
		y += 220 + GAP;
	}
	if (card.hated) {
		tile(ctx, PAD, y, inner, 170, PINK, "Most hated class", card.hated, 60);
		y += 170 + GAP;
	}
	if (card.loved) {
		tile(ctx, PAD, y, inner, 170, LIME, "Favourite class", card.loved, 60);
		y += 170 + GAP;
	}

	ctx.fillStyle = PAPER;
	ctx.globalAlpha = 0.7;
	ctx.font = `700 26px ${MONO}`;
	ctx.fillText(`ATTENDANCE KIET · WRAPPED ${card.year}`, PAD, H - PAD);
	ctx.globalAlpha = 1;

	return new Promise((resolve, reject) =>
		canvas.toBlob(
			(blob) =>
				blob ? resolve(blob) : reject(new Error("Couldn't draw image.")),
			"image/png",
		),
	);
}

/** Copies the image to the clipboard, or downloads it where that isn't supported. */
export async function copyRecapImage(
	card: RecapCard,
): Promise<"copied" | "saved"> {
	const image = renderRecapImage(card);
	if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
		try {
			// Passing the promise keeps Safari's user-gesture requirement happy.
			await navigator.clipboard.write([
				new ClipboardItem({ "image/png": image }),
			]);
			return "copied";
		} catch {
			// Fall back to a download below.
		}
	}
	const url = URL.createObjectURL(await image);
	const link = document.createElement("a");
	link.href = url;
	link.download = `attendance-wrapped-${card.year}.png`;
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
	return "saved";
}
