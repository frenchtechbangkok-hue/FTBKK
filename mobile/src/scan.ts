/**
 * The scan screen (app/event/scan.tsx) hands each QR code it reads to the event screen that
 * opened it, which knows the attendees and checks the person in.
 */
export type ScanResult = { ok: boolean; message: string };
let handler: ((text: string) => ScanResult) | null = null;

export const setScanHandler = (fn: (text: string) => ScanResult) => {
  handler = fn;
};
export const handleScan = (text: string): ScanResult =>
  handler ? handler(text) : { ok: false, message: 'Open the scanner from an event.' };
