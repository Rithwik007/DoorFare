export type { Entry, Repository, StoreError } from './entries.ts';
export { StoreFailure, decodeEntry, encodeEntry, fingerprint, memoryRepository, record, restore, validStream } from './entries.ts';
export { openSqliteRepository } from './sqlite.ts';
