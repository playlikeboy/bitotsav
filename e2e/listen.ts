import type { Page } from "@playwright/test";

/** Longer than this is music. The file with the small sounds is played in short pieces. */
const MUSIC_SECONDS = 10.2;

/** Notes every sound and every buzz, because a test cannot hear or feel them. "ready" means that a file has been unpacked. */
export const listenIn = (page: Page): Promise<unknown> =>
  page.addInitScript((musicSeconds) => {
    const notes: string[] = [];
    Object.assign(globalThis, { notes });
    const { start, stop } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (this: AudioBufferSourceNode, ...times: [number?, number?, number?]) {
      notes.push((this.buffer?.duration ?? 0) > musicSeconds ? "music" : "sound");
      return start.apply(this, times);
    };
    AudioBufferSourceNode.prototype.stop = function (this: AudioBufferSourceNode, when?: number) {
      notes.push("stop");
      return stop.call(this, when);
    };
    const unpack = OfflineAudioContext.prototype.decodeAudioData;
    OfflineAudioContext.prototype.decodeAudioData = async function (this: OfflineAudioContext, file: ArrayBuffer) {
      const sound = await unpack.call(this, file);
      // One turn later the page has taken it.
      setTimeout(() => notes.push("ready"));
      return sound;
    };
    navigator.vibrate = (pattern) => {
      notes.push(`buzz ${pattern}`);
      return true;
    };
  }, MUSIC_SECONDS);

export const heard = (page: Page): Promise<string[]> => page.evaluate(() => [...(globalThis as unknown as { notes: string[] }).notes]);
