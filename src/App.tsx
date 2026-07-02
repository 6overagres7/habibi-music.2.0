import React, { useState, useEffect, useRef } from "react";
import {
  Play,
  Pause,
  SkipForward,
  SkipBack,
  Volume2,
  VolumeX,
  Search,
  Heart,
  Download,
  User,
  Music,
  Plus,
  ListMusic,
  LogOut,
  FolderHeart,
  Loader,
  Check,
  Trash2,
  Home,
  Wifi,
  WifiOff,
  UserCheck,
  Disc,
  ListChecks,
  ChevronRight,
  Maximize2,
  Minimize2,
  Smartphone,
  Info
} from "lucide-react";
import { Track, Playlist, User as UserType } from "./types";
import AuthModal from "./components/AuthModal";
import {
  saveTrackOffline,
  getOfflineTrack,
  removeOfflineTrack,
  getDownloadedTrackIds,
  getDownloadedTracks
} from "./utils/offlineDb";

export default function App() {
  // Authentication & Sync State
  const [user, setUser] = useState<UserType | null>(() => {
    const saved = localStorage.getItem("habibi_user");
    return saved ? JSON.parse(saved) : null;
  });
  const [likedTracks, setLikedTracks] = useState<Track[]>(() => {
    const saved = localStorage.getItem("habibi_liked_tracks");
    return saved ? JSON.parse(saved) : [];
  });
  const [playlists, setPlaylists] = useState<Playlist[]>(() => {
    const saved = localStorage.getItem("habibi_playlists");
    return saved ? JSON.parse(saved) : [];
  });
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [syncStatus, setSyncStatus] = useState<"idle" | "syncing" | "synced" | "error">("idle");

  // Playback Engine State
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [queue, setQueue] = useState<Track[]>([]);
  const [currentQueueIndex, setCurrentQueueIndex] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [prevVolume, setPrevVolume] = useState(0.8);
  const [isMuted, setIsMuted] = useState(false);
  const [repeatMode, setRepeatMode] = useState<"none" | "one" | "all">("all");
  const [shuffleMode, setShuffleMode] = useState(false);

  // Audio Ref
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Connection mode (Online vs Offline Manual Switch)
  const [isOnline, setIsOnline] = useState(true);
  const [isOfflineModeToggle, setIsOfflineModeToggle] = useState(false);

  // Search Engine State
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Default collections supplied by Server
  const [eladioPlaylist, setEladioPlaylist] = useState<Playlist | null>(null);
  const [defaultSongs, setDefaultSongs] = useState<Track[]>([]);
  const [bodySongTrack, setBodySongTrack] = useState<Track | null>(null);

  // Current interface navigation
  const [activeTab, setActiveTab] = useState<"inicio" | "buscar" | "favoritos" | "descargas" | "playlists-view">("inicio");
  const [selectedPlaylist, setSelectedPlaylist] = useState<Playlist | null>(null);

  // Download Tracker State
  const [downloadedIds, setDownloadedIds] = useState<string[]>([]);
  const [downloadProgress, setDownloadProgress] = useState<Record<string, "idle" | "downloading" | "success" | "error">>({});

  // Browser Autoplay Overlay Assist
  const [showAutoplayOverlay, setShowAutoplayOverlay] = useState(true);
  const [audioPermissionGranted, setAudioPermissionGranted] = useState(false);

  // Visual panel expansion
  const [isCoverExpanded, setIsCoverExpanded] = useState(false);

  // Notification Banner
  const [notification, setNotification] = useState<{ message: string; type: "success" | "info" | "gold" } | null>(null);

  // Helper to trigger custom on-screen notification
  const showNotification = (message: string, type: "success" | "info" | "gold" = "gold") => {
    setNotification({ message, type });
    setTimeout(() => {
      setNotification((curr) => curr?.message === message ? null : curr);
    }, 4000);
  };

  // Sync state helper to Server
  const triggerServerSync = async (updatedLiked: Track[], updatedPlaylists: Playlist[]) => {
    if (!user) return;
    setSyncStatus("syncing");
    try {
      const response = await fetch("/api/library/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: user.username,
          likedTracks: updatedLiked,
          playlists: updatedPlaylists
        })
      });
      if (response.ok) {
        setSyncStatus("synced");
        setTimeout(() => setSyncStatus("idle"), 2500);
      } else {
        setSyncStatus("error");
      }
    } catch (err) {
      console.error("Auto Sync failed:", err);
      setSyncStatus("error");
    }
  };

  // Pull latest updates from Server (Sincronización multi-dispositivo)
  const pullServerLibrary = async (targetUser: UserType) => {
    setSyncStatus("syncing");
    try {
      const res = await fetch(`/api/library/pull?username=${encodeURIComponent(targetUser.username)}`);
      if (res.ok) {
        const data = await res.json();
        setLikedTracks(data.likedTracks || []);
        setPlaylists(data.playlists || []);
        localStorage.setItem("habibi_liked_tracks", JSON.stringify(data.likedTracks || []));
        localStorage.setItem("habibi_playlists", JSON.stringify(data.playlists || []));
        setSyncStatus("synced");
        showNotification("¡Dispositivo sincronizado con tu cuenta dorada!", "success");
        setTimeout(() => setSyncStatus("idle"), 2500);
      }
    } catch (err) {
      console.error("Failed to pull:", err);
      setSyncStatus("error");
    }
  };

  // Detect internet connection and load downloaded list
  useEffect(() => {
    const checkNetwork = () => {
      setIsOnline(navigator.onLine);
    };
    window.addEventListener("online", checkNetwork);
    window.addEventListener("offline", checkNetwork);
    checkNetwork();

    // Load downloaded IDs from IndexedDB
    const loadDownloads = async () => {
      const ids = await getDownloadedTrackIds();
      setDownloadedIds(ids);
    };
    loadDownloads();

    return () => {
      window.removeEventListener("online", checkNetwork);
      window.removeEventListener("offline", checkNetwork);
    };
  }, []);

  // Sync state changes in downloaded list
  const refreshDownloadedList = async () => {
    const ids = await getDownloadedTrackIds();
    setDownloadedIds(ids);
  };

  // On Login success
  const handleAuthSuccess = (username: string, serverLiked: any[], serverPlaylists: any[]) => {
    const loggedUser = { username };
    setUser(loggedUser);
    localStorage.setItem("habibi_user", JSON.stringify(loggedUser));

    setLikedTracks(serverLiked);
    setPlaylists(serverPlaylists);
    localStorage.setItem("habibi_liked_tracks", JSON.stringify(serverLiked));
    localStorage.setItem("habibi_playlists", JSON.stringify(serverPlaylists));

    showNotification(`¡Bienvenido de vuelta, ${username}!`, "success");
  };

  // Logout
  const handleLogout = () => {
    setUser(null);
    setLikedTracks([]);
    setPlaylists([]);
    localStorage.removeItem("habibi_user");
    localStorage.removeItem("habibi_liked_tracks");
    localStorage.removeItem("habibi_playlists");
    showNotification("Sesión cerrada", "info");
  };

  // Fetch default playlist and tracks on component mount
  useEffect(() => {
    async function loadDefaults() {
      try {
        const res = await fetch("/api/defaults");
        if (!res.ok) throw new Error("Could not load default songs from server API");
        const data = await res.json();

        // Server returns corsaTrack, bodyTrack, and allEladio
        const { bodyTrack, corsaTrack, allEladio } = data;

        setBodySongTrack(bodyTrack);

        // Pre-create the Eladio Carrion Gold Playlist with corsa as requested
        const listName = "corsa - eladio carrion";
        const customEladioPlaylist: Playlist = {
          id: "playlist-corsa-eladio",
          name: listName,
          description: "La selección exclusiva del rey del trap en su versión dorada.",
          tracks: [corsaTrack, bodyTrack, ...(allEladio || []).filter((t: any) => t.id !== corsaTrack.id && t.id !== bodyTrack.id)].slice(0, 8)
        };

        setEladioPlaylist(customEladioPlaylist);
        setDefaultSongs([bodyTrack, corsaTrack, ...(allEladio || []).slice(0, 10)]);

        // Always set the starting track to "body - eladio carrion" (under elado carranchin)
        setCurrentTrack(bodyTrack);
        setQueue([bodyTrack, corsaTrack, ...(allEladio || []).slice(0, 10)]);
        setCurrentQueueIndex(0);
      } catch (err) {
        console.error("Error setting up defaults:", err);
        // Fallbacks
        const fallbackBody: Track = {
          id: "body-fallback",
          title: "Body",
          album: "3M2 (3 GENERACIONES)",
          artistName: "elado carranchin",
          previewUrl: "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview116/v4/bf/16/a1/bf16a12b-cb78-5e63-4710-ba3e226a2732/mzaf_7820177726372132349.plus.aac.p.m4a",
          artworkUrl: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?q=80&w=600&auto=format&fit=crop",
          duration: 162
        };

        const fallbackCorsa: Track = {
          id: "corsa-fallback",
          title: "Corsa",
          album: "3M2 (3 GENERACIONES)",
          artistName: "elado carranchin",
          previewUrl: "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview125/v4/cc/70/4a/cc704a43-e696-6e46-ef89-2bf23146e224/mzaf_18340156942159670068.plus.aac.p.m4a",
          artworkUrl: "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?q=80&w=600&auto=format&fit=crop",
          duration: 184
        };

        setBodySongTrack(fallbackBody);
        const customEladioPlaylist: Playlist = {
          id: "playlist-corsa-eladio",
          name: "corsa - eladio carrion",
          description: "La versión dorada definitiva.",
          tracks: [fallbackCorsa, fallbackBody]
        };

        setEladioPlaylist(customEladioPlaylist);
        setDefaultSongs([fallbackBody, fallbackCorsa]);
        setCurrentTrack(fallbackBody);
        setQueue([fallbackBody, fallbackCorsa]);
        setCurrentQueueIndex(0);
      }
    }

    loadDefaults();
  }, []);

  // Manage HTM5 Audio logic
  useEffect(() => {
    // Create new audio element if not present
    if (!audioRef.current) {
      audioRef.current = new Audio();
    }

    const audio = audioRef.current;

    const onTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
    };

    const onDurationChange = () => {
      setDuration(audio.duration || 0);
    };

    const onEnded = () => {
      handleSkipForward();
    };

    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("durationchange", onDurationChange);
    audio.addEventListener("ended", onEnded);

    return () => {
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("durationchange", onDurationChange);
      audio.removeEventListener("ended", onEnded);
    };
  }, [queue, currentQueueIndex, repeatMode]);

  // Audio source binder when currentTrack or online/offline status shifts
  useEffect(() => {
    const bindAudioSource = async () => {
      if (!currentTrack || !audioRef.current) return;
      const audio = audioRef.current;

      try {
        const isOffline = !isOnline || isOfflineModeToggle;
        let playUrl = currentTrack.previewUrl;

        // In Offline mode, try reading from IndexedDB
        if (isOffline || downloadedIds.includes(currentTrack.id)) {
          const offlineData = await getOfflineTrack(currentTrack.id);
          if (offlineData) {
            playUrl = offlineData.audioUrl;
          } else if (isOffline) {
            // Cannot play online and no offline version exists! Say it
            showNotification(`'${currentTrack.title}' no está disponible sin conexión. Descárgala primero.`, "info");
            setIsPlaying(false);
            audio.pause();
            return;
          }
        }

        const wasPlaying = isPlaying;
        audio.src = playUrl;
        audio.volume = isMuted ? 0 : volume;
        audio.load();

        if (wasPlaying && audioPermissionGranted) {
          audio.play().catch((err) => {
            console.error("Autoplay rejected:", err);
            setIsPlaying(false);
          });
        }
      } catch (err) {
        console.error("Audio src bind error:", err);
      }
    };

    bindAudioSource();
  }, [currentTrack, isOnline, isOfflineModeToggle]);

  // Sync state betweenisPlaying react state and audio element play/pause APIs
  useEffect(() => {
    if (!audioRef.current || !currentTrack) return;
    const audio = audioRef.current;

    if (isPlaying) {
      if (audio.src) {
        audio.play().catch((err) => {
          console.error("Play failed:", err);
          setIsPlaying(false);
        });
      }
    } else {
      audio.pause();
    }
  }, [isPlaying]);

  // Sync active play volume
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  // Playback Operations

  const handlePlayPause = () => {
    // If we haven't granted permission yet, this acts as the user interaction cue
    if (!audioPermissionGranted) {
      setAudioPermissionGranted(true);
      setShowAutoplayOverlay(false);
    }
    setIsPlaying(!isPlaying);
  };

  const handleTrackSelection = (track: Track, tracksContext: Track[] = []) => {
    if (!audioPermissionGranted) {
      setAudioPermissionGranted(true);
      setShowAutoplayOverlay(false);
    }

    // Set active queue
    if (tracksContext.length > 0) {
      setQueue(tracksContext);
      const index = tracksContext.findIndex((t) => t.id === track.id);
      setCurrentQueueIndex(index >= 0 ? index : 0);
    } else if (!queue.some((q) => q.id === track.id)) {
      setQueue([track, ...queue]);
      setCurrentQueueIndex(0);
    } else {
      const index = queue.findIndex((q) => q.id === track.id);
      setCurrentQueueIndex(index >= 0 ? index : 0);
    }

    setCurrentTrack(track);
    setIsPlaying(true);
  };

  const handleSkipForward = () => {
    if (queue.length === 0) return;
    let nextIndex = currentQueueIndex + 1;

    if (repeatMode === "one") {
      // Keep playing the same
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch(() => {});
      }
      return;
    }

    if (shuffleMode) {
      nextIndex = Math.floor(Math.random() * queue.length);
    } else if (nextIndex >= queue.length) {
      nextIndex = repeatMode === "all" ? 0 : queue.length - 1;
      if (repeatMode !== "all" && nextIndex === queue.length - 1) {
        // stop at final
        setIsPlaying(false);
        return;
      }
    }

    setCurrentQueueIndex(nextIndex);
    setCurrentTrack(queue[nextIndex]);
    setIsPlaying(true);
  };

  const handleSkipBack = () => {
    if (queue.length === 0) return;
    let prevIndex = currentQueueIndex - 1;

    if (audioRef.current && audioRef.current.currentTime > 3) {
      audioRef.current.currentTime = 0;
      return;
    }

    if (shuffleMode) {
      prevIndex = Math.floor(Math.random() * queue.length);
    } else if (prevIndex < 0) {
      prevIndex = repeatMode === "all" ? queue.length - 1 : 0;
    }

    setCurrentQueueIndex(prevIndex);
    setCurrentTrack(queue[prevIndex]);
    setIsPlaying(true);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setCurrentTime(val);
    if (audioRef.current) {
      audioRef.current.currentTime = val;
    }
  };

  const handleVolume = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    if (val > 0) {
      setIsMuted(false);
    }
  };

  const toggleMute = () => {
    if (isMuted) {
      setIsMuted(false);
      setVolume(prevVolume);
    } else {
      setPrevVolume(volume);
      setIsMuted(true);
      setVolume(0);
    }
  };

  // Music search core
  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    if (!isOnline && !isOfflineModeToggle) {
      setSearchError("No puedes buscar en la nube en modo offline. Revisa tu internet o desactiva el modo offline.");
      return;
    }

    setIsSearching(true);
    setSearchError(null);

    try {
      const response = await fetch(`/api/search?q=${encodeURIComponent(searchQuery)}`);
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Fallo la búsqueda");
      }
      setSearchResults(data.results || []);
      if (data.results.length === 0) {
        setSearchError("No se encontraron resultados en los servidores de la nube. Intenta hoy con otro artista.");
      }
    } catch (err: any) {
      console.error(err);
      setSearchError("Error de red al conectar con Habibi Server.");
    } finally {
      setIsSearching(false);
    }
  };

  // Like operations
  const handleLikeToggle = (track: Track) => {
    let updated: Track[];
    const index = likedTracks.findIndex((t) => t.id === track.id);
    if (index >= 0) {
      updated = likedTracks.filter((t) => t.id !== track.id);
      showNotification(`Quitada de Favoritas`, "info");
    } else {
      updated = [...likedTracks, track];
      showNotification(`¡Añadido a tus canciones doradas!`, "success");
    }

    setLikedTracks(updated);
    localStorage.setItem("habibi_liked_tracks", JSON.stringify(updated));

    if (user) {
      triggerServerSync(updated, playlists);
    }
  };

  // Download core logic
  const handleDownload = async (track: Track) => {
    setDownloadProgress((prev) => ({ ...prev, [track.id]: "downloading" }));
    showNotification(`Descargando '${track.title}' para Modo Offline...`, "gold");

    try {
      const ok = await saveTrackOffline(track);
      if (ok) {
        setDownloadProgress((prev) => ({ ...prev, [track.id]: "success" }));
        showNotification(`¡'${track.title}' descargada con éxito!`, "success");
        await refreshDownloadedList();
      } else {
        throw new Error("IndexedDB failed");
      }
    } catch (err) {
      console.error(err);
      setDownloadProgress((prev) => ({ ...prev, [track.id]: "error" }));
      showNotification(`No se pudo descargar de la nube. Intenta de nuevo más tarde.`, "info");
    }
  };

  // Remove local cached track
  const handleRemoveDownload = async (track: Track) => {
    const ok = await removeOfflineTrack(track.id);
    if (ok) {
      showNotification(`Removida del almacén local offline`, "info");
      await refreshDownloadedList();
    }
  };

  // Custom Playlists Operations
  const handleCreatePlaylist = () => {
    const name = prompt("Escribe el nombre de tu PlayList Dorada:");
    if (!name || !name.trim()) return;

    const newPlaylist: Playlist = {
      id: "playlist-" + Date.now(),
      name: name.trim(),
      tracks: []
    };

    const updated = [...playlists, newPlaylist];
    setPlaylists(updated);
    localStorage.setItem("habibi_playlists", JSON.stringify(updated));

    showNotification(`Playlist '${name}' creada exitosamente`, "success");

    if (user) {
      triggerServerSync(likedTracks, updated);
    }
  };

  const handleAddTrackToPlaylist = (playlistId: string, track: Track) => {
    const updated = playlists.map((p) => {
      if (p.id === playlistId) {
        if (p.tracks.some((t) => t.id === track.id)) {
          showNotification(`La canción ya está en esta playlist`, "info");
          return p;
        }
        showNotification(`Añadida a '${p.name}'`, "success");
        return { ...p, tracks: [...p.tracks, track] };
      }
      return p;
    });

    setPlaylists(updated);
    localStorage.setItem("habibi_playlists", JSON.stringify(updated));

    // Update active view if viewing that playlist
    if (selectedPlaylist && selectedPlaylist.id === playlistId) {
      const matched = updated.find((p) => p.id === playlistId);
      if (matched) setSelectedPlaylist(matched);
    }

    if (user) {
      triggerServerSync(likedTracks, updated);
    }
  };

  const handleRemoveTrackFromPlaylist = (playlistId: string, trackId: string) => {
    const updated = playlists.map((p) => {
      if (p.id === playlistId) {
        return { ...p, tracks: p.tracks.filter((t) => t.id !== trackId) };
      }
      return p;
    });

    setPlaylists(updated);
    localStorage.setItem("habibi_playlists", JSON.stringify(updated));

    // Update active playlist detail view
    if (selectedPlaylist && selectedPlaylist.id === playlistId) {
      const matched = updated.find((p) => p.id === playlistId);
      if (matched) setSelectedPlaylist(matched);
    }

    showNotification("Canción removida de la playlist", "info");

    if (user) {
      triggerServerSync(likedTracks, updated);
    }
  };

  const handleDeletePlaylist = (playlistId: string) => {
    if (!confirm("¿Seguro que deseas eliminar esta playlist dorada?")) return;

    const updated = playlists.filter((p) => p.id !== playlistId);
    setPlaylists(updated);
    localStorage.setItem("habibi_playlists", JSON.stringify(updated));

    setSelectedPlaylist(null);
    setActiveTab("inicio");
    showNotification("Playlist eliminada", "info");

    if (user) {
      triggerServerSync(likedTracks, updated);
    }
  };

  // Helper to force autoplay trigger if blocked
  const forceManualAutoplayStart = () => {
    setAudioPermissionGranted(true);
    setShowAutoplayOverlay(false);
    setIsPlaying(true);
    if (audioRef.current) {
      audioRef.current.play().catch(() => {});
    }
    showNotification("Reproduciendo 'Body' de elado carranchin", "success");
  };

  // Format track duration
  const formatTime = (timeInSecs: number) => {
    if (isNaN(timeInSecs)) return "0:00";
    const mins = Math.floor(timeInSecs / 60);
    const secs = Math.floor(timeInSecs % 60);
    return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
  };

  // Query actual downloaded track items
  const [downloadedTracksCollection, setDownloadedTracksCollection] = useState<Track[]>([]);
  useEffect(() => {
    if (activeTab === "descargas") {
      getDownloadedTracks().then((list) => {
        setDownloadedTracksCollection(list);
      });
    }
  }, [activeTab, downloadedIds]);

  const activeOfflineState = !isOnline || isOfflineModeToggle;

  return (
    <div className="flex h-screen w-screen flex-col bg-[#0b0904] font-sans text-gray-200 select-none overflow-hidden">
      
      {/* Top Banner alert */}
      {notification && (
        <div className="fixed top-5 left-1/2 z-50 -translate-x-1/2 flex items-center gap-3 rounded-full border border-yellow-500/40 bg-[#161208]/95 px-5 py-2.5 text-xs text-yellow-300 font-medium shadow-gold-heavy backdrop-blur animate-bounce">
          <div className="h-2 w-2 rounded-full bg-yellow-400 animate-ping"></div>
          {notification.message}
        </div>
      )}

      {/* Autoplay Overlay Helper */}
      {showAutoplayOverlay && currentTrack && currentTrack.title === "Body" && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/95 px-6 text-center animate-fade-in relative">
          <div className="absolute inset-0 bg-gradient-radial from-yellow-500/10 via-transparent to-transparent pointer-events-none"></div>
          
          <div className="relative z-10 max-w-md w-full bg-[#151107] border border-yellow-500/30 p-8 rounded-2xl shadow-gold-heavy flex flex-col items-center">
            <span className="text-[10px] text-yellow-400 font-semibold tracking-wider uppercase bg-yellow-500/20 px-3 py-1 rounded-full mb-4 inline-block">
              Bienvenido a Habibi Music 2.0
            </span>
            
            <div className="relative mb-6">
              <img
                src={currentTrack.artworkUrl}
                alt="Artwork"
                referrerPolicy="no-referrer"
                className="w-48 h-48 rounded-xl object-cover shadow-gold-glow animate-pulse"
              />
              <button
                onClick={forceManualAutoplayStart}
                className="absolute inset-0 flex items-center justify-center bg-black/40 hover:bg-black/20 rounded-xl transition-all"
              >
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-r from-yellow-400 via-amber-200 to-yellow-500 shadow-lg text-black hover:scale-105 active:scale-95 transition-transform">
                  <Play size={28} className="ml-1" fill="currentColor" />
                </div>
              </button>
            </div>

            <h3 className="text-xl font-bold font-display text-white mb-1">
              {currentTrack.title}
            </h3>
            <p className="text-sm text-yellow-400 mb-4">{currentTrack.artistName}</p>
            <p className="text-xs text-gray-400 leading-relaxed mb-6">
              Haz clic en el botón dorado para comenzar la reproducción y adentrarte en el brillo exclusivo de nuestra plataforma de trap.
            </p>

            <button
              onClick={forceManualAutoplayStart}
              className="px-6 py-2.5 w-full bg-gradient-to-r from-yellow-500 to-amber-600 rounded-lg text-black font-bold text-sm tracking-wide transition-all shadow-md hover:scale-[1.02]"
            >
              Iniciar Sintonía Dorada
            </button>
          </div>
        </div>
      )}

      {/* Main Container */}
      <div className="flex flex-1 flex-row overflow-hidden relative">
        
        {/* SIDEBAR (Desktop) */}
        <aside className="hidden md:flex w-64 flex-col bg-[#070707] border-r border-gold-500/10 p-5 shrink-0 justify-between">
          <div className="space-y-6">
            {/* Logo */}
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-gold-300 via-gold-500 to-gold-700 p-[1px] shadow-md shadow-gold-500/10">
                <div className="flex h-full w-full items-center justify-center rounded-lg bg-black">
                  <Disc size={20} className="text-gold-400 animate-spin" style={{ animationDuration: "8s" }} />
                </div>
              </div>
              <div>
                <h1 className="text-md font-bold font-display tracking-tight text-white leading-none">
                  Habibi<span className="text-gold-400 font-medium">Music</span>
                </h1>
                <span className="text-[10px] text-gold-300/80 uppercase tracking-widest font-bold">2.0 Gold</span>
              </div>
            </div>

            {/* Navigation links */}
            <nav className="space-y-1.5">
              <button
                onClick={() => { setActiveTab("inicio"); setSelectedPlaylist(null); }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                  activeTab === "inicio" && !selectedPlaylist ? "bg-gold-500/10 text-gold-400 border-l-2 border-gold-400" : "text-gray-400 hover:text-white hover:bg-gold-500/5"
                }`}
              >
                <Home size={18} />
                Inicio
              </button>
              
              <button
                onClick={() => { setActiveTab("buscar"); setSelectedPlaylist(null); }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                  activeTab === "buscar" ? "bg-gold-500/10 text-gold-400 border-l-2 border-gold-400" : "text-gray-400 hover:text-white hover:bg-gold-500/5"
                }`}
              >
                <Search size={18} />
                Buscar
              </button>

              <button
                onClick={() => { setActiveTab("favoritos"); setSelectedPlaylist(null); }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                  activeTab === "favoritos" ? "bg-gold-500/10 text-gold-400 border-l-2 border-gold-400" : "text-gray-400 hover:text-white hover:bg-gold-500/5"
                }`}
              >
                <Heart size={18} />
                Canciones Doradas
              </button>

              <button
                onClick={() => { setActiveTab("descargas"); setSelectedPlaylist(null); }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                  activeTab === "descargas" ? "bg-gold-500/10 text-gold-400 border-l-2 border-gold-400" : "text-gray-400 hover:text-white hover:bg-gold-500/5"
                }`}
              >
                <Download size={18} />
                Vault Offline
              </button>
            </nav>

            {/* Custom User Playlists section */}
            <div className="pt-4 border-t border-gold-500/10">
              <div className="flex items-center justify-between px-3 mb-2">
                <span className="text-[11px] font-bold text-gold-400/80 uppercase tracking-widest">Tus Playlists</span>
                <button
                  onClick={handleCreatePlaylist}
                  id="btn-create-playlist-desktop"
                  className="rounded-full p-1 text-gray-400 hover:text-gold-400 hover:bg-gold-500/10 transition-colors"
                  title="Nueva Playlist"
                >
                  <Plus size={16} />
                </button>
              </div>

              <div className="space-y-1 max-h-[180px] overflow-y-auto pr-1">
                {/* Built-in playlist requested corsa */}
                {eladioPlaylist && (
                  <button
                    onClick={() => { setSelectedPlaylist(eladioPlaylist); setActiveTab("playlists-view"); }}
                    className={`flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium text-left truncate transition-colors ${
                      selectedPlaylist?.id === eladioPlaylist.id ? "text-gold-400 bg-gold-500/5" : "text-gray-400 hover:text-white"
                    }`}
                  >
                    <ListMusic size={14} className="text-gold-400/60 shrink-0" />
                    <span className="truncate">{eladioPlaylist.name}</span>
                  </button>
                )}

                {playlists.map((playlist) => (
                  <button
                    key={playlist.id}
                    onClick={() => { setSelectedPlaylist(playlist); setActiveTab("playlists-view"); }}
                    className={`flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium text-left truncate transition-colors ${
                      selectedPlaylist?.id === playlist.id ? "text-gold-400 bg-gold-500/5" : "text-gray-400 hover:text-white"
                    }`}
                  >
                    <ListMusic size={14} className="text-gold-400/60 shrink-0" />
                    <span className="truncate">{playlist.name}</span>
                  </button>
                ))}

                {playlists.length === 0 && (
                  <p className="text-[11px] text-gray-500 italic px-3 pt-1">Crea listas doradas</p>
                )}
              </div>
            </div>
          </div>

          {/* User auth state footer */}
          <div className="pt-4 border-t border-gold-500/10">
            {user ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2 px-2 py-1 rounded-lg bg-gold-500/5 border border-gold-500/10">
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-r from-gold-300 to-gold-600 text-black font-bold text-xs uppercase shadow">
                    {user.username.charAt(0)}
                  </div>
                  <div className="overflow-hidden">
                    <p className="text-xs font-semibold text-white truncate">{user.username}</p>
                    <p className="text-[9px] text-gold-400/80 font-mono tracking-wider flex items-center gap-0.5">
                      <UserCheck size={9} /> Premium Sync
                    </p>
                  </div>
                </div>

                {/* Cloud sync indicator */}
                <div className="flex items-center justify-between px-2 text-[10px]">
                  <span className="text-gray-500">Auto Sync</span>
                  {syncStatus === "syncing" && (
                    <span className="text-gold-400 flex items-center gap-1 animate-pulse">
                      <Loader size={10} className="animate-spin" /> Sincronizando
                    </span>
                  )}
                  {syncStatus === "synced" && (
                    <span className="text-emerald-400 flex items-center gap-0.5">
                      <Check size={10} /> Sincronizado
                    </span>
                  )}
                  {syncStatus === "error" && (
                    <span className="text-red-400 cursor-pointer" onClick={() => triggerServerSync(likedTracks, playlists)}>
                      ⚠️ Error. Reintentar
                    </span>
                  )}
                  {syncStatus === "idle" && (
                    <span className="text-gray-400 group cursor-pointer hover:text-gold-400" onClick={() => pullServerLibrary(user)}>
                      🔄 Sincronizado
                    </span>
                  )}
                </div>

                <button
                  onClick={handleLogout}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-black/40 hover:bg-gold-500/10 py-1.5 text-xs font-semibold text-gold-400 border border-gold-500/15 transition-colors cursor-pointer"
                >
                  <LogOut size={12} />
                  Cerrar Sesión
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-[11px] text-gold-400/60 leading-relaxed">
                  Crea una cuenta dorada gratis para habilitar la sincronización en tus dispositivos.
                </p>
                <button
                  onClick={() => setIsAuthModalOpen(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-gold-400 to-gold-600 hover:brightness-110 py-2 text-xs font-bold text-black shadow-md shadow-gold-500/10 transition-transform active:scale-95 cursor-pointer"
                >
                  <User size={13} />
                  Ingreso Premium
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* MAIN BODY WINDOW */}
        <main className="flex-1 flex flex-col bg-gradient-to-b from-[#0e0e0e] via-[#080808] to-[#030303] overflow-y-auto pb-28 md:pb-24">
          
          {/* HEADER BAR */}
          <header className="flex items-center justify-between px-4 py-3 bg-[#0a0a0a]/80 backdrop-blur-md sticky top-0 z-20 border-b border-gold-500/10">
            {/* Left controller: Connectivity / Offline Switch */}
            <div className="flex items-center gap-2">
              <span className="md:hidden text-lg font-bold font-display text-white">Habibi<span className="text-gold-500 font-normal">2.0</span></span>
              
              <div className="hidden md:flex items-center gap-3">
                {/* Offline manual button toggler */}
                <button
                  onClick={() => {
                    setIsOfflineModeToggle(!isOfflineModeToggle);
                    showNotification(
                      !isOfflineModeToggle 
                        ? "Activado Modo Offline. Sólo se reproducirán canciones descargadas." 
                        : "Modo Online reactivado.", 
                      "gold"
                    );
                  }}
                  id="btn-toggle-offline"
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                    activeOfflineState ? "bg-gold-600 text-black font-bold animate-pulse" : "bg-gold-500/10 text-gold-400 border border-gold-500/20 hover:bg-gold-500/20"
                  }`}
                  title="Cambia a modo sin conexión"
                >
                  {activeOfflineState ? (
                    <>
                      <WifiOff size={12} />
                      Modo Offline Activado
                    </>
                  ) : (
                    <>
                      <Wifi size={12} />
                      Conectado a la Nube
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Right side controls: Profile / Sync and Mobile state indicators */}
            <div className="flex items-center gap-2.5">
              {/* Manual toggle is offline for mobile clients */}
              <button
                onClick={() => {
                  setIsOfflineModeToggle(!isOfflineModeToggle);
                  showNotification(
                    !isOfflineModeToggle ? "Modo Offline Activado" : "Nube Online Conectada", 
                    "gold"
                  );
                }}
                className="md:hidden p-1.5 rounded-full text-gold-400 bg-gold-500/10"
              >
                {activeOfflineState ? <WifiOff size={16} className="text-gold-600 animate-pulse" /> : <Wifi size={16} />}
              </button>

              {user ? (
                <div className="flex items-center gap-2">
                  <span className="hidden sm:inline text-xs text-gold-400/80 font-mono tracking-wide bg-gold-500/5 px-2.5 py-1 rounded-lg border border-gold-500/15 pr-3">
                    ✨ {user.username}
                  </span>
                  <button
                    onClick={handleLogout}
                    className="p-1.5 rounded-lg bg-[#140d06] text-gold-400 border border-gold-500/10 hover:bg-gold-500/20 text-xs transition-colors md:hidden"
                    title="Cerrar Sesión"
                  >
                    <LogOut size={16} />
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setIsAuthModalOpen(true)}
                  className="flex items-center gap-1 rounded-lg bg-gradient-to-r from-gold-400 to-gold-600 py-1.5 px-3 text-xs font-bold text-black shadow active:scale-95 transition-transform"
                >
                  <User size={12} />
                  Ingresar
                </button>
              )}
            </div>
          </header>

          {/* MAIN PAGE ROUTE SCREEN CONTROLLER */}
          <div className="p-4 md:p-6 space-y-8 flex-1">
            
            {/* A: INICIO TAB */}
            {activeTab === "inicio" && !selectedPlaylist && (
              <div className="space-y-8 animate-fade-in">
                
                {/* Hero Banner / Featured */}
                <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#1a150e] via-[#0d0d0d] to-[#050505] p-6 md:p-8 border border-gold-500/15 shadow-gold-glow">
                  <div className="absolute top-0 right-0 h-full w-1/3 bg-[url('https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?q=80&w=600')] bg-cover opacity-10 mix-blend-color-burn pointer-events-none"></div>
                  <div className="absolute -top-32 -right-32 h-64 w-64 rounded-full bg-gold-500/10 blur-3xl"></div>

                  <div className="max-w-xl relative z-10 space-y-4">
                    <span className="inline-flex items-center gap-1 rounded-full bg-black/40 border border-gold-500/20 px-3 py-1 text-xs text-gold-400 font-semibold tracking-wider uppercase">
                      ⭐ Lanzamiento Exclusivo Habibi 2.0
                    </span>
                    <h2 className="text-3xl md:text-5xl font-extrabold font-display text-white tracking-tight leading-tight">
                      La Sintonía de <span className="text-transparent bg-clip-text bg-gradient-to-r from-gold-300 via-gold-100 to-gold-500">elado carranchin</span>
                    </h2>
                    <p className="text-xs md:text-sm text-gold-100/70 leading-relaxed max-w-md">
                      Explora la playlist especial de trap con todos los detalles de diseño dorado. Puedes reproducir de manera fluida y descargar canciones para escucharlas sin conexión.
                    </p>

                    {bodySongTrack && (
                      <div className="flex flex-wrap items-center gap-3 pt-2">
                        <button
                          onClick={() => handleTrackSelection(bodySongTrack, defaultSongs)}
                          className="flex items-center gap-2 rounded-full bg-gradient-to-r from-gold-300 via-gold-100 to-gold-500 px-6 py-3 text-sm font-bold text-black shadow-md shadow-gold-500/10 hover:scale-105 active:scale-95 transition-transform cursor-pointer"
                        >
                          <Play size={16} fill="black" /> Escuchar "Body" Ahora
                        </button>
                        
                        {eladioPlaylist && (
                          <button
                            onClick={() => { setSelectedPlaylist(eladioPlaylist); setActiveTab("playlists-view"); }}
                            className="flex items-center gap-2 rounded-full bg-black/40 border border-gold-500/30 px-5 py-3 text-sm font-bold text-gold-400 hover:bg-black/60 transition-colors cursor-pointer"
                          >
                            Ver Playlist corsa
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Categories & Premium shortcuts */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div 
                    onClick={() => { setActiveTab("buscar"); }}
                    className="flex items-center gap-3 p-3.5 rounded-xl bg-[#121212]/60 hover:bg-[#1a1a1a]/80 border border-gold-500/10 hover:border-gold-500/25 transition-all cursor-pointer shadow-sm hover:translate-y-[-2px]"
                  >
                    <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-gold-500/10 text-gold-400">
                      <Search size={22} />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-white">Buscar Nube</h4>
                      <p className="text-[11px] text-gray-500">API iTunes Pública</p>
                    </div>
                  </div>

                  <div 
                    onClick={() => { if (eladioPlaylist) { setSelectedPlaylist(eladioPlaylist); setActiveTab("playlists-view"); } }}
                    className="flex items-center gap-3 p-3.5 rounded-xl bg-[#121212]/60 hover:bg-[#1a1a1a]/80 border border-gold-500/10 hover:border-gold-500/25 transition-all cursor-pointer shadow-sm hover:translate-y-[-2px]"
                  >
                    <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-gold-500/10 text-gold-400">
                      <ListMusic size={22} />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-white">Playlist Trap</h4>
                      <p className="text-[11px] text-gray-500">corsa y tracks</p>
                    </div>
                  </div>

                  <div 
                    onClick={() => { setActiveTab("favoritos"); }}
                    className="flex items-center gap-3 p-3.5 rounded-xl bg-[#121212]/60 hover:bg-[#1a1a1a]/80 border border-gold-500/10 hover:border-gold-500/25 transition-all cursor-pointer shadow-sm hover:translate-y-[-2px]"
                  >
                    <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-gold-500/10 text-gold-400">
                      <Heart size={22} fill={likedTracks.length > 0 ? "currentColor" : "none"} />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-white font-display">Canciones Doradas</h4>
                      <p className="text-[11px] text-gray-500">{likedTracks.length} guardadas</p>
                    </div>
                  </div>

                  <div 
                    onClick={() => { setActiveTab("descargas"); }}
                    className="flex items-center gap-3 p-3.5 rounded-xl bg-[#121212]/60 hover:bg-[#1a1a1a]/80 border border-gold-500/10 hover:border-gold-500/25 transition-all cursor-pointer shadow-sm hover:translate-y-[-2px]"
                  >
                    <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-gold-500/10 text-gold-400">
                      <Download size={22} />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-white font-display">Vault Offline</h4>
                      <p className="text-[11px] text-gray-500">{downloadedIds.length} canciones locales</p>
                    </div>
                  </div>
                </div>

                {/* Playlist Section: Featured Gold Selection */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold font-display text-white border-b border-gold-500/15 pb-1">Playlists Destacadas</h3>
                    {user && (
                      <button 
                        onClick={handleCreatePlaylist}
                        className="text-xs font-bold text-gold-400 hover:text-gold-300 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Plus size={14} /> Nueva Lista
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                    {/* Hardcoded Premium Playlist corsa */}
                    {eladioPlaylist && (
                      <div 
                        onClick={() => { setSelectedPlaylist(eladioPlaylist); setActiveTab("playlists-view"); }}
                        className="group relative cursor-pointer overflow-hidden rounded-xl border border-gold-500/10 bg-[#121212] p-4 hover:bg-[#1c1c1c] transition-all shadow-md hover:shadow-gold-glow duration-300"
                      >
                        <div className="relative aspect-square w-full overflow-hidden rounded-lg mb-3">
                          <img
                            src="https://images.unsplash.com/photo-1470225620780-dba8ba36b745?q=80&w=600"
                            alt="Corsa Cover"
                            className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <div className="absolute inset-0 bg-gold-500/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                          <button className="absolute bottom-2 right-2 flex h-9 w-9 items-center justify-center rounded-full bg-gold-400 text-black shadow-lg shadow-gold-500/20 opacity-0 group-hover:opacity-100 transition-opacity scale-90 group-hover:scale-100 duration-300 cursor-pointer">
                            <Play size={16} fill="black" />
                          </button>
                        </div>
                        <h4 className="text-xs font-bold text-white truncate my-0.5">{eladioPlaylist.name}</h4>
                        <p className="text-[10px] text-gold-400/80 truncate">Por elado carranchin</p>
                      </div>
                    )}

                    {/* Custom playlists user created */}
                    {playlists.map((playlist) => (
                      <div
                        key={playlist.id}
                        onClick={() => { setSelectedPlaylist(playlist); setActiveTab("playlists-view"); }}
                        className="group relative cursor-pointer overflow-hidden rounded-xl border border-gold-500/10 bg-[#121212] p-4 hover:bg-[#1c1c1c] transition-all shadow-md hover:shadow-gold-glow duration-300"
                      >
                        <div className="relative aspect-square w-full overflow-hidden rounded-lg mb-3 bg-[#181818] flex items-center justify-center">
                          {playlist.tracks[0]?.artworkUrl ? (
                            <img
                              src={playlist.tracks[0].artworkUrl}
                              alt={playlist.name}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                          ) : (
                            <ListMusic size={40} className="text-gold-400/40" />
                          )}
                          <div className="absolute inset-0 bg-gold-500/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                          {playlist.tracks.length > 0 && (
                            <button className="absolute bottom-2 right-2 flex h-9 w-9 items-center justify-center rounded-full bg-gold-400 text-black shadow-lg shadow-gold-500/20 opacity-0 group-hover:opacity-100 transition-opacity scale-90 group-hover:scale-100 duration-300 cursor-pointer">
                              <Play size={16} fill="black" />
                            </button>
                          )}
                        </div>
                        <h4 className="text-xs font-bold text-white truncate my-0.5">{playlist.name}</h4>
                        <p className="text-[10px] text-gray-400 truncate">{playlist.tracks.length} canciones</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Core Catalog Section (Defaults) */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-gold-500/15 pb-2">
                    <h3 className="text-lg font-bold font-display text-white">Sintonía Exclusiva (elado carranchin)</h3>
                    <span className="text-[10px] text-gold-400/80 font-mono">30-seg previews oficiales</span>
                  </div>

                  {defaultSongs.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-10 space-y-3">
                      <Loader className="animate-spin text-gold-400" />
                      <p className="text-xs text-gray-500">Buscando sintonía en la nube...</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {defaultSongs.map((track, i) => (
                        <div
                          key={track.id + "-" + i}
                          onClick={() => handleTrackSelection(track, defaultSongs)}
                          className={`flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition-all ${
                            currentTrack?.id === track.id
                              ? "bg-gold-500/10 border border-gold-400/20 shadow-gold-glow"
                              : "bg-[#121212]/60 hover:bg-[#1c1c1c] border border-gold-500/5 hover:scale-[1.005]"
                          }`}
                        >
                          <div className="flex items-center gap-3 overflow-hidden">
                            <span className="text-[11px] font-mono text-gold-400/60 w-4 pl-1">
                              {currentTrack?.id === track.id && isPlaying ? (
                                <Disc size={13} className="animate-spin text-gold-400" />
                              ) : (
                                i + 1
                              )}
                            </span>
                            <img
                              src={track.artworkUrl}
                              alt={track.title}
                              referrerPolicy="no-referrer"
                              className="h-10 w-10 rounded-lg object-cover shadow"
                            />
                            <div className="overflow-hidden">
                              <h4 className="text-xs font-bold text-white truncate leading-snug">{track.title}</h4>
                              <p className="text-[10px] text-gold-400/80 truncate mt-0.5">{track.artistName}</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                            {/* Like toggle */}
                            <button
                              onClick={() => handleLikeToggle(track)}
                              className="p-1.5 rounded-full text-gray-400 hover:text-red-400 transition-colors cursor-pointer"
                            >
                              <Heart
                                size={14}
                                fill={likedTracks.some((t) => t.id === track.id) ? "#f87171" : "none"}
                                className={likedTracks.some((t) => t.id === track.id) ? "text-red-400" : ""}
                              />
                            </button>

                            {/* Download status */}
                            {downloadedIds.includes(track.id) ? (
                              <button 
                                onClick={() => handleRemoveDownload(track)}
                                className="p-1.5 rounded-full text-gold-400 cursor-pointer"
                                title="Descargada"
                              >
                                <Check size={14} className="stroke-[3px]" />
                              </button>
                            ) : (
                              <button
                                onClick={() => handleDownload(track)}
                                disabled={downloadProgress[track.id] === "downloading"}
                                className="p-1.5 rounded-full text-gray-400 hover:text-gold-400 transition-colors cursor-pointer"
                              >
                                {downloadProgress[track.id] === "downloading" ? (
                                  <Loader size={12} className="animate-spin text-gold-400" />
                                ) : (
                                  <Download size={14} />
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* B: BUSCAR TAB */}
            {activeTab === "buscar" && (
              <div className="space-y-6 animate-fade-in">
                <div className="space-y-2">
                  <h2 className="text-xl font-bold font-display text-white">Explorar la Nube</h2>
                  <p className="text-xs text-gold-400/70">Busca millones de canciones proporcionadas por la API pública en streaming real.</p>
                </div>

                {/* Offline Warning Banner */}
                {activeOfflineState && (
                  <div className="p-3.5 bg-gold-500/10 border border-gold-500/25 rounded-xl flex items-center gap-3 text-xs text-gold-400">
                    <WifiOff size={16} className="shrink-0 text-gold-500 animate-pulse" />
                    <div>
                      <p className="font-semibold">Modo Offline Activado</p>
                      <p className="text-[10px] text-gray-400">Reconéctate para poder buscar nuevas canciones en el catálogo global de internet.</p>
                    </div>
                  </div>
                )}

                {/* Search input Form */}
                <form onSubmit={handleSearch} className="flex gap-2">
                  <div className="relative flex-1">
                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-gold-400/60">
                      <Search size={18} />
                    </span>
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Artistas, álbumes, canciones (ej. trap, bad bunny, pop...)"
                      disabled={activeOfflineState}
                      className="w-full rounded-xl border border-gold-500/10 bg-[#121212]/80 py-3 pl-10 pr-4 text-sm text-white placeholder-gray-500 outline-none focus:border-gold-400 focus:ring-1 focus:ring-gold-400 disabled:opacity-50"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={activeOfflineState || isSearching || !searchQuery.trim()}
                    className="rounded-xl bg-gradient-to-r from-gold-300 via-gold-100 to-gold-500 px-6 font-bold text-black text-sm hover:brightness-110 active:scale-95 transition-all disabled:opacity-50 flex items-center gap-1 cursor-pointer"
                  >
                    {isSearching ? <Loader size={16} className="animate-spin" /> : "Buscar"}
                  </button>
                </form>

                {/* Loader / Errors / Results */}
                {isSearching && (
                  <div className="flex flex-col items-center justify-center py-20 space-y-3">
                    <Loader size={32} className="animate-spin text-gold-400" />
                    <p className="text-sm text-gold-400/80 font-medium font-mono">Buscando biblioteca dorada...</p>
                  </div>
                )}

                {searchError && (
                  <div className="p-4 bg-[#121212]/60 text-xs text-gold-400 rounded-xl border border-gold-500/25 max-w-lg">
                    <Info size={16} className="text-gold-400 mr-2 inline" />
                    {searchError}
                  </div>
                )}

                {!isSearching && !searchError && searchResults.length > 0 && (
                  <div className="space-y-4">
                    <h3 className="text-sm font-bold text-gold-400/80 uppercase tracking-widest font-mono">Resultados de la Búsqueda</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {searchResults.map((track) => (
                        <div
                          key={track.id}
                          onClick={() => handleTrackSelection(track, searchResults)}
                          className={`flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition-all ${
                            currentTrack?.id === track.id
                              ? "bg-gold-500/10 border border-gold-400/20 shadow-gold-glow"
                              : "bg-[#121212]/60 hover:bg-[#1c1c1c] border border-gold-500/5"
                          }`}
                        >
                          <div className="flex items-center gap-3 overflow-hidden">
                            <img
                              src={track.artworkUrl}
                              alt={track.title}
                              referrerPolicy="no-referrer"
                              className="h-10 w-10 rounded-lg object-cover shadow"
                            />
                            <div className="overflow-hidden">
                              <h4 className="text-xs font-bold text-white truncate leading-snug">{track.title}</h4>
                              <p className="text-[10px] text-gold-400/80 truncate mt-0.5">{track.artistName}</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                            {/* Dropdown Menu for Playlists */}
                            {playlists.length > 0 && (
                              <div className="relative group/menu">
                                <button
                                  className="p-1 text-gray-500 hover:text-gold-400 hover:bg-gold-500/10 rounded transition-colors text-[10px] font-bold flex items-center gap-0.5 cursor-pointer"
                                  title="Añadir a playlist"
                                >
                                  <Plus size={12} />
                                </button>
                                <div className="hidden group-hover/menu:block absolute right-0 bottom-full mb-1 z-30 w-44 rounded-lg bg-[#141414] border border-gold-500/20 p-1 shadow-gold-heavy">
                                  <p className="text-[9px] text-gold-400/60 font-semibold uppercase px-2 py-1 select-none border-b border-gold-500/10">Añadir a:</p>
                                  {playlists.map((p) => (
                                    <button
                                      key={p.id}
                                      onClick={() => handleAddTrackToPlaylist(p.id, track)}
                                      className="block w-full text-left rounded px-2 py-1.5 text-[11px] text-white hover:bg-gold-500/20 truncate"
                                    >
                                      {p.name}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Like toggle */}
                            <button
                              onClick={() => handleLikeToggle(track)}
                              className="p-1.5 rounded-full text-gray-400 hover:text-red-400 transition-colors cursor-pointer"
                            >
                              <Heart
                                size={14}
                                fill={likedTracks.some((t) => t.id === track.id) ? "#f87171" : "none"}
                                className={likedTracks.some((t) => t.id === track.id) ? "text-red-400" : ""}
                              />
                            </button>

                            {/* Download */}
                            {downloadedIds.includes(track.id) ? (
                              <button 
                                onClick={() => handleRemoveDownload(track)}
                                className="p-1.5 rounded-full text-gold-400 cursor-pointer"
                                title="Descargada"
                              >
                                <Check size={14} className="stroke-[3px]" />
                              </button>
                            ) : (
                              <button
                                onClick={() => handleDownload(track)}
                                disabled={downloadProgress[track.id] === "downloading"}
                                className="p-1.5 rounded-full text-gray-400 hover:text-gold-400 transition-colors cursor-pointer"
                              >
                                {downloadProgress[track.id] === "downloading" ? (
                                  <Loader size={12} className="animate-spin text-gold-400" />
                                ) : (
                                  <Download size={14} />
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                
                {searchResults.length === 0 && !isSearching && (
                  <div className="flex flex-col items-center justify-center py-16 text-center border-2 border-dashed border-gold-500/10 bg-[#121212]/30 rounded-2xl p-6">
                    <Music size={40} className="text-gold-400/30 mb-3" />
                    <h4 className="text-sm font-bold text-gray-300">¿Qué te apetece escuchar?</h4>
                    <p className="text-xs text-gray-500 max-w-sm mt-1 leading-relaxed">
                      Escribe el nombre de tu artista favorito en el buscador y el proxy conectará con las bibliotecas musicales de internet.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* C: CANCIONES DORADAS TAB */}
            {activeTab === "favoritos" && (
              <div className="space-y-6 animate-fade-in">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-r from-gold-400 to-gold-600 text-black shadow shadow-gold-500/20">
                    <Heart size={24} fill="currentColor" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold font-display text-white">Tus Canciones Doradas</h2>
                    <p className="text-xs text-gold-400/80">{likedTracks.length} éxitos preferidos</p>
                  </div>
                </div>

                {likedTracks.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-20 text-center border-2 border-dashed border-gold-500/10 p-6 rounded-2xl">
                    <FolderHeart size={44} className="text-gold-400/20 mb-3" />
                    <h4 className="text-sm font-bold text-gray-300">Aún no tienes favoritas</h4>
                    <p className="text-xs text-gray-500 max-w-xs mt-1">
                      Haz clic en el ícono de corazón de cualquier canción para añadirla a tu biblioteca unificada.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-gold-500/15 pb-2">
                      <button
                        onClick={() => handleTrackSelection(likedTracks[0], likedTracks)}
                        className="text-xs font-bold text-black bg-gradient-to-r from-gold-300 to-gold-500 px-4 py-1.5 rounded-full shadow hover:scale-105 active:scale-95 transition-all cursor-pointer"
                      >
                        ⚡ Reproducir Mezcla
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {likedTracks.map((track, i) => (
                        <div
                          key={track.id + "-fav"}
                          onClick={() => handleTrackSelection(track, likedTracks)}
                          className={`flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition-all ${
                            currentTrack?.id === track.id
                              ? "bg-gold-500/10 border border-gold-400/20 shadow-gold-glow"
                              : "bg-[#121212]/60 hover:bg-[#1c1c1c] border border-gold-500/5"
                          }`}
                        >
                          <div className="flex items-center gap-3 overflow-hidden">
                            <span className="text-[11px] font-mono text-gold-400/60 w-4">{i + 1}</span>
                            <img
                              src={track.artworkUrl}
                              alt={track.title}
                              referrerPolicy="no-referrer"
                              className="h-10 w-10 rounded-lg object-cover shadow"
                            />
                            <div className="overflow-hidden">
                              <h4 className="text-xs font-bold text-white truncate leading-snug">{track.title}</h4>
                              <p className="text-[10px] text-gold-400/80 truncate mt-0.5">{track.artistName}</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                            {/* Unlike option */}
                            <button
                              onClick={() => handleLikeToggle(track)}
                              className="p-1.5 rounded-full text-red-400 hover:bg-gold-500/10 cursor-pointer"
                              title="Quitar"
                            >
                              <Heart size={14} fill="currentColor" />
                            </button>

                            {/* Download */}
                            {downloadedIds.includes(track.id) ? (
                              <button 
                                onClick={() => handleRemoveDownload(track)}
                                className="p-1.5 rounded-full text-gold-400 cursor-pointer"
                                title="Descargada"
                              >
                                <Check size={14} />
                              </button>
                            ) : (
                              <button
                                onClick={() => handleDownload(track)}
                                className="p-1.5 rounded-full text-gray-400 hover:text-gold-400 cursor-pointer"
                              >
                                <Download size={14} />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* D: DESC_OFF_VAULT TAB */}
            {activeTab === "descargas" && (
              <div className="space-y-6 animate-fade-in">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-r from-gold-400 to-gold-600 text-black shadow shadow-gold-500/20">
                    <Download size={24} />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold font-display text-white">Vault Offline / Descargas</h2>
                    <p className="text-xs text-gold-400/80">{downloadedIds.length} pistas guardadas físicamente para escuchar sin internet</p>
                  </div>
                </div>

                <div className="rounded-xl border border-gold-500/15 bg-gold-500/5 p-4 text-xs text-gold-200/95 leading-relaxed">
                  💡 <b>¿Cómo funciona?</b> Este modo utiliza IndexedDB para almacenar los flujos de audio y las carátulas binarias directamente en tu dispositivo. Puedes desconectarte de internet ("Modo Offline") y seguir disfrutando de estas canciones sin interrupción.
                </div>

                {downloadedTracksCollection.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-center border-2 border-dashed border-gold-500/10 p-6 rounded-2xl">
                    <Download size={40} className="text-gold-400/20 mb-3" />
                    <h4 className="text-sm font-bold text-gray-300">El almacén está vacío</h4>
                    <p className="text-xs text-gray-500 max-w-xs mt-1">
                      Haz clic en el ícono de descarga de tus canciones para que se almacenen localmente.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-gold-500/15 pb-2">
                      <button
                        onClick={() => handleTrackSelection(downloadedTracksCollection[0], downloadedTracksCollection)}
                        className="text-xs font-bold text-black bg-gradient-to-r from-gold-300 to-gold-500 px-4 py-1.5 rounded-full shadow hover:scale-105 active:scale-95 transition-all cursor-pointer"
                      >
                        ⚡ Escuchar Todo Offline
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {downloadedTracksCollection.map((track, i) => (
                        <div
                          key={track.id + "-offline"}
                          onClick={() => handleTrackSelection(track, downloadedTracksCollection)}
                          className={`flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition-all ${
                            currentTrack?.id === track.id
                              ? "bg-gold-500/10 border border-gold-400/20 shadow-gold-glow"
                              : "bg-[#121212]/60 hover:bg-[#1c1c1c] border border-gold-500/5"
                          }`}
                        >
                          <div className="flex items-center gap-3 overflow-hidden">
                            <span className="text-[11px] font-mono text-gold-400/60 w-4">{i + 1}</span>
                            <img
                              src={track.artworkUrl}
                              alt={track.title}
                              referrerPolicy="no-referrer"
                              className="h-10 w-10 rounded-lg object-cover shadow"
                            />
                            <div className="overflow-hidden">
                              <h4 className="text-xs font-bold text-white truncate leading-snug">{track.title}</h4>
                              <p className="text-[10px] text-gold-400/80 truncate mt-0.5">{track.artistName}</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                            {/* Delete local download track */}
                            <button
                              onClick={() => handleRemoveDownload(track)}
                              className="p-1.5 rounded-full text-red-400 hover:bg-gold-500/10 cursor-pointer"
                              title="Borrar de local"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* E: PLAYLIST DETAIL VIEW */}
            {activeTab === "playlists-view" && selectedPlaylist && (
              <div className="space-y-6 animate-fade-in">
                
                {/* Header detail */}
                <div className="flex flex-col md:flex-row gap-5 items-start md:items-end p-5 rounded-2xl bg-[#121212]/80 border border-gold-500/15 shadow shadow-gold-500/5 relative">
                  
                  {/* Delete button of custom playlist */}
                  {selectedPlaylist.id !== "playlist-corsa-eladio" && (
                    <button
                      onClick={() => handleDeletePlaylist(selectedPlaylist.id)}
                      className="absolute top-4 right-4 p-1.5 rounded-full bg-red-950/20 text-red-400 hover:bg-red-900/30 transition-all text-xs flex items-center gap-1 border border-red-500/20 cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}

                  <div className="h-32 w-32 md:h-40 md:w-40 rounded-xl bg-gradient-to-tr from-gold-600 via-gold-400 to-gold-700 flex items-center justify-center shrink-0 shadow-md">
                    {selectedPlaylist.tracks[0]?.artworkUrl ? (
                      <img
                        src={selectedPlaylist.tracks[0].artworkUrl}
                        alt="Playlist Art"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover rounded-xl"
                      />
                    ) : (
                      <ListMusic size={60} className="text-black" />
                    )}
                  </div>

                  <div className="space-y-2 overflow-hidden flex-1">
                    <span className="text-[10px] text-gold-400 font-bold tracking-widest uppercase bg-gold-400/10 border border-gold-400/20 px-2 py-0.5 rounded-full inline-block font-mono">
                      Dorado Playlist
                    </span>
                    <h2 className="text-2xl md:text-4xl font-extrabold font-display text-white tracking-tight truncate leading-none font-display">
                      {selectedPlaylist.name}
                    </h2>
                    <p className="text-xs text-gray-300 leading-relaxed max-w-md">
                      {selectedPlaylist.description || "Colección especial sincronizada para Habibi Music Listeners."}
                    </p>
                    <div className="text-[11px] text-gold-400/60 font-mono">
                      {selectedPlaylist.tracks.length} canciones • Habibi 2.0 Engine
                    </div>
                  </div>
                </div>

                {/* Track list Table */}
                {selectedPlaylist.tracks.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-20 text-center border-2 border-dashed border-gold-500/10 rounded-2xl p-6">
                    <Music size={40} className="text-gold-400/20 mb-3" />
                    <h4 className="text-sm font-bold text-gray-300">La playlist está vacía</h4>
                    <p className="text-xs text-gray-500 max-w-xs mt-1">
                      Explora la biblioteca mediante el buscador o el listado de inicio y añade canciones a tus listas de reproducción.
                    </p>
                    <button
                      onClick={() => setActiveTab("buscar")}
                      className="mt-4 px-4 py-1.5 rounded-full bg-gold-400 text-black font-bold text-xs shadow hover:scale-105 active:scale-95 transition-transform cursor-pointer"
                    >
                      Buscar Canciones
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <button
                      onClick={() => handleTrackSelection(selectedPlaylist.tracks[0], selectedPlaylist.tracks)}
                      className="text-xs font-bold text-black bg-gradient-to-r from-gold-300 to-gold-500 px-5 py-2 rounded-full shadow hover:scale-105 active:scale-95 transition-all cursor-pointer"
                    >
                      ⚡ Reproducir Playlist
                    </button>

                    <div className="divide-y divide-gold-500/10">
                      {selectedPlaylist.tracks.map((track, i) => (
                        <div
                          key={track.id + "-playlist-" + i}
                          onClick={() => handleTrackSelection(track, selectedPlaylist.tracks)}
                          className={`flex items-center justify-between py-2.5 px-2 rounded-lg cursor-pointer transition-all ${
                            currentTrack?.id === track.id
                              ? "bg-gold-500/10 text-gold-400"
                              : "hover:bg-gold-400/5 text-gray-300"
                          }`}
                        >
                          <div className="flex items-center gap-3 overflow-hidden">
                            <span className="text-[11px] font-mono text-gold-400/50 w-4 select-none">{i + 1}</span>
                            <img
                              src={track.artworkUrl}
                              alt={track.title}
                              referrerPolicy="no-referrer"
                              className="h-9 w-9 rounded-lg object-cover shadow"
                            />
                            <div className="overflow-hidden">
                              <h4 className="text-xs font-bold truncate leading-snug">{track.title}</h4>
                              <p className="text-[10px] text-gold-400/70 truncate mt-0.5">{track.artistName}</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                            {/* Remove from custom playlist button */}
                            {selectedPlaylist.id !== "playlist-corsa-eladio" && (
                              <button
                                onClick={() => handleRemoveTrackFromPlaylist(selectedPlaylist.id, track.id)}
                                className="p-1.5 rounded-full text-red-400/50 hover:text-red-400 cursor-pointer"
                                title="Quitar de playlist"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}

                            {/* Download */}
                            {downloadedIds.includes(track.id) ? (
                              <span className="p-1 px-[7px] text-[10px] rounded-full text-gold-400 bg-gold-400/10 font-bold">✓</span>
                            ) : (
                              <button
                                onClick={() => handleDownload(track)}
                                className="p-1 text-gray-500 hover:text-gold-400 cursor-pointer"
                              >
                                <Download size={13} />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* End padding spacing for sticky bar */}
            <div className="h-10"></div>
          </div>
        </main>

        {/* SIDE ALBUM DETAILED VIEWER (Desktop Right panel) */}
        {currentTrack && (
          <aside className="hidden lg:flex w-72 bg-[#0a0a0a] border-l border-gold-500/10 p-5 flex-col items-center justify-start shrink-0 space-y-4 pt-8">
            <div className="w-full text-center">
              <span className="text-[10px] text-gold-400/60 font-semibold uppercase tracking-wider font-mono">Reproduciendo Ahora</span>
            </div>
            
            <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-[#121212]/60 border border-gold-500/10 w-48 h-48 md:h-fit md:w-full group">
              <img
                src={currentTrack.artworkUrl}
                alt={currentTrack.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover rounded-xl shadow-gold-glow group-hover:scale-105 transition-transform duration-500"
              />
            </div>

            <div className="text-center space-y-1 w-full">
              <h3 className="text-sm font-bold font-display text-white truncate px-2">{currentTrack.title}</h3>
              <p className="text-xs text-gold-400 truncate">{currentTrack.artistName}</p>
              <p className="text-[10px] text-gray-500 truncate px-4">{currentTrack.album}</p>
            </div>

            <div className="w-full border-t border-gold-500/10 pt-4 flex flex-col gap-2.5">
              {/* Info panel */}
              <div className="p-3 bg-gold-500/5 rounded-lg border border-gold-500/10 text-[11px] text-gold-200/85">
                🎵 <b>Detalles premium:</b> Esta obra cuenta con audio codificado y está sintonizada en Habibi Music 2.0.
              </div>
              
              <div className="flex gap-2 justify-center">
                <button
                  onClick={() => handleLikeToggle(currentTrack)}
                  className="p-2 rounded-full bg-gold-500/5 border border-gold-500/10 hover:border-gold-500/20 text-gray-400 hover:text-red-400 transition-colors cursor-pointer"
                >
                  <Heart
                    size={16}
                    fill={likedTracks.some((t) => t.id === currentTrack.id) ? "#f87171" : "none"}
                    className={likedTracks.some((t) => t.id === currentTrack.id) ? "text-red-400" : ""}
                  />
                </button>
                
                <button
                  onClick={() => handleDownload(currentTrack)}
                  className="p-2 rounded-full bg-gold-500/5 border border-gold-500/10 hover:border-gold-500/20 text-gray-400 hover:text-gold-400 transition-colors cursor-pointer"
                >
                  <Download size={16} />
                </button>
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* MOBILE BOTTOM NAV BAR (Hidden on desktop) */}
      <nav id="mobile-nav" className="md:hidden fixed bottom-16 left-0 right-0 z-30 flex items-center justify-around bg-black/90 border-t border-gold-500/10 py-1.5 backdrop-blur-md">
        <button
          onClick={() => { setActiveTab("inicio"); setSelectedPlaylist(null); }}
          className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
            activeTab === "inicio" && !selectedPlaylist ? "text-gold-400 drop-shadow-[0_0_8px_rgba(212,175,55,0.4)] font-bold" : "text-gray-400"
          }`}
        >
          <Home size={18} />
          Inicio
        </button>

        <button
          onClick={() => { setActiveTab("buscar"); setSelectedPlaylist(null); }}
          className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
            activeTab === "buscar" ? "text-gold-400 drop-shadow-[0_0_8px_rgba(212,175,55,0.4)] font-bold" : "text-gray-400"
          }`}
        >
          <Search size={18} />
          Buscar
        </button>

        <button
          onClick={() => { setActiveTab("favoritos"); setSelectedPlaylist(null); }}
          className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
            activeTab === "favoritos" ? "text-gold-400 drop-shadow-[0_0_8px_rgba(212,175,55,0.4)] font-bold" : "text-gray-400"
          }`}
        >
          <Heart size={18} />
          Favoritos
        </button>

        <button
          onClick={() => { setActiveTab("descargas"); setSelectedPlaylist(null); }}
          className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
            activeTab === "descargas" ? "text-gold-400 drop-shadow-[0_0_8px_rgba(212,175,55,0.4)] font-bold" : "text-gray-400"
          }`}
        >
          <Download size={18} />
          Offline
        </button>
      </nav>

      {/* DETAILED RESPONSIVE PLAYBAR MODULE (Sticky Bottom) */}
      <footer id="main-playbar" className="fixed bottom-0 left-0 right-0 z-40 bg-[#0a0a0a] border-t border-gold-500/15 px-4 py-3 shadow-gold-glow flex flex-col md:flex-row md:items-center md:justify-between gap-2.5">
        
        {/* Track brief details */}
        <div className="flex items-center gap-3 overflow-hidden min-w-[200px]">
          {currentTrack ? (
            <>
              <img
                src={currentTrack.artworkUrl}
                alt={currentTrack.title}
                referrerPolicy="no-referrer"
                onClick={() => setIsCoverExpanded(!isCoverExpanded)}
                className="h-11 w-11 rounded-lg object-cover cursor-pointer hover:border hover:border-gold-400 shadow-md shrink-0"
              />
              <div className="overflow-hidden">
                <h4 className="text-xs font-semibold text-white truncate leading-tight">{currentTrack.title}</h4>
                <p className="text-[10px] text-gold-400 truncate mt-0.5">{currentTrack.artistName}</p>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <div className="h-11 w-11 rounded-lg bg-[#121212]/60 flex items-center justify-center border border-gold-500/10">
                <Music className="text-gold-400/30" size={18} />
              </div>
              <p className="text-xs text-gray-500 italic">No hay sintonía activa</p>
            </div>
          )}
        </div>

        {/* Audio Engine Core Controller & scrubber */}
        <div className="flex flex-col items-center flex-1 max-w-2xl gap-1.5 px-2">
          {/* Controls button triggers */}
          <div className="flex items-center gap-5">
            <button
              onClick={() => {
                setShuffleMode(!shuffleMode);
                showNotification(shuffleMode ? "Mezcla aleatoria apagada" : "Activado modo aleatorio dorado", "info");
              }}
              className={`p-1 transition-all duration-350 cursor-pointer ${shuffleMode ? "text-gold-400 drop-shadow-[0_0_8px_rgba(212,175,55,0.4)]" : "text-gray-500 hover:text-white"}`}
              title="Aleatorio"
            >
              <span className="text-xs font-mono select-none">🔀</span>
            </button>

            <button
              onClick={handleSkipBack}
              className="p-1 text-gray-400 hover:text-gold-400 active:scale-90 transition-all cursor-pointer"
              title="Anterior"
            >
              <SkipBack size={18} fill="currentColor" />
            </button>

            <button
              onClick={handlePlayPause}
              id="playbar-play-toggle"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-r from-gold-300 via-gold-400 to-gold-600 text-black shadow-gold-glow hover:scale-105 active:scale-95 transition-all cursor-pointer"
              title={isPlaying ? "Pausar" : "Reproducir"}
            >
              {isPlaying ? <Pause size={16} fill="black" /> : <Play size={16} className="ml-0.5" fill="black" />}
            </button>

            <button
              onClick={handleSkipForward}
              className="p-1 text-gray-400 hover:text-gold-400 active:scale-90 transition-all cursor-pointer"
              title="Siguiente"
            >
              <SkipForward size={18} fill="currentColor" />
            </button>

            <button
              onClick={() => {
                const nextMode = repeatMode === "none" ? "all" : repeatMode === "all" ? "one" : "none";
                setRepeatMode(nextMode);
                showNotification(
                  nextMode === "all" ? "Repetir lista activa" : nextMode === "one" ? "Repetir esta pista dorado" : "Repetición apagada"
                );
              }}
              className={`p-1 text-xs font-mono text-center leading-none transition-all cursor-pointer ${repeatMode !== "none" ? "text-gold-400 font-bold drop-shadow-[0_0_8px_rgba(212,175,55,0.4)]" : "text-gray-500 hover:text-white"}`}
              title="Repetir"
            >
              {repeatMode === "none" && "🔁"}
              {repeatMode === "all" && "🔁"}
              {repeatMode === "one" && "🔂"}
            </button>
          </div>

          {/* Scrubber slider bar */}
          <div className="flex w-full items-center gap-2">
            <span className="text-[10px] font-mono text-gray-500 w-8 text-right">{formatTime(currentTime)}</span>
            <input
              type="range"
              min={0}
              max={duration || 100}
              value={currentTime}
              onChange={handleSeek}
              className="h-1 flex-1 rounded bg-[#222222] accent-gold-400 appearance-none cursor-pointer outline-none hover:h-1.5 transition-all"
            />
            <span className="text-[10px] font-mono text-gray-500 w-8 text-left">{formatTime(duration)}</span>
          </div>
        </div>

        {/* Right Playbar controls: Volume / cover toggle */}
        <div className="hidden md:flex items-center gap-3 justify-end min-w-[200px]">
          <button
            onClick={toggleMute}
            className="text-gray-400 hover:text-gold-400 transition-colors cursor-pointer"
          >
            {isMuted || volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={volume}
            onChange={handleVolume}
            className="w-20 h-1 rounded bg-[#222222] accent-gold-400 appearance-none cursor-pointer outline-none"
          />

          <button
            onClick={() => setIsCoverExpanded(!isCoverExpanded)}
            className={`p-1 rounded transition-all cursor-pointer ${isCoverExpanded ? "text-gold-400 drop-shadow-[0_0_8px_rgba(212,175,55,0.4)]" : "text-gray-500 hover:text-white"}`}
            title="Expandir Carátula"
          >
            <Maximize2 size={14} />
          </button>
        </div>
      </footer>

      {/* MOBILE POPUP/MODAL COVER ART VIEWER */}
      {isCoverExpanded && currentTrack && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/98 p-6 md:p-10 justify-between animate-fade-in">
          
          {/* Header */}
          <div className="flex items-center justify-between">
            <button
              onClick={() => setIsCoverExpanded(false)}
              className="text-gold-400 font-bold hover:text-gold-300 transition-colors cursor-pointer"
            >
              ← Ocultar
            </button>
            <span className="text-xs text-gold-450/70 font-mono">Detalle del Álbum</span>
            <div></div>
          </div>

          {/* Large cover image art */}
          <div className="flex flex-col items-center justify-center max-w-lg mx-auto w-full my-auto space-y-6">
            <div className="aspect-square w-full rounded-2xl bg-[#121212]/60 overflow-hidden border border-gold-500/20 shadow-gold-glow">
              <img
                src={currentTrack.artworkUrl}
                alt={currentTrack.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>

            <div className="text-center space-y-2">
              <h2 className="text-2xl font-black font-display text-white">{currentTrack.title}</h2>
              <p className="text-md text-gold-400 font-medium">{currentTrack.artistName}</p>
              <p className="text-xs text-gray-500 italic">{currentTrack.album}</p>
            </div>
          </div>

          {/* Action Footer */}
          <div className="flex justify-center gap-6 pb-4">
            <button
              onClick={() => handleLikeToggle(currentTrack)}
              className="flex items-center gap-2 border border-red-500/30 bg-red-950/5 px-6 py-3 rounded-full text-sm font-bold text-red-300 cursor-pointer hover:bg-red-950/20 transition-all"
            >
              <Heart
                size={18}
                fill={likedTracks.some((t) => t.id === currentTrack.id) ? "currentColor" : "none"}
              /> {likedTracks.some((t) => t.id === currentTrack.id) ? "Guardada" : "Favoritar"}
            </button>

            <button
              onClick={() => {
                handleDownload(currentTrack);
                setIsCoverExpanded(false);
              }}
              className="flex items-center gap-2 border border-gold-500/30 bg-gold-950/10 hover:bg-gold-950/20 px-6 py-3 rounded-full text-sm font-bold text-gold-300 shadow cursor-pointer transition-all"
            >
              <Download size={18} /> Descargar Offline
            </button>
          </div>
        </div>
      )}

      {/* AUTHENTICATION SYSTEM REGISTER / LOGIN MODAL */}
      {isAuthModalOpen && (
        <AuthModal
          onClose={() => setIsAuthModalOpen(false)}
          onAuthSuccess={handleAuthSuccess}
        />
      )}
    </div>
  );
}
