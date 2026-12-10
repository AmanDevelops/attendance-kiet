import { LIVE_URL, PROXY_URL } from "../types/constants";
import { formatAuthHeader } from "../types/utils";
import { parseSharedWrapped, type SharedWrapped } from "./wrappedShare";

// Share links live on our proxy, never on CyberVidya itself. Builds without
// VITE_PROXY_URL (e.g. local dev) fall back to CyberVidya, so use the hosted
// proxy there instead.
const SHARE_BASE =
	PROXY_URL === LIVE_URL ? "https://cybervidya.amanpal.tech" : PROXY_URL;
const SHARE_ENDPOINT = `${SHARE_BASE}/wrapped/shares`;

async function errorMessage(response: Response): Promise<string> {
	try {
		const body = (await response.json()) as { error?: unknown };
		if (typeof body.error === "string") return body.error;
	} catch {
		// Fall through to the generic message.
	}
	return "Couldn't share right now. Try again.";
}

export async function createShare(
	token: string,
	shared: SharedWrapped,
): Promise<string> {
	const response = await fetch(SHARE_ENDPOINT, {
		method: "POST",
		headers: {
			Authorization: formatAuthHeader(token),
			"Content-Type": "application/json",
		},
		body: JSON.stringify(shared),
	});
	if (!response.ok) throw new Error(await errorMessage(response));
	const { id } = (await response.json()) as { id?: unknown };
	if (typeof id !== "string") throw new Error("Couldn't share right now.");
	return id;
}

export async function fetchShare(id: string, signal?: AbortSignal) {
	const response = await fetch(`${SHARE_ENDPOINT}/${encodeURIComponent(id)}`, {
		signal,
	});
	if (!response.ok) throw new Error(await errorMessage(response));
	const parsed = parseSharedWrapped(await response.json());
	if (!parsed) throw new Error("This Wrapped link is broken.");
	return parsed;
}
