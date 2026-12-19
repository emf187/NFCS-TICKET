"use client";

import { useRef, useState } from "react";
import { Image as ImageIcon, Loader2, Trash2, Upload, Video } from "lucide-react";
import { createMediaUploadUrl } from "@/app/actions/media";
import { getBrowserSupabase } from "@/lib/supabase/client";

export function MediaField({
  id,
  label,
  value,
  onChange,
  kind,
  hint,
  accept,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (url: string) => void;
  kind: "image" | "video";
  hint?: string;
  accept?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fileName, setFileName] = useState("");

  async function upload(file: File) {
    setError("");
    setBusy(true);
    setFileName(file.name);
    try {
      const ticket = await createMediaUploadUrl({
        fileName: file.name,
        fileType: file.type,
        fileSize: file.size,
        kind,
      });
      if ("error" in ticket) {
        setError(ticket.error);
        return;
      }
      const supabase = getBrowserSupabase();
      if (!supabase) {
        setError("Storage is not configured in the browser.");
        return;
      }
      const { error: uploadError } = await supabase.storage
        .from("media")
        .uploadToSignedUrl(ticket.path, ticket.token, file, {
          contentType: file.type,
          upsert: false,
        });
      if (uploadError) {
        setError("The upload failed. Check the file size and try again.");
        return;
      }
      onChange(ticket.publicUrl);
    } catch {
      setError("The upload was interrupted. Try again.");
    } finally {
      setBusy(false);
      setFileName("");
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const isRemote = /^https?:\/\//.test(value);

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="field-label !mb-0">
          {label}
        </label>
        <span className="inline-flex items-center gap-1.5 font-mono text-[7px] uppercase tracking-[0.14em] text-ash">
          {kind === "video" ? (
            <Video className="h-3 w-3 text-blood" aria-hidden />
          ) : (
            <ImageIcon className="h-3 w-3 text-blood" aria-hidden />
          )}
          {kind === "video" ? "MP4 / WebM / MOV · 200 MB" : "JPG / PNG / WebP / AVIF · 12 MB"}
        </span>
      </div>

      <div className="mt-2 flex gap-2">
        <input
          id={id}
          type="text"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={kind === "video" ? "https://… or /media/video.mp4" : "https://… or /media/image.jpg"}
          className="field font-mono text-[11px]"
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="inline-flex shrink-0 items-center gap-2 border border-white/20 px-3.5 font-mono text-[8px] uppercase tracking-[0.14em] text-bone/75 transition-colors hover:border-blood hover:text-bone disabled:opacity-50"
        >
          {busy ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Uploading
            </>
          ) : (
            <>
              <Upload className="h-3.5 w-3.5" aria-hidden /> Upload
            </>
          )}
        </button>
        {value ? (
          <button
            type="button"
            onClick={() => onChange("")}
            className="inline-flex h-[46px] w-[46px] shrink-0 items-center justify-center border border-white/15 text-ash transition-colors hover:border-blood hover:text-blood"
            aria-label={`Clear ${label}`}
            title="Clear this field (the site falls back to its default)"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden />
          </button>
        ) : null}
        <input
          ref={inputRef}
          type="file"
          accept={accept ?? (kind === "video" ? "video/mp4,video/webm,video/quicktime" : "image/jpeg,image/png,image/webp,image/avif")}
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void upload(file);
          }}
        />
      </div>

      {busy && fileName ? (
        <p className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-ash">
          Uploading {fileName}…
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-1.5 border-l-2 border-blood bg-blood/10 px-2.5 py-1.5 text-[10px] text-bone/80">
          {error}
        </p>
      ) : null}
      {hint ? <p className="mt-1.5 text-[10px] leading-relaxed text-ash">{hint}</p> : null}

      {value ? (
        <div className="mt-2 overflow-hidden border border-white/10 bg-ink">
          {kind === "video" ? (
            <video
              key={value}
              src={value}
              controls
              preload="metadata"
              className="max-h-56 w-full bg-black"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={value}
              src={value}
              alt=""
              loading="lazy"
              decoding="async"
              className="max-h-48 w-full object-cover"
              onError={(event) => {
                event.currentTarget.style.display = "none";
              }}
            />
          )}
          <p className="truncate border-t border-white/10 px-2.5 py-1.5 font-mono text-[8px] tracking-[0.04em] text-ash">
            {isRemote ? "Supabase / remote asset" : "Bundled site asset"} · {value}
          </p>
        </div>
      ) : (
        <div className="mt-2 flex items-center justify-center border border-dashed border-white/12 px-4 py-6 text-center">
          <p className="text-[10px] leading-relaxed text-ash">
            Nothing selected — the public page uses its built-in default.
          </p>
        </div>
      )}
    </div>
  );
}
