import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireStaffApiSession } from "@/lib/requireStaffSession";
import { getCorrelationId } from "@/lib/request-correlation";

// The source asset is intentionally served through the admin origin so the
// The unified web app serves this admin asset without coupling it to a separate storefront runtime.
export const runtime = "nodejs";

const avatarDirectory = path.join(
  process.cwd(),
  "..",
  "..",
  "public",
  "avatar",
  "Flat Assets",
  "Flat Assets",
  "Templates",
  "Bust",
);

const avatarFilesPromise = readdir(avatarDirectory)
  .then((files) => files.filter((file) => /\.(png|svg)$/i.test(file)).sort())
  .catch(() => [] as string[]);

function fallbackAvatarSvg(seed: string) {
  const hue = hashSeed(seed) % 360;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" role="img" aria-label="Profile avatar"><rect width="96" height="96" rx="24" fill="hsl(${hue} 55% 42%)"/><circle cx="48" cy="36" r="16" fill="white" fill-opacity=".92"/><path d="M20 80c3-16 14-24 28-24s25 8 28 24" fill="white" fill-opacity=".92"/></svg>`;
}

function hashSeed(seed: string) {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash;
}

export async function GET(request: Request) {
  const correlationId = getCorrelationId(request);
  const auth = await requireStaffApiSession("content:read");
  if (!auth.ok) return auth.response;
  try {
    const files = await avatarFilesPromise;
    const seed = new URL(request.url).searchParams.get("seed")?.trim() || "staff";
    if (files.length === 0) {
      return new NextResponse(fallbackAvatarSvg(seed), {
        headers: {
          "Content-Type": "image/svg+xml",
          "Cache-Control": "public, max-age=86400, immutable",
          "x-request-id": correlationId,
        },
      });
    }
    const fileName = files[hashSeed(seed) % files.length];
    const file = await readFile(path.join(avatarDirectory, fileName));
    const contentType = fileName.toLowerCase().endsWith(".svg") ? "image/svg+xml" : "image/png";
    return new NextResponse(file, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400, immutable",
        "x-request-id": correlationId,
      },
    });
  } catch {
    const seed = new URL(request.url).searchParams.get("seed")?.trim() || "staff";
    return new NextResponse(fallbackAvatarSvg(seed), {
      headers: {
        "Content-Type": "image/svg+xml",
        "Cache-Control": "public, max-age=86400, immutable",
        "x-request-id": correlationId,
      },
    });
  }
}
