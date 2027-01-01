export interface PondPoint {
  x: number;
  y: number;
}

export interface LiveFish {
  len: number;
  kind: readonly [string, string | null, string];
  tex: HTMLCanvasElement;
  a: number;
  v: number;
  ph: number;
  sp: PondPoint[];
}

export interface LivePad {
  x: number;
  y: number;
  r: number;
  a: number;
  fl: boolean;
}

export interface LiveWeed {
  x: number;
  y: number;
  a: number;
  l: number;
  h: number;
  p: number;
}

export interface LiveRing {
  x: number;
  y: number;
  r: number;
  max?: number;
}

export interface LiveWeatherBit {
  x: number;
  y: number;
  v: number;
  p: number;
}

export interface LiveFly {
  x: number;
  y: number;
  a: number;
}

export interface LiveDrop {
  x: number;
  y: number;
  speed: number;
  size: number;
}
