"use client";

import { ImagePlus } from "lucide-react";
import { type Dispatch, type KeyboardEvent, type SetStateAction, useEffect, useRef, useState } from "react";
import { MAX_PHOTOS, PHOTO_EDGE } from "@/lib/items";
import type { ProductPage } from "@/lib/product-page";
import { fetchPhoto, findPhotos } from "../actions";

/** A saved photo has an id; a new one has a file. */
export type FormPhoto = { src: string } & ({ id: string; file?: never } | { id?: never; file: File });

export const savedPhoto = (id: string): FormPhoto => ({ id, src: `/photos/${id}` });

const newPhoto = (file: File): FormPhoto => ({ file, src: URL.createObjectURL(file) });

// Phone photos are large, so make them smaller before sending them.
async function shrink(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, PHOTO_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No canvas");
  // JPEG has no transparency, which would otherwise turn black.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  if (!blob) throw new Error("Could not encode");
  return new File([blob], "photo.jpg", { type: blob.type });
}

export function PhotoField({
  photos,
  setPhotos,
  busy,
  setBusy,
  onDetails,
  size,
}: {
  photos: FormPhoto[];
  setPhotos: Dispatch<SetStateAction<FormPhoto[]>>;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  onDetails: (details: ProductPage) => void;
  /** Shown sewn onto the cover, as in the catalog. */
  size: string;
}) {
  const [link, setLink] = useState("");
  const [found, setFound] = useState<string[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const room = MAX_PHOTOS - photos.length;
  // An upload after picking can leave room for fewer.
  const chosen = picked.slice(0, room);

  const latest = useRef(photos);
  latest.current = photos;
  useEffect(
    () => () => {
      for (const photo of latest.current) if (photo.file) URL.revokeObjectURL(photo.src);
    },
    [],
  );

  const add = (file: File) => setPhotos((current) => [...current, newPhoto(file)]);

  async function run(action: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await action();
    } catch {
      setError("That didn't work. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  function upload(files: File[]) {
    run(async () => {
      if (files.length > room) setError(`Add up to ${MAX_PHOTOS} photos.`);
      for (const file of files.slice(0, room)) {
        try {
          add(await shrink(file));
        } catch {
          setError(`Couldn't read ${file.name}. Use a JPEG, PNG or WebP image.`);
        }
      }
    });
  }

  async function importPhoto(url: string) {
    const result = await fetchPhoto(url);
    if ("error" in result) {
      setError(result.error);
      return false;
    }
    add(new File([new Uint8Array(result.photo)], "photo.webp", { type: "image/webp" }));
    return true;
  }

  function find() {
    if (!link.trim() || busy) return;
    run(async () => {
      setFound([]);
      setPicked([]);
      const result = await findPhotos(link);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      onDetails(result);
      // With one photo there is nothing to choose.
      if (result.images.length === 1 && room > 0) await importPhoto(result.images[0]);
      else setFound(result.images);
    });
  }

  function addPicked() {
    run(async () => {
      const failed: string[] = [];
      for (const url of chosen) {
        if (!(await importPhoto(url))) failed.push(url);
      }
      // Failed photos stay selected, ready to try again.
      setPicked(failed);
      if (failed.length > 0) {
        setFound((current) => current.filter((url) => failed.includes(url) || !chosen.includes(url)));
        return;
      }
      setFound([]);
      setLink("");
    });
  }

  function findOnEnter(event: KeyboardEvent) {
    if (event.key !== "Enter") return;
    // Enter would otherwise save the item.
    event.preventDefault();
    find();
  }

  function remove(photo: FormPhoto) {
    if (photo.file) URL.revokeObjectURL(photo.src);
    setPhotos((current) => current.filter((other) => other !== photo));
  }

  function toggle(url: string) {
    setPicked(chosen.includes(url) ? chosen.filter((other) => other !== url) : [...chosen, url]);
  }

  return (
    <fieldset className="photos">
      <legend>
        Photos <small>optional, up to {MAX_PHOTOS}</small>
      </legend>

      {photos.length > 0 && (
        <ul className="photo-grid kept">
          {photos.map((photo, index) => (
            <li key={photo.src} className="tile">
              <span className="frame">
                {/* biome-ignore lint/performance/noImgElement: these need the session cookie or are local. */}
                <img src={photo.src} alt={`Number ${index + 1}`} />
                {index === 0 && size && (
                  <span className="label">
                    <span className="hidden">Size </span>
                    {size}
                  </span>
                )}
              </span>
              {index === 0 ? (
                <small>Cover</small>
              ) : (
                <button
                  type="button"
                  className="link"
                  onClick={() => setPhotos((current) => [photo, ...current.filter((other) => other !== photo)])}
                >
                  Make cover
                </button>
              )}
              <button type="button" className="link danger" onClick={() => remove(photo)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      {room > 0 && (
        <>
          {photos.length === 0 ? (
            <button type="button" className="dropzone" disabled={busy} onClick={() => fileInput.current?.click()}>
              <ImagePlus aria-hidden="true" />
              <span className="dropzone-text">Upload photos</span>
            </button>
          ) : (
            <button type="button" className="secondary" disabled={busy} onClick={() => fileInput.current?.click()}>
              Upload more
            </button>
          )}
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
            multiple
            hidden
            onChange={(event) => {
              upload([...(event.target.files ?? [])]);
              event.target.value = "";
            }}
          />
          <div className="link-row">
            <input
              type="text"
              inputMode="url"
              aria-label="Product page or image link"
              placeholder="Product page or image link"
              value={link}
              onChange={(event) => setLink(event.target.value)}
              onKeyDown={findOnEnter}
              autoComplete="off"
            />
            <button type="button" className="secondary" disabled={busy || !link.trim()} onClick={find}>
              Find
            </button>
          </div>
        </>
      )}

      {found.length > 0 && room > 0 && (
        <>
          <ul className="photo-grid">
            {found.map((url, index) => (
              <li key={url} className="tile">
                <button
                  type="button"
                  className="candidate"
                  aria-pressed={chosen.includes(url)}
                  disabled={busy || (!chosen.includes(url) && chosen.length >= room)}
                  onClick={() => toggle(url)}
                >
                  {/* biome-ignore lint/performance/noImgElement: a preview from the shop, not stored yet. */}
                  <img src={url} alt={`Found ${index + 1}`} referrerPolicy="no-referrer" />
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="secondary" disabled={busy || chosen.length === 0} onClick={addPicked}>
            Add selected
          </button>
        </>
      )}

      <p role="status">{busy ? "Loading photos…" : ""}</p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
