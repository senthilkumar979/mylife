export function createQuad(gl: WebGLRenderingContext): WebGLBuffer {
  const buffer = gl.createBuffer();
  if (!buffer) throw new Error("Unable to create pond quad");
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  return buffer;
}

export function drawQuad(gl: WebGLRenderingContext, program: WebGLProgram, buffer: WebGLBuffer): void {
  const location = gl.getAttribLocation(program, "aPos");
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.enableVertexAttribArray(location);
  gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 0, 0);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}

export function scissorRect(gl: WebGLRenderingContext, left: number, top: number, width: number, height: number, canvasHeight: number, dpr: number): void {
  const x = Math.round(left * dpr);
  const y = Math.round((canvasHeight - top - height) * dpr);
  gl.enable(gl.SCISSOR_TEST);
  gl.scissor(x, y, Math.round(width * dpr), Math.round(height * dpr));
}
