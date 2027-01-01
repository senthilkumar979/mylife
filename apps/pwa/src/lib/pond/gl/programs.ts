import { createProgram } from "@/lib/pond/gl/compile";
import { FISH_FRAG } from "@/lib/pond/gl/fishShader";
import { BACKGROUND_FRAG, FISH_VERT, QUAD_VERT } from "@/lib/pond/gl/shaders";
import { FLOOR_FRAG, WATER_FRAG } from "@/lib/pond/gl/waterShader";

export interface PondPrograms {
  background: WebGLProgram;
  floor: WebGLProgram;
  water: WebGLProgram;
  fish: WebGLProgram;
}

export function createPondPrograms(gl: WebGLRenderingContext): PondPrograms {
  return {
    background: createProgram(gl, QUAD_VERT, BACKGROUND_FRAG),
    floor: createProgram(gl, QUAD_VERT, FLOOR_FRAG),
    water: createProgram(gl, QUAD_VERT, WATER_FRAG),
    fish: createProgram(gl, FISH_VERT, FISH_FRAG)
  };
}
