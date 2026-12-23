// How long something keeps the processor busy, in milliseconds. A clock on the wall would
// also count whatever else the computer is doing.
export function stopwatch() {
  const start = process.cpuUsage();
  return () => { const { user, system } = process.cpuUsage(start); return Math.round((user + system) / 1000); };
}
