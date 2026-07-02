export interface Track {
  id: string;
  title: string;
  album: string;
  artistName: string;
  previewUrl: string;
  artworkUrl: string;
  duration: number; // in seconds
  isDownloaded?: boolean;
  downloadData?: string; // base64 or blob URL cached in IndexedDB
}

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  tracks: Track[];
}

export interface User {
  username: string;
}
