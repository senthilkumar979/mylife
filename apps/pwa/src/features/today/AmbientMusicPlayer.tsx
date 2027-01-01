"use client";

import { useEffect, useRef, useState } from "react";
import { Disc3, ListMusic, Pause, Play, Repeat, Shuffle, SkipBack, SkipForward, Volume2 } from "lucide-react";

const TRACKS = [
  {
    title: "Soothing Background for Meditation",
    artist: "Universfield",
    duration: "6:16",
    src: "/audio/soothing-background-for-meditation.mp3",
    source: "https://pixabay.com/music/meditationspiritual-soothing-background-for-meditation-295958/",
  },
  {
    title: "Deep Relaxation",
    artist: "SamuelFJohanns",
    duration: "Ambient instrumental",
    src: "/audio/deep-relaxation.mp3",
    source: "https://pixabay.com/music/ambient-deep-relaxation-11497/",
  },
  {
    title: "Soothing Calm Soundscape",
    artist: "Universfield",
    duration: "2:41",
    src: "/audio/soothing-calm-soundscape.mp3",
    source: "https://pixabay.com/music/ambient-soothing-calm-soundscape-185901/",
  },
];

const STORAGE_KEY = "mylife:ambient-music";

export function AmbientMusicPlayer() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [trackIndex, setTrackIndex] = useState(0);
  const [volume, setVolume] = useState(0.24);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [loop, setLoop] = useState(true);
  const [shuffle, setShuffle] = useState(false);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);

  const track = TRACKS[trackIndex];

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (!saved) return;
      const parsed = JSON.parse(saved) as { trackIndex?: number; volume?: number };
      if (typeof parsed.trackIndex === "number" && parsed.trackIndex >= 0 && parsed.trackIndex < TRACKS.length) setTrackIndex(parsed.trackIndex);
      if (typeof parsed.volume === "number" && parsed.volume >= 0 && parsed.volume <= 1) setVolume(parsed.volume);
    } catch {
      // Ignore unavailable or malformed local preferences.
    } finally {
      setPreferencesLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!preferencesLoaded) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ trackIndex, volume }));
    } catch {
      // Playback remains available when storage is disabled.
    }
  }, [trackIndex, volume, preferencesLoaded]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume, isReady]);

  useEffect(() => {
    setIsReady(false);
    setHasError(false);
    setIsPlaying(false);
    audioRef.current?.load();
  }, [trackIndex]);

  const selectTrack = (nextIndex: number) => {
    setTrackIndex((nextIndex + TRACKS.length) % TRACKS.length);
  };

  const nextTrack = () => {
    if (shuffle && TRACKS.length > 1) {
      let next = trackIndex;
      while (next === trackIndex) next = Math.floor(Math.random() * TRACKS.length);
      selectTrack(next);
      return;
    }
    selectTrack(trackIndex + 1);
  };

  const togglePlayback = async () => {
    const audio = audioRef.current;
    if (!audio || !isReady) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      return;
    }
    try {
      await audio.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
    }
  };

  return (
    <section className="ambient-music" aria-label="Ambient music player">
      <audio
        ref={audioRef}
        src={track.src}
        preload="auto"
        loop={loop}
        onCanPlay={() => { setIsReady(true); setHasError(false); if (audioRef.current) audioRef.current.volume = volume; }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={nextTrack}
        onError={() => { setIsReady(false); setIsPlaying(false); setHasError(true); }}
      />
      <div className="ambient-music-heading">
        <span className="ambient-music-icon"><Disc3 size={17} aria-hidden="true" /></span>
        <div><strong>Quiet sounds</strong><small>Settle into the moment</small></div>
      </div>
      <div className="ambient-track">
        <div className="ambient-track-art"><ListMusic size={19} aria-hidden="true" /></div>
        <div className="ambient-track-copy">
          <strong>{track.title}</strong>
          <span>{track.artist} · {track.duration}</span>
        </div>
        <a href={track.source} target="_blank" rel="noreferrer" className="ambient-track-source" aria-label={`Track details for ${track.title}`}>Source</a>
      </div>
      <div className="ambient-player-controls">
        <button type="button" onClick={() => selectTrack(trackIndex - 1)} aria-label="Previous track"><SkipBack size={17} /></button>
        <button type="button" className="ambient-play-toggle" onClick={togglePlayback} disabled={!isReady} aria-label={isPlaying ? "Pause music" : "Play music"}>
          {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
        </button>
        <button type="button" onClick={nextTrack} aria-label="Next track"><SkipForward size={17} /></button>
        <button type="button" className={shuffle ? "is-active" : ""} onClick={() => setShuffle(value => !value)} aria-label={shuffle ? "Disable shuffle" : "Enable shuffle"} aria-pressed={shuffle}><Shuffle size={16} /></button>
        <button type="button" className={loop ? "is-active" : ""} onClick={() => setLoop(value => !value)} aria-label={loop ? "Disable repeat" : "Enable repeat"} aria-pressed={loop}><Repeat size={16} /></button>
      </div>
      <label className="ambient-volume">
        <Volume2 size={16} aria-hidden="true" />
        <input type="range" min="0" max="1" step="0.01" value={volume} aria-label="Music volume" onChange={event => setVolume(Number(event.target.value))} />
      </label>
      <p className="ambient-music-status" role="status">
        {hasError ? "Add the MP3 files to public/audio to enable playback." : isReady ? (isPlaying ? "Now playing" : "Ready when you are") : "Music is off by default. Audio files are not installed yet."}
      </p>
    </section>
  );
}
