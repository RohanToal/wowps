/** Runs once when the server starts. Expired chats are deleted every hour from then on. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { tidy } = await import("./server/chats");
  const { advice } = await import("./server/settings");
  for (const line of advice()) console.warn(line);
  const sweep = () => tidy().catch((e) => console.error("Couldn't delete expired chats:", e));
  void sweep();
  setInterval(sweep, 60 * 60 * 1000).unref();
}
