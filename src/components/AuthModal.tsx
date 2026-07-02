import React, { useState } from "react";
import { User, Lock, X, LogIn, UserPlus } from "lucide-react";

interface AuthModalProps {
  onClose: () => void;
  onAuthSuccess: (username: string, likedTracks: any[], playlists: any[]) => void;
}

export default function AuthModal({ onClose, onAuthSuccess }: AuthModalProps) {
  const [isLogin, setIsLogin] = useState(true);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");
    if (!username.trim() || !password.trim()) {
      setError("Por favor completa todos los campos.");
      return;
    }

    setLoading(true);
    const endpoint = isLogin ? "/api/auth/login" : "/api/auth/register";

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Algo salió mal");
      }

      if (isLogin) {
        onAuthSuccess(data.user.username, data.likedTracks || [], data.playlists || []);
        onClose();
      } else {
        setSuccessMsg("¡Registro exitoso! Iniciando sesión...");
        setTimeout(() => {
          setIsLogin(true);
          handleSubmitAutoLogin();
        }, 1500);
      }
    } catch (err: any) {
      setError(err.message || "Error al conectar con el servidor.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitAutoLogin = async () => {
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await response.json();
      if (response.ok) {
        onAuthSuccess(data.user.username, data.likedTracks || [], data.playlists || []);
        onClose();
      }
    } catch (err) {
      console.error("Auto login error:", err);
    }
  };

  return (
    <div id="auth-modal" className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md transition-all duration-300">
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-yellow-600/30 bg-[#16130b] p-8 shadow-gold-heavy">
        {/* Background ambient gold gradient */}
        <div className="absolute -top-24 -left-24 h-48 w-48 rounded-full bg-yellow-500/10 blur-3xl"></div>
        <div className="absolute -bottom-24 -right-24 h-48 w-48 rounded-full bg-yellow-600/10 blur-3xl"></div>

        {/* Close Button */}
        <button
          onClick={onClose}
          id="btn-close-auth"
          className="absolute top-4 right-4 text-gray-400 hover:text-yellow-400 transition-colors"
        >
          <X size={20} />
        </button>

        {/* Brand Header */}
        <div className="text-center mb-6 relative">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-yellow-400 to-amber-600 p-0.5 shadow-md mb-2">
            <span className="text-xl font-bold text-black font-display tracking-widest">H</span>
          </div>
          <h2 className="text-2xl font-bold font-display text-transparent bg-clip-text bg-gradient-to-r from-yellow-400 via-amber-200 to-yellow-500">
            Habibi Music 2.0
          </h2>
          <p className="text-xs text-yellow-500/70 mt-1">Siente el Brillo Dorado</p>
        </div>

        {/* Mode Selector */}
        <div className="flex border-b border-yellow-600/20 mb-6">
          <button
            onClick={() => { setIsLogin(true); setError(""); }}
            id="tab-login"
            className={`flex-1 pb-2 text-center text-sm font-semibold transition-colors ${
              isLogin ? "text-yellow-400 border-b-2 border-yellow-400" : "text-gray-400 hover:text-gray-200"
            }`}
          >
            Iniciar Sesión
          </button>
          <button
            onClick={() => { setIsLogin(false); setError(""); }}
            id="tab-register"
            className={`flex-1 pb-2 text-center text-sm font-semibold transition-colors ${
              !isLogin ? "text-yellow-400 border-b-2 border-yellow-400" : "text-gray-400 hover:text-gray-200"
            }`}
          >
            Registrarse
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-lg bg-red-950/50 border border-red-500/30 p-3 text-xs text-red-300">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="rounded-lg bg-emerald-950/50 border border-emerald-500/30 p-3 text-xs text-emerald-300">
              {successMsg}
            </div>
          )}

          {/* Username Input */}
          <div>
            <label className="block text-xs font-medium text-yellow-400/80 mb-1">Nombre de Usuario</label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-gray-500">
                <User size={16} />
              </span>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="habibi_listener"
                className="w-full rounded-lg border border-yellow-600/20 bg-[#251e12] py-2 pl-10 pr-4 text-sm text-white placeholder-gray-500 outline-none focus:border-yellow-400 focus:ring-1 focus:ring-yellow-400"
                required
              />
            </div>
          </div>

          {/* Password Input */}
          <div>
            <label className="block text-xs font-medium text-yellow-400/80 mb-1">Contraseña</label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-gray-500">
                <Lock size={16} />
              </span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-yellow-600/20 bg-[#251e12] py-2 pl-10 pr-4 text-sm text-white placeholder-gray-500 outline-none focus:border-yellow-400 focus:ring-1 focus:ring-yellow-400"
                required
              />
            </div>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            id="auth-submit-btn"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-yellow-500 to-amber-600 py-2.5 px-4 text-sm font-bold text-black transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
          >
            {loading ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-black border-t-transparent"></span>
            ) : isLogin ? (
              <>
                <LogIn size={16} /> Iniciar Sesión Dorado
              </>
            ) : (
              <>
                <UserPlus size={16} /> Crear Cuenta Dorada
              </>
            )}
          </button>
        </form>

        <div className="mt-4 text-center">
          <p className="text-xs text-gray-500">
            {isLogin ? "¿Nuevo en Habibi Music?" : "¿Ya tienes cuenta?"}{" "}
            <button
              onClick={() => { setIsLogin(!isLogin); setError(""); }}
              className="text-yellow-400 font-semibold hover:underline"
            >
              {isLogin ? "Regístrate ahora" : "Inicia sesión aquí"}
            </button>
          </p>
        </div>

        {/* Multi device info */}
        <div className="mt-6 border-t border-yellow-600/10 pt-4 text-center">
          <p className="text-[10px] text-yellow-500/50">
            * Con tu cuenta dorada de Habibi se activará la sincronización en la nube para mantener tus bibliotecas y playlists unificadas en todos tus dispositivos.
          </p>
        </div>
      </div>
    </div>
  );
}
