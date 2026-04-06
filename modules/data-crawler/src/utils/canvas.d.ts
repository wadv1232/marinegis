// Type declarations for the @napi-rs/canvas module (native Node.js addon).
// This provides minimal types needed by the PDF rendering utility.

declare module 'canvas' {
  interface Canvas {
    getContext(contextId: '2d'): CanvasRenderingContext2D;
    toBuffer(mimeType: string): Buffer;
    width: number;
    height: number;
  }

  function createCanvas(width: number, height: number): Canvas;
}
