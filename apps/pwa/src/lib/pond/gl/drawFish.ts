import { uniform } from "@/lib/pond/gl/compile";
import { buildKoiMesh } from "@/lib/pond/gl/fishMesh";
import type { KoiFish } from "@/lib/pond/koi";

const BODIES: Array<{ body: [number, number, number]; patch: [number, number, number]; fin: [number, number, number] }> = [
  { body: [0.93, 0.9, 0.84], patch: [0.72, 0.24, 0.16], fin: [0.82, 0.76, 0.68] },
  { body: [0.78, 0.56, 0.24], patch: [0.9, 0.76, 0.48], fin: [0.7, 0.48, 0.22] },
  { body: [0.9, 0.87, 0.8], patch: [0.14, 0.13, 0.12], fin: [0.72, 0.68, 0.62] },
  { body: [0.76, 0.79, 0.78], patch: [0.64, 0.26, 0.2], fin: [0.66, 0.7, 0.68] },
  { body: [0.94, 0.91, 0.86], patch: [0.78, 0.6, 0.3], fin: [0.82, 0.78, 0.7] },
  { body: [0.7, 0.32, 0.2], patch: [0.92, 0.86, 0.76], fin: [0.58, 0.26, 0.16] }
];

export function drawFishPass(gl: WebGLRenderingContext, program: WebGLProgram, fish: KoiFish[], width: number, height: number, light: number): void {
  gl.useProgram(program);
  gl.uniform2f(uniform(gl, program, "uSize"), width, height);
  gl.uniform1f(uniform(gl, program, "uLight"), light);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  const buffer = gl.createBuffer();
  const indexBuffer = gl.createBuffer();
  if (!buffer || !indexBuffer) return;
  const pos = gl.getAttribLocation(program, "aPos");
  const uv = gl.getAttribLocation(program, "aUv");
  for (const item of fish) {
    const colors = BODIES[item.variant % BODIES.length];
    const mesh = buildKoiMesh(item);
    gl.uniform1f(uniform(gl, program, "uVariant"), item.variant);
    gl.uniform1f(uniform(gl, program, "uPhase"), item.phase);
    gl.uniform3fv(uniform(gl, program, "uBody"), colors.body);
    gl.uniform3fv(uniform(gl, program, "uPatch"), colors.patch);
    gl.uniform3fv(uniform(gl, program, "uFin"), colors.fin);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(uv);
    gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 16, 8);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.DYNAMIC_DRAW);
    gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
  }
  gl.disableVertexAttribArray(pos);
  gl.disableVertexAttribArray(uv);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
  gl.disable(gl.BLEND);
  gl.deleteBuffer(buffer);
  gl.deleteBuffer(indexBuffer);
}
