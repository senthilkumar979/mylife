"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import {
  addLiveFish,
  createLivePond,
  drawLivePond,
  feedLivePond,
  resizeLivePond,
  stepLivePond,
  syncLivePond,
  type LivePond
} from "@/lib/pond/live/engine";
import type { PondSky } from "@/lib/pond/live/sky";
import type { PondPhase, PondSeason } from "@/lib/pond/scene";

interface PondCanvasProps {
  phase: PondPhase;
  sky: PondSky;
  season: PondSeason;
}

export interface PondCanvasHandle {
  feedAt: (clientX: number, clientY: number) => void;
  addFish: () => void;
}

export const PondCanvas = forwardRef<PondCanvasHandle, PondCanvasProps>(function PondCanvas({ phase, sky, season }, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pondRef = useRef<LivePond | null>(null);
  const atmosphereRef = useRef({ phase, sky, season });
  atmosphereRef.current = { phase, sky, season };

  useImperativeHandle(ref, () => ({
    feedAt: (clientX, clientY) => {
      const canvas = canvasRef.current;
      const pond = pondRef.current;
      if (!canvas || !pond) return;
      const rect = canvas.getBoundingClientRect();
      feedLivePond(pond, clientX - rect.left, clientY - rect.top);
    },
    addFish: () => {
      if (pondRef.current) addLiveFish(pondRef.current);
    }
  }), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let running = true;

    const fitCanvas = () => {
      const width = Math.max(1, canvas.clientWidth);
      const height = Math.max(1, canvas.clientHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      const atmosphere = atmosphereRef.current;
      if (!pondRef.current) pondRef.current = createLivePond(width, height, atmosphere.phase, atmosphere.sky, atmosphere.season, reduceMotion);
      else resizeLivePond(pondRef.current, width, height);
    };

    const tick = () => {
      if (!running || !pondRef.current) return;
      const atmosphere = atmosphereRef.current;
      syncLivePond(pondRef.current, atmosphere.phase, atmosphere.sky, atmosphere.season);
      stepLivePond(pondRef.current, document.hidden);
      drawLivePond(context, pondRef.current);
      frame = window.requestAnimationFrame(tick);
    };

    fitCanvas();
    const observer = new ResizeObserver(fitCanvas);
    observer.observe(canvas);
    frame = window.requestAnimationFrame(tick);
    return () => {
      running = false;
      observer.disconnect();
      window.cancelAnimationFrame(frame);
    };
  }, []);

  return <canvas ref={canvasRef} className="pond-canvas" aria-hidden="true" />;
});
