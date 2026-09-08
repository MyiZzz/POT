// CLI contract tests use a small synthetic market; live source checks run separately.
globalThis.fetch = async (input) => {
  const url = new URL(String(input));
  if (url.hostname === "poe.ninja") {
    return Response.json({ lines: [{ name: "Test Currency", exaltedValue: 2, count: 100 }] });
  }
  return new Response("Offline CLI test source", { status: 404 });
};
