import { Directory, File, Paths } from "expo-file-system";
import type { OutboxEntry } from "./outbox.types";

/**
 * Labels on their way live in the app's own storage, not the cache the
 * camera writes to: the system may clear the cache when space runs low,
 * and an unsent label must survive until it's sent or dropped.
 */
const root = () => new Directory(Paths.document, "outbox");
const index = () => new File(root(), "index.json");

/** The saved list, or nothing if there's none (or it can't be read). */
export function readOutbox(): OutboxEntry[] {
  try {
    const file = index();
    if (!file.exists) {
      return [];
    }
    const saved: unknown = JSON.parse(file.textSync());
    return Array.isArray(saved) ? (saved as OutboxEntry[]) : [];
  } catch (error) {
    console.warn("outbox: couldn't read the saved list", error);
    return [];
  }
}

export function writeOutbox(entries: readonly OutboxEntry[]): void {
  try {
    root().create({ intermediates: true, idempotent: true });
    index().write(JSON.stringify(entries));
  } catch (error) {
    console.warn("outbox: couldn't save the list", error);
  }
}

/**
 * Copies the camera's photos into this label's own folder, then deletes the
 * camera's: if a copy fails, the originals are all still there to send.
 */
export function keepPhotos(id: string, uris: readonly string[]): string[] {
  const folder = new Directory(root(), id);
  folder.create({ intermediates: true, idempotent: true });
  const kept = uris.map((uri, i) => {
    const copy = new File(folder, `${i}.jpg`);
    new File(uri).copySync(copy);
    return copy.uri;
  });
  uris.forEach(deleteFile);
  return kept;
}

/** Every label's photos and the list: a deleted account leaves nothing. */
export function deleteOutbox(): void {
  try {
    const folder = root();
    if (folder.exists) {
      folder.delete();
    }
  } catch (error) {
    console.warn("outbox: couldn't clear", error);
  }
}

/** Once sent: only the first photo stays, for its row. */
export function keepFirstPhoto(photos: readonly string[]): string[] {
  for (const uri of photos.slice(1)) {
    deleteFile(uri);
  }
  return photos.slice(0, 1);
}

export function deletePhotos(id: string): void {
  try {
    const folder = new Directory(root(), id);
    if (folder.exists) {
      folder.delete();
    }
  } catch (error) {
    console.warn("outbox: couldn't delete photos", error);
  }
}

/** Folders left behind by labels that are no longer listed. */
export function deleteStrayPhotos(ids: ReadonlySet<string>): void {
  try {
    const folder = root();
    if (!folder.exists) {
      return;
    }
    for (const item of folder.list()) {
      if (item instanceof Directory && !ids.has(item.name)) {
        item.delete();
      }
    }
  } catch (error) {
    console.warn("outbox: couldn't tidy photos", error);
  }
}

function deleteFile(uri: string): void {
  try {
    const file = new File(uri);
    if (file.exists) {
      file.delete();
    }
  } catch (error) {
    console.warn("outbox: couldn't delete a photo", error);
  }
}
