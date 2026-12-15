"use server";

import { randomUUID } from "node:crypto";
import { getAuthSession } from "@/lib/auth";
import { env, isSupabaseConfigured } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAudit } from "@/lib/audit";

const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

const VIDEO_TYPES: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

export interface MediaUploadTicket {
  path: string;
  token: string;
  publicUrl: string;
}

export interface MediaUploadError {
  error: string;
}

export async function createMediaUploadUrl(input: {
  fileName: string;
  fileType: string;
  fileSize: number;
  kind: "image" | "video";
}): Promise<MediaUploadTicket | MediaUploadError> {
  const session = await getAuthSession();
  if (!session || session.profile.role !== "admin") {
    return { error: "Administrator access required." };
  }
  if (!isSupabaseConfigured) {
    return { error: "Supabase Storage is not configured yet." };
  }

  const map = input.kind === "video" ? VIDEO_TYPES : IMAGE_TYPES;
  const extension = map[input.fileType];
  if (!extension) {
    return {
      error:
        input.kind === "video"
          ? "Upload MP4, WebM or MOV video."
          : "Upload a JPG, PNG, WebP or AVIF image.",
    };
  }
  const maxBytes = input.kind === "video" ? 200 * 1024 * 1024 : 12 * 1024 * 1024;
  if (!Number.isFinite(input.fileSize) || input.fileSize <= 0) {
    return { error: "The file is empty." };
  }
  if (input.fileSize > maxBytes) {
    return {
      error:
        input.kind === "video"
          ? "Video must be under 200 MB. Compress it before uploading."
          : "Image must be under 12 MB.",
    };
  }

  const admin = createAdminClient();
  if (!admin) return { error: "Storage is not configured." };

  const now = new Date();
  const folder = `uploads/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const path = `${folder}/${randomUUID()}.${extension}`;

  const { data, error } = await admin.storage.from("media").createSignedUploadUrl(path);
  if (error || !data) {
    return { error: "Could not create an upload slot. Try again." };
  }

  const { data: publicData } = admin.storage.from("media").getPublicUrl(path);
  const publicUrl = publicData.publicUrl || `${env.supabaseUrl}/storage/v1/object/public/media/${path}`;

  await writeAudit({
    actorId: session.profile.id,
    action: "media.upload_signed",
    entity: "media",
    entityId: path,
    metadata: { kind: input.kind, bytes: input.fileSize, type: input.fileType },
  });

  return { path, token: data.token, publicUrl };
}

export async function deleteMediaAsset(path: string): Promise<{ ok: boolean; error?: string }> {
  const session = await getAuthSession();
  if (!session || session.profile.role !== "admin") {
    return { ok: false, error: "Administrator access required." };
  }
  if (!path.startsWith("uploads/")) {
    return { ok: false, error: "Only uploaded media can be deleted." };
  }
  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "Storage is not configured." };

  const { error } = await admin.storage.from("media").remove([path]);
  if (error) return { ok: false, error: "Could not delete the file." };

  await writeAudit({
    actorId: session.profile.id,
    action: "media.deleted",
    entity: "media",
    entityId: path,
  });
  return { ok: true };
}
