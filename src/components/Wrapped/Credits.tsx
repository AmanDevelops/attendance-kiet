const CONTRIBUTORS = [
	{
		login: "honoursbhaduria",
		instagram: "https://www.instagram.com/honoursbhadauria/",
	},
	{ login: "AmanDevelops", instagram: "https://www.instagram.com/aman.2k5/" },
	{ login: "tejash111", instagram: "https://www.instagram.com/tejashrajput_/" },
] as const;

export default function Credits() {
	return (
		<section className="wr-credits" aria-label="Wrapped credits">
			<h3>Built by</h3>
			<div className="wr-avatar-stack">
				{CONTRIBUTORS.map(({ login, instagram }) => (
					<a
						key={login}
						href={instagram}
						target="_blank"
						rel="noopener noreferrer"
						aria-label={`${login} on Instagram`}
						title={`${login} · Instagram`}
					>
						{/* Same GitHub avatar source as the site footer. */}
						<img
							src={`https://avatars.githubusercontent.com/${login}?s=64`}
							width="32"
							height="32"
							alt=""
							loading="lazy"
						/>
					</a>
				))}
			</div>
		</section>
	);
}
