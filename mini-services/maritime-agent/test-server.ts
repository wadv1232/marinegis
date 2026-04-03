const server = Bun.serve({
  port: 3003,
  hostname: "0.0.0.0",
  fetch(req) {
    return new Response(JSON.stringify({ ok: true }), { 
      headers: { "Content-Type": "application/json" } 
    });
  },
});
console.log(`Test server on ${server.port}`);
