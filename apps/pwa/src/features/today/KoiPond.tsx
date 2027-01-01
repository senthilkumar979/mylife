"use client";

import { useEffect, useState } from "react";

type PondWeather = "clear" | "rain" | "snow";
type PondPhase = "dawn" | "day" | "dusk" | "night";
type PondSeason = "spring" | "summer" | "autumn" | "winter";

function phaseForHour(hour: number): PondPhase {
  if (hour < 7) return "dawn";
  if (hour < 17) return "day";
  if (hour < 20) return "dusk";
  return "night";
}

function seasonForDate(date: Date): PondSeason {
  const month = date.getMonth();
  if (month >= 2 && month <= 4) return "spring";
  if (month >= 5 && month <= 7) return "summer";
  if (month >= 8 && month <= 10) return "autumn";
  return "winter";
}

function weatherForCode(code: number): PondWeather {
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "rain";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "snow";
  return "clear";
}

export function KoiPond({ routinesDone, routinesTotal }: { routinesDone: number; routinesTotal: number }) {
  const [phase, setPhase] = useState<PondPhase>(() => phaseForHour(new Date().getHours()));
  const [weather, setWeather] = useState<PondWeather>("clear");
  const [weatherLabel, setWeatherLabel] = useState("Local conditions");
  const [season, setSeason] = useState<PondSeason>(() => seasonForDate(new Date()));

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setPhase(phaseForHour(now.getHours()));
      setSeason(seasonForDate(now));
    };
    updateClock();
    const clock = window.setInterval(updateClock, 60_000);
    let active = true;
    const loadWeather = async () => {
      try {
        const response = await fetch("https://api.open-meteo.com/v1/forecast?latitude=51.1917&longitude=5.1167&current=temperature_2m,weather_code,is_day,rain,snowfall&timezone=Europe%2FBrussels");
        if (!response.ok) throw new Error("Weather unavailable");
        const data = await response.json();
        if (!active) return;
        const next = weatherForCode(Number(data.current?.weather_code ?? 0));
        setWeather(next);
        setWeatherLabel(next === "rain" ? "Rain over Mol" : next === "snow" ? "Snow over Mol" : "Weather in Mol");
        if (typeof data.current?.is_day === "number") setPhase(data.current.is_day === 0 ? "night" : phaseForHour(new Date().getHours()));
      } catch {
        if (active) setWeatherLabel("Weather unavailable · local time scene");
      }
    };
    void loadWeather();
    const refresh = window.setInterval(() => void loadWeather(), 30 * 60_000);
    return () => { active = false; window.clearInterval(clock); window.clearInterval(refresh); };
  }, []);

  const labels: Record<PondPhase, string> = { dawn: "A quiet morning", day: "A little moment of calm", dusk: "Evening by the pond", night: "A peaceful night" };
  const progress = routinesTotal > 0 ? Math.min(1, routinesDone / routinesTotal) : 0;
  const mood = progress >= 1 && routinesTotal > 0 ? "pond-complete" : progress >= 0.5 ? "pond-growing" : "pond-calm";

  return (
    <section
      className={`koi-pond koi-${phase} koi-weather-${weather} koi-season-${season} ${mood}`}
      aria-label={`Japanese garden koi pond. ${labels[phase]}. ${weatherLabel}. ${routinesDone} of ${routinesTotal} routines completed today.`}
    >
      <div className="pond-photo" aria-hidden="true" />
      <div className="pond-photo-atmosphere" aria-hidden="true" />
      <div className="pond-life" aria-hidden="true">
        <span className="pond-water-glint glint-one" />
        <span className="pond-water-glint glint-two" />
        <span className="pond-water-glint glint-three" />
        <span className="pond-water-ring ring-one" />
        <span className="pond-water-ring ring-two" />
        <svg className="pond-live-koi live-koi-one" viewBox="0 0 160 72">
          <path d="M22 36 C42 8 105 8 132 35 C105 64 42 64 22 36Z" fill="#f4eee0" />
          <path d="M24 36 2 14 8 36 2 58Z" fill="#c85e3f" />
          <path d="M58 17 Q76 36 58 55 Q43 36 58 17Z" fill="#c85e3f" />
          <path d="M99 15 Q116 36 99 57 Q84 36 99 15Z" fill="#c85e3f" />
          <circle cx="124" cy="29" r="2.8" fill="#24332d" />
        </svg>
        <svg className="pond-live-koi live-koi-two" viewBox="0 0 160 72">
          <path d="M22 36 C42 8 105 8 132 35 C105 64 42 64 22 36Z" fill="#e7a64e" />
          <path d="M24 36 2 14 8 36 2 58Z" fill="#fff1d7" />
          <path d="M78 14 Q96 36 78 58 Q63 36 78 14Z" fill="#fff1d7" />
          <circle cx="124" cy="29" r="2.8" fill="#24332d" />
        </svg>
      </div>
      <div className="pond-caption">
        <span className="pond-caption-kicker">YOUR LITTLE SANCTUARY</span>
        <strong>{labels[phase]}</strong>
        <span>{weatherLabel}</span>
        <span className="pond-rhythm">{routinesTotal > 0 ? `${routinesDone} of ${routinesTotal} daily rhythms` : "A new day, at your own pace"}</span>
      </div>
    </section>
  );
}
