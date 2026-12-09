"use client";

import { createContext, useContext, useState, useRef, useEffect, useCallback, ReactNode } from "react";
import { siteConfig } from "@/siteConfig";

/**
 * 音乐卡片旁的短句池。
 * 原本调用 uapis 的随机短句接口，返回内容不可控，出现过消极或戏谑的句子，
 * 与站点的温暖定位不符；改为本地固定文案，同时去掉一处外部依赖。
 */
const SAYINGS: string[] = [
  "今天也辛苦了，先把耳机戴上。",
  "音乐停下之前，不用急着回答任何问题。",
  "有些心情写在歌里，比说出来更清楚。",
  "慢慢来，比较快。",
  "允许自己走慢一点，路一直都在。",
  "把今天过好，就已经很了不起。",
  "情绪来了就听一首，走了再看书。",
  "认真生活的人，值得被温柔以待。",
  "喜欢的事不必做得完美，先做得开心。",
  "愿你今天遇见的都是善意。",
];

function parseLrc(lrcText: string) {
  if (!lrcText || lrcText.length > 30000) return [];
  const lines = lrcText.split(/\r?\n/);
  const result: { time: number; text: string }[] = [];
  for (const line of lines) {
    const matches = [...line.matchAll(/\[(\d{2,}):(\d{2})(?:\.(\d{2,3}))?\]/g)];
    if (matches.length > 0) {
      const text = line
        .replace(/\[\d{2,}:\d{2}(?:\.\d{2,3})?\]/g, "")
        .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\ufeff]/g, "")
        .trim();
      if (text) {
        for (const match of matches) {
          const min = parseInt(match[1]);
          const sec = parseInt(match[2]);
          const ms = match[3] ? parseInt(match[3]) : 0;
          const divisor = match[3] && match[3].length === 3 ? 1000 : 100;
          result.push({ time: min * 60 + sec + ms / divisor, text });
        }
      }
    }
  }
  return result.sort((a, b) => a.time - b.time);
}

type PlayMode = "loop" | "single" | "random";

/**
 * 音频统一走本站中转。
 * 浏览器直连网易云 CDN 会间歇性拿到「URL过滤」反爬页（表现为点了播放没反应），
 * 由服务器代取可以绕开这个问题，同时顺带解决防盗链与跨域。
 */
function toStreamUrl(src: string) {
  if (!src) return "";
  if (!/^https?:\/\//i.test(src)) return src;
  return `/yxl/api/music/stream?url=${encodeURIComponent(src)}`;
}

interface Song {
  id: string;
  title: string;
  artist: string;
  cover: string;
  src: string;
  lrcUrl: string;
  lyrics: { time: number; text: string }[];
}

interface MusicContextType {
  playlist: Song[];
  currentIndex: number;
  currentSong: Song | undefined;
  isPlaying: boolean;
  progress: number;
  currentTime: number;
  duration: number;
  currentLyric: string;
  allLyrics: { time: number; text: string }[];
  lyricsLoading: boolean;
  isLoading: boolean;
  volume: number;
  isMuted: boolean;
  playMode: PlayMode;
  saying: string;
  refreshSaying: () => void;
  togglePlay: () => void;
  nextSong: () => void;
  prevSong: () => void;
  handleSeek: (value: number) => void;
  playSong: (index: number) => void;
  setVolume: (value: number) => void;
  toggleMute: () => void;
  togglePlayMode: () => void;
}

const MusicContext = createContext<MusicContextType | null>(null);

export function MusicProvider({ children }: { children: ReactNode }) {
  const [playlist, setPlaylist] = useState<Song[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [lyrics, setLyrics] = useState<{ time: number; text: string }[]>([]);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [currentLyric, setCurrentLyric] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [volume, setVolumeState] = useState(0.8);
  const [isMuted, setIsMuted] = useState(false);
  const [playMode, setPlayMode] = useState<PlayMode>("loop");
  const [saying, setSaying] = useState<string>(
    () => SAYINGS[Math.floor(Math.random() * SAYINGS.length)]
  );
  const audioRef = useRef<HTMLAudioElement>(null);
  const playModeRef = useRef(playMode);
  const nextSongRef = useRef<() => void>(() => {});

  // 供事件回调读取最新值（避免闭包拿到旧 state）
  const playlistRef = useRef<Song[]>([]);
  const indexRef = useRef(0);
  const retriedRef = useRef<Set<string>>(new Set());
  const errorStreakRef = useRef(0);

  useEffect(() => { playlistRef.current = playlist; }, [playlist]);
  useEffect(() => { indexRef.current = currentIndex; }, [currentIndex]);

  // 短句使用本地文案池：外部接口返回内容随机，可能出现消极或与站点调性不符的句子。
  const refreshSaying = useCallback(() => {
    setSaying((prev) => {
      let next = prev;
      let guard = 0;
      while (next === prev && guard < 10) {
        next = SAYINGS[Math.floor(Math.random() * SAYINGS.length)];
        guard += 1;
      }
      return next;
    });
  }, []);

  useEffect(() => { refreshSaying(); }, [refreshSaying]);

  // Fetch playlist from local API (uses @meting/core on server)
  const loadPlaylist = useCallback(async () => {
    try {
      // 优先从 API 获取动态配置，回退到静态 siteConfig
      let playlistId = siteConfig.cloudMusicPlaylistId;
      let musicIds: string[] = siteConfig.cloudMusicIds as string[];
      try {
        const configRes = await fetch("/yxl/api/site-config");
        if (configRes.ok) {
          const config = await configRes.json();
          if (config.cloud_music_playlist_id) {
            playlistId = config.cloud_music_playlist_id;
          }
          if (config.cloud_music_ids) {
            try {
              const parsed = JSON.parse(config.cloud_music_ids);
              if (Array.isArray(parsed) && parsed.length > 0) musicIds = parsed;
            } catch { /* ignore */ }
          }
        }
      } catch { /* 用静态配置回退 */ }

      let apiUrl = "";
      if (playlistId) {
        apiUrl = `/yxl/api/music?id=${playlistId}`;
      } else if (musicIds?.length > 0) {
        apiUrl = `/yxl/api/music?ids=${musicIds.join(",")}`;
      }

      if (!apiUrl) return;

      const res = await fetch(apiUrl);
      const data = await res.json();

      const songs = (Array.isArray(data) ? data : [])
        .map((r: Record<string, string>) => ({
          id: String(r.id || Math.random()),
          title: String(r.title || r.name || "未知歌曲"),
          artist: String(r.artist || r.author || "未知歌手"),
          cover: String(r.cover || r.pic || ""),
          src: toStreamUrl(String(r.src || r.url || "")),
          lrcUrl: String(r.lrcUrl || r.lrc || ""),
          lyrics: [] as { time: number; text: string }[],
        }))
        .filter((s) => s.src);

      if (songs.length > 0) {
        setPlaylist(songs);
        retriedRef.current.clear();
        errorStreakRef.current = 0;
      }
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      await loadPlaylist();
      if (mounted) setIsLoading(false);
    })();
    return () => { mounted = false; };
  }, [loadPlaylist]);

  // Fetch lyrics when song changes
  useEffect(() => {
    if (playlist.length === 0) return;
    const song = playlist[currentIndex];
    if (!song) return;
    let mounted = true;
    setLyrics([]);
    setCurrentLyric("");

    if (song.lrcUrl) {
      setLyricsLoading(true);
      fetch(song.lrcUrl, { cache: "no-store" })
        .then((r) => r.text())
        .then((text) => {
          if (!mounted) return;
          const parsed = parseLrc(text);
          setLyrics(parsed);
          setPlaylist((prev) => {
            const next = [...prev];
            if (next[currentIndex]) next[currentIndex] = { ...next[currentIndex], lyrics: parsed };
            return next;
          });
        })
        .catch(() => {})
        .finally(() => { if (mounted) setLyricsLoading(false); });
    }
    return () => { mounted = false; };
  }, [currentIndex, playlist.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const currentSrc = playlist[currentIndex]?.src;

  // 播放状态与音源保持同步：切歌或换地址后自动续播
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentSrc) return;
    if (isPlaying) {
      const p = audio.play();
      if (p && typeof p.catch === "function") {
        // 被拒绝时不做静默处理，留一条线索便于排查；真正的坏源由 onError 兜底
        p.catch((err: unknown) => {
          console.warn("[music] play() 被拒绝:", (err as Error)?.name || err);
        });
      }
    } else {
      audio.pause();
    }
  }, [isPlaying, currentIndex, currentSrc]);

  // Sync volume
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = isMuted ? 0 : volume;
  }, [volume, isMuted]);

  const togglePlay = useCallback(() => {
    if (playlistRef.current.length === 0) return;
    setIsPlaying((p) => !p);
  }, []);

  const nextSong = useCallback(() => {
    if (playMode === "random") {
      setCurrentIndex(Math.floor(Math.random() * playlist.length));
    } else {
      setCurrentIndex((p) => (p + 1) % playlist.length);
    }
  }, [playMode, playlist.length]);

  useEffect(() => { playModeRef.current = playMode; }, [playMode]);
  useEffect(() => { nextSongRef.current = nextSong; }, [nextSong]);

  const prevSong = useCallback(() => {
    if (playMode === "random") {
      setCurrentIndex(Math.floor(Math.random() * playlist.length));
    } else {
      setCurrentIndex((p) => (p - 1 + playlist.length) % playlist.length);
    }
  }, [playMode, playlist.length]);

  const playSong = useCallback((index: number) => {
    setCurrentIndex(index);
    setIsPlaying(true);
  }, []);

  const handleTimeUpdate = useCallback(() => {
    if (!audioRef.current) return;
    const ct = audioRef.current.currentTime;
    const dur = audioRef.current.duration || 0;
    setCurrentTime(ct);
    setDuration(dur);
    setProgress(dur > 0 ? (ct / dur) * 100 : 0);
    if (lyrics.length > 0) {
      const active = [...lyrics].reverse().find((l) => ct >= l.time);
      if (active) setCurrentLyric(active.text);
    }
  }, [lyrics]);

  const handleEnded = useCallback(() => {
    if (playModeRef.current === "single" && audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => {});
    } else {
      nextSongRef.current();
    }
  }, []);

  const handleSeek = useCallback((value: number) => {
    setProgress(value);
    if (audioRef.current?.duration) {
      audioRef.current.currentTime = (value / 100) * audioRef.current.duration;
    }
  }, []);

  const setVolume = useCallback((val: number) => {
    setVolumeState(val);
    if (isMuted && val > 0) setIsMuted(false);
  }, [isMuted]);

  const toggleMute = useCallback(() => setIsMuted((p) => !p), []);

  const togglePlayMode = useCallback(() => {
    setPlayMode((p) => (p === "loop" ? "single" : p === "single" ? "random" : "loop"));
  }, []);

  // 播放成功，重置连续失败计数
  const handlePlaying = useCallback(() => {
    errorStreakRef.current = 0;
  }, []);

  // 这首歌确实播不了：跳到下一首；整张歌单都不行则重新拉取歌单
  const skipBrokenSong = useCallback(() => {
    const list = playlistRef.current;
    if (list.length <= 1) {
      setIsPlaying(false);
      return;
    }
    errorStreakRef.current += 1;
    if (errorStreakRef.current >= list.length) {
      errorStreakRef.current = 0;
      retriedRef.current.clear();
      setIsPlaying(false);
      void loadPlaylist();
      return;
    }
    setCurrentIndex((p) => (p + 1) % list.length);
    setIsPlaying(true);
  }, [loadPlaylist]);

  // 音源出错：先尝试换一个最新地址重试一次，仍失败再跳过
  const handleAudioError = useCallback(() => {
    const list = playlistRef.current;
    const idx = indexRef.current;
    const song = list[idx];
    if (!song) {
      setIsPlaying(false);
      return;
    }

    if (!retriedRef.current.has(song.id)) {
      retriedRef.current.add(song.id);
      fetch(`/yxl/api/music?ids=${encodeURIComponent(song.id)}`)
        .then((r) => r.json())
        .then((d) => {
          const fresh = Array.isArray(d) ? (d[0] as { src?: string } | undefined) : undefined;
          const proxied = fresh?.src ? toStreamUrl(fresh.src) : "";
          if (proxied && proxied !== song.src) {
            setPlaylist((prev) => prev.map((s, i) => (i === idx ? { ...s, src: proxied } : s)));
            setIsPlaying(true);
          } else {
            skipBrokenSong();
          }
        })
        .catch(() => skipBrokenSong());
      return;
    }

    skipBrokenSong();
  }, [skipBrokenSong]);

  return (
    <MusicContext.Provider
      value={{
        playlist, currentIndex, currentSong: playlist[currentIndex],
        isPlaying, progress, currentTime, duration,
        currentLyric, allLyrics: lyrics, lyricsLoading, isLoading,
        volume, isMuted, playMode, saying, refreshSaying,
        togglePlay, nextSong, prevSong, handleSeek, playSong,
        setVolume, toggleMute, togglePlayMode,
      }}
    >
      {children}
      {playlist[currentIndex] && (
        <audio
          ref={audioRef}
          src={playlist[currentIndex].src}
          onTimeUpdate={handleTimeUpdate}
          onEnded={handleEnded}
          onLoadedMetadata={handleTimeUpdate}
          onError={handleAudioError}
          onPlaying={handlePlaying}
        />
      )}
    </MusicContext.Provider>
  );
}

export function useMusic() {
  const ctx = useContext(MusicContext);
  if (!ctx) throw new Error("useMusic must be used within MusicProvider");
  return ctx;
}
