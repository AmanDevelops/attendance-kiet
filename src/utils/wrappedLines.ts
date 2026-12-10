// One-liners built on well-known memes. Each user gets a stable pick per slot.
export const WRAPPED_LINES = {
	attendanceHigh: [
		"bhai said “present sir” so often it became a personality trait. 🗿",
		"jalwa hai hamara. 😎",
		"built different. 🗿",
	],
	attendanceMid: [
		"perfectly balanced, as all things should be. 🫰",
		"kabhi kabhi lagta hai apun hi bhagwan hai. 😎",
		"it’s giving just enough. 🤏",
	],
	attendanceLow: [
		"proxy wala dost bhi zyada present hai. 😭🙏",
		"mummy ko mat batana. 🤫",
		"ye sab doglapan hai. 😤",
	],
	adjustedNone: [
		"immune system: nah, I’d win. 🗿",
		"mera immune system Shaktimaan hai. 🦸",
	],
	bunks: [
		"bhai ne bola bunk karne ka, toh karne ka. 😎",
		"risk hai toh ishq hai. 📈",
		"Mogambo khush hua. 😈",
	],
	bunksNone: ["bunk? never heard of her. 💅", "sabse bada khiladi. 🏆"],
	loved: [
		"iss class ke liye toh alarm bhi time pe bajta hai. ⏰",
		"red flag nahi, green flag subject. 💚",
		"teacher ka favourite student? nahi, subject ka. 🫶",
	],
	days: [
		"kuch toh gadbad hai, Daya. 🕵️",
		"tareekh pe tareekh, tareekh pe tareekh. ⚖️",
		"Don ko pakadna mushkil hi nahi, naamumkin hai. 🕶️",
	],
	daysNone: ["aura +1000. 🗿", "main hoon na. 😤"],
	owlSleepy: [
		"first 2 lectures got ‘aaj nahi, kal pakka’ treatment. 😭",
		"9 AM lecture? not in this economy. 💤",
		"paanch minute aur, mummy. 😴",
	],
	owlAwake: [
		"alarm clock ate and left no crumbs. ⏰",
		"early bird? nah, early boss. 🐓",
	],
	spectator: [
		"picture abhi baaki hai, mere dost. 🎬",
		"ye toh bas trailer hai. 🎬",
		"kuch toh log kahenge, logon ka kaam hai kehna. 🎶",
	],
	Caveman: [
		"bro discovered fire before discovering bunk. 🗿",
		"ancient civilisation found: attendance intact. 🏛️",
	],
	"Attendance Trooper": [
		"Sharma ji ka beta spotted. 🤓",
		"mummy ka favourite bachcha confirmed. 🏆",
	],
	"Semester Survivor": [
		"75% dekhte hi: moye moye. 🎻",
		"abhi hum zinda hain. 🫡",
		"bhagwan bharose chal rahi hai life. 🙏",
	],
	"Exam Refugee": [
		"bas kar pagle, rulayega kya? 😭",
		"emotional damage. 💀",
		"ab mera kya hoga? 😰",
	],
} as const satisfies Record<string, readonly string[]>;

export type WrappedLineKey = keyof typeof WRAPPED_LINES;

/** Display names per persona tier. The first entry is the tier's own name. */
export const PERSONA_NAMES = {
	Caveman: [
		"Caveman",
		"Chronically Enrolled",
		"Lecture Leech",
		"Career Student",
		"Hazri Kumar",
	],
	"Attendance Trooper": [
		"Attendance Trooper",
		"Unpaid Faculty Intern",
		"Roll Call Rat",
		"Lecture Lal",
		"Academically Imprisoned",
	],
	"Semester Survivor": ["Semester Survivor", "Proxyless Predator"],
	"Exam Refugee": ["Exam Refugee", "Campus Liability", "Campus Parasite"],
} as const;
