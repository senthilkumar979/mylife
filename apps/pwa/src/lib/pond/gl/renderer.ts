import { uniform } from "@/lib/pond/gl/compile";
import { drawFishPass } from "@/lib/pond/gl/drawFish";
import { createPondPrograms, type PondPrograms } from "@/lib/pond/gl/programs";
import { createQuad, drawQuad, scissorRect } from "@/lib/pond/gl/quad";
import { createTarget, resizeTarget, type PondTarget } from "@/lib/pond/gl/targets";
import { pondBounds } from "@/lib/pond/koi";
import { cssRgb01, pondPalette } from "@/lib/pond/palette";
import type { PondScene } from "@/lib/pond/sceneDraw";
import { waterRect } from "@/lib/pond/water";

export interface PondRenderer {
  gl: WebGLRenderingContext;
  programs: PondPrograms;
  quad: WebGLBuffer;
  target: PondTarget;
  cssWidth: number;
  cssHeight: number;
  dpr: number;
}

export function createPondRenderer(canvas: HTMLCanvasElement): PondRenderer | null {
  const gl = canvas.getContext("webgl", { antialias: true, alpha: false, preserveDrawingBuffer: true });
  if (!gl) return null;
  return {
    gl,
    programs: createPondPrograms(gl),
    quad: createQuad(gl),
    target: createTarget(gl, 2, 2),
    cssWidth: 1,
    cssHeight: 1,
    dpr: 1
  };
}

export function resizePondRenderer(renderer: PondRenderer, cssWidth: number, cssHeight: number, dpr: number): void {
  renderer.cssWidth = cssWidth;
  renderer.cssHeight = cssHeight;
  renderer.dpr = dpr;
  const width = Math.max(1, Math.round(cssWidth * dpr));
  const height = Math.max(1, Math.round(cssHeight * dpr));
  renderer.gl.viewport(0, 0, width, height);
  resizeTarget(renderer.gl, renderer.target, width, height);
}

export function drawPondRenderer(renderer: PondRenderer, scene: PondScene): void {
  const { gl, programs, dpr } = renderer;
  const width = Math.max(1, Math.round(renderer.cssWidth * dpr));
  const height = Math.max(1, Math.round(renderer.cssHeight * dpr));
  const palette = pondPalette(scene.phase, scene.weather, scene.season);
  const bounds = pondBounds(renderer.cssWidth, renderer.cssHeight);
  const rect = waterRect(bounds);

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, width, height);
  gl.disable(gl.SCISSOR_TEST);
  drawBackground(renderer, scene, palette, width, height);

  gl.bindFramebuffer(gl.FRAMEBUFFER, renderer.target.framebuffer);
  gl.viewport(0, 0, width, height);
  drawFloor(renderer, scene, palette, width, height);
  const scaled = scene.fish.map(fish => ({ ...fish, x: fish.x * dpr, y: fish.y * dpr, length: fish.length * dpr }));
  drawFishPass(gl, programs.fish, scaled, width, height, palette.light);

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, width, height);
  scissorRect(gl, rect.left, rect.top, rect.width, rect.height, renderer.cssHeight, dpr);
  drawWater(renderer, scene, palette, width, height);
  gl.disable(gl.SCISSOR_TEST);
}

function drawBackground(renderer: PondRenderer, scene: PondScene, palette: ReturnType<typeof pondPalette>, width: number, height: number): void {
  const { gl, programs, quad } = renderer;
  gl.useProgram(programs.background);
  gl.uniform2f(uniform(gl, programs.background, "uSize"), width, height);
  gl.uniform1f(uniform(gl, programs.background, "uTime"), scene.time);
  gl.uniform3fv(uniform(gl, programs.background, "uSkyTop"), cssRgb01(palette.skyTop));
  gl.uniform3fv(uniform(gl, programs.background, "uSkyBottom"), cssRgb01(palette.skyBottom));
  gl.uniform3fv(uniform(gl, programs.background, "uBank"), cssRgb01(palette.bank));
  gl.uniform3fv(uniform(gl, programs.background, "uBankDark"), cssRgb01(palette.bankDark));
  gl.uniform3fv(uniform(gl, programs.background, "uPlant"), cssRgb01(palette.plant));
  gl.uniform1f(uniform(gl, programs.background, "uLight"), palette.light);
  gl.uniform1f(uniform(gl, programs.background, "uCloud"), scene.weather === "clear" ? 0.15 : 0.7);
  gl.uniform1f(uniform(gl, programs.background, "uNight"), scene.phase === "night" ? 1 : 0);
  drawQuad(gl, programs.background, quad);
}

function drawFloor(renderer: PondRenderer, scene: PondScene, palette: ReturnType<typeof pondPalette>, width: number, height: number): void {
  const { gl, programs, quad } = renderer;
  gl.useProgram(programs.floor);
  gl.uniform2f(uniform(gl, programs.floor, "uSize"), width, height);
  gl.uniform1f(uniform(gl, programs.floor, "uTime"), scene.time);
  gl.uniform3fv(uniform(gl, programs.floor, "uDeep"), cssRgb01(palette.waterDeep));
  gl.uniform3fv(uniform(gl, programs.floor, "uMid"), cssRgb01(palette.waterMid));
  gl.uniform3fv(uniform(gl, programs.floor, "uStone"), cssRgb01(palette.stone));
  gl.uniform1f(uniform(gl, programs.floor, "uLight"), palette.light);
  drawQuad(gl, programs.floor, quad);
}

function drawWater(renderer: PondRenderer, scene: PondScene, palette: ReturnType<typeof pondPalette>, width: number, height: number): void {
  const { gl, programs, quad } = renderer;
  gl.useProgram(programs.water);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, renderer.target.texture);
  gl.uniform1i(uniform(gl, programs.water, "uScene"), 0);
  gl.uniform2f(uniform(gl, programs.water, "uSize"), width, height);
  gl.uniform1f(uniform(gl, programs.water, "uTime"), scene.time);
  gl.uniform3fv(uniform(gl, programs.water, "uDeep"), cssRgb01(palette.waterDeep));
  gl.uniform3fv(uniform(gl, programs.water, "uMid"), cssRgb01(palette.waterMid));
  gl.uniform3fv(uniform(gl, programs.water, "uSky"), cssRgb01(palette.skyBottom));
  gl.uniform3fv(uniform(gl, programs.water, "uLightColor"), scene.phase === "night" ? [0.75, 0.82, 0.9] : [1, 0.94, 0.78]);
  gl.uniform1f(uniform(gl, programs.water, "uLight"), palette.light);
  gl.uniform1f(uniform(gl, programs.water, "uCloud"), scene.weather === "clear" ? 0.1 : 0.65);
  gl.uniform1f(uniform(gl, programs.water, "uRain"), scene.weather === "rain" ? 1 : 0);
  gl.uniform2f(uniform(gl, programs.water, "uLightPos"), 0.84, scene.phase === "night" ? 0.86 : 0.82);
  drawQuad(gl, programs.water, quad);
}
