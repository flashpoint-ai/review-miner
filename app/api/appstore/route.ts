import { fetchAppStore, gapNote, parseAppId } from "@/lib/appstore.ts";

export const maxDuration = 60;

/** GET /api/appstore?app=<App Store link or id>. The browser can't call Apple's feed itself. */
export async function GET(request: Request) {
  const app = parseAppId(new URL(request.url).searchParams.get("app") ?? "");
  if (!app) return Response.json({ error: "Paste an App Store link, like https://apps.apple.com/us/app/name/id123456789." }, { status: 400 });
  try {
    const { name, reviews, missing } = await fetchAppStore(app.id, app.country);
    return Response.json({ name, reviews, notes: gapNote(missing) });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Couldn't reach the App Store." }, { status: 502 });
  }
}
