// The upload limit, apart from lib/classImage.ts so the teacher's page can check
// it before sending: that module pulls in sharp and the storage client, neither
// of which belongs in a browser bundle.

/** Largest picture a teacher may upload, before it is re-encoded. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
