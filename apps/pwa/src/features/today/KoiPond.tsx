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
        if (typeof data.current?.is_day === "number" && data.current.is_day === 0) setPhase("night");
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
    <section className={`koi-pond koi-${phase} koi-weather-${weather} koi-season-${season} ${mood}`} aria-label={`Living koi pond. ${labels[phase]}. ${weatherLabel}. ${routinesDone} of ${routinesTotal} routines completed today.`}>
      <div className="pond-sky" aria-hidden="true">
        <span className="pond-sun" /><span className="pond-moon" /><span className="pond-cloud pond-cloud-one" /><span className="pond-cloud pond-cloud-two" />
        <span className="pond-hill pond-hill-back" /><span className="pond-hill pond-hill-front" />
        <span className="pond-branch"><i /><i /><i /><i /><i /></span><span className="pond-season-canopy" />
      </div>
      <div className="pond-water" aria-hidden="true">
        <span className="pond-ripple ripple-one" /><span className="pond-ripple ripple-two" /><span className="pond-ripple ripple-three" />
        <svg className="pond-koi koi-one" viewBox="0 0 180 90"><path d="M22 45 C42 12 112 12 139 43 C113 76 43 77 22 45Z" fill="#f3eee1" /><path d="M25 45 L3 22 L8 44 L2 67Z" fill="#d77d55" /><path d="M58 25 Q76 42 57 62 Q42 47 58 25Z" fill="#d77d55" /><path d="M103 20 Q120 43 103 67 Q88 43 103 20Z" fill="#d77d55" /><circle cx="132" cy="38" r="3" fill="#27353a" /></svg>
        <svg className="pond-koi koi-two" viewBox="0 0 180 90"><path d="M22 45 C42 12 112 12 139 43 C113 76 43 77 22 45Z" fill="#e9a65f" /><path d="M25 45 L3 22 L8 44 L2 67Z" fill="#f4ead8" /><path d="M74 20 Q91 43 74 68 Q59 43 74 20Z" fill="#f4ead8" /><path d="M116 25 Q130 43 116 62 Q104 43 116 25Z" fill="#f4ead8" /><circle cx="132" cy="38" r="3" fill="#27353a" /></svg>
        <svg className="pond-koi koi-three" viewBox="0 0 180 90"><path d="M22 45 C42 12 112 12 139 43 C113 76 43 77 22 45Z" fill="#f5f0e5" /><path d="M25 45 L3 22 L8 44 L2 67Z" fill="#e2b94f" /><path d="M84 20 Q101 43 84 68 Q69 43 84 20Z" fill="#e2b94f" /><circle cx="132" cy="38" r="3" fill="#27353a" /></svg>
        <span className="pond-lily lily-one" /><span className="pond-lily lily-two" /><span className="pond-lily lily-three" />
        <span className="pond-plant plant-left" /><span className="pond-plant plant-right" />
        <span className="pond-stone stone-one" /><span className="pond-stone stone-two" /><span className="pond-progress-bloom" />
      </div>
      <div className="pond-caption"><span className="pond-caption-kicker">YOUR LITTLE SANCTUARY</span><strong>{labels[phase]}</strong><span>{weatherLabel}</span><span className="pond-rhythm">{routinesTotal > 0 ? `${routinesDone} of ${routinesTotal} daily rhythms` : "A new day, at your own pace"}</span></div>
    </section>
  );
}
