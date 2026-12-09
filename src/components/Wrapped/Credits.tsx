const CONTRIBUTORS = [
	{
		login: "honoursbhaduria",
		avatar: "contributor-honoursbhaduria.png",
		instagram: "https://www.instagram.com/honoursbhadauria/",
	},
	{
		login: "AmanDevelops",
		avatar: "contributor-amandevelops.png",
		instagram: "https://www.instagram.com/aman.2k5/",
	},
	{
		login: "tejash111",
		avatar: "contributor-tejash111.jpg",
		instagram: "https://www.instagram.com/tejashrajput_/",
	},
] as const;

export default function Credits() {
	const avatars = (
		<div className="wr-avatar-stack">
			{CONTRIBUTORS.map(({ login, avatar, instagram }) => (
				<a
					key={login}
					href={instagram}
					target="_blank"
					rel="noopener noreferrer"
					aria-label={`${login} on Instagram`}
					title={`${login} · Instagram`}
				>
					<img
						src={`/wrapped-assets/${avatar}`}
						width="32"
						height="32"
						alt=""
						loading="lazy"
					/>
				</a>
			))}
		</div>
	);

	return (
		<section className="wr-credits" aria-label="Wrapped credits">
			<h3>Built by</h3>
			{avatars}
		</section>
	);
}
