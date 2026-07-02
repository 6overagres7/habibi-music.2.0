import { Track } from "../types";

const DB_NAME = "habibi-music-offline";
const DB_VERSION = 1;
const TRACK_STORE = "tracks";

let dbInstance: IDBDatabase | null = null;

function initDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (dbInstance) return resolve(dbInstance);

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(TRACK_STORE)) {
        db.createObjectStore(TRACK_STORE, { keyPath: "id" });
      }
    };

    request.onsuccess = (event) => {
      dbInstance = (event.target as IDBOpenDBRequest).result;
      resolve(dbInstance);
    };

    request.onerror = (event) => {
      reject((event.target as IDBOpenDBRequest).error);
    };
  });
}

export async function saveTrackOffline(track: Track): Promise<boolean> {
  try {
    const db = await initDB();

    // Fetch the audio and cover image files as Blobs
    const audioPromise = fetch(track.previewUrl, { mode: "cors" })
      .then((res) => {
        if (!res.ok) throw new Error("Audio download failed");
        return res.blob();
      });

    const coverPromise = fetch(track.artworkUrl, { mode: "cors" })
      .then((res) => {
        if (!res.ok) throw new Error("Cover download failed");
        return res.blob();
      })
      .catch(() => null); // Let cover fail silently and use fallback/original url

    const [audioBlob, coverBlob] = await Promise.all([audioPromise, coverPromise]);

    return new Promise((resolve) => {
      const transaction = db.transaction(TRACK_STORE, "readwrite");
      const store = transaction.objectStore(TRACK_STORE);

      const record = {
        ...track,
        audioBlob,
        coverBlob,
        downloadedAt: Date.now(),
      };

      const request = store.put(record);

      request.onsuccess = () => resolve(true);
      request.onerror = () => resolve(false);
    });
  } catch (err) {
    console.error("Error saving track offline:", err);
    return false;
  }
}

export async function getOfflineTrack(trackId: string): Promise<{ audioUrl: string; artworkUrl: string; track: Track } | null> {
  try {
    const db = await initDB();
    return new Promise((resolve) => {
      const transaction = db.transaction(TRACK_STORE, "readonly");
      const store = transaction.objectStore(TRACK_STORE);
      const request = store.get(trackId);

      request.onsuccess = () => {
        const result = request.result;
        if (!result) return resolve(null);

        const audioUrl = URL.createObjectURL(result.audioBlob);
        const artworkUrl = result.coverBlob 
          ? URL.createObjectURL(result.coverBlob) 
          : result.artworkUrl;

        resolve({
          audioUrl,
          artworkUrl,
          track: {
            id: result.id,
            title: result.title,
            album: result.album,
            artistName: result.artistName,
            previewUrl: result.previewUrl,
            artworkUrl: result.artworkUrl,
            duration: result.duration,
            isDownloaded: true,
          }
        });
      };

      request.onerror = () => resolve(null);
    });
  } catch (err) {
    console.error("Error retrieving offline track:", err);
    return null;
  }
}

export async function removeOfflineTrack(trackId: string): Promise<boolean> {
  try {
    const db = await initDB();
    return new Promise((resolve) => {
      const transaction = db.transaction(TRACK_STORE, "readwrite");
      const store = transaction.objectStore(TRACK_STORE);
      const request = store.delete(trackId);

      request.onsuccess = () => resolve(true);
      request.onerror = () => resolve(false);
    });
  } catch (err) {
    console.error("Error removing offline track:", err);
    return false;
  }
}

export async function getDownloadedTrackIds(): Promise<string[]> {
  try {
    const db = await initDB();
    return new Promise((resolve) => {
      const transaction = db.transaction(TRACK_STORE, "readonly");
      const store = transaction.objectStore(TRACK_STORE);
      const request = store.getAllKeys();

      request.onsuccess = () => {
        resolve((request.result as string[]) || []);
      };
      request.onerror = () => resolve([]);
    });
  } catch (err) {
    console.error("Error getting downloaded track ids:", err);
    return [];
  }
}

export async function getDownloadedTracks(): Promise<Track[]> {
  try {
    const db = await initDB();
    return new Promise((resolve) => {
      const transaction = db.transaction(TRACK_STORE, "readonly");
      const store = transaction.objectStore(TRACK_STORE);
      const request = store.getAll();

      request.onsuccess = () => {
        const results = request.result || [];
        const mapped = results.map((item: any) => ({
          id: item.id,
          title: item.title,
          album: item.album,
          artistName: item.artistName,
          previewUrl: item.previewUrl,
          artworkUrl: item.coverBlob ? URL.createObjectURL(item.coverBlob) : item.artworkUrl,
          duration: item.duration,
          isDownloaded: true,
        }));
        resolve(mapped);
      };
      request.onerror = () => resolve([]);
    });
  } catch (err) {
    console.error("Error getting downloaded tracks:", err);
    return [];
  }
}
