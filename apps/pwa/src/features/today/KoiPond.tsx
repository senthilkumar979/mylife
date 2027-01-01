"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { PondCanvas, type PondCanvasHandle } from "@/features/today/PondCanvas";
import { fetchPondWeather, resolvePondPlace, type PondPlace } from "@/lib/pond/location";
import { pondWeatherClass, type PondSky } from "@/lib/pond/live/sky";
import {
  hourInTimeZone,
  monthInTimeZone,
  POND_PHASE_LABELS,
  phaseForHour,
  phaseForSun,
  seasonForMonth,
  type PondPhase,
  type PondSeason
} from "@/lib/pond/scene";

export function KoiPond({ routinesDone, routinesTotal }: { routinesDone: number; routinesTotal: number }) {
  const pondRef = useRef<PondCanvasHandle>(null);
  const [phase, setPhase] = useState<PondPhase>(() => phaseForHour(new Date().getHours()));
  const [sky, setSky] = useState<PondSky>("sunny");
  const [weatherLabel, setWeatherLabel] = useState("Reading local sky");
  const [season, setSeason] = useState<PondSeason>(() => seasonForMonth(new Date().getMonth(), 0));
  const weather = pondWeatherClass(sky);

  useEffect(() => {
    let active = true;
    let place: PondPlace | null = null;
    let sunriseMs = Number.NaN;
    let sunsetMs = Number.NaN;

    const updateClock = () => {
      const now = new Date();
      const timeZone = place?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
      const latitude = place?.latitude ?? 0;
      setSeason(seasonForMonth(monthInTimeZone(now, timeZone), latitude));
      if (Number.isFinite(sunriseMs) && Number.isFinite(sunsetMs)) setPhase(phaseForSun(now.getTime(), sunriseMs, sunsetMs));
      else setPhase(phaseForHour(hourInTimeZone(now, timeZone)));
    };

    const loadScene = async () => {
      place = place ?? await resolvePondPlace();
      if (!active) return;
      updateClock();
      if (!place.hasCoordinates) {
        setWeatherLabel("Local time scene");
        return;
      }
      try {
        const reading = await fetchPondWeather(place);
        if (!active) return;
        place = { ...place, timeZone: reading.timeZone };
        sunriseMs = reading.sunriseMs;
        sunsetMs = reading.sunsetMs;
        setSky(reading.sky);
        setWeatherLabel(reading.label);
        updateClock();
      } catch {
        if (active) setWeatherLabel("Weather unavailable · local time scene");
      }
    };

    updateClock();
    void loadScene();
    const clock = window.setInterval(updateClock, 60_000);
    const refresh = window.setInterval(() => void loadScene(), 30 * 60_000);
    return () => {
      active = false;
      window.clearInterval(clock);
      window.clearInterval(refresh);
    };
  }, []);

  const progress = routinesTotal > 0 ? Math.min(1, routinesDone / routinesTotal) : 0;
  const mood = progress >= 1 && routinesTotal > 0 ? "pond-complete" : progress >= 0.5 ? "pond-growing" : "pond-calm";

  const feedPond = (event: PointerEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest("button")) return;
    pondRef.current?.feedAt(event.clientX, event.clientY);
  };

  return (
    <section
      className={`koi-pond koi-${phase} koi-weather-${weather} koi-season-${season} ${mood}`}
      aria-label={`Animated koi pond. Tap the water to feed the koi. ${POND_PHASE_LABELS[phase]}. ${weatherLabel}. ${routinesDone} of ${routinesTotal} routines completed today.`}
      onPointerDown={feedPond}
    >
      <div className="pond-window">
        <PondCanvas ref={pondRef} phase={phase} sky={sky} season={season} />
        <div className="pond-scrim" />
        <div className="pond-glass" />
        <div className="pond-weather-layer" />
      </div>
      <div className="pond-sill" aria-hidden="true" />
      <div className="pond-caption">
        <span className="pond-caption-kicker">OUTSIDE YOUR WINDOW</span>
        <strong>{POND_PHASE_LABELS[phase]}</strong>
        <span>{weatherLabel}</span>
        <span className="pond-rhythm">{routinesTotal > 0 ? `${routinesDone} of ${routinesTotal} daily rhythms` : "A new day, at your own pace"}</span>
      </div>
      <button type="button" className="pond-add" onPointerDown={event => event.stopPropagation()} onClick={() => pondRef.current?.addFish()}>
        Add koi
      </button>
    </section>
  );
}
