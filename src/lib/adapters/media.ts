/**
 * Simulated media adapter seam.
 *
 * Pulse has NO real video files. A "video" is a simulated animated gradient
 * card rendered client-side from {hueA, hueB, pattern, glyph, durationSec}.
 * This adapter is the single place that knows how to turn upload intent into
 * a simulated media record; a real transcoding/storage adapter (S3 + ffmpeg)
 * can replace it later without touching services or routes.
 */
export type SimulatedMediaInput = {
  hueA: number;
  hueB: number;
  pattern: "waves" | "grid" | "rings" | "diagonal" | "pulse";
  glyph: string;
  durationSec: number;
};

export type SimulatedMedia = SimulatedMediaInput & { kind: "simulated-gradient"; simulated: true };

export interface MediaAdapter {
  create(input: SimulatedMediaInput): SimulatedMedia;
}

export class SimulatedMediaAdapter implements MediaAdapter {
  create(input: SimulatedMediaInput): SimulatedMedia {
    return { ...input, kind: "simulated-gradient", simulated: true };
  }
}

export const mediaAdapter: MediaAdapter = new SimulatedMediaAdapter();
