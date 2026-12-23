import { picture } from "@/kit";

/** What was drawn, as a PNG file. Where it does not fit into the browser, `reason` says so in words of this app. */
export async function packed(canvas: HTMLCanvasElement, reason: string): Promise<Blob> {
  try {
    return await picture(canvas);
  } catch {
    throw new Error(reason);
  }
}
export const bytesOf = async (blob: Blob): Promise<Uint8Array> => new Uint8Array(await blob.arrayBuffer());
