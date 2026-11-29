import { useEffect, useRef } from "react";
import { createSnowGrain, drawSnowballs } from "../../utils/snowTextures";

function CourseSnowman() {
	const canvasRef = useRef<HTMLCanvasElement>(null);

	useEffect(() => {
		const ctx = canvasRef.current?.getContext("2d");
		if (!ctx) return;

		ctx.setTransform(1.3, 0, 0, 1.3, 0, 0);
		ctx.clearRect(0, 0, 80, 98);
		drawSnowballs(
			ctx,
			[
				{ x: 40, y: 77, radius: 19 },
				{ x: 40, y: 48, radius: 14 },
				{ x: 40, y: 28, radius: 10 },
			],
			true,
			createSnowGrain(ctx),
		);
	}, []);

	return (
		<canvas
			ref={canvasRef}
			width={104}
			height={128}
			role="img"
			aria-label="Prebuilt snowman"
			className="pointer-events-none h-16 w-[3.25rem] shrink-0 drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]"
		/>
	);
}

export default CourseSnowman;
