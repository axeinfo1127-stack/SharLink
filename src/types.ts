export interface MediaTimestamp {
  id: string;
  sec: number;
  label: string;
  createdAt: number;
}

export interface Folder {
  id: string;
  name: string;
  icon: string;
  color: string;
  parentId?: string | null;
  pinned?: boolean;
  locked?: boolean;
  lockSalt?: string;
  lockHash?: string;
  sourcePlaylistUrl?: string;
  sourcePlaylistId?: string;
  lastPlaylistSyncedAt?: number;
  order?: number;
  coverImg?: string;
  deletedAt?: number;
}

export interface LinkItem {
  id: string;
  url: string;
  title: string;
  folderId: string;
  note?: string;
  img?: string;
  ts: number;
  pinned?: boolean;
  mediaType?: 'video' | 'audio';
  mediaMime?: string;
  mediaSize?: number;
  mediaFileName?: string;
  mediaStorage?: 'idb' | 'android';
  localImageUri?: string;
  watchProgressSec?: number;
  watchDurationSec?: number;
  watched?: boolean;
  favorite?: boolean;
  tags?: string[];
  timestamps?: MediaTimestamp[];
  lastPlayedAt?: number;
  deletedAt?: number;
}

export type SortOrder = 'newest' | 'oldest' | 'title';

export interface BackupPayload {
  folders: Folder[];
  links: LinkItem[];
  exportedAt?: string;
  app?: string;
}
