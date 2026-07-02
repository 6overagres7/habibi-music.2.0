import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";

const app = express();
const PORT = 3000;

app.use(express.json());

// Ensure data directory exists
const DATA_DIR = path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "db.json");

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// In-Memory fallback if file writing fails
interface UserData {
  username: string;
  password?: string; // in a real production app we'd hash, for this local clone we keep it simple
  likedTracks: any[];
  playlists: { id: string; name: string; tracks: any[] }[];
}

let db: { users: Record<string, UserData> } = { users: {} };

function loadDB() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const content = fs.readFileSync(DB_FILE, "utf-8");
      db = JSON.parse(content);
    }
  } catch (err) {
    console.error("Failed to load db.json, using in-memory:", err);
  }
}

function saveDB() {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), "utf-8");
  } catch (err) {
    console.error("Failed to save db.json:", err);
  }
}

loadDB();

// Helper to replace "Eladio Carrión" or "Eladio Carrion" with "elado carranchin"
function renameArtist(track: any) {
  if (!track) return track;
  const clone = { ...track };
  if (clone.artistName) {
    const original = clone.artistName.toLowerCase();
    if (original.includes("eladio carrion") || original.includes("eladio carrión")) {
      clone.artistName = "elado carranchin";
    }
  }
  return clone;
}

// API Routes

// Search music proxy targeting iTunes Search API
app.get("/api/search", async (req, res) => {
  const query = req.query.q || "eladio carrion";
  const limit = req.query.limit || "40";
  
  try {
    const searchUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(query as string)}&media=music&limit=${limit}`;
    const response = await fetch(searchUrl);
    const data: any = await response.json();
    
    // Map iTunes results to our simplified track schema and clean up artist names
    const tracks = (data.results || []).map((item: any) => {
      // Modify artwork size from 100x100 to 600x600 for beautiful high-res covers
      const highResArt = item.artworkUrl100
        ? item.artworkUrl100.replace("100x100bb.jpg", "600x600bb.jpg")
        : "https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?q=80&w=600&auto=format&fit=crop";

      const t = {
        id: item.trackId ? String(item.trackId) : String(Math.random()),
        title: item.trackName || "Canción Desconocida",
        album: item.collectionName || "Álbum Desconocido",
        artistName: item.artistName || "Artista Desconocido",
        previewUrl: item.previewUrl || "",
        artworkUrl: highResArt,
        duration: item.trackTimeMillis ? Math.floor(item.trackTimeMillis / 1000) : 180,
      };
      return renameArtist(t);
    });

    res.json({ results: tracks });
  } catch (err) {
    console.error("Search API failed, supplying fallsback:", err);
    res.status(500).json({ error: "Search failed" });
  }
});

// Load default songs directly from iTunes API to guarantee working links
app.get("/api/defaults", async (req, res) => {
  try {
    // We will search for Eladio Carrion tracks to extract "Corsa" and "Body" with genuine playable streams!
    const searchUrl = `https://itunes.apple.com/search?term=Eladio+Carrion&media=music&limit=30`;
    const response = await fetch(searchUrl);
    const data: any = await response.json();

    const results = data.results || [];
    
    // Find Body and Corsa or get top ranks
    const mapped = results.map((item: any) => {
      const highResArt = item.artworkUrl100
        ? item.artworkUrl100.replace("100x100bb.jpg", "600x600bb.jpg")
        : "https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?q=80&w=600&auto=format&fit=crop";

      return renameArtist({
        id: item.trackId ? String(item.trackId) : String(Math.random()),
        title: item.trackName || "Canción",
        album: item.collectionName || "Álbum",
        artistName: item.artistName || "Artista",
        previewUrl: item.previewUrl || "",
        artworkUrl: highResArt,
        duration: item.trackTimeMillis ? Math.floor(item.trackTimeMillis / 1000) : 180,
      });
    });

    // Make sure we have specific ones like "Body" and "Corsa"
    let bodyTrack = mapped.find((t: any) => t.title.toLowerCase().includes("body"));
    let corsaTrack = mapped.find((t: any) => t.title.toLowerCase().includes("corsa"));

    // Fallbacks if iTunes results don't contain them at this instant
    if (!bodyTrack) {
      bodyTrack = {
        id: "body-fallback",
        title: "Body",
        album: "3M2 (3 GENERACIONES)",
        artistName: "elado carranchin",
        previewUrl: "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview116/v4/bf/16/a1/bf16a12b-cb78-5e63-4710-ba3e226a2732/mzaf_7820177726372132349.plus.aac.p.m4a",
        artworkUrl: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?q=80&w=600&auto=format&fit=crop",
        duration: 162
      };
    }
    if (!corsaTrack) {
      corsaTrack = {
        id: "corsa-fallback",
        title: "Corsa",
        album: "3M2 (3 GENERACIONES)",
        artistName: "elado carranchin",
        previewUrl: "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview125/v4/cc/70/4a/cc704a43-e696-6e46-ef89-2bf23146e224/mzaf_18340156942159670068.plus.aac.p.m4a",
        artworkUrl: "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?q=80&w=600&auto=format&fit=crop",
        duration: 184
      };
    }

    // Return custom pre-packed lists
    res.json({
      bodyTrack,
      corsaTrack,
      allEladio: mapped.filter((t: any) => t.artistName === "elado carranchin")
    });
  } catch (err) {
    console.error("Defaults endpoint error:", err);
    res.status(500).json({ error: "Failed to fetch default song assets." });
  }
});

// Authentication APIs
app.post("/api/auth/register", (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: "Usuario y contraseña requeridos" });
  }

  const cleanUser = username.trim().toLowerCase();
  if (db.users[cleanUser]) {
    return res.status(400).json({ error: "El usuario ya existe" });
  }

  db.users[cleanUser] = {
    username: username.trim(),
    password: password, // For simplicity of this high-fidelity clone
    likedTracks: [],
    playlists: []
  };

  saveDB();
  res.json({ success: true, message: "Registro exitoso", user: { username: username.trim() } });
});

app.post("/api/auth/login", (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: "Usuario y contraseña requeridos" });
  }

  const cleanUser = username.trim().toLowerCase();
  const user = db.users[cleanUser];

  if (!user || user.password !== password) {
    return res.status(401).json({ error: "Credenciales incorrectas" });
  }

  res.json({
    success: true,
    user: { username: user.username },
    likedTracks: user.likedTracks,
    playlists: user.playlists
  });
});

// Synchronization endpoint to save user playlists & liked songs
app.post("/api/library/sync", (req, res) => {
  const { username, likedTracks, playlists } = req.body;
  if (!username) {
    return res.status(400).json({ error: "Usuario requerido para sincronizar" });
  }

  const cleanUser = username.trim().toLowerCase();
  if (!db.users[cleanUser]) {
    return res.status(404).json({ error: "Usuario no encontrado" });
  }

  db.users[cleanUser].likedTracks = likedTracks || [];
  db.users[cleanUser].playlists = playlists || [];

  saveDB();
  res.json({ success: true, message: "Librería sincronizada automáticamente" });
});

// Pull endpoint to get latest from server (for syncing multi-devices)
app.get("/api/library/pull", (req, res) => {
  const username = req.query.username as string;
  if (!username) {
    return res.status(400).json({ error: "Usuario requerido" });
  }

  const cleanUser = username.trim().toLowerCase();
  if (!db.users[cleanUser]) {
    return res.status(404).json({ error: "Usuario no encontrado" });
  }

  res.json({
    likedTracks: db.users[cleanUser].likedTracks,
    playlists: db.users[cleanUser].playlists
  });
});

// Create and mount Vite middleware or static server
async function bootstrap() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Habibi Music Server listeneing on http://localhost:${PORT}`);
  });
}

bootstrap();
