import { readCalendarFile, type FileDay, type FileRequest } from '../../lib/calendar-file-read';

export type { FileDay };

self.onmessage = ({ data }: MessageEvent<FileRequest>): void => {
  try {
    self.postMessage(readCalendarFile(data));
  } catch {
    self.postMessage(null);
  }
};
