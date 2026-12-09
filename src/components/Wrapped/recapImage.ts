export interface RecapCard {
	name: string;
	year: number;
	persona: string;
	percent: number;
	bunks: number;
	adjusted: number;
	bestDay: string;
}

const W = 1080;
const H = 1350;
const PAD = 72;
const INK = "#0b0b0b";
const PAPER = "#f6f4ee";
const DISPLAY = '"Wrapped Archivo", system-ui, sans-serif';
const MONO = "ui-monospace, SFMono-Regular, Consolas, monospace";

function tile(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	w: number,
	h: number,
	color: string,
	label: string,
	value: string,
) {
	ctx.fillStyle = color;
	ctx.beginPath();
	ctx.roundRect(x, y, w, h, 28);
	ctx.fill();
	ctx.fillStyle = INK;
	ctx.font = `700 26px ${MONO}`;
	ctx.fillText(label.toUpperCase(), x + 36, y + 60);
	ctx.font = `900 84px ${DISPLAY}`;
	ctx.fillText(value, x + 32, y + h - 44, w - 64);
}

/** Draws the last Wrapped slide as a 4:5 PNG, ready for Instagram/WhatsApp. */
export async function renderRecapImage(card: RecapCard): Promise<Blob> {
	await document.fonts.load(`900 84px ${DISPLAY}`).catch(() => undefined);
	const canvas = document.createElement("canvas");
	canvas.width = W;
	canvas.height = H;
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Canvas is not available.");

	ctx.fillStyle = INK;
	ctx.fillRect(0, 0, W, H);
	ctx.textBaseline = "alphabetic";

	ctx.fillStyle = PAPER;
	ctx.font = `900 104px ${DISPLAY}`;
	ctx.fillText(`${card.name}'s`, PAD, 200, W - PAD * 2);
	ctx.fillText(`${card.year} Wrapped.`, PAD, 310, W - PAD * 2);

	const inner = W - PAD * 2;
	ctx.fillStyle = "#d7ff3f";
	ctx.beginPath();
	ctx.roundRect(PAD, 380, inner, 160, 28);
	ctx.fill();
	ctx.fillStyle = INK;
	ctx.font = `900 72px ${DISPLAY}`;
	ctx.fillText(card.persona, PAD + 40, 485, inner - 80);

	const gap = 24;
	const half = (inner - gap) / 2;
	const top = 564;
	const h = 250;
	tile(
		ctx,
		PAD,
		top,
		half,
		h,
		PAPER,
		"Attendance",
		`${card.percent.toFixed(1)}%`,
	);
	tile(
		ctx,
		PAD + half + gap,
		top,
		half,
		h,
		"#ff6a1f",
		"Bunks",
		String(card.bunks),
	);
	tile(
		ctx,
		PAD,
		top + h + gap,
		half,
		h,
		"#c9b3ff",
		"Adjusted",
		String(card.adjusted),
	);
	tile(
		ctx,
		PAD + half + gap,
		top + h + gap,
		half,
		h,
		PAPER,
		"Best day",
		card.bestDay,
	);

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
