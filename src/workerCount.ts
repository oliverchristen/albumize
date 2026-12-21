/**
 * Number of analysis workers.
 *
 * Phones with 8 GB or more (the most the browser reports) get six, others two: decoding several 12-megapixel photos at
 * once can run out of memory on small phones. On phones reading the file takes most of the time (measured: read
 * 450–800 ms, decode 150 ms per photo): workers mostly wait for storage, so more workers also open more files at once,
 * not limited to half the cores. Phones that do not tell their memory (Safari and every browser on iPhone and iPad,
 * Firefox) get three: Safari ends a tab at about 2 GB, also on iPhones with 8 GB. Computers get one per two cores, up
 * to 8, or 4 with less than 8 GB: decoding is the slowest step (measured on 32 threads: 4 workers 15, 8 workers 22
 * photos per second), and the AI models need about 30 ms per photo each on the GPU.
 */
export function workerCount(cores: number, memory: number | undefined, phone: boolean): number {
  const max = phone
    ? memory === undefined ? 3 : memory >= 8 ? 6 : 2
    : (memory ?? 8) < 8 ? 4 : 8
  return Math.max(1, Math.min(max, phone ? cores - 1 : Math.floor(cores / 2), cores - 1))
}
