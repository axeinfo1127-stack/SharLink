import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type AppLanguage = 'ar' | 'en' | 'fr' | 'es';

export const LANGUAGE_STORAGE_KEY = 'sharelink_lang';

export interface LanguageOption {
  code: AppLanguage;
  nativeLabel: string;
  shortLabel: string;
  dir: 'rtl' | 'ltr';
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'ar', nativeLabel: 'العربية', shortLabel: 'AR', dir: 'rtl' },
  { code: 'en', nativeLabel: 'English', shortLabel: 'EN', dir: 'ltr' },
  { code: 'fr', nativeLabel: 'Français', shortLabel: 'FR', dir: 'ltr' },
  { code: 'es', nativeLabel: 'Español', shortLabel: 'ES', dir: 'ltr' },
];

export interface Translations {
  // Common
  close: string;
  cancel: string;
  delete: string;
  deleting: string;
  save: string;
  saving: string;
  back: string;
  prev: string;
  next: string;
  of: string;
  search: string;
  clearSearch: string;
  retry: string;
  privateLabel: string;
  listLabel: string;
  subLabel: string;
  linksCount: (count: number) => string;
  subCount: (count: number) => string;
  folderCount: (count: number) => string;
  allSaved: string;
  generalFallback: string;
  collectionFallback: string;
  paginationRange: (start: number, end: number, total: number) => string;

  // Header & App
  saveNewLink: string;
  saveLinkShort: string;
  createNewCollection: string;
  newCollectionShort: string;
  pasteShare: string;
  settingsTitle: string;
  searchPlaceholderHome: string;
  searchLabelHome: string;
  matchingLinksTitle: (count: number) => string;
  noMatchingLinks: string;
  loadDbError: string;
  toastPreviewUpdated: string;
  toastPreviewUnavailable: string;
  toastPreviewError: string;
  toastLinkMoved: (folderName: string) => string;
  toastLinkSaved: (folderName: string) => string;
  toastLinkDeleted: string;
  toastFolderDeleted: string;
  toastDeleteFailed: string;
  confirmDeleteFolderTitle: string;
  confirmDeleteLinkTitle: string;
  confirmDeleteFolderMsg: (name: string) => string;
  confirmDeleteLinkMsg: (title: string) => string;
  offlineBanner: string;

  // Settings & Backup Modal
  settingsModalTitle: string;
  themeSectionTitle: string;
  themeSectionDesc: string;
  themeNames: {
    whatsapp: string;
    facebook: string;
    youtube: string;
    gold: string;
    ice: string;
    dark: string;
    glass: string;
    lavender: string;
    telegram: string;
    instagram: string;
    emerald: string;
    mobiliscare: string;
    frost: string;
  };
  languageSectionTitle: string;
  languageSectionDesc: string;
  otherParamsTitle: string;
  otherParamsDesc: string;
  fontDisplayTitle: string;
  fontSizeLabel: string;
  fontSizeSm: string;
  fontSizeMd: string;
  fontSizeLg: string;
  fontSizeXl: string;
  fontWeightLabel: string;
  fontWeightNormal: string;
  fontWeightBold: string;
  fontPreviewText: string;
  imageAlignLabel: string;
  textAlignLabel: string;
  alignLeft: string;
  alignRight: string;
  pageSizeLabel: string;
  defaultBadge: string;
  thumbSizeLabel: string;
  thumbSizeSm: string;
  thumbSizeMd: string;
  thumbSizeLg: string;
  thumbSizeHidden: string;
  detailsVisibilityLabel: string;
  showDateLabel: string;
  showDomainLabel: string;
  defaultSortLabel: string;
  pinLabel: string;
  unpinLabel: string;
  pinnedBadge: string;
  toastPinned: string;
  toastUnpinned: string;
  undoBtn: string;
  toastRestored: string;
  viewModeLabel: string;
  viewListLabel: string;
  viewGridLabel: string;
  sourceAll: string;
  sourceYoutube: string;
  sourceFacebook: string;
  sourceTiktok: string;
  sourceInstagram: string;
  sourceOther: string;
  storageSectionTitle: string;
  storageSectionDesc: string;
  statCollections: string;
  statLinks: string;
  statMissingThumbs: string;
  statDuplicates: string;
  statSizeLabel: string;
  fetchMissingThumbsBtn: (count: number) => string;
  fetchingProgress: (done: number, total: number) => string;
  fetchMissingDone: (updated: number) => string;
  removeDuplicatesBtn: (count: number) => string;
  removedDuplicatesDone: (removed: number) => string;
  noCleanupNeeded: string;
  videoChoiceTitle: string;
  videoChoiceDesc: string;
  playInInternalPlayer: string;
  playInInternalPlayerDesc: string;
  openInOriginalApp: (source: string) => string;
  openInOriginalAppDesc: string;
  openInOriginalAppFallbackDesc: string;
  openInExternalPlayerBtn: (player: string) => string;
  openInExternalPlayerDesc: string;
  tryExternalPlayerSecondary: (player: string) => string;
  socialPlayerHint: string;
  videoBadgeLabel: string;
  videoQualityLabel: string;
  videoQualityAuto: string;
  videoQualityEmbedNote: string;
  subtitlesLabel: string;
  subtitlesOff: string;
  subtitlesFollowApp: string;
  subtitlesLangArabic: string;
  subtitlesLangEnglish: string;
  subtitlesLangFrench: string;
  subtitlesLangSpanish: string;
  subtitlesLangGerman: string;
  subtitlesYouTubeSectionTitle: string;
  subtitlesYouTubeSectionDesc: string;
  subtitlesYouTubeNote: string;
  subtitlesLoadFile: string;
  subtitlesExternalActive: (name: string, count: number) => string;
  subtitlesClearFile: string;
  subtitlesOffsetLabel: string;
  subtitlesInvalidFile: string;
  subtitlesReloadingNote: string;
  videoSpeedLabel: string;
  playerBrightnessLabel: string;
  playerVolumeLabel: string;
  videoPipLabel: string;
  videoFullscreenLabel: string;
  videoMuteLabel: string;
  videoUnmuteLabel: string;
  videoPlayLabel: string;
  videoPauseLabel: string;
  videoBack10: string;
  videoForward10: string;
  videoLoading: string;
  videoPlaybackError: string;
  videoTryExternal: string;
  videoDirectHd: string;
  videoDirectSd: string;
  videoBgAudioLabel: string;
  videoBgAudioActive: string;
  videoBgAudioHint: string;
  videoBgAudioEmbedNote: string;
  videoMinimizeLabel: string;
  videoPlayerSectionTitle: string;
  videoPlayerSectionDesc: string;
  videoModeAsk: string;
  videoModeInternal: string;
  videoModeExternal: string;
  installedPlayersTitle: string;
  refreshPlayersBtn: string;
  defaultPlayerBadge: string;
  noPlayersFoundApk: string;
  playersApkOnlyNote: string;
  downloadDirTitle: string;
  downloadDirDesc: string;
  downloadDirDefaultLabel: string;
  downloadDirChooseBtn: string;
  downloadDirChangeBtn: string;
  downloadDirResetBtn: string;
  downloadDirWebNote: string;
  externalLinkAppTitle: string;
  externalLinkAppDesc: string;
  externalLinkAppAskLabel: string;
  externalLinkAppEmpty: string;
  externalLinkAppApkOnlyNote: string;
  playerDownloadBtn: string;
  playerDownloadingLabel: (pct: number) => string;
  playerDownloadSavedToast: (location: string) => string;
  playerDownloadFailedToast: string;
  playerSendToAppBtn: string;
  playerSendToAppNamed: (app: string) => string;
  playerSendToAppFailed: string;
  playerSkinSectionTitle: string;
  playerSkinSectionDesc: string;
  playerSkinModernName: string;
  playerSkinModernHint: string;
  playerSkinSpotifyName: string;
  playerSkinSpotifyHint: string;
  playerSkinAppleName: string;
  playerSkinAppleHint: string;
  playerSkinYoutubeName: string;
  playerSkinYoutubeHint: string;
  playerSkinVinylName: string;
  playerSkinVinylHint: string;
  playerSkinCompactName: string;
  playerSkinCompactHint: string;
  playerSkinCassetteName: string;
  playerSkinCassetteHint: string;
  playerSkinCinemaName: string;
  playerSkinCinemaHint: string;
  playerSkinWaveName: string;
  playerSkinWaveHint: string;
  playerSkinPolaroidName: string;
  playerSkinPolaroidHint: string;
  playerAbLoopLabel: string;
  playerAbLoopSetA: string;
  playerAbLoopSetB: string;
  playerAbLoopActive: (a: string, b: string) => string;
  playerLockControlsLabel: string;
  playerUnlockControlsLabel: string;
  playerControlsLockedBadge: string;
  playerHold2xBadge: string;
  playerAspectFitLabel: string;
  playerAspectContain: string;
  playerAspectCover: string;
  playerAspectFill: string;
  playerAudioBoostLabel: string;
  playerAudioBoostBlocked: string;
  playerExternalOpenFailed: string;
  playerFiltersTitle: string;
  playerFilterOff: string;
  playerFilterOffDesc: string;
  playerFilterDenoise: string;
  playerFilterDenoiseDesc: string;
  playerFilterDereverb: string;
  playerFilterDereverbDesc: string;
  playerFilterVoice: string;
  playerFilterVoiceDesc: string;
  playerFilterBass: string;
  playerFilterBassDesc: string;
  playerFilterNight: string;
  playerFilterNightDesc: string;
  playerFilterCustom: string;
  playerFilterCustomDesc: string;
  playerEqResetBtn: string;
  playerSkipIntervalLabel: string;
  playerSkipIntervalDesc: string;
  videoBackSeconds: (sec: number) => string;
  videoForwardSeconds: (sec: number) => string;
  appLockDelayLabel: string;
  appLockDelayImmediate: string;
  appLockDelaySeconds: (sec: number) => string;
  appLockDelayMinutes: (min: number) => string;
  homeLayoutSectionTitle: string;
  homeLayoutSectionDesc: string;
  homeLayoutModernName: string;
  homeLayoutModernHint: string;
  homeLayoutEditorialName: string;
  homeLayoutEditorialHint: string;
  homeLayoutBentoName: string;
  homeLayoutBentoHint: string;
  homeLayoutClassicName: string;
  homeLayoutClassicHint: string;
  homeLayoutMobilisName: string;
  homeLayoutMobilisHint: string;
  heroTotalSavedLabel: string;
  heroCollectionsLabel: string;
  heroWeekLabel: string;
  heroUnwatchedLabel: string;
  navHome: string;
  navSearch: string;
  navAdd: string;
  navQueue: string;
  navSettings: string;
  yourCollectionsTitle: string;
  statsNewThisWeek: (count: number) => string;
  statsUnwatched: (count: number) => string;
  statsLocalSize: (size: string) => string;
  randomLinkBtn: string;
  randomLinkTitle: string;
  randomLinkShuffleBtn: string;
  filterLocal: string;
  filterImages: string;
  clipboardBannerTitle: string;
  clipboardBannerSaveBtn: string;
  moveFolderUp: string;
  moveFolderDown: string;
  imagePreviewOpenOriginal: string;
  compactThumbNote: string;
  phoneImageLabel: string;
  openInGalleryBtn: string;
  offlineBadge: string;
  localMediaPickHint: string;
  localMediaVideoBtn: string;
  localMediaAudioBtn: string;
  localMediaSelectedVideo: string;
  localMediaSelectedAudio: string;
  localMediaSwitchToUrl: string;
  localMediaChangeFile: string;
  localMediaLoadingFile: string;
  localMediaMissingError: string;
  localMediaSaveError: string;
  localMediaWebNote: string;
  localMediaAndroidNote: string;
  playlistImportTitle: string;
  playlistImportBtn: string;
  playlistDetectedHint: string;
  playlistUrlLabel: string;
  playlistFetchBtn: string;
  playlistFetching: string;
  playlistInvalidUrl: string;
  playlistEmptyError: string;
  playlistFetchError: string;
  playlistNewFolderOption: string;
  playlistExistingFolderOption: string;
  playlistFolderNameLabel: string;
  playlistSelectAll: string;
  playlistDeselectAll: string;
  playlistAlreadySaved: string;
  playlistImportSelectedBtn: (count: number) => string;
  playlistImportedToast: (count: number, folderName: string) => string;
  playlistCountLabel: (selected: number, total: number) => string;
  // Auto-play queue & resume
  playAllBtn: string;
  prevTrackLabel: string;
  nextTrackLabel: string;
  autoPlayQueueLabel: string;
  queueTitle: (current: number, total: number) => string;
  resumedFromLabel: (time: string) => string;
  restartFromStartBtn: string;
  watchedBadge: string;
  markWatchedBtn: string;
  markUnwatchedBtn: string;
  // Quick filters
  filterAll: string;
  filterVideo: string;
  filterAudio: string;
  filterUnwatched: string;
  filterWatched: string;
  // Playlist sync & share detection
  syncPlaylistBtn: string;
  playlistShareImportBtn: string;
  playlistShareDetectedDesc: string;
  playlistSyncNoNewToast: string;
  // Batch local media
  addMultipleFilesBtn: string;
  batchAddingFiles: string;
  batchAddedFilesToast: (count: number) => string;
  // PIN & Biometric Lock
  securitySectionTitle: string;
  securitySectionDesc: string;
  securityPinEnabled: string;
  securityPinNotSet: string;
  securityBiometricAvailable: string;
  setPinBtn: string;
  changePinBtn: string;
  removePinBtn: string;
  lockCollectionBtn: string;
  unlockCollectionBtn: string;
  relockCollectionBtn: string;
  lockedBadge: string;
  lockedSubtitle: string;
  lockModalUnlockTitle: (name: string) => string;
  lockModalSetupTitle: string;
  lockModalChangeTitle: string;
  lockModalRemoveTitle: string;
  lockPinCurrentLabel: string;
  lockPinNewLabel: string;
  lockPinConfirmLabel: string;
  lockPinPlaceholder: string;
  lockPinWrongError: string;
  lockPinMismatchError: string;
  lockPinLengthError: string;
  lockUseBiometricBtn: string;
  lockConfirmBtn: string;
  toastCollectionLocked: string;
  toastCollectionUnlocked: string;
  appLockTitle: string;
  appLockDesc: string;
  appLockOffLabel: string;
  appLockPasswordLabel: string;
  appLockPatternLabel: string;
  appLockNowBtn: string;
  appLockScreenTitle: string;
  appLockScreenSubtitle: string;
  patternSetBtn: string;
  patternChangeBtn: string;
  patternRemoveBtn: string;
  patternDrawPrompt: string;
  patternConfirmPrompt: string;
  patternCurrentPrompt: string;
  patternTooShortError: string;
  patternMismatchError: string;
  patternWrongError: string;
  patternSavedToast: string;
  patternRemovedToast: string;
  folderPasswordSectionTitle: string;
  folderPasswordSectionDesc: string;
  folderPasswordSetBtn: string;
  folderPasswordChangeBtn: string;
  folderPasswordRemoveBtn: string;
  folderPasswordCustomBadge: string;
  folderPasswordSetupTitle: (name: string) => string;
  folderPasswordUnlockTitle: (name: string) => string;
  folderPasswordRemoveTitle: (name: string) => string;
  passwordMinLengthError: string;
  passwordPlaceholder: string;
  toastPinSaved: string;
  toastPinRemoved: string;
  // Favorites
  favoritesTitle: string;
  favoriteAddLabel: string;
  favoriteRemoveLabel: string;
  favoriteSaveToggle: string;
  favoriteEmptyTitle: string;
  favoriteEmptyDesc: string;
  toastFavoriteAdded: string;
  toastFavoriteRemoved: string;
  // Player repeat & continuous count limit
  repeatOneLabel: string;
  repeatAllLabel: string;
  repeatOffLabel: string;
  continuousPlayLabel: string;
  continuousHoldHint: string;
  playLimitModalTitle: string;
  playLimitModalDesc: string;
  playLimitCustomPlaceholder: string;
  playLimitApplyBtn: string;
  playLimitUnlimitedBtn: string;
  playLimitRemainingBadge: (count: number) => string;
  playLimitStoppedNotice: string;
  resetParamsBtn: string;
  backupSectionTitle: string;
  backupDescription: string;
  exportBackupBtn: string;
  importBackupBtn: string;
  backupLocationLabel: string;
  backupLocationAskEveryTime: string;
  backupChooseFolderBtn: string;
  backupChangeFolderBtn: string;
  backupResetFolderBtn: string;
  backupSaveAsBtn: string;
  exportSuccessToLocation: (linksCount: number, foldersCount: number, location: string) => string;
  exportSaveError: string;
  lastBackupLabel: (dateText: string, ageText: string) => string;
  lastBackupNever: string;
  lastBackupToday: string;
  lastBackupDaysAgo: (days: number) => string;
  backupReminderOverdue: string;
  backupNowBtn: string;
  remindLaterBtn: string;
  importingLabel: string;
  invalidBackupError: string;
  readJsonError: string;
  exportSuccess: (linksCount: number, foldersCount: number) => string;
  importSuccess: (linksCount: number, foldersCount: number) => string;

  // Collections Home
  collectionsAria: string;
  openAllSavedAria: string;
  folderOptionsAria: (name: string) => string;
  collectionOptionsTitle: string;
  subCollectionOptionsTitle: string;
  openCollection: string;
  addSubCollection: string;
  editCollection: string;
  deleteCollection: string;
  noCollectionsYet: string;
  createFirstCollection: string;

  // Collection Detail View
  searchInCollectionAria: string;
  searchInCollectionPlaceholder: (title: string) => string;
  collectionPathAria: string;
  emptySearchTitle: string;
  emptyCollectionTitle: string;
  emptySearchDesc: string;
  emptyCollectionDesc: string;
  subCollectionBtn: string;
  sortLabel: string;
  sortAria: string;
  sortNewest: string;
  sortOldest: string;
  sortTitle: string;

  // Link Card
  openLinkAria: (title: string) => string;
  linkOptionsAria: (title: string) => string;
  linkOptionsTitle: string;
  chooseNewCollection: string;
  openLink: string;
  copyLink: string;
  shareItemBtn: string;
  pressBackAgainToExit: string;
  qrCodeBtn: string;
  qrCodeTitle: string;
  qrCodeDesc: string;
  qrDownloadBtn: string;
  libraryStatsTitle: string;
  libraryStatsDesc: string;
  libraryStatsByPlatform: string;
  libraryStatsTopCollections: string;
  libraryStatsWatchProgress: string;
  libraryStatsWatchedCount: (watched: number, total: number) => string;
  libraryStatsEmpty: string;
  multiFilesReady: (count: number) => string;
  savingFilesProgress: (done: number, total: number) => string;
  storageManagerTitle: string;
  storageManagerDesc: string;
  storageTotalUsedLabel: (size: string, count: number) => string;
  storageLargestFilesLabel: string;
  storageEmptyLabel: string;
  storageCleanOrphansBtn: (count: number) => string;
  storageCleanedToast: (count: number, size: string) => string;
  storageNoOrphansLabel: string;
  storageDeleteFileLabel: string;
  linkCopied: string;
  editLink: string;
  fetchingThumbnail: string;
  fetchThumbnail: string;
  moveToAnotherCollection: string;
  deleteLink: string;

  // Link Modal
  editLinkTitle: string;
  newLinkTitle: string;
  urlLabel: string;
  titleLabel: string;
  titlePlaceholder: string;
  collectionLabel: string;
  noteLabel: string;
  notePlaceholder: string;
  thumbnailLabel: string;
  changeImage: string;
  imageFromDevice: string;
  fetchBtn: string;
  fetchingPreviewMsg: string;
  removeImageAria: string;
  saveChangesBtn: string;
  saveLinkBtn: string;
  duplicateAlertTitle: string;
  editExistingLink: string;
  urlMustStartHttps: string;
  noThumbnailFound: string;
  invalidUrlFormat: string;
  imageProcessError: string;

  // Folder Modal
  editFolderTitle: string;
  newSubFolderTitle: string;
  newFolderTitle: string;
  folderNameLabel: string;
  folderNamePlaceholder: string;
  parentFolderLabel: string;
  noParentOption: string;
  iconLabel: string;
  colorLabel: string;
  folderCoverLabel: string;
  chooseFolderCoverBtn: string;
  changeFolderCoverBtn: string;
  removeFolderCoverBtn: string;
  folderCoverError: string;
  selectColorAria: (swatch: string) => string;
  saveEditBtn: string;
  addCollectionBtn: string;

  // Share Target Sheet
  savedTitle: string;
  privateToYou: string;
  editLinkDataAria: string;
  pasteFromClipboard: string;
  hideDetails: string;
  rawPastePlaceholder: string;
  shareTextAria: string;
  attachImage: string;
  addToCollectionTitle: string;
  createBtn: string;
  suggestedLabel: string;
  clipboardEmpty: string;
  clipboardError: string;
  enterValidUrlError: string;
  invalidShareUrlError: string;
  duplicateShortTitle: string;
  sharedImageAlt: string;
  imagePreviewAlt: string;

  // PWA Install Button
  installApp: string;
  installOnIOS: string;
  installForShare: string;
  pwaGuideTitleIOS: string;
  pwaGuideTitleAndroid: string;
  iosStep1: string;
  iosStep2: string;
  iosStep3: string;
  androidIntro: string;
  androidStep1: string;
  androidStep2: string;
  androidStep3: string;
  gotIt: string;

  // Continue Watching
  continueWatchingTitle: string;
  continueWatchingEmpty: string;

  // Tags
  tagsLabel: string;
  tagsPlaceholder: string;
  addTagBtn: string;
  removeTagAria: (tag: string) => string;
  filterByTagAll: string;

  // Multi-select & Bulk Actions
  selectModeBtn: string;
  exitSelectMode: string;
  selectAllBtn: string;
  selectedCount: (count: number) => string;
  bulkMoveBtn: string;
  bulkFavoriteBtn: string;
  bulkWatchedBtn: string;
  bulkTagBtn: string;
  bulkDeleteBtn: string;
  bulkMoveTitle: string;
  bulkTagTitle: string;
  bulkMovedToast: (count: number) => string;
  bulkFavoritedToast: (count: number) => string;
  bulkWatchedToast: (count: number) => string;
  bulkTaggedToast: (count: number, tag: string) => string;
  bulkDeletedToast: (count: number) => string;

  // Recycle Bin / Trash (30 days)
  trashTitle: string;
  trashSubtitle: string;
  trashEmpty: string;
  trashRetentionHint: string;
  trashDaysLeft: (days: number) => string;
  trashRestoreBtn: string;
  trashDeleteForeverBtn: string;
  trashEmptyAllBtn: string;
  trashMovedToast: string;
  trashRestoredToast: string;
  trashDeletedForeverToast: string;
  trashEmptiedToast: string;
  trashFoldersTab: (count: number) => string;
  trashLinksTab: (count: number) => string;
  trashEmptyConfirmTitle: string;
  trashEmptyConfirmMsg: string;
  openTrashBtn: string;

  // Player: Shuffle, Sleep Timer, Timestamps
  playerShuffleOn: string;
  playerShuffleOff: string;
  playerSleepTimerLabel: string;
  playerSleepTimerOff: string;
  playerSleepTimerEndOfTrack: string;
  playerSleepTimerMinutes: (min: number) => string;
  playerSleepTimerActive: (remaining: string) => string;
  playerSleepTimerExpired: string;
  playerTimestampsTitle: string;
  playerAddTimestampBtn: string;
  playerTimestampPlaceholder: string;
  playerTimestampSaved: string;
  playerTimestampsEmpty: string;
  playerDeleteTimestampAria: string;
  playerJumpToTimestampAria: (label: string) => string;

  // Broken Link Checker
  checkLinksBtn: string;
  brokenLinksTitle: string;
  brokenLinksDesc: string;
  checkLinksStart: string;
  checkLinksStop: string;
  checkLinksRecheck: string;
  checkLinksProgress: (done: number, total: number) => string;
  checkLinksAllGood: string;
  brokenCountLabel: string;
  blockedCountLabel: string;
  okCountLabel: string;
  skippedLocalNote: (count: number) => string;
  deleteBrokenToTrashBtn: (count: number) => string;
  brokenTab: (count: number) => string;
  blockedTab: (count: number) => string;
  openLinkVerify: string;
  moveToTrashBtn: string;
  statusTimeout: string;
  statusUnreachable: string;
  statusBlocked: string;
  statusTooManyRedirects: string;
  statusHttp: (code: number) => string;
  noExternalLinksToCheck: string;

  // Temporary Play Queue (Up Next)
  playQueueTitle: string;
  playQueueEmpty: string;
  addToQueueBtn: string;
  removeFromQueueBtn: string;
  addedToQueueToast: string;
  bulkAddedToQueueToast: (count: number) => string;
  removedFromQueueToast: string;
  queueClearedToast: string;
  playQueueNowBtn: string;
  clearQueueBtn: string;
  bulkQueueBtn: string;
  moveUpAria: string;
  moveDownAria: string;
  openQueueAria: (count: number) => string;
  noPlayableSelectedToast: string;
}

const TRANSLATIONS: Record<AppLanguage, Translations> = {
  ar: {
    close: 'إغلاق',
    cancel: 'إلغاء',
    delete: 'حذف',
    deleting: 'جاري الحذف...',
    save: 'حفظ',
    saving: 'جاري الحفظ...',
    back: 'رجوع',
    prev: 'السابق',
    next: 'التالي',
    of: 'من',
    search: 'بحث',
    clearSearch: 'مسح البحث',
    retry: 'إعادة المحاولة',
    privateLabel: 'خاص',
    listLabel: 'قائمة',
    subLabel: 'فرعية',
    linksCount: (c) => `${c} رابط`,
    subCount: (c) => `${c} فرعية`,
    folderCount: (c) => `${c} مجلد`,
    allSaved: 'جميع المحفوظات',
    generalFallback: 'عام',
    collectionFallback: 'المجموعة',
    paginationRange: (s, e, t) => `${s}–${e} من ${t}`,

    saveNewLink: 'حفظ رابط جديد',
    saveLinkShort: 'حفظ رابط',
    createNewCollection: 'إنشاء مجموعة جديدة',
    newCollectionShort: 'مجموعة جديدة',
    pasteShare: 'لصق مشاركة',
    settingsTitle: 'الإعدادات واللغة',
    searchPlaceholderHome: 'ابحث في المجموعات أو الروابط...',
    searchLabelHome: 'البحث في المجموعات والروابط',
    matchingLinksTitle: (c) => `الروابط المطابقة (${c})`,
    noMatchingLinks: 'لا توجد روابط مطابقة للبحث.',
    loadDbError: 'تعذر الوصول إلى قاعدة البيانات المحلية في المتصفح.',
    toastPreviewUpdated: 'تم تحديث معاينة الرابط',
    toastPreviewUnavailable: 'لا توجد صورة مصغرة متاحة لهذا الرابط',
    toastPreviewError: 'تعذر جلب الصورة المصغرة حالياً',
    toastLinkMoved: (name) => `تم نقل الرابط إلى «${name}»`,
    toastLinkSaved: (name) => `تم حفظ الرابط في «${name}»`,
    toastLinkDeleted: 'تم حذف الرابط',
    toastFolderDeleted: 'تم حذف المجموعة',
    toastDeleteFailed: 'تعذر الحذف، يرجى المحاولة مجدداً',
    confirmDeleteFolderTitle: 'حذف المجموعة',
    confirmDeleteLinkTitle: 'حذف الرابط',
    confirmDeleteFolderMsg: (name) =>
      `سيتم حذف مجموعة "${name}" ونقل روابطها ومجموعاتها الفرعية للمجموعة الأب (أو إلى "عام").`,
    confirmDeleteLinkMsg: (title) => `هل تريد حذف "${title}" نهائياً؟`,
    offlineBanner: 'وضع عدم الاتصال — يتم الحفظ محلياً',

    settingsModalTitle: 'الإعدادات',
    themeSectionTitle: 'الثيمات والألوان',
    themeSectionDesc: 'اختر مظهر التطبيق بألوان حقيقية.',
    themeNames: {
      whatsapp: 'واتساب',
      facebook: 'فيسبوك',
      youtube: 'يوتيوب',
      gold: 'الذهبي',
      ice: 'ثلج أزرق شفاف',
      dark: 'الوضع الليلي',
      glass: 'الزجاجي',
      lavender: 'البنفسجي الملكي',
      telegram: 'تليجرام',
      instagram: 'إنستغرام',
      emerald: 'الأخضر الزمردي',
      mobiliscare: 'موبيلس كير',
      frost: 'الجليد المتكسر',
    },
    languageSectionTitle: 'لغة القوائم',
    languageSectionDesc: 'اختر لغة واجهة التطبيق والقوائم.',
    otherParamsTitle: 'برامترات أخرى',
    otherParamsDesc: 'عرض الخط ومحاذاة الصور والكتابة.',
    fontDisplayTitle: 'عرض الخط',
    fontSizeLabel: 'حجم الخط',
    fontSizeSm: 'صغير',
    fontSizeMd: 'عادي',
    fontSizeLg: 'كبير',
    fontSizeXl: 'كبير جداً',
    fontWeightLabel: 'سمك الخط',
    fontWeightNormal: 'عادي',
    fontWeightBold: 'عريض',
    fontPreviewText: 'معاينة شكل الخط في القوائم والروابط',
    imageAlignLabel: 'محاذاة الصور',
    textAlignLabel: 'محاذاة الكتابة',
    alignLeft: 'يسار',
    alignRight: 'يمين',
    pageSizeLabel: 'عدد القوائم في الصفحة',
    defaultBadge: 'افتراضي',
    thumbSizeLabel: 'حجم الصور المصغرة',
    thumbSizeSm: 'صغير',
    thumbSizeMd: 'متوسط',
    thumbSizeLg: 'كبير',
    thumbSizeHidden: 'مخفي',
    detailsVisibilityLabel: 'عرض التفاصيل',
    showDateLabel: 'التاريخ',
    showDomainLabel: 'اسم الموقع',
    defaultSortLabel: 'الترتيب الافتراضي',
    pinLabel: 'تثبيت في الأعلى',
    unpinLabel: 'إلغاء التثبيت',
    pinnedBadge: 'مثبّت',
    toastPinned: 'تم التثبيت في الأعلى',
    toastUnpinned: 'تم إلغاء التثبيت',
    undoBtn: 'تراجع',
    toastRestored: 'تمت الاستعادة بنجاح',
    viewModeLabel: 'طريقة العرض',
    viewListLabel: 'قائمة',
    viewGridLabel: 'شبكة',
    sourceAll: 'الكل',
    sourceYoutube: 'يوتيوب',
    sourceFacebook: 'فيسبوك',
    sourceTiktok: 'تيك توك',
    sourceInstagram: 'إنستغرام',
    sourceOther: 'أخرى',
    storageSectionTitle: 'ملخص التخزين والتنظيف',
    storageSectionDesc: 'تحديث الصور الناقصة وتنظيف الروابط المكررة محلياً.',
    statCollections: 'المجموعات',
    statLinks: 'الروابط',
    statMissingThumbs: 'بلا صورة',
    statDuplicates: 'مكررة',
    statSizeLabel: 'حجم البيانات التقريبي',
    fetchMissingThumbsBtn: (c) => `جلب الصور الناقصة (${c})`,
    fetchingProgress: (d, total) => `جاري الجلب (${d}/${total})...`,
    fetchMissingDone: (u) => `تم تحديث صور ${u} رابط.`,
    removeDuplicatesBtn: (c) => `حذف الروابط المكررة (${c})`,
    removedDuplicatesDone: (r) => `تم حذف ${r} رابط مكرر.`,
    noCleanupNeeded: 'كل الروابط مرتبة ولا توجد مكررات.',
    videoChoiceTitle: 'خيارات تشغيل الفيديو',
    videoChoiceDesc: 'كيف تريد فتح هذا الفيديو؟',
    playInInternalPlayer: 'التشغيل في المشغل الداخلي',
    playInInternalPlayerDesc: 'مشاهدة الفيديو داخل التطبيق دون مغادرته',
    openInOriginalApp: (source) => `الفتح في ${source}`,
    openInOriginalAppDesc: 'الذهاب إلى البرنامج أو المتصفح الأصلي',
    openInOriginalAppFallbackDesc: 'التطبيق الرسمي أو المتصفح تلقائياً',
    openInExternalPlayerBtn: (player) => `الفتح في ${player}`,
    openInExternalPlayerDesc: 'مناسب للفيديوهات المباشرة والمحفوظة على الهاتف',
    tryExternalPlayerSecondary: (player) => `تجربة في ${player}`,
    socialPlayerHint: 'صفحة ويب — قد لا يعمل في مشغلات الفيديو',
    videoBadgeLabel: 'فيديو',
    videoQualityLabel: 'الدقة',
    videoQualityAuto: 'تلقائي',
    videoQualityEmbedNote: 'قد يفرض الموقع الدقة تلقائياً أو يتيح تغييرها من زر الإعدادات داخل الفيديو.',
    subtitlesLabel: 'الترجمة (CC)',
    subtitlesOff: 'إيقاف',
    subtitlesFollowApp: 'حسب لغة التطبيق',
    subtitlesLangArabic: 'العربية',
    subtitlesLangEnglish: 'الإنجليزية',
    subtitlesLangFrench: 'الفرنسية',
    subtitlesLangSpanish: 'الإسبانية',
    subtitlesLangGerman: 'الألمانية',
    subtitlesYouTubeSectionTitle: 'لغة ترجمة يوتيوب الافتراضية',
    subtitlesYouTubeSectionDesc: 'تُطبَّق تلقائياً عند فتح روابط يوتيوب في المشغل الداخلي إذا كانت الترجمة متوفرة في الفيديو.',
    subtitlesYouTubeNote: 'تظهر الترجمة فقط إذا كانت متاحة للفيديو على يوتيوب. يمكنك أيضاً اختيار لغات أخرى من زر CC داخل إطار الفيديو.',
    subtitlesLoadFile: 'تحميل ملف ترجمة (SRT / VTT)',
    subtitlesExternalActive: (name: string, count: number) => `${name} (${count} سطر)`,
    subtitlesClearFile: 'إزالة ملف الترجمة',
    subtitlesOffsetLabel: 'ضبط التوقيت',
    subtitlesInvalidFile: 'تعذرت قراءة ملف الترجمة. تأكد أنه بصيغة SRT أو VTT.',
    subtitlesReloadingNote: 'تغيير لغة ترجمة يوتيوب قد يعيد تحميل الفيديو من آخر موضع.',
    videoSpeedLabel: 'السرعة',
    playerBrightnessLabel: 'السطوع',
    playerVolumeLabel: 'الصوت',
    videoPipLabel: 'صورة داخل صورة',
    videoFullscreenLabel: 'ملء الشاشة',
    videoMuteLabel: 'كتم الصوت',
    videoUnmuteLabel: 'تشغيل الصوت',
    videoPlayLabel: 'تشغيل',
    videoPauseLabel: 'إيقاف مؤقت',
    videoBack10: 'إرجاع 10 ثوانٍ',
    videoForward10: 'تقديم 10 ثوانٍ',
    videoLoading: 'جاري تجهيز الفيديو...',
    videoPlaybackError: 'تعذر تشغيل هذه الصيغة داخلياً أو قد يمنع الموقع التضمين. يمكنك فتح الفيديو في البرنامج الأصلي.',
    videoTryExternal: 'الفتح في البرنامج الأصلي',
    videoDirectHd: 'عالية (HD)',
    videoDirectSd: 'قياسية (SD)',
    videoBgAudioLabel: 'صوت في الخلفية',
    videoBgAudioActive: 'وضع الصوت في الخلفية نشط',
    videoBgAudioHint: 'يمكنك تصغير المشغل أو قفل الشاشة والاستماع للصوت فقط.',
    videoBgAudioEmbedNote: 'روابط الفيديو المباشرة وبث HLS تعمل في الخلفية عند إغلاق الهاتف. قد يوقف YouTube أو منصات التضمين الصوت تلقائياً عند قفل الشاشة.',
    videoMinimizeLabel: 'تصغير كشريط صوت',
    videoPlayerSectionTitle: 'تشغيل الفيديو',
    videoPlayerSectionDesc: 'اختر المشغل الافتراضي عند الضغط على روابط الفيديو.',
    videoModeAsk: 'اسأل دائماً',
    videoModeInternal: 'المشغل الداخلي',
    videoModeExternal: 'اختر مشغل',
    installedPlayersTitle: 'مشغلات الفيديو المثبتة على الهاتف',
    refreshPlayersBtn: 'تحديث القائمة',
    defaultPlayerBadge: 'الافتراضي',
    noPlayersFoundApk: 'لم يتم العثور على مشغلات فيديو إضافية على هذا الجهاز.',
    playersApkOnlyNote: 'عرض مشغلات الهاتف المثبتة يعمل داخل تطبيق الأندرويد (shareLink-apk). في المتصفح سيُفتح الرابط في التطبيق أو التبويب الافتراضي.',
    downloadDirTitle: 'مجلد حفظ التحميلات',
    downloadDirDesc: 'اختر المجلد الذي تُحفَظ فيه ملفات الصوت والفيديو المباشرة على الهاتف.',
    downloadDirDefaultLabel: 'Downloads/shareLink (افتراضي)',
    downloadDirChooseBtn: 'تحديد المجلد',
    downloadDirChangeBtn: 'تغيير المجلد',
    downloadDirResetBtn: 'افتراضي',
    downloadDirWebNote: 'تحديد مجلد حفظ مخصص يعمل داخل تطبيق الأندرويد (shareLink-apk). في المتصفح يتم التنزيل إلى مجلد المتصفح المعتاد.',
    externalLinkAppTitle: 'تطبيق افتراضي للروابط الخارجية',
    externalLinkAppDesc: 'يُستخدم عند الضغط على زر الإرسال السريع لروابط يوتيوب والمواقع المضمّنة.',
    externalLinkAppAskLabel: 'اختيار كل مرة (قائمة المشاركة)',
    externalLinkAppEmpty: 'لم يتم العثور على تطبيقات متوافقة على الجهاز.',
    externalLinkAppApkOnlyNote: 'اختيار تطبيق خارجي للروابط يعمل داخل تطبيق الأندرويد (shareLink-apk).',
    playerDownloadBtn: 'تحميل الملف',
    playerDownloadingLabel: (pct) => (pct >= 0 ? `جاري التحميل ${pct}%` : 'جاري التحميل...'),
    playerDownloadSavedToast: (loc) => `تم حفظ الملف في: ${loc}`,
    playerDownloadFailedToast: 'تعذّر تحميل الملف حالياً',
    playerSendToAppBtn: 'إرسال لتطبيق',
    playerSendToAppNamed: (app) => `إرسال إلى ${app}`,
    playerSendToAppFailed: 'تعذّر فتح الرابط في التطبيق المحدد',
    playerSkinSectionTitle: 'واجهة المشغل الداخلي',
    playerSkinSectionDesc: 'اختر تصميماً من 10 واجهات إبداعية تناسب ثيم التطبيق.',
    playerSkinModernName: 'العصرية',
    playerSkinModernHint: 'شريط منظم ومتوازن',
    playerSkinSpotifyName: 'البث السلس',
    playerSkinSpotifyHint: 'مستوحاة من Spotify',
    playerSkinAppleName: 'البطاقة الزجاجية',
    playerSkinAppleHint: 'مستوحاة من Apple Music',
    playerSkinYoutubeName: 'المسرح',
    playerSkinYoutubeHint: 'مستوحاة من YouTube',
    playerSkinVinylName: 'الأقراص',
    playerSkinVinylHint: 'أسطوانة كلاسيكية دوّارة',
    playerSkinCompactName: 'العملية',
    playerSkinCompactHint: 'مستوحاة من VLC',
    playerSkinCassetteName: 'شريط كاسيت',
    playerSkinCassetteHint: 'بكرتان دوّارتان بطابع كلاسيكي',
    playerSkinCinemaName: 'سينما OLED',
    playerSkinCinemaHint: 'سواد عميق وإطار مسرحي دافئ',
    playerSkinWaveName: 'موجة صوتية',
    playerSkinWaveHint: 'أعمدة إيقاع متوهجة أثناء التشغيل',
    playerSkinPolaroidName: 'بولارويد',
    playerSkinPolaroidHint: 'بطاقة ألبوم بإطار ورقي أنيق',
    playerAbLoopLabel: 'تكرار مقطع A-B',
    playerAbLoopSetA: 'تحديد البداية A',
    playerAbLoopSetB: 'تحديد النهاية B',
    playerAbLoopActive: (a, b) => `تكرار ${a} – ${b}`,
    playerLockControlsLabel: 'قفل اللمس',
    playerUnlockControlsLabel: 'إلغاء القفل',
    playerControlsLockedBadge: 'الشاشة مقفلة',
    playerHold2xBadge: 'سرعة 2x',
    playerAspectFitLabel: 'مقاس الفيديو',
    playerAspectContain: 'ملائمة',
    playerAspectCover: 'ملء',
    playerAspectFill: 'تمديد',
    playerAudioBoostLabel: 'مضاعف الصوت',
    playerAudioBoostBlocked: 'هذا الرابط يمنع تضخيم الصوت داخل المتصفح',
    playerExternalOpenFailed: 'تعذّر فتح الملف في تطبيق خارجي',
    playerFiltersTitle: 'فلاتر وتنقية الصوت',
    playerFilterOff: 'أصلي',
    playerFilterOffDesc: 'بدون معالجة لتشغيل أكثر استقراراً',
    playerFilterDenoise: 'تنقية الضوضاء',
    playerFilterDenoiseDesc: 'تقليل الهمهمة والهسهسة الخلفية',
    playerFilterDereverb: 'تخفيف الصدى',
    playerFilterDereverbDesc: 'قصّ صدى الغرفة وتوضيح الصوت (خفيف)',
    playerFilterVoice: 'صفاء الصوت / تلاوة',
    playerFilterVoiceDesc: 'وضوح الكلام وموازنة النبرة',
    playerFilterBass: 'تعزيز الجهير',
    playerFilterBassDesc: 'تقوية النغمات العميقة بدون تشويش',
    playerFilterNight: 'ليلي هادئ',
    playerFilterNightDesc: 'خفض الحدّة ومنع القفزات المفاجئة',
    playerFilterCustom: 'معادل يدوي (5 نطاقات)',
    playerFilterCustomDesc: 'تحكم كامل بالترددات من 60Hz حتى 14kHz',
    playerEqResetBtn: 'تصفير',
    playerSkipIntervalLabel: 'مدة التقديم والترجيع',
    playerSkipIntervalDesc: 'عدد الثواني عند الضغط أو النقر المزدوج',
    videoBackSeconds: (sec) => (sec === 5 ? 'إرجاع 5 ثوانٍ' : `إرجاع ${sec} ثانية`),
    videoForwardSeconds: (sec) => (sec === 5 ? 'تقديم 5 ثوانٍ' : `تقديم ${sec} ثانية`),
    appLockDelayLabel: 'مهلة القفل التلقائي',
    appLockDelayImmediate: 'فوري',
    appLockDelaySeconds: (sec) => `${sec} ث`,
    appLockDelayMinutes: (min) => `${min} د`,
    homeLayoutSectionTitle: 'تصميم الواجهة الرئيسية',
    homeLayoutSectionDesc: 'اختر الشكل الذي يناسب طريقة استخدامك اليومية.',
    homeLayoutModernName: 'العصرية',
    homeLayoutModernHint: 'شريط سفلي + متابعة المشاهدة',
    homeLayoutEditorialName: 'الألبومات الكبيرة',
    homeLayoutEditorialHint: 'بطاقات عريضة بصور بارزة',
    homeLayoutBentoName: 'اللوحة المركّزة',
    homeLayoutBentoHint: 'شبكة Bento للأكثر استخداماً',
    homeLayoutClassicName: 'السابقة (الأصلية)',
    homeLayoutClassicHint: 'الشكل السابق قبل التعديل الأخير',
    homeLayoutMobilisName: 'موبيلس كير',
    homeLayoutMobilisHint: 'بطاقة ملخص خضراء وبطاقات دائرية',
    heroTotalSavedLabel: 'إجمالي المحفوظات',
    heroCollectionsLabel: 'المجموعات',
    heroWeekLabel: 'هذا الأسبوع',
    heroUnwatchedLabel: 'غير مشاهدة',
    navHome: 'الرئيسية',
    navSearch: 'بحث',
    navAdd: 'إضافة',
    navQueue: 'التشغيل',
    navSettings: 'الإعدادات',
    yourCollectionsTitle: 'مجلداتك',
    statsNewThisWeek: (count) => `${count} جديد هذا الأسبوع`,
    statsUnwatched: (count) => `${count} غير مشاهد`,
    statsLocalSize: (size) => `${size} محلي`,
    randomLinkBtn: 'عشوائي',
    randomLinkTitle: 'تذكّر هذا الرابط',
    randomLinkShuffleBtn: 'رابط آخر',
    filterLocal: 'محلي',
    filterImages: 'صور',
    clipboardBannerTitle: 'رابط منسوخ في الحافظة',
    clipboardBannerSaveBtn: 'حفظ',
    moveFolderUp: 'تحريك للأعلى',
    moveFolderDown: 'تحريك للأسفل',
    imagePreviewOpenOriginal: 'فتح الصورة الأصلية',
    compactThumbNote: 'تُحفَظ كصورة مصغّرة لتوفير المساحة',
    phoneImageLabel: 'صورة من الهاتف',
    openInGalleryBtn: 'فتح في المعرض',
    offlineBadge: 'أوفلاين',
    localMediaPickHint: 'أو أضف ملفاً من الهاتف (أوفلاين)',
    localMediaVideoBtn: 'فيديو من الهاتف',
    localMediaAudioBtn: 'صوت من الهاتف',
    localMediaSelectedVideo: 'فيديو محلي (أوفلاين)',
    localMediaSelectedAudio: 'ملف صوتي محلي (أوفلاين)',
    localMediaSwitchToUrl: 'استخدام رابط ويب',
    localMediaChangeFile: 'تغيير الملف',
    localMediaLoadingFile: 'جاري تجهيز الملف...',
    localMediaMissingError: 'تعذر الوصول إلى الملف المحلي. قد يكون نُقل أو حُذف من الهاتف.',
    localMediaSaveError: 'تعذر حفظ الملف داخل المتصفح. قد لا تتوفر مساحة كافية.',
    localMediaWebNote: 'سيُحفظ الملف داخل المتصفح للعمل بدون إنترنت.',
    localMediaAndroidNote: 'يتم ربط الملف مباشرة من الهاتف بدون نسخ أو استهلاك مساحة إضافية.',
    playlistImportTitle: 'استيراد قائمة تشغيل يوتيوب',
    playlistImportBtn: 'استيراد قائمة يوتيوب',
    playlistDetectedHint: 'تم اكتشاف رابط قائمة تشغيل يوتيوب',
    playlistUrlLabel: 'رابط قائمة التشغيل (Playlist)',
    playlistFetchBtn: 'جلب الروابط',
    playlistFetching: 'جاري جلب فيديوهات القائمة...',
    playlistInvalidUrl: 'أدخل رابط قائمة تشغيل يوتيوب عام وصالح (يحتوي على list=).',
    playlistEmptyError: 'القائمة فارغة أو خاصة ولا يمكن قراءتها.',
    playlistFetchError: 'تعذر جلب القائمة حالياً. تأكد من الاتصال بالإنترنت.',
    playlistNewFolderOption: 'مجموعة جديدة باسم القائمة',
    playlistExistingFolderOption: 'مجموعة موجودة',
    playlistFolderNameLabel: 'اسم المجموعة الجديدة',
    playlistSelectAll: 'تحديد الكل',
    playlistDeselectAll: 'إلغاء الكل',
    playlistAlreadySaved: 'محفوظ مسبقاً',
    playlistImportSelectedBtn: (count) => `استيراد الروابط المحددة (${count})`,
    playlistImportedToast: (count, folderName) => `تم استيراد ${count} رابط إلى «${folderName}»`,
    playlistCountLabel: (selected, total) => `${selected} / ${total}`,
    playAllBtn: 'تشغيل الكل',
    prevTrackLabel: 'السابق',
    nextTrackLabel: 'التالي',
    autoPlayQueueLabel: 'تشغيل تلقائي للتالي',
    queueTitle: (current, total) => `قائمة التشغيل (${current} / ${total})`,
    resumedFromLabel: (time) => `تم الاستئناف من ${time}`,
    restartFromStartBtn: 'من البداية',
    watchedBadge: 'تمت مشاهدته',
    markWatchedBtn: 'تعيين كمشاهد',
    markUnwatchedBtn: 'تعيين كغير مشاهد',
    filterAll: 'الكل',
    filterVideo: 'فيديو',
    filterAudio: 'صوت محلي',
    filterUnwatched: 'غير مشاهد',
    filterWatched: 'مشاهد',
    syncPlaylistBtn: 'تحديث القائمة',
    playlistShareImportBtn: 'استيراد القائمة كاملة',
    playlistShareDetectedDesc: 'هذا الرابط لقائمة تشغيل يوتيوب. يمكنك استيراد جميع فيديوهاتها دفعة واحدة.',
    playlistSyncNoNewToast: 'القائمة محدثة ولا توجد فيديوهات جديدة.',
    addMultipleFilesBtn: 'إضافة عدة ملفات محلية',
    batchAddingFiles: 'جاري إضافة الملفات...',
    batchAddedFilesToast: (count) => `تمت إضافة ${count} ملف إلى المجموعة`,
    securitySectionTitle: 'الأمان وقفل المجموعات',
    securitySectionDesc: 'احمِ المجموعات الخاصة برمز PIN (4-6 أرقام) أو ببصمة الهاتف.',
    securityPinEnabled: 'رمز PIN مفعّل',
    securityPinNotSet: 'لم يتم تعيين رمز PIN بعد',
    securityBiometricAvailable: 'قفل الهاتف / البصمة مدعوم على هذا الجهاز',
    setPinBtn: 'تعيين رمز PIN',
    changePinBtn: 'تغيير رمز PIN',
    removePinBtn: 'إزالة رمز PIN',
    lockCollectionBtn: 'قفل المجموعة',
    unlockCollectionBtn: 'إلغاء قفل المجموعة',
    relockCollectionBtn: 'إعادة القفل الآن',
    lockedBadge: 'مقفلة',
    lockedSubtitle: 'مجموعة خاصة · يتطلب الفتح',
    lockModalUnlockTitle: (name) => `فتح «${name}»`,
    lockModalSetupTitle: 'تعيين رمز PIN للمجموعات الخاصة',
    lockModalChangeTitle: 'تغيير رمز PIN',
    lockModalRemoveTitle: 'إزالة رمز PIN',
    lockPinCurrentLabel: 'الرمز الحالي',
    lockPinNewLabel: 'الرمز الجديد (4-6 أرقام)',
    lockPinConfirmLabel: 'تأكيد الرمز الجديد',
    lockPinPlaceholder: '••••',
    lockPinWrongError: 'رمز PIN غير صحيح',
    lockPinMismatchError: 'الرمزان غير متطابقين',
    lockPinLengthError: 'يجب أن يتكون الرمز من 4 إلى 6 أرقام',
    lockUseBiometricBtn: 'الفتح بالبصمة / قفل الهاتف',
    lockConfirmBtn: 'تأكيد',
    toastCollectionLocked: 'تم قفل المجموعة',
    toastCollectionUnlocked: 'تم إلغاء قفل المجموعة',
    appLockTitle: 'قفل البرنامج بالكامل',
    appLockDesc: 'احمِ التطبيق عند فتحه بكلمة مرور أو نمط (3×3)',
    appLockOffLabel: 'إيقاف',
    appLockPasswordLabel: 'كلمة مرور',
    appLockPatternLabel: 'نمط (3×3)',
    appLockNowBtn: 'قفل البرنامج الآن',
    appLockScreenTitle: 'البرنامج مقفل',
    appLockScreenSubtitle: 'أدخل كلمة المرور أو ارسم النمط للمتابعة',
    patternSetBtn: 'تعيين نمط',
    patternChangeBtn: 'تغيير النمط',
    patternRemoveBtn: 'إزالة النمط',
    patternDrawPrompt: 'ارسم النمط الجديد (4 نقاط على الأقل)',
    patternConfirmPrompt: 'أعد رسم النمط للتأكيد',
    patternCurrentPrompt: 'ارسم النمط الحالي',
    patternTooShortError: 'يجب توصيل 4 نقاط على الأقل',
    patternMismatchError: 'النمطان غير متطابقين، حاول مجدداً',
    patternWrongError: 'النمط غير صحيح',
    patternSavedToast: 'تم حفظ النمط بنجاح',
    patternRemovedToast: 'تمت إزالة النمط',
    folderPasswordSectionTitle: 'كلمة مرور لكل مجموعة',
    folderPasswordSectionDesc: 'يمكنك تعيين كلمة مرور خاصة مستقلة لأي مجموعة',
    folderPasswordSetBtn: 'تعيين كلمة مرور',
    folderPasswordChangeBtn: 'تغيير',
    folderPasswordRemoveBtn: 'إزالة',
    folderPasswordCustomBadge: 'كلمة مرور خاصة',
    folderPasswordSetupTitle: (name) => `كلمة مرور «${name}»`,
    folderPasswordUnlockTitle: (name) => `افتح «${name}»`,
    folderPasswordRemoveTitle: (name) => `إزالة قفل «${name}»`,
    passwordMinLengthError: 'كلمة المرور يجب أن تكون 4 أحرف أو أرقام على الأقل',
    passwordPlaceholder: '4 أحرف أو أرقام على الأقل',
    toastPinSaved: 'تم حفظ رمز PIN بنجاح',
    toastPinRemoved: 'تمت إزالة رمز PIN',
    favoritesTitle: 'المفضلة',
    favoriteAddLabel: 'إضافة إلى المفضلة',
    favoriteRemoveLabel: 'إزالة من المفضلة',
    favoriteSaveToggle: 'وضع في المفضلة',
    favoriteEmptyTitle: 'المفضلة فارغة',
    favoriteEmptyDesc: 'اضغط على رمز القلب الأحمر في أي رابط ليظهر هنا دون حذفه من مجموعته.',
    toastFavoriteAdded: 'تمت الإضافة إلى المفضلة',
    toastFavoriteRemoved: 'تمت الإزالة من المفضلة',
    repeatOneLabel: 'إعادة المقطع الحالي',
    repeatAllLabel: 'تكرار القائمة بالكامل',
    repeatOffLabel: 'إيقاف التكرار',
    continuousPlayLabel: 'قراءة متتالية',
    continuousHoldHint: 'اضغط مطولاً لمدة ثانيتين لتحديد عدد مرات التشغيل المتتالي',
    playLimitModalTitle: 'عدد مرات القراءة المتتالية',
    playLimitModalDesc: 'اختر عدد المقاطع أو الإعادات التي تريد تشغيلها ثم يتوقف الفيديو أو الصوت تلقائياً.',
    playLimitCustomPlaceholder: 'عدد مخصص (مثال: 5)',
    playLimitApplyBtn: 'تطبيق',
    playLimitUnlimitedBtn: 'بلا حدود',
    playLimitRemainingBadge: (count) => `متبقٍ ${count}`,
    playLimitStoppedNotice: 'توقفت القراءة بعد اكتمال العدد المحدد',
    resetParamsBtn: 'إعادة الافتراضي',
    backupSectionTitle: 'النسخ الاحتياطي والاستيراد',
    backupDescription:
      'تُحفظ جميع بياناتك وصورك محلياً في المتصفح. يمكنك تصدير نسخة JSON في أي وقت أو استيراد نسخة سابقة.',
    exportBackupBtn: 'تصدير نسخة احتياطية (JSON)',
    importBackupBtn: 'استيراد ملف JSON',
    backupLocationLabel: 'مكان حفظ ملف JSON',
    backupLocationAskEveryTime: 'السؤال عن المكان عند كل حفظ',
    backupChooseFolderBtn: 'تعيين مجلد الحفظ',
    backupChangeFolderBtn: 'تغيير المجلد',
    backupResetFolderBtn: 'إزالة',
    backupSaveAsBtn: 'حفظ في مكان آخر…',
    exportSuccessToLocation: (l, f, loc) => `تم حفظ النسخة الاحتياطية (${l} رابط، ${f} مجموعة) في: ${loc}`,
    exportSaveError: 'تعذر حفظ ملف النسخة الاحتياطية. اختر مجلداً آخر وجرب مجدداً.',
    lastBackupLabel: (dateText, ageText) => `آخر نسخة احتياطية: ${dateText} (${ageText})`,
    lastBackupNever: 'لم يتم إنشاء نسخة احتياطية بعد',
    lastBackupToday: 'اليوم',
    lastBackupDaysAgo: (d) => (d === 1 ? 'أمس' : `منذ ${d} يوم`),
    backupReminderOverdue: 'حان وقت حفظ نسخة احتياطية JSON لحماية روابطك',
    backupNowBtn: 'نسخ الآن',
    remindLaterBtn: 'لاحقاً',
    importingLabel: 'جاري الاستيراد...',
    invalidBackupError: 'ملف النسخ الاحتياطي غير صالح',
    readJsonError: 'تعذر قراءة ملف JSON',
    exportSuccess: (l, f) => `تم تصدير ${l} رابط و ${f} مجموعة بنجاح.`,
    importSuccess: (l, f) => `تم استيراد ${l} رابط و ${f} مجموعة بنجاح.`,

    collectionsAria: 'المجموعات',
    openAllSavedAria: 'فتح جميع المحفوظات',
    folderOptionsAria: (name) => `خيارات مجموعة ${name}`,
    collectionOptionsTitle: 'خيارات المجموعة',
    subCollectionOptionsTitle: 'خيارات المجموعة الفرعية',
    openCollection: 'فتح المجموعة',
    addSubCollection: 'إضافة مجموعة فرعية',
    editCollection: 'تعديل المجموعة',
    deleteCollection: 'حذف المجموعة',
    noCollectionsYet: 'لا توجد مجموعات بعد.',
    createFirstCollection: 'إنشاء أول مجموعة',

    searchInCollectionAria: 'بحث داخل المجموعة',
    searchInCollectionPlaceholder: (title) => `ابحث داخل ${title}...`,
    collectionPathAria: 'مسار المجموعة',
    emptySearchTitle: 'لا توجد نتائج مطابقة',
    emptyCollectionTitle: 'المجموعة فارغة حالياً',
    emptySearchDesc: 'جرّب كلمة بحث أخرى.',
    emptyCollectionDesc: 'احفظ رابطاً أو أضف مجموعة فرعية للبدء.',
    subCollectionBtn: 'مجموعة فرعية',
    sortLabel: 'الترتيب',
    sortAria: 'ترتيب الروابط',
    sortNewest: 'الأحدث',
    sortOldest: 'الأقدم',
    sortTitle: 'العنوان',

    openLinkAria: (title) => `فتح ${title}`,
    linkOptionsAria: (title) => `خيارات ${title}`,
    linkOptionsTitle: 'خيارات الرابط',
    chooseNewCollection: 'اختر المجموعة الجديدة',
    openLink: 'فتح الرابط',
    copyLink: 'نسخ الرابط',
    shareItemBtn: 'مشاركة',
    pressBackAgainToExit: 'اضغط مرة أخرى للخروج',
    qrCodeBtn: 'مشاركة برمز QR',
    qrCodeTitle: 'رمز QR للرابط',
    qrCodeDesc: 'امسح الرمز بكاميرا أي هاتف لفتح الرابط مباشرة',
    qrDownloadBtn: 'حفظ صورة QR',
    libraryStatsTitle: 'إحصائيات المكتبة',
    libraryStatsDesc: 'ملخص الروابط حسب المنصة وحالة المشاهدة وأكثر المجموعات امتلاءً',
    libraryStatsByPlatform: 'حسب المنصة',
    libraryStatsTopCollections: 'أكثر المجموعات امتلاءً',
    libraryStatsWatchProgress: 'حالة المشاهدة',
    libraryStatsWatchedCount: (watched, total) => `${watched} مشاهد من ${total}`,
    libraryStatsEmpty: 'لا توجد روابط بعد لعرض الإحصائيات',
    multiFilesReady: (count) => `${count} ملفات جاهزة للحفظ`,
    savingFilesProgress: (done, total) => `جاري الحفظ (${done}/${total})…`,
    storageManagerTitle: 'مساحة الملفات الداخلية',
    storageManagerDesc: 'إدارة الفيديوهات والصوتيات المحفوظة محلياً وتحرير مساحة الهاتف.',
    storageTotalUsedLabel: (size, count) => `${size} · ${count} ملف`,
    storageLargestFilesLabel: 'أكبر الملفات',
    storageEmptyLabel: 'لا توجد ملفات محلية مخزّنة حالياً.',
    storageCleanOrphansBtn: (count) => `تنظيف الملفات غير المرتبطة (${count})`,
    storageCleanedToast: (count, size) => `تم حذف ${count} ملف وتوفير ${size}`,
    storageNoOrphansLabel: 'كل الملفات نظيفة ومرتبطة ببطاقاتك.',
    storageDeleteFileLabel: 'حذف الملف',
    linkCopied: 'تم نسخ الرابط',
    editLink: 'تعديل الرابط',
    fetchingThumbnail: 'جاري جلب الصورة...',
    fetchThumbnail: 'جلب الصورة المصغرة',
    moveToAnotherCollection: 'نقل إلى مجموعة أخرى',
    deleteLink: 'حذف الرابط',

    editLinkTitle: 'تعديل الرابط',
    newLinkTitle: 'حفظ رابط جديد',
    urlLabel: 'الرابط',
    titleLabel: 'العنوان',
    titlePlaceholder: 'عنوان مختصر للرابط',
    collectionLabel: 'المجموعة',
    noteLabel: 'ملاحظة (اختياري)',
    notePlaceholder: 'أضف وصفاً أو ملاحظة سريعة...',
    thumbnailLabel: 'صورة مصغرة (تُحفظ محلياً دون إنترنت)',
    changeImage: 'تغيير الصورة',
    imageFromDevice: 'صورة من الجهاز',
    fetchBtn: 'جلب',
    fetchingPreviewMsg: 'جاري جلب الصورة المصغرة من الرابط...',
    removeImageAria: 'إزالة الصورة',
    saveChangesBtn: 'حفظ التعديلات',
    saveLinkBtn: 'حفظ الرابط',
    duplicateAlertTitle: 'تنبيه: هذا الرابط محفوظ مسبقاً في قاعدة البيانات',
    editExistingLink: 'تعديل الرابط الموجود',
    urlMustStartHttps: 'الرابط يجب أن يبدأ بـ https://',
    noThumbnailFound: 'لم يتم العثور على صورة مصغرة متاحة لهذا الرابط.',
    invalidUrlFormat: 'صيغة الرابط غير صالحة.',
    imageProcessError: 'تعذر معالجة الصورة',

    editFolderTitle: 'تعديل المجموعة',
    newSubFolderTitle: 'مجموعة فرعية جديدة',
    newFolderTitle: 'مجموعة جديدة',
    folderNameLabel: 'اسم المجموعة',
    folderNamePlaceholder: 'مثال: قواعد اللغة',
    parentFolderLabel: 'المجموعة الأب (اختياري)',
    noParentOption: 'بدون (مجموعة رئيسية)',
    iconLabel: 'الأيقونة',
    colorLabel: 'لون المجموعة',
    folderCoverLabel: 'صورة غلاف مخصّصة',
    chooseFolderCoverBtn: 'اختيار صورة من الهاتف',
    changeFolderCoverBtn: 'تغيير الصورة',
    removeFolderCoverBtn: 'إزالة الغلاف',
    folderCoverError: 'تعذر قراءة الصورة. اختر صورة صالحة.',
    selectColorAria: (s) => `اختيار اللون ${s}`,
    saveEditBtn: 'حفظ التعديل',
    addCollectionBtn: 'إضافة المجموعة',

    savedTitle: 'المحفوظات',
    privateToYou: 'خاص بك',
    editLinkDataAria: 'تعديل بيانات الرابط',
    pasteFromClipboard: 'لصق من الحافظة',
    hideDetails: 'إخفاء التفاصيل',
    rawPastePlaceholder: 'الصق رابط أو نص المشاركة من يوتيوب أو فيسبوك...',
    shareTextAria: 'نص المشاركة',
    attachImage: 'إرفاق صورة',
    addToCollectionTitle: 'إضافة إلى مجموعة',
    createBtn: 'إنشاء',
    suggestedLabel: 'مقترح',
    clipboardEmpty: 'الحافظة فارغة حالياً.',
    clipboardError: 'تعذر الوصول إلى الحافظة تلقائياً، الصق النص في الحقل أدناه.',
    enterValidUrlError: 'أدخل أو الصق رابطاً صالحاً أولاً.',
    invalidShareUrlError: 'صيغة الرابط غير صالحة، تأكد من أنه يبدأ بـ https://',
    duplicateShortTitle: 'هذا الرابط محفوظ مسبقاً',
    sharedImageAlt: 'صورة الرابط المشارَك',
    imagePreviewAlt: 'معاينة الصورة',

    installApp: 'تثبيت التطبيق',
    installOnIOS: 'تثبيت على iOS',
    installForShare: 'تثبيت للمشاركة',
    pwaGuideTitleIOS: 'تثبيت التطبيق على iPhone / iPad',
    pwaGuideTitleAndroid: 'تفعيل المشاركة المباشرة من التطبيقات',
    iosStep1: 'اضغط على زر المشاركة (Share) في شريط متصفح Safari.',
    iosStep2: 'مرّر للأسفل واختر إضافة إلى الشاشة الرئيسية (Add to Home Screen).',
    iosStep3: 'افتح تطبيق shareLink من الشاشة الرئيسية للاستخدام السريع دون إنترنت.',
    androidIntro:
      'بعد تثبيت shareLink كتطبيق على هاتفك عبر Chrome، سيظهر تلقائياً في قائمة المشاركة داخل فيسبوك ويوتيوب وتيك توك وواتساب.',
    androidStep1: 'افتح قائمة المتصفح (⋮) واختر تثبيت التطبيق (Install app).',
    androidStep2: 'من أي تطبيق آخر اضغط مشاركة (Share) ثم اختر shareLink.',
    androidStep3: 'اختر المجموعة واضغط + لحفظ الرابط فوراً.',
    gotIt: 'فهمت',

    continueWatchingTitle: 'متابعة المشاهدة',
    continueWatchingEmpty: 'لا توجد فيديوهات أو صوتيات قيد المتابعة حالياً.',

    tagsLabel: 'الوسوم (اختياري)',
    tagsPlaceholder: 'أضف وسماً واضغط Enter…',
    addTagBtn: 'إضافة',
    removeTagAria: (tag) => `إزالة الوسم ${tag}`,
    filterByTagAll: 'كل الوسوم',

    selectModeBtn: 'تحديد',
    exitSelectMode: 'إلغاء التحديد',
    selectAllBtn: 'تحديد الكل',
    selectedCount: (count) => `${count} محدد`,
    bulkMoveBtn: 'نقل',
    bulkFavoriteBtn: 'مفضلة',
    bulkWatchedBtn: 'مُشاهد',
    bulkTagBtn: 'وسم',
    bulkDeleteBtn: 'حذف',
    bulkMoveTitle: 'نقل العناصر المحددة إلى…',
    bulkTagTitle: 'إضافة وسم للعناصر المحددة',
    bulkMovedToast: (count) => `تم نقل ${count} عنصر`,
    bulkFavoritedToast: (count) => `تم تحديث المفضلة لـ ${count} عنصر`,
    bulkWatchedToast: (count) => `تم تعليم ${count} عنصر كمُشاهد`,
    bulkTaggedToast: (count, tag) => `تمت إضافة الوسم «${tag}» إلى ${count} عنصر`,
    bulkDeletedToast: (count) => `تم نقل ${count} عنصر إلى سلة المحذوفات`,

    trashTitle: 'سلة المحذوفات',
    trashSubtitle: 'تُحفظ العناصر 30 يوماً قبل الحذف النهائي',
    trashEmpty: 'سلة المحذوفات فارغة.',
    trashRetentionHint: 'يمكنك استعادة الروابط أو المجموعات المحذوفة خلال 30 يوماً.',
    trashDaysLeft: (days) => (days <= 1 ? 'متبقٍ يوم واحد' : `متبقٍ ${days} يوم`),
    trashRestoreBtn: 'استعادة',
    trashDeleteForeverBtn: 'حذف نهائي',
    trashEmptyAllBtn: 'إفراغ السلة',
    trashMovedToast: 'تم النقل إلى سلة المحذوفات',
    trashRestoredToast: 'تمت الاستعادة بنجاح',
    trashDeletedForeverToast: 'تم الحذف نهائياً',
    trashEmptiedToast: 'تم إفراغ سلة المحذوفات',
    trashFoldersTab: (count) => `المجموعات (${count})`,
    trashLinksTab: (count) => `الروابط (${count})`,
    trashEmptyConfirmTitle: 'إفراغ سلة المحذوفات؟',
    trashEmptyConfirmMsg: 'سيتم حذف جميع الروابط والمجموعات الموجودة في السلة نهائياً ولا يمكن التراجع.',
    openTrashBtn: 'سلة المحذوفات',

    playerShuffleOn: 'التشغيل العشوائي مفعّل',
    playerShuffleOff: 'التشغيل العشوائي',
    playerSleepTimerLabel: 'مؤقت النوم',
    playerSleepTimerOff: 'إيقاف المؤقت',
    playerSleepTimerEndOfTrack: 'عند نهاية المقطع الحالي',
    playerSleepTimerMinutes: (min) => `${min} دقيقة`,
    playerSleepTimerActive: (remaining) => `يتوقف بعد ${remaining}`,
    playerSleepTimerExpired: 'توقف التشغيل تلقائياً حسب مؤقت النوم',
    playerTimestampsTitle: 'العلامات الزمنية',
    playerAddTimestampBtn: 'حفظ هذه اللحظة',
    playerTimestampPlaceholder: 'وصف قصير للحظة (اختياري)…',
    playerTimestampSaved: 'تم حفظ العلامة الزمنية',
    playerTimestampsEmpty: 'لا توجد علامات زمنية بعد. احفظ لحظة مهمة للرجوع إليها بضغطة.',
    playerDeleteTimestampAria: 'حذف العلامة الزمنية',
    playerJumpToTimestampAria: (label) => `الانتقال إلى ${label}`,

    checkLinksBtn: 'فحص الروابط المعطلة',
    brokenLinksTitle: 'فحص الروابط',
    brokenLinksDesc: 'يتحقق من الروابط المحفوظة لاكتشاف الصفحات المحذوفة أو التي لم تعد تعمل. الروابط المنقولة للسلة تبقى 30 يوماً قبل الحذف النهائي.',
    checkLinksStart: 'بدء الفحص',
    checkLinksStop: 'إيقاف الفحص',
    checkLinksRecheck: 'إعادة الفحص',
    checkLinksProgress: (done, total) => `جاري الفحص: ${done} من ${total}`,
    checkLinksAllGood: 'جميع الروابط المفحوصة تعمل بشكل سليم',
    brokenCountLabel: 'معطلة',
    blockedCountLabel: 'تعذّر التحقق',
    okCountLabel: 'تعمل',
    skippedLocalNote: (count) => `تم تخطي ${count} من الملفات المحلية`,
    deleteBrokenToTrashBtn: (count) => `نقل المعطلة للسلة (${count})`,
    brokenTab: (count) => `معطلة (${count})`,
    blockedTab: (count) => `تعذّر التحقق (${count})`,
    openLinkVerify: 'فتح للتحقق',
    moveToTrashBtn: 'نقل للسلة',
    statusTimeout: 'انتهت المهلة',
    statusUnreachable: 'تعذّر الوصول',
    statusBlocked: 'حماية الموقع تمنع الفحص الآلي',
    statusTooManyRedirects: 'تحويلات كثيرة',
    statusHttp: (code) => `رمز ${code}`,
    noExternalLinksToCheck: 'لا توجد روابط إنترنت خارجية للفحص',

    playQueueTitle: 'قائمة التشغيل المؤقتة',
    playQueueEmpty: 'قائمة التشغيل فارغة. أضف مقاطع فيديو أو صوتيات من أي مجموعة عبر قائمة الخيارات أو التحديد المتعدد لتشغيلها بالتتالي.',
    addToQueueBtn: 'أضف لقائمة التشغيل',
    removeFromQueueBtn: 'إزالة من قائمة التشغيل',
    addedToQueueToast: 'تمت الإضافة لقائمة التشغيل',
    bulkAddedToQueueToast: (count) => `تمت إضافة ${count} إلى قائمة التشغيل`,
    removedFromQueueToast: 'تمت الإزالة من قائمة التشغيل',
    queueClearedToast: 'تم مسح قائمة التشغيل',
    playQueueNowBtn: 'تشغيل القائمة',
    clearQueueBtn: 'مسح الكل',
    bulkQueueBtn: 'للتشغيل',
    moveUpAria: 'تحريك للأعلى',
    moveDownAria: 'تحريك للأسفل',
    openQueueAria: (count) => `قائمة التشغيل المؤقتة (${count})`,
    noPlayableSelectedToast: 'لا توجد مقاطع قابلة للتشغيل ضمن المحدد',
  },

  en: {
    close: 'Close',
    cancel: 'Cancel',
    delete: 'Delete',
    deleting: 'Deleting...',
    save: 'Save',
    saving: 'Saving...',
    back: 'Back',
    prev: 'Previous',
    next: 'Next',
    of: 'of',
    search: 'Search',
    clearSearch: 'Clear search',
    retry: 'Retry',
    privateLabel: 'Private',
    listLabel: 'List',
    subLabel: 'Sub',
    linksCount: (c) => `${c} ${c === 1 ? 'link' : 'links'}`,
    subCount: (c) => `${c} sub`,
    folderCount: (c) => `${c} ${c === 1 ? 'folder' : 'folders'}`,
    allSaved: 'All saved',
    generalFallback: 'General',
    collectionFallback: 'Collection',
    paginationRange: (s, e, t) => `${s}–${e} of ${t}`,

    saveNewLink: 'Save new link',
    saveLinkShort: 'Save link',
    createNewCollection: 'Create new collection',
    newCollectionShort: 'New collection',
    pasteShare: 'Paste share',
    settingsTitle: 'Settings & language',
    searchPlaceholderHome: 'Search collections or links...',
    searchLabelHome: 'Search collections and links',
    matchingLinksTitle: (c) => `Matching links (${c})`,
    noMatchingLinks: 'No matching links found.',
    loadDbError: 'Could not access the local browser database.',
    toastPreviewUpdated: 'Link preview updated',
    toastPreviewUnavailable: 'No thumbnail available for this link',
    toastPreviewError: 'Could not fetch thumbnail right now',
    toastLinkMoved: (name) => `Moved link to “${name}”`,
    toastLinkSaved: (name) => `Saved link to “${name}”`,
    toastLinkDeleted: 'Link deleted',
    toastFolderDeleted: 'Collection deleted',
    toastDeleteFailed: 'Could not delete, please try again',
    confirmDeleteFolderTitle: 'Delete collection',
    confirmDeleteLinkTitle: 'Delete link',
    confirmDeleteFolderMsg: (name) =>
      `Collection "${name}" will be deleted and its links and sub-collections will move to its parent (or "General").`,
    confirmDeleteLinkMsg: (title) => `Permanently delete "${title}"?`,
    offlineBanner: 'Offline mode — saved locally',

    settingsModalTitle: 'Settings',
    themeSectionTitle: 'Themes',
    themeSectionDesc: 'Choose authentic app-inspired colors.',
    themeNames: {
      whatsapp: 'WhatsApp',
      facebook: 'Facebook',
      youtube: 'YouTube',
      gold: 'Gold',
      ice: 'Ice Blue Glass',
      dark: 'Dark Mode',
      glass: 'Glass',
      lavender: 'Royal Lavender',
      telegram: 'Telegram',
      instagram: 'Instagram',
      emerald: 'Emerald Calm',
      mobiliscare: 'MobilisCare',
      frost: 'Cracked Ice',
    },
    languageSectionTitle: 'Menu language',
    languageSectionDesc: 'Choose the language for menus and controls.',
    otherParamsTitle: 'Other parameters',
    otherParamsDesc: 'Font display and image/text alignment.',
    fontDisplayTitle: 'Font display',
    fontSizeLabel: 'Font size',
    fontSizeSm: 'Small',
    fontSizeMd: 'Normal',
    fontSizeLg: 'Large',
    fontSizeXl: 'Extra large',
    fontWeightLabel: 'Font weight',
    fontWeightNormal: 'Regular',
    fontWeightBold: 'Bold',
    fontPreviewText: 'Preview how text looks in lists and links',
    imageAlignLabel: 'Image alignment',
    textAlignLabel: 'Text alignment',
    alignLeft: 'Left',
    alignRight: 'Right',
    pageSizeLabel: 'Items per page',
    defaultBadge: 'Default',
    thumbSizeLabel: 'Thumbnail size',
    thumbSizeSm: 'Small',
    thumbSizeMd: 'Medium',
    thumbSizeLg: 'Large',
    thumbSizeHidden: 'Hidden',
    detailsVisibilityLabel: 'Show details',
    showDateLabel: 'Date',
    showDomainLabel: 'Site name',
    defaultSortLabel: 'Default sort',
    pinLabel: 'Pin to top',
    unpinLabel: 'Unpin',
    pinnedBadge: 'Pinned',
    toastPinned: 'Pinned to top',
    toastUnpinned: 'Unpinned',
    undoBtn: 'Undo',
    toastRestored: 'Restored',
    viewModeLabel: 'View mode',
    viewListLabel: 'List',
    viewGridLabel: 'Grid',
    sourceAll: 'All',
    sourceYoutube: 'YouTube',
    sourceFacebook: 'Facebook',
    sourceTiktok: 'TikTok',
    sourceInstagram: 'Instagram',
    sourceOther: 'Other',
    storageSectionTitle: 'Storage & cleanup',
    storageSectionDesc: 'Fetch missing thumbnails and clean duplicate links.',
    statCollections: 'Collections',
    statLinks: 'Links',
    statMissingThumbs: 'No image',
    statDuplicates: 'Duplicates',
    statSizeLabel: 'Approx. data size',
    fetchMissingThumbsBtn: (c) => `Fetch missing images (${c})`,
    fetchingProgress: (d, total) => `Fetching (${d}/${total})...`,
    fetchMissingDone: (u) => `Updated thumbnails for ${u} links.`,
    removeDuplicatesBtn: (c) => `Remove duplicates (${c})`,
    removedDuplicatesDone: (r) => `Removed ${r} duplicate links.`,
    noCleanupNeeded: 'Everything is tidy with no duplicates.',
    videoChoiceTitle: 'Video playback options',
    videoChoiceDesc: 'How would you like to open this video?',
    playInInternalPlayer: 'Play in internal player',
    playInInternalPlayerDesc: 'Watch right here without leaving the app',
    openInOriginalApp: (source) => `Open in ${source}`,
    openInOriginalAppDesc: 'Go to the original app or browser',
    openInOriginalAppFallbackDesc: 'Official app or browser automatically',
    openInExternalPlayerBtn: (player) => `Open in ${player}`,
    openInExternalPlayerDesc: 'Best for direct and local videos',
    tryExternalPlayerSecondary: (player) => `Try in ${player}`,
    socialPlayerHint: 'Web page — may not play in video players',
    videoBadgeLabel: 'Video',
    videoQualityLabel: 'Quality',
    videoQualityAuto: 'Auto',
    videoQualityEmbedNote: 'The platform may manage quality automatically or via its in-player gear icon.',
    subtitlesLabel: 'Subtitles (CC)',
    subtitlesOff: 'Off',
    subtitlesFollowApp: 'Follow app language',
    subtitlesLangArabic: 'Arabic',
    subtitlesLangEnglish: 'English',
    subtitlesLangFrench: 'French',
    subtitlesLangSpanish: 'Spanish',
    subtitlesLangGerman: 'German',
    subtitlesYouTubeSectionTitle: 'Default YouTube subtitle language',
    subtitlesYouTubeSectionDesc: 'Applied automatically when opening YouTube links in the internal player if captions are available.',
    subtitlesYouTubeNote: 'Captions appear only if YouTube provides them for the video. You can also pick other languages from the CC menu inside the YouTube frame.',
    subtitlesLoadFile: 'Load subtitle file (SRT / VTT)',
    subtitlesExternalActive: (name: string, count: number) => `${name} (${count} lines)`,
    subtitlesClearFile: 'Remove subtitle file',
    subtitlesOffsetLabel: 'Timing offset',
    subtitlesInvalidFile: 'Could not read this subtitle file. Please choose a valid SRT or VTT file.',
    subtitlesReloadingNote: 'Switching YouTube subtitle language may reload the embed.',
    videoSpeedLabel: 'Speed',
    playerBrightnessLabel: 'Brightness',
    playerVolumeLabel: 'Volume',
    videoPipLabel: 'Picture-in-Picture',
    videoFullscreenLabel: 'Fullscreen',
    videoMuteLabel: 'Mute',
    videoUnmuteLabel: 'Unmute',
    videoPlayLabel: 'Play',
    videoPauseLabel: 'Pause',
    videoBack10: 'Back 10s',
    videoForward10: 'Forward 10s',
    videoLoading: 'Preparing video...',
    videoPlaybackError: 'This format could not play internally or embedding is restricted. You can open it in the original app.',
    videoTryExternal: 'Open in original app',
    videoDirectHd: 'HD',
    videoDirectSd: 'SD',
    videoBgAudioLabel: 'Background audio',
    videoBgAudioActive: 'Background audio mode active',
    videoBgAudioHint: 'You can minimize the player or lock your screen and listen to audio only.',
    videoBgAudioEmbedNote: 'Direct video links and HLS streams continue playing with the screen off. YouTube and embedded platforms may pause audio when locked.',
    videoMinimizeLabel: 'Minimize to audio bar',
    videoPlayerSectionTitle: 'Video playback',
    videoPlayerSectionDesc: 'Choose the default player when tapping video links.',
    videoModeAsk: 'Always ask',
    videoModeInternal: 'Internal player',
    videoModeExternal: 'Choose player',
    installedPlayersTitle: 'Video players installed on this phone',
    refreshPlayersBtn: 'Refresh list',
    defaultPlayerBadge: 'Default',
    noPlayersFoundApk: 'No extra video players were found on this device.',
    playersApkOnlyNote: 'Listing installed phone players works inside the Android app (shareLink-apk). On the web, links open in the default browser or app.',
    downloadDirTitle: 'Downloads save folder',
    downloadDirDesc: 'Choose where direct audio and video files are saved on your phone.',
    downloadDirDefaultLabel: 'Downloads/shareLink (default)',
    downloadDirChooseBtn: 'Choose folder',
    downloadDirChangeBtn: 'Change folder',
    downloadDirResetBtn: 'Default',
    downloadDirWebNote: 'Custom save folder selection works inside the Android app (shareLink-apk). On the web, your browser saves to its default Downloads folder.',
    externalLinkAppTitle: 'Default external link app',
    externalLinkAppDesc: 'Used for the quick handoff button on YouTube and embedded web links.',
    externalLinkAppAskLabel: 'Ask every time (Share sheet)',
    externalLinkAppEmpty: 'No compatible apps were found on this device.',
    externalLinkAppApkOnlyNote: 'Selecting an external handoff app works inside the Android app (shareLink-apk).',
    playerDownloadBtn: 'Download file',
    playerDownloadingLabel: (pct) => (pct >= 0 ? `Downloading ${pct}%` : 'Downloading...'),
    playerDownloadSavedToast: (loc) => `Saved to: ${loc}`,
    playerDownloadFailedToast: 'Could not download this file right now',
    playerSendToAppBtn: 'Send to app',
    playerSendToAppNamed: (app) => `Send to ${app}`,
    playerSendToAppFailed: 'Could not open this link in the selected app',
    playerSkinSectionTitle: 'Internal player layout',
    playerSkinSectionDesc: 'Pick from 10 creative layouts that adapt to your active theme.',
    playerSkinModernName: 'Modern',
    playerSkinModernHint: 'Balanced control deck',
    playerSkinSpotifyName: 'Stream',
    playerSkinSpotifyHint: 'Inspired by Spotify',
    playerSkinAppleName: 'Glass Deck',
    playerSkinAppleHint: 'Inspired by Apple Music',
    playerSkinYoutubeName: 'Theater',
    playerSkinYoutubeHint: 'Inspired by YouTube',
    playerSkinVinylName: 'Vinyl',
    playerSkinVinylHint: 'Spinning turntable disc',
    playerSkinCompactName: 'Compact',
    playerSkinCompactHint: 'Inspired by VLC',
    playerSkinCassetteName: 'Cassette',
    playerSkinCassetteHint: 'Retro dual spinning tape reels',
    playerSkinCinemaName: 'OLED Cinema',
    playerSkinCinemaHint: 'Pure black glowing theater stage',
    playerSkinWaveName: 'Waveform',
    playerSkinWaveHint: 'Live dancing equalizer bars',
    playerSkinPolaroidName: 'Polaroid',
    playerSkinPolaroidHint: 'Editorial framed studio card',
    playerAbLoopLabel: 'A-B Loop',
    playerAbLoopSetA: 'Set start A',
    playerAbLoopSetB: 'Set end B',
    playerAbLoopActive: (a, b) => `Loop ${a} – ${b}`,
    playerLockControlsLabel: 'Lock controls',
    playerUnlockControlsLabel: 'Unlock',
    playerControlsLockedBadge: 'Controls locked',
    playerHold2xBadge: '2x speed',
    playerAspectFitLabel: 'Aspect ratio',
    playerAspectContain: 'Fit',
    playerAspectCover: 'Fill',
    playerAspectFill: 'Stretch',
    playerAudioBoostLabel: 'Audio boost',
    playerAudioBoostBlocked: 'This source blocks audio boosting here',
    playerExternalOpenFailed: 'Could not open this file externally',
    playerFiltersTitle: 'Audio filters & cleanup',
    playerFilterOff: 'Original',
    playerFilterOffDesc: 'Unprocessed direct playback',
    playerFilterDenoise: 'Noise reduction',
    playerFilterDenoiseDesc: 'Trims low hum and background hiss',
    playerFilterDereverb: 'Echo reduction',
    playerFilterDereverbDesc: 'Softens room reverb and muddiness',
    playerFilterVoice: 'Voice clarity',
    playerFilterVoiceDesc: 'Crisper speech, lectures & recitations',
    playerFilterBass: 'Bass boost',
    playerFilterBassDesc: 'Deeper warmth with clipping guard',
    playerFilterNight: 'Night mode',
    playerFilterNightDesc: 'Softens highs and balances loudness',
    playerFilterCustom: 'Custom EQ (5-band)',
    playerFilterCustomDesc: 'Tune frequencies from 60Hz to 14kHz',
    playerEqResetBtn: 'Reset',
    playerSkipIntervalLabel: 'Skip interval',
    playerSkipIntervalDesc: 'Seconds jumped on buttons & double-tap',
    videoBackSeconds: (sec) => `Back ${sec}s`,
    videoForwardSeconds: (sec) => `Forward ${sec}s`,
    appLockDelayLabel: 'Auto-lock delay',
    appLockDelayImmediate: 'Instant',
    appLockDelaySeconds: (sec) => `${sec}s`,
    appLockDelayMinutes: (min) => `${min}m`,
    homeLayoutSectionTitle: 'Home screen layout',
    homeLayoutSectionDesc: 'Choose the layout that best fits your daily flow.',
    homeLayoutModernName: 'Modern',
    homeLayoutModernHint: 'Bottom bar + continue watching',
    homeLayoutEditorialName: 'Editorial',
    homeLayoutEditorialHint: 'Wide cards with bold covers',
    homeLayoutBentoName: 'Bento',
    homeLayoutBentoHint: 'Featured grid dashboard',
    homeLayoutClassicName: 'Previous (Original)',
    homeLayoutClassicHint: 'Layout before the latest update',
    homeLayoutMobilisName: 'MobilisCare',
    homeLayoutMobilisHint: 'Green hero card & soft rounded cards',
    heroTotalSavedLabel: 'Total saved',
    heroCollectionsLabel: 'Collections',
    heroWeekLabel: 'This week',
    heroUnwatchedLabel: 'Unwatched',
    navHome: 'Home',
    navSearch: 'Search',
    navAdd: 'Add',
    navQueue: 'Queue',
    navSettings: 'Settings',
    yourCollectionsTitle: 'Your collections',
    statsNewThisWeek: (count) => `${count} this week`,
    statsUnwatched: (count) => `${count} unwatched`,
    statsLocalSize: (size) => `${size} local`,
    randomLinkBtn: 'Random',
    randomLinkTitle: 'Rediscover a saved link',
    randomLinkShuffleBtn: 'Another',
    filterLocal: 'Local',
    filterImages: 'Images',
    clipboardBannerTitle: 'Copied link detected',
    clipboardBannerSaveBtn: 'Save',
    moveFolderUp: 'Move up',
    moveFolderDown: 'Move down',
    imagePreviewOpenOriginal: 'Open original image',
    compactThumbNote: 'Saved as a compact thumbnail to save space',
    phoneImageLabel: 'Phone photo',
    openInGalleryBtn: 'Open in Gallery',
    offlineBadge: 'Offline',
    localMediaPickHint: 'Or add a file from your device (offline)',
    localMediaVideoBtn: 'Video from phone',
    localMediaAudioBtn: 'Audio from phone',
    localMediaSelectedVideo: 'Local video (offline)',
    localMediaSelectedAudio: 'Local audio (offline)',
    localMediaSwitchToUrl: 'Use web link',
    localMediaChangeFile: 'Change file',
    localMediaLoadingFile: 'Preparing file...',
    localMediaMissingError: 'Could not open this local file. It may have been moved or deleted.',
    localMediaSaveError: 'Could not save this file locally. Storage may be full.',
    localMediaWebNote: 'The file is saved in your browser for offline playback.',
    localMediaAndroidNote: 'Linked directly from your phone with zero copying or extra storage.',
    playlistImportTitle: 'Import YouTube playlist',
    playlistImportBtn: 'Import playlist',
    playlistDetectedHint: 'YouTube playlist link detected',
    playlistUrlLabel: 'Playlist URL',
    playlistFetchBtn: 'Load videos',
    playlistFetching: 'Loading playlist videos...',
    playlistInvalidUrl: 'Enter a valid public YouTube playlist URL (with list=).',
    playlistEmptyError: 'This playlist is empty or private.',
    playlistFetchError: 'Could not load the playlist right now. Check your connection.',
    playlistNewFolderOption: 'New collection',
    playlistExistingFolderOption: 'Existing collection',
    playlistFolderNameLabel: 'New collection name',
    playlistSelectAll: 'Select all',
    playlistDeselectAll: 'Clear all',
    playlistAlreadySaved: 'Already saved',
    playlistImportSelectedBtn: (count) => `Import selected (${count})`,
    playlistImportedToast: (count, folderName) => `Imported ${count} links into "${folderName}"`,
    playlistCountLabel: (selected, total) => `${selected} / ${total}`,
    playAllBtn: 'Play all',
    prevTrackLabel: 'Previous',
    nextTrackLabel: 'Next',
    autoPlayQueueLabel: 'Auto-play next',
    queueTitle: (current, total) => `Queue (${current} / ${total})`,
    resumedFromLabel: (time) => `Resumed from ${time}`,
    restartFromStartBtn: 'Start over',
    watchedBadge: 'Watched',
    markWatchedBtn: 'Mark as watched',
    markUnwatchedBtn: 'Mark as unwatched',
    filterAll: 'All',
    filterVideo: 'Video',
    filterAudio: 'Audio',
    filterUnwatched: 'Unwatched',
    filterWatched: 'Watched',
    syncPlaylistBtn: 'Sync playlist',
    playlistShareImportBtn: 'Import full playlist',
    playlistShareDetectedDesc: 'This is a YouTube playlist. Import all its videos in one tap.',
    playlistSyncNoNewToast: 'Playlist is up to date.',
    addMultipleFilesBtn: 'Add multiple local files',
    batchAddingFiles: 'Adding files...',
    batchAddedFilesToast: (count) => `Added ${count} files to collection`,
    securitySectionTitle: 'Privacy & collection lock',
    securitySectionDesc: 'Protect private collections with a 4–6 digit PIN or device biometrics.',
    securityPinEnabled: 'PIN is enabled',
    securityPinNotSet: 'No PIN set yet',
    securityBiometricAvailable: 'Biometric / device lock available on this phone',
    setPinBtn: 'Set PIN',
    changePinBtn: 'Change PIN',
    removePinBtn: 'Remove PIN',
    lockCollectionBtn: 'Lock collection',
    unlockCollectionBtn: 'Remove lock',
    relockCollectionBtn: 'Lock now',
    lockedBadge: 'Locked',
    lockedSubtitle: 'Private collection · Locked',
    lockModalUnlockTitle: (name) => `Unlock "${name}"`,
    lockModalSetupTitle: 'Set a PIN for private collections',
    lockModalChangeTitle: 'Change PIN',
    lockModalRemoveTitle: 'Remove PIN',
    lockPinCurrentLabel: 'Current PIN',
    lockPinNewLabel: 'New PIN (4–6 digits)',
    lockPinConfirmLabel: 'Confirm new PIN',
    lockPinPlaceholder: '••••',
    lockPinWrongError: 'Incorrect PIN',
    lockPinMismatchError: 'PINs do not match',
    lockPinLengthError: 'PIN must be 4 to 6 digits',
    lockUseBiometricBtn: 'Unlock with fingerprint / device lock',
    lockConfirmBtn: 'Confirm',
    toastCollectionLocked: 'Collection locked',
    toastCollectionUnlocked: 'Collection unlocked',
    appLockTitle: 'Full app lock',
    appLockDesc: 'Protect the whole app with a password or 3×3 pattern',
    appLockOffLabel: 'Off',
    appLockPasswordLabel: 'Password',
    appLockPatternLabel: 'Pattern (3×3)',
    appLockNowBtn: 'Lock app now',
    appLockScreenTitle: 'App locked',
    appLockScreenSubtitle: 'Enter your password or draw your pattern to continue',
    patternSetBtn: 'Set pattern',
    patternChangeBtn: 'Change pattern',
    patternRemoveBtn: 'Remove pattern',
    patternDrawPrompt: 'Draw your new pattern (at least 4 dots)',
    patternConfirmPrompt: 'Draw the pattern again to confirm',
    patternCurrentPrompt: 'Draw your current pattern',
    patternTooShortError: 'Connect at least 4 dots',
    patternMismatchError: 'Patterns do not match, try again',
    patternWrongError: 'Incorrect pattern',
    patternSavedToast: 'Pattern saved',
    patternRemovedToast: 'Pattern removed',
    folderPasswordSectionTitle: 'Per-collection password',
    folderPasswordSectionDesc: 'Set a dedicated password for any individual collection',
    folderPasswordSetBtn: 'Set password',
    folderPasswordChangeBtn: 'Change',
    folderPasswordRemoveBtn: 'Remove',
    folderPasswordCustomBadge: 'Custom password',
    folderPasswordSetupTitle: (name) => `Password for "${name}"`,
    folderPasswordUnlockTitle: (name) => `Unlock "${name}"`,
    folderPasswordRemoveTitle: (name) => `Remove lock on "${name}"`,
    passwordMinLengthError: 'Password must be at least 4 characters',
    passwordPlaceholder: 'At least 4 characters',
    toastPinSaved: 'PIN saved',
    toastPinRemoved: 'PIN removed',
    favoritesTitle: 'Favorites',
    favoriteAddLabel: 'Add to favorites',
    favoriteRemoveLabel: 'Remove from favorites',
    favoriteSaveToggle: 'Add to favorites',
    favoriteEmptyTitle: 'No favorites yet',
    favoriteEmptyDesc: 'Tap the red heart on any link to keep it here without removing it from its collection.',
    toastFavoriteAdded: 'Added to favorites',
    toastFavoriteRemoved: 'Removed from favorites',
    repeatOneLabel: 'Repeat current track',
    repeatAllLabel: 'Repeat all',
    repeatOffLabel: 'Repeat off',
    continuousPlayLabel: 'Continuous play',
    continuousHoldHint: 'Hold for 2 seconds to set a playback count limit',
    playLimitModalTitle: 'Continuous play count',
    playLimitModalDesc: 'Choose how many videos or repeats to play before stopping automatically.',
    playLimitCustomPlaceholder: 'Custom count (e.g. 5)',
    playLimitApplyBtn: 'Apply',
    playLimitUnlimitedBtn: 'Unlimited',
    playLimitRemainingBadge: (count) => `${count} left`,
    playLimitStoppedNotice: 'Playback stopped after reaching the selected count',
    resetParamsBtn: 'Reset defaults',
    backupSectionTitle: 'Backup & import',
    backupDescription:
      'All your links and thumbnails are stored locally on your device. Export a JSON backup anytime or restore an earlier one.',
    exportBackupBtn: 'Export backup (JSON)',
    importBackupBtn: 'Import JSON file',
    backupLocationLabel: 'JSON save location',
    backupLocationAskEveryTime: 'Ask where to save each time',
    backupChooseFolderBtn: 'Choose save folder',
    backupChangeFolderBtn: 'Change folder',
    backupResetFolderBtn: 'Clear',
    backupSaveAsBtn: 'Save to another location…',
    exportSuccessToLocation: (l, f, loc) => `Backup saved (${l} links, ${f} collections) to: ${loc}`,
    exportSaveError: 'Could not save backup file. Pick another folder and try again.',
    lastBackupLabel: (dateText, ageText) => `Last backup: ${dateText} (${ageText})`,
    lastBackupNever: 'No backup created yet',
    lastBackupToday: 'today',
    lastBackupDaysAgo: (d) => (d === 1 ? 'yesterday' : `${d} days ago`),
    backupReminderOverdue: 'Time to export a JSON backup to keep your links safe',
    backupNowBtn: 'Back up now',
    remindLaterBtn: 'Later',
    importingLabel: 'Importing...',
    invalidBackupError: 'Invalid backup file',
    readJsonError: 'Could not read JSON file',
    exportSuccess: (l, f) => `Exported ${l} links and ${f} collections.`,
    importSuccess: (l, f) => `Imported ${l} links and ${f} collections.`,

    collectionsAria: 'Collections',
    openAllSavedAria: 'Open all saved',
    folderOptionsAria: (name) => `Options for ${name}`,
    collectionOptionsTitle: 'Collection options',
    subCollectionOptionsTitle: 'Sub-collection options',
    openCollection: 'Open collection',
    addSubCollection: 'Add sub-collection',
    editCollection: 'Edit collection',
    deleteCollection: 'Delete collection',
    noCollectionsYet: 'No collections yet.',
    createFirstCollection: 'Create first collection',

    searchInCollectionAria: 'Search inside collection',
    searchInCollectionPlaceholder: (title) => `Search in ${title}...`,
    collectionPathAria: 'Collection path',
    emptySearchTitle: 'No matching results',
    emptyCollectionTitle: 'This collection is empty',
    emptySearchDesc: 'Try a different search term.',
    emptyCollectionDesc: 'Save a link or add a sub-collection to get started.',
    subCollectionBtn: 'Sub-collection',
    sortLabel: 'Sort',
    sortAria: 'Sort links',
    sortNewest: 'Newest',
    sortOldest: 'Oldest',
    sortTitle: 'Title',

    openLinkAria: (title) => `Open ${title}`,
    linkOptionsAria: (title) => `Options for ${title}`,
    linkOptionsTitle: 'Link options',
    chooseNewCollection: 'Choose destination collection',
    openLink: 'Open link',
    copyLink: 'Copy link',
    shareItemBtn: 'Share',
    pressBackAgainToExit: 'Press back again to exit',
    qrCodeBtn: 'Share QR code',
    qrCodeTitle: 'QR code for link',
    qrCodeDesc: 'Scan with any phone camera to open the link directly',
    qrDownloadBtn: 'Save QR image',
    libraryStatsTitle: 'Library statistics',
    libraryStatsDesc: 'Summary of links by platform, watch progress, and largest collections',
    libraryStatsByPlatform: 'By platform',
    libraryStatsTopCollections: 'Top collections',
    libraryStatsWatchProgress: 'Watch progress',
    libraryStatsWatchedCount: (watched, total) => `${watched} watched of ${total}`,
    libraryStatsEmpty: 'No links yet to show statistics',
    multiFilesReady: (count) => `${count} files ready to save`,
    savingFilesProgress: (done, total) => `Saving (${done}/${total})…`,
    storageManagerTitle: 'Local media storage',
    storageManagerDesc: 'Review offline videos and audio saved on your device and free up space.',
    storageTotalUsedLabel: (size, count) => `${size} · ${count} files`,
    storageLargestFilesLabel: 'Largest files',
    storageEmptyLabel: 'No offline media files stored right now.',
    storageCleanOrphansBtn: (count) => `Clean unused files (${count})`,
    storageCleanedToast: (count, size) => `Removed ${count} files and freed ${size}`,
    storageNoOrphansLabel: 'All stored files are linked to your cards.',
    storageDeleteFileLabel: 'Delete file',
    linkCopied: 'Link copied',
    editLink: 'Edit link',
    fetchingThumbnail: 'Fetching thumbnail...',
    fetchThumbnail: 'Fetch thumbnail',
    moveToAnotherCollection: 'Move to another collection',
    deleteLink: 'Delete link',

    editLinkTitle: 'Edit link',
    newLinkTitle: 'Save new link',
    urlLabel: 'URL',
    titleLabel: 'Title',
    titlePlaceholder: 'Short title for the link',
    collectionLabel: 'Collection',
    noteLabel: 'Note (optional)',
    notePlaceholder: 'Add a quick note or description...',
    thumbnailLabel: 'Thumbnail (stored locally offline)',
    changeImage: 'Change image',
    imageFromDevice: 'Image from device',
    fetchBtn: 'Fetch',
    fetchingPreviewMsg: 'Fetching thumbnail from URL...',
    removeImageAria: 'Remove image',
    saveChangesBtn: 'Save changes',
    saveLinkBtn: 'Save link',
    duplicateAlertTitle: 'Notice: this link is already saved',
    editExistingLink: 'Edit existing link',
    urlMustStartHttps: 'URL must start with https://',
    noThumbnailFound: 'No thumbnail found for this link.',
    invalidUrlFormat: 'Invalid URL format.',
    imageProcessError: 'Could not process image',

    editFolderTitle: 'Edit collection',
    newSubFolderTitle: 'New sub-collection',
    newFolderTitle: 'New collection',
    folderNameLabel: 'Collection name',
    folderNamePlaceholder: 'Example: Grammar',
    parentFolderLabel: 'Parent collection (optional)',
    noParentOption: 'None (top-level)',
    iconLabel: 'Icon',
    colorLabel: 'Collection color',
    folderCoverLabel: 'Custom cover image',
    chooseFolderCoverBtn: 'Choose image from device',
    changeFolderCoverBtn: 'Change image',
    removeFolderCoverBtn: 'Remove cover',
    folderCoverError: 'Could not read image. Please pick a valid image file.',
    selectColorAria: (s) => `Choose color ${s}`,
    saveEditBtn: 'Save changes',
    addCollectionBtn: 'Add collection',

    savedTitle: 'Saved',
    privateToYou: 'Private',
    editLinkDataAria: 'Edit link details',
    pasteFromClipboard: 'Paste from clipboard',
    hideDetails: 'Hide details',
    rawPastePlaceholder: 'Paste a link or share text from YouTube or Facebook...',
    shareTextAria: 'Shared text',
    attachImage: 'Attach image',
    addToCollectionTitle: 'Add to a collection',
    createBtn: 'New',
    suggestedLabel: 'Suggested',
    clipboardEmpty: 'Clipboard is currently empty.',
    clipboardError: 'Cannot read clipboard automatically. Paste into the field below.',
    enterValidUrlError: 'Please enter or paste a valid URL first.',
    invalidShareUrlError: 'Invalid URL format. Make sure it starts with https://',
    duplicateShortTitle: 'This link is already saved',
    sharedImageAlt: 'Shared link image',
    imagePreviewAlt: 'Image preview',

    installApp: 'Install app',
    installOnIOS: 'Install on iOS',
    installForShare: 'Install for Share',
    pwaGuideTitleIOS: 'Install on iPhone / iPad',
    pwaGuideTitleAndroid: 'Enable direct sharing from apps',
    iosStep1: 'Tap the Share button in Safari.',
    iosStep2: 'Scroll down and choose Add to Home Screen.',
    iosStep3: 'Open shareLink from your Home Screen for fast offline access.',
    androidIntro:
      'After installing shareLink from Chrome, it will automatically appear in the Share menu of Facebook, YouTube, TikTok, and WhatsApp.',
    androidStep1: 'Open the browser menu (⋮) and select Install app.',
    androidStep2: 'From any app, tap Share and choose shareLink.',
    androidStep3: 'Pick a collection and tap + to save immediately.',
    gotIt: 'Got it',

    continueWatchingTitle: 'Continue Watching',
    continueWatchingEmpty: 'No in-progress videos or audio right now.',

    tagsLabel: 'Tags (optional)',
    tagsPlaceholder: 'Add a tag and press Enter…',
    addTagBtn: 'Add',
    removeTagAria: (tag) => `Remove tag ${tag}`,
    filterByTagAll: 'All tags',

    selectModeBtn: 'Select',
    exitSelectMode: 'Cancel',
    selectAllBtn: 'Select all',
    selectedCount: (count) => `${count} selected`,
    bulkMoveBtn: 'Move',
    bulkFavoriteBtn: 'Favorite',
    bulkWatchedBtn: 'Watched',
    bulkTagBtn: 'Tag',
    bulkDeleteBtn: 'Delete',
    bulkMoveTitle: 'Move selected items to…',
    bulkTagTitle: 'Add a tag to selected items',
    bulkMovedToast: (count) => `Moved ${count} items`,
    bulkFavoritedToast: (count) => `Updated favorites for ${count} items`,
    bulkWatchedToast: (count) => `Marked ${count} items as watched`,
    bulkTaggedToast: (count, tag) => `Added tag "${tag}" to ${count} items`,
    bulkDeletedToast: (count) => `Moved ${count} items to Trash`,

    trashTitle: 'Trash',
    trashSubtitle: 'Items stay for 30 days before permanent deletion',
    trashEmpty: 'Trash is empty.',
    trashRetentionHint: 'Restore deleted links or collections within 30 days.',
    trashDaysLeft: (days) => (days <= 1 ? '1 day left' : `${days} days left`),
    trashRestoreBtn: 'Restore',
    trashDeleteForeverBtn: 'Delete forever',
    trashEmptyAllBtn: 'Empty trash',
    trashMovedToast: 'Moved to Trash',
    trashRestoredToast: 'Restored successfully',
    trashDeletedForeverToast: 'Deleted permanently',
    trashEmptiedToast: 'Trash emptied',
    trashFoldersTab: (count) => `Collections (${count})`,
    trashLinksTab: (count) => `Links (${count})`,
    trashEmptyConfirmTitle: 'Empty Trash?',
    trashEmptyConfirmMsg: 'All links and collections in Trash will be permanently deleted.',
    openTrashBtn: 'Trash',

    playerShuffleOn: 'Shuffle on',
    playerShuffleOff: 'Shuffle',
    playerSleepTimerLabel: 'Sleep timer',
    playerSleepTimerOff: 'Turn off timer',
    playerSleepTimerEndOfTrack: 'End of current track',
    playerSleepTimerMinutes: (min) => `${min} min`,
    playerSleepTimerActive: (remaining) => `Stops in ${remaining}`,
    playerSleepTimerExpired: 'Playback paused by sleep timer',
    playerTimestampsTitle: 'Timestamps',
    playerAddTimestampBtn: 'Bookmark moment',
    playerTimestampPlaceholder: 'Short note (optional)…',
    playerTimestampSaved: 'Timestamp saved',
    playerTimestampsEmpty: 'No timestamps yet. Save an important moment to jump back anytime.',
    playerDeleteTimestampAria: 'Delete timestamp',
    playerJumpToTimestampAria: (label) => `Jump to ${label}`,

    checkLinksBtn: 'Check broken links',
    brokenLinksTitle: 'Link Checker',
    brokenLinksDesc: 'Verifies saved links to find pages that were deleted or no longer respond. Deleted links stay in Trash for 30 days.',
    checkLinksStart: 'Start check',
    checkLinksStop: 'Stop check',
    checkLinksRecheck: 'Check again',
    checkLinksProgress: (done, total) => `Checking: ${done} of ${total}`,
    checkLinksAllGood: 'All checked links are working properly',
    brokenCountLabel: 'Broken',
    blockedCountLabel: 'Unverified',
    okCountLabel: 'Working',
    skippedLocalNote: (count) => `Skipped ${count} local file(s)`,
    deleteBrokenToTrashBtn: (count) => `Move broken to Trash (${count})`,
    brokenTab: (count) => `Broken (${count})`,
    blockedTab: (count) => `Unverified (${count})`,
    openLinkVerify: 'Open to verify',
    moveToTrashBtn: 'Move to Trash',
    statusTimeout: 'Timed out',
    statusUnreachable: 'Unreachable',
    statusBlocked: 'Blocked by site protection',
    statusTooManyRedirects: 'Too many redirects',
    statusHttp: (code) => `HTTP ${code}`,
    noExternalLinksToCheck: 'No external web links to check',

    playQueueTitle: 'Up Next Queue',
    playQueueEmpty: 'Your temporary queue is empty. Add videos or audio from any collection using the item menu or multi-select.',
    addToQueueBtn: 'Add to queue',
    removeFromQueueBtn: 'Remove from queue',
    addedToQueueToast: 'Added to queue',
    bulkAddedToQueueToast: (count) => `Added ${count} to queue`,
    removedFromQueueToast: 'Removed from queue',
    queueClearedToast: 'Queue cleared',
    playQueueNowBtn: 'Play queue',
    clearQueueBtn: 'Clear all',
    bulkQueueBtn: 'Queue',
    moveUpAria: 'Move up',
    moveDownAria: 'Move down',
    openQueueAria: (count) => `Play queue (${count})`,
    noPlayableSelectedToast: 'No playable media in selection',
  },

  fr: {
    close: 'Fermer',
    cancel: 'Annuler',
    delete: 'Supprimer',
    deleting: 'Suppression...',
    save: 'Enregistrer',
    saving: 'Enregistrement...',
    back: 'Retour',
    prev: 'Précédent',
    next: 'Suivant',
    of: 'sur',
    search: 'Rechercher',
    clearSearch: 'Effacer la recherche',
    retry: 'Réessayer',
    privateLabel: 'Privé',
    listLabel: 'Liste',
    subLabel: 'Sous',
    linksCount: (c) => `${c} ${c <= 1 ? 'lien' : 'liens'}`,
    subCount: (c) => `${c} sous`,
    folderCount: (c) => `${c} ${c <= 1 ? 'dossier' : 'dossiers'}`,
    allSaved: 'Tous les liens',
    generalFallback: 'Général',
    collectionFallback: 'Collection',
    paginationRange: (s, e, t) => `${s}–${e} sur ${t}`,

    saveNewLink: 'Enregistrer un lien',
    saveLinkShort: 'Ajouter un lien',
    createNewCollection: 'Créer une collection',
    newCollectionShort: 'Nouvelle collection',
    pasteShare: 'Coller un partage',
    settingsTitle: 'Paramètres et langue',
    searchPlaceholderHome: 'Rechercher des collections ou liens...',
    searchLabelHome: 'Rechercher dans les collections et liens',
    matchingLinksTitle: (c) => `Liens trouvés (${c})`,
    noMatchingLinks: 'Aucun lien correspondant.',
    loadDbError: 'Impossible d’accéder à la base locale du navigateur.',
    toastPreviewUpdated: 'Aperçu du lien mis à jour',
    toastPreviewUnavailable: 'Aucune miniature disponible pour ce lien',
    toastPreviewError: 'Impossible de récupérer la miniature',
    toastLinkMoved: (name) => `Lien déplacé vers « ${name} »`,
    toastLinkSaved: (name) => `Lien enregistré dans « ${name} »`,
    toastLinkDeleted: 'Lien supprimé',
    toastFolderDeleted: 'Collection supprimée',
    toastDeleteFailed: 'Échec de la suppression, réessayez',
    confirmDeleteFolderTitle: 'Supprimer la collection',
    confirmDeleteLinkTitle: 'Supprimer le lien',
    confirmDeleteFolderMsg: (name) =>
      `La collection « ${name} » sera supprimée et son contenu sera déplacé vers son parent (ou « Général »).`,
    confirmDeleteLinkMsg: (title) => `Supprimer définitivement « ${title} » ?`,
    offlineBanner: 'Hors ligne — enregistré localement',

    settingsModalTitle: 'Paramètres',
    themeSectionTitle: 'Thèmes',
    themeSectionDesc: 'Choisissez les couleurs authentiques des apps.',
    themeNames: {
      whatsapp: 'WhatsApp',
      facebook: 'Facebook',
      youtube: 'YouTube',
      gold: 'Or',
      ice: 'Glace bleue',
      dark: 'Mode sombre',
      glass: 'Verre',
      lavender: 'Lavande royale',
      telegram: 'Telegram',
      instagram: 'Instagram',
      emerald: 'Émeraude',
      mobiliscare: 'MobilisCare',
      frost: 'Glace Fissurée',
    },
    languageSectionTitle: 'Langue des menus',
    languageSectionDesc: 'Choisissez la langue de l’interface et des menus.',
    otherParamsTitle: 'Autres paramètres',
    otherParamsDesc: 'Affichage de la police et alignement.',
    fontDisplayTitle: 'Affichage de la police',
    fontSizeLabel: 'Taille',
    fontSizeSm: 'Petite',
    fontSizeMd: 'Normale',
    fontSizeLg: 'Grande',
    fontSizeXl: 'Très grande',
    fontWeightLabel: 'Épaisseur',
    fontWeightNormal: 'Normale',
    fontWeightBold: 'Grasse',
    fontPreviewText: 'Aperçu du texte dans les listes et liens',
    imageAlignLabel: 'Alignement des images',
    textAlignLabel: 'Alignement du texte',
    alignLeft: 'Gauche',
    alignRight: 'Droite',
    pageSizeLabel: 'Éléments par page',
    defaultBadge: 'Défaut',
    thumbSizeLabel: 'Taille des miniatures',
    thumbSizeSm: 'Petite',
    thumbSizeMd: 'Moyenne',
    thumbSizeLg: 'Grande',
    thumbSizeHidden: 'Masquées',
    detailsVisibilityLabel: 'Détails affichés',
    showDateLabel: 'Date',
    showDomainLabel: 'Nom du site',
    defaultSortLabel: 'Tri par défaut',
    pinLabel: 'Épingler en haut',
    unpinLabel: 'Désépingler',
    pinnedBadge: 'Épinglé',
    toastPinned: 'Épinglé en haut',
    toastUnpinned: 'Désépinglé',
    undoBtn: 'Annuler',
    toastRestored: 'Restauré',
    viewModeLabel: 'Affichage',
    viewListLabel: 'Liste',
    viewGridLabel: 'Grille',
    sourceAll: 'Tout',
    sourceYoutube: 'YouTube',
    sourceFacebook: 'Facebook',
    sourceTiktok: 'TikTok',
    sourceInstagram: 'Instagram',
    sourceOther: 'Autre',
    storageSectionTitle: 'Stockage et nettoyage',
    storageSectionDesc: 'Récupérez les miniatures manquantes et nettoyez les doublons.',
    statCollections: 'Collections',
    statLinks: 'Liens',
    statMissingThumbs: 'Sans image',
    statDuplicates: 'Doublons',
    statSizeLabel: 'Taille approx.',
    fetchMissingThumbsBtn: (c) => `Récupérer les miniatures (${c})`,
    fetchingProgress: (d, total) => `Récupération (${d}/${total})...`,
    fetchMissingDone: (u) => `${u} miniatures mises à jour.`,
    removeDuplicatesBtn: (c) => `Supprimer les doublons (${c})`,
    removedDuplicatesDone: (r) => `${r} liens en double supprimés.`,
    noCleanupNeeded: 'Tout est propre, aucun doublon.',
    videoChoiceTitle: 'Options de lecture vidéo',
    videoChoiceDesc: 'Comment souhaitez-vous ouvrir cette vidéo ?',
    playInInternalPlayer: 'Lire dans le lecteur interne',
    playInInternalPlayerDesc: 'Regarder ici sans quitter l’application',
    openInOriginalApp: (source) => `Ouvrir dans ${source}`,
    openInOriginalAppDesc: 'Aller vers l’application ou le navigateur d’origine',
    openInOriginalAppFallbackDesc: 'Application officielle ou navigateur',
    openInExternalPlayerBtn: (player) => `Ouvrir dans ${player}`,
    openInExternalPlayerDesc: 'Idéal pour les vidéos directes et locales',
    tryExternalPlayerSecondary: (player) => `Essayer dans ${player}`,
    socialPlayerHint: 'Page web — peut ne pas marcher dans un lecteur',
    videoBadgeLabel: 'Vidéo',
    videoQualityLabel: 'Qualité',
    videoQualityAuto: 'Auto',
    videoQualityEmbedNote: 'La plateforme peut gérer la qualité automatiquement ou via son icône de réglages.',
    subtitlesLabel: 'Sous-titres (CC)',
    subtitlesOff: 'Désactivés',
    subtitlesFollowApp: 'Langue de l’application',
    subtitlesLangArabic: 'Arabe',
    subtitlesLangEnglish: 'Anglais',
    subtitlesLangFrench: 'Français',
    subtitlesLangSpanish: 'Espagnol',
    subtitlesLangGerman: 'Allemand',
    subtitlesYouTubeSectionTitle: 'Langue des sous-titres YouTube par défaut',
    subtitlesYouTubeSectionDesc: 'Appliquée automatiquement aux liens YouTube dans le lecteur interne si les sous-titres existent.',
    subtitlesYouTubeNote: 'Les sous-titres s’affichent uniquement s’ils sont disponibles sur YouTube. Vous pouvez aussi utiliser le menu CC intégré.',
    subtitlesLoadFile: 'Charger un fichier (SRT / VTT)',
    subtitlesExternalActive: (name: string, count: number) => `${name} (${count} lignes)`,
    subtitlesClearFile: 'Retirer le fichier',
    subtitlesOffsetLabel: 'Décalage',
    subtitlesInvalidFile: 'Impossible de lire ce fichier. Choisissez un fichier SRT ou VTT valide.',
    subtitlesReloadingNote: 'Changer la langue peut recharger la vidéo intégrée.',
    videoSpeedLabel: 'Vitesse',
    playerBrightnessLabel: 'Luminosité',
    playerVolumeLabel: 'Volume',
    videoPipLabel: 'Image dans l’image',
    videoFullscreenLabel: 'Plein écran',
    videoMuteLabel: 'Couper le son',
    videoUnmuteLabel: 'Activer le son',
    videoPlayLabel: 'Lecture',
    videoPauseLabel: 'Pause',
    videoBack10: 'Reculer 10s',
    videoForward10: 'Avancer 10s',
    videoLoading: 'Préparation de la vidéo...',
    videoPlaybackError: 'Ce format ne peut pas être lu en interne ou l’intégration est bloquée. Ouvrez-la dans l’application d’origine.',
    videoTryExternal: 'Ouvrir dans l’application',
    videoDirectHd: 'HD',
    videoDirectSd: 'SD',
    videoBgAudioLabel: 'Audio en arrière-plan',
    videoBgAudioActive: 'Mode audio en arrière-plan actif',
    videoBgAudioHint: 'Réduisez le lecteur ou verrouillez l’écran pour écouter l’audio uniquement.',
    videoBgAudioEmbedNote: 'Les liens directs et flux HLS continuent écran éteint. YouTube et les lecteurs intégrés peuvent suspendre l’audio écran verrouillé.',
    videoMinimizeLabel: 'Réduire en barre audio',
    videoPlayerSectionTitle: 'Lecture vidéo',
    videoPlayerSectionDesc: 'Choisissez le lecteur par défaut pour les liens vidéo.',
    videoModeAsk: 'Toujours demander',
    videoModeInternal: 'Lecteur interne',
    videoModeExternal: 'Choisir lecteur',
    installedPlayersTitle: 'Lecteurs vidéo installés sur ce téléphone',
    refreshPlayersBtn: 'Actualiser',
    defaultPlayerBadge: 'Par défaut',
    noPlayersFoundApk: 'Aucun autre lecteur vidéo trouvé sur cet appareil.',
    playersApkOnlyNote: 'La liste des lecteurs du téléphone est disponible dans l’application Android (shareLink-apk). Sur le web, le lien s’ouvre dans l’application ou l’onglet par défaut.',
    downloadDirTitle: 'Dossier des téléchargements',
    downloadDirDesc: 'Choisissez où enregistrer les fichiers audio et vidéo directs sur le téléphone.',
    downloadDirDefaultLabel: 'Downloads/shareLink (par défaut)',
    downloadDirChooseBtn: 'Choisir le dossier',
    downloadDirChangeBtn: 'Changer',
    downloadDirResetBtn: 'Par défaut',
    downloadDirWebNote: 'Le choix d’un dossier personnalisé fonctionne dans l’application Android (shareLink-apk).',
    externalLinkAppTitle: 'Application externe par défaut',
    externalLinkAppDesc: 'Utilisée par le bouton d’envoi rapide pour YouTube et les liens intégrés.',
    externalLinkAppAskLabel: 'Demander à chaque fois (Partage)',
    externalLinkAppEmpty: 'Aucune application compatible trouvée sur cet appareil.',
    externalLinkAppApkOnlyNote: 'Le choix d’une application externe fonctionne dans l’application Android (shareLink-apk).',
    playerDownloadBtn: 'Télécharger le fichier',
    playerDownloadingLabel: (pct) => (pct >= 0 ? `Téléchargement ${pct}%` : 'Téléchargement...'),
    playerDownloadSavedToast: (loc) => `Enregistré dans : ${loc}`,
    playerDownloadFailedToast: 'Impossible de télécharger ce fichier',
    playerSendToAppBtn: 'Envoyer vers une app',
    playerSendToAppNamed: (app) => `Envoyer vers ${app}`,
    playerSendToAppFailed: 'Impossible d’ouvrir le lien dans cette application',
    playerSkinSectionTitle: 'Interface du lecteur interne',
    playerSkinSectionDesc: 'Choisissez parmi 10 styles créatifs adaptés à votre thème.',
    playerSkinModernName: 'Moderne',
    playerSkinModernHint: 'Contrôles équilibrés',
    playerSkinSpotifyName: 'Stream',
    playerSkinSpotifyHint: 'Inspiré de Spotify',
    playerSkinAppleName: 'Verre',
    playerSkinAppleHint: 'Inspiré d’Apple Music',
    playerSkinYoutubeName: 'Théâtre',
    playerSkinYoutubeHint: 'Inspiré de YouTube',
    playerSkinVinylName: 'Vinyle',
    playerSkinVinylHint: 'Disque tournant rétro',
    playerSkinCompactName: 'Compact',
    playerSkinCompactHint: 'Inspiré de VLC',
    playerSkinCassetteName: 'Cassette',
    playerSkinCassetteHint: 'Double bobine rétro animée',
    playerSkinCinemaName: 'Cinéma OLED',
    playerSkinCinemaHint: 'Noir profond et halo doré',
    playerSkinWaveName: 'Onde sonore',
    playerSkinWaveHint: 'Barres rythmiques lumineuses',
    playerSkinPolaroidName: 'Polaroid',
    playerSkinPolaroidHint: 'Cadre photo studio élégant',
    playerAbLoopLabel: 'Boucle A-B',
    playerAbLoopSetA: 'Début A',
    playerAbLoopSetB: 'Fin B',
    playerAbLoopActive: (a, b) => `Boucle ${a} – ${b}`,
    playerLockControlsLabel: 'Verrouiller',
    playerUnlockControlsLabel: 'Déverrouiller',
    playerControlsLockedBadge: 'Contrôles verrouillés',
    playerHold2xBadge: 'Vitesse 2x',
    playerAspectFitLabel: 'Format vidéo',
    playerAspectContain: 'Adapter',
    playerAspectCover: 'Remplir',
    playerAspectFill: 'Étirer',
    playerAudioBoostLabel: 'Amplification',
    playerAudioBoostBlocked: 'Cette source bloque l’amplification ici',
    playerExternalOpenFailed: 'Impossible d’ouvrir ce fichier à l’extérieur',
    playerFiltersTitle: 'Filtres et nettoyage audio',
    playerFilterOff: 'Original',
    playerFilterOffDesc: 'Lecture directe sans traitement',
    playerFilterDenoise: 'Réduction du bruit',
    playerFilterDenoiseDesc: 'Atténue le bourdonnement et le souffle',
    playerFilterDereverb: 'Réduction d’écho',
    playerFilterDereverbDesc: 'Adoucit la réverbération de pièce',
    playerFilterVoice: 'Clarté vocale',
    playerFilterVoiceDesc: 'Voix plus nette pour cours et récitations',
    playerFilterBass: 'Basses amplifiées',
    playerFilterBassDesc: 'Grave profond sans saturation',
    playerFilterNight: 'Mode nuit',
    playerFilterNightDesc: 'Équilibre le volume et adoucit les aigus',
    playerFilterCustom: 'Égaliseur manuel (5 bandes)',
    playerFilterCustomDesc: 'Réglage des fréquences de 60Hz à 14kHz',
    playerEqResetBtn: 'Réinitialiser',
    playerSkipIntervalLabel: 'Intervalle de saut',
    playerSkipIntervalDesc: 'Secondes sautées par bouton ou double appui',
    videoBackSeconds: (sec) => `Reculer ${sec}s`,
    videoForwardSeconds: (sec) => `Avancer ${sec}s`,
    appLockDelayLabel: 'Délai de verrouillage',
    appLockDelayImmediate: 'Immédiat',
    appLockDelaySeconds: (sec) => `${sec}s`,
    appLockDelayMinutes: (min) => `${min}m`,
    homeLayoutSectionTitle: 'Disposition de l’accueil',
    homeLayoutSectionDesc: 'Choisissez le style qui correspond à votre usage.',
    homeLayoutModernName: 'Moderne',
    homeLayoutModernHint: 'Barre inférieure + reprise rapide',
    homeLayoutEditorialName: 'Éditoriale',
    homeLayoutEditorialHint: 'Grandes cartes illustrées',
    homeLayoutBentoName: 'Bento',
    homeLayoutBentoHint: 'Grille tableau de bord',
    homeLayoutClassicName: 'Précédente (Origine)',
    homeLayoutClassicHint: 'Design avant la dernière mise à jour',
    homeLayoutMobilisName: 'MobilisCare',
    homeLayoutMobilisHint: 'Carte verte et cartes arrondies',
    heroTotalSavedLabel: 'Total enregistré',
    heroCollectionsLabel: 'Collections',
    heroWeekLabel: 'Cette semaine',
    heroUnwatchedLabel: 'Non vus',
    navHome: 'Accueil',
    navSearch: 'Recherche',
    navAdd: 'Ajouter',
    navQueue: 'File',
    navSettings: 'Réglages',
    yourCollectionsTitle: 'Vos collections',
    statsNewThisWeek: (count) => `${count} cette semaine`,
    statsUnwatched: (count) => `${count} non vus`,
    statsLocalSize: (size) => `${size} local`,
    randomLinkBtn: 'Aléatoire',
    randomLinkTitle: 'Redécouvrir un lien',
    randomLinkShuffleBtn: 'Un autre',
    filterLocal: 'Local',
    filterImages: 'Images',
    clipboardBannerTitle: 'Lien copié détecté',
    clipboardBannerSaveBtn: 'Enregistrer',
    moveFolderUp: 'Monter',
    moveFolderDown: 'Descendre',
    imagePreviewOpenOriginal: 'Ouvrir l’image d’origine',
    compactThumbNote: 'Enregistré en miniature légère pour économiser l’espace',
    phoneImageLabel: 'Photo du téléphone',
    openInGalleryBtn: 'Ouvrir dans la Galerie',
    offlineBadge: 'Hors ligne',
    localMediaPickHint: 'Ou ajouter un fichier du téléphone (hors ligne)',
    localMediaVideoBtn: 'Vidéo locale',
    localMediaAudioBtn: 'Audio local',
    localMediaSelectedVideo: 'Vidéo locale (hors ligne)',
    localMediaSelectedAudio: 'Audio local (hors ligne)',
    localMediaSwitchToUrl: 'Utiliser un lien web',
    localMediaChangeFile: 'Changer le fichier',
    localMediaLoadingFile: 'Préparation du fichier...',
    localMediaMissingError: 'Impossible d’ouvrir ce fichier local. Il a peut-être été déplacé ou supprimé.',
    localMediaSaveError: 'Impossible d’enregistrer ce fichier localement.',
    localMediaWebNote: 'Le fichier est enregistré dans le navigateur pour une lecture hors ligne.',
    localMediaAndroidNote: 'Lié directement depuis le téléphone sans copie ni espace supplémentaire.',
    playlistImportTitle: 'Importer une playlist YouTube',
    playlistImportBtn: 'Importer playlist',
    playlistDetectedHint: 'Lien de playlist YouTube détecté',
    playlistUrlLabel: 'URL de la playlist',
    playlistFetchBtn: 'Charger',
    playlistFetching: 'Chargement de la playlist...',
    playlistInvalidUrl: 'Entrez une URL de playlist YouTube publique valide (avec list=).',
    playlistEmptyError: 'Cette playlist est vide ou privée.',
    playlistFetchError: 'Impossible de charger la playlist. Vérifiez votre connexion.',
    playlistNewFolderOption: 'Nouvelle collection',
    playlistExistingFolderOption: 'Collection existante',
    playlistFolderNameLabel: 'Nom de la nouvelle collection',
    playlistSelectAll: 'Tout sélectionner',
    playlistDeselectAll: 'Tout désélectionner',
    playlistAlreadySaved: 'Déjà enregistré',
    playlistImportSelectedBtn: (count) => `Importer la sélection (${count})`,
    playlistImportedToast: (count, folderName) => `${count} liens importés dans « ${folderName} »`,
    playlistCountLabel: (selected, total) => `${selected} / ${total}`,
    playAllBtn: 'Tout lire',
    prevTrackLabel: 'Précédent',
    nextTrackLabel: 'Suivant',
    autoPlayQueueLabel: 'Lecture auto suivante',
    queueTitle: (current, total) => `File (${current} / ${total})`,
    resumedFromLabel: (time) => `Repris à ${time}`,
    restartFromStartBtn: 'Recommencer',
    watchedBadge: 'Vu',
    markWatchedBtn: 'Marquer comme vu',
    markUnwatchedBtn: 'Marquer non vu',
    filterAll: 'Tout',
    filterVideo: 'Vidéo',
    filterAudio: 'Audio',
    filterUnwatched: 'Non vu',
    filterWatched: 'Vu',
    syncPlaylistBtn: 'Synchroniser',
    playlistShareImportBtn: 'Importer toute la playlist',
    playlistShareDetectedDesc: 'Lien de playlist YouTube détecté. Importez toutes les vidéos.',
    playlistSyncNoNewToast: 'Playlist déjà à jour.',
    addMultipleFilesBtn: 'Ajouter plusieurs fichiers',
    batchAddingFiles: 'Ajout des fichiers...',
    batchAddedFilesToast: (count) => `${count} fichiers ajoutés`,
    securitySectionTitle: 'Sécurité et verrouillage',
    securitySectionDesc: 'Protégez vos collections privées par code PIN ou biométrie.',
    securityPinEnabled: 'Code PIN activé',
    securityPinNotSet: 'Aucun code PIN défini',
    securityBiometricAvailable: 'Biométrie / verrouillage appareil disponible',
    setPinBtn: 'Définir PIN',
    changePinBtn: 'Changer PIN',
    removePinBtn: 'Supprimer PIN',
    lockCollectionBtn: 'Verrouiller la collection',
    unlockCollectionBtn: 'Retirer le verrou',
    relockCollectionBtn: 'Reverrouiller',
    lockedBadge: 'Verrouillée',
    lockedSubtitle: 'Collection privée · Verrouillée',
    lockModalUnlockTitle: (name) => `Déverrouiller « ${name} »`,
    lockModalSetupTitle: 'Définir un code PIN',
    lockModalChangeTitle: 'Changer le code PIN',
    lockModalRemoveTitle: 'Supprimer le code PIN',
    lockPinCurrentLabel: 'PIN actuel',
    lockPinNewLabel: 'Nouveau PIN (4-6 chiffres)',
    lockPinConfirmLabel: 'Confirmer le PIN',
    lockPinPlaceholder: '••••',
    lockPinWrongError: 'Code PIN incorrect',
    lockPinMismatchError: 'Les codes ne correspondent pas',
    lockPinLengthError: 'Le PIN doit comporter 4 à 6 chiffres',
    lockUseBiometricBtn: 'Empreinte / verrouillage appareil',
    lockConfirmBtn: 'Confirmer',
    toastCollectionLocked: 'Collection verrouillée',
    toastCollectionUnlocked: 'Collection déverrouillée',
    appLockTitle: 'Verrouillage de l’application',
    appLockDesc: 'Protégez l’app par mot de passe ou schéma (3×3)',
    appLockOffLabel: 'Désactivé',
    appLockPasswordLabel: 'Mot de passe',
    appLockPatternLabel: 'Schéma (3×3)',
    appLockNowBtn: 'Verrouiller maintenant',
    appLockScreenTitle: 'Application verrouillée',
    appLockScreenSubtitle: 'Entrez le mot de passe ou tracez le schéma',
    patternSetBtn: 'Définir le schéma',
    patternChangeBtn: 'Modifier le schéma',
    patternRemoveBtn: 'Supprimer le schéma',
    patternDrawPrompt: 'Tracez le nouveau schéma (4 points min.)',
    patternConfirmPrompt: 'Tracez à nouveau pour confirmer',
    patternCurrentPrompt: 'Tracez le schéma actuel',
    patternTooShortError: 'Reliez au moins 4 points',
    patternMismatchError: 'Les schémas ne correspondent pas',
    patternWrongError: 'Schéma incorrect',
    patternSavedToast: 'Schéma enregistré',
    patternRemovedToast: 'Schéma supprimé',
    folderPasswordSectionTitle: 'Mot de passe par collection',
    folderPasswordSectionDesc: 'Définissez un mot de passe unique pour chaque collection',
    folderPasswordSetBtn: 'Définir',
    folderPasswordChangeBtn: 'Modifier',
    folderPasswordRemoveBtn: 'Supprimer',
    folderPasswordCustomBadge: 'Mot de passe dédié',
    folderPasswordSetupTitle: (name) => `Mot de passe pour « ${name} »`,
    folderPasswordUnlockTitle: (name) => `Déverrouiller « ${name} »`,
    folderPasswordRemoveTitle: (name) => `Retirer le verrou « ${name} »`,
    passwordMinLengthError: 'Au moins 4 caractères requis',
    passwordPlaceholder: '4 caractères minimum',
    toastPinSaved: 'Code PIN enregistré',
    toastPinRemoved: 'Code PIN supprimé',
    favoritesTitle: 'Favoris',
    favoriteAddLabel: 'Ajouter aux favoris',
    favoriteRemoveLabel: 'Retirer des favoris',
    favoriteSaveToggle: 'Ajouter aux favoris',
    favoriteEmptyTitle: 'Aucun favori',
    favoriteEmptyDesc: 'Touchez le cœur rouge sur un lien pour le retrouver ici sans le retirer de sa collection.',
    toastFavoriteAdded: 'Ajouté aux favoris',
    toastFavoriteRemoved: 'Retiré des favoris',
    repeatOneLabel: 'Répéter le titre',
    repeatAllLabel: 'Répéter la liste',
    repeatOffLabel: 'Répétition désactivée',
    continuousPlayLabel: 'Lecture continue',
    continuousHoldHint: 'Maintenez 2 secondes pour définir un nombre de lectures',
    playLimitModalTitle: 'Nombre de lectures continues',
    playLimitModalDesc: 'Choisissez combien de vidéos ou répétitions lire avant l’arrêt automatique.',
    playLimitCustomPlaceholder: 'Nombre personnalisé (ex. 5)',
    playLimitApplyBtn: 'Appliquer',
    playLimitUnlimitedBtn: 'Illimité',
    playLimitRemainingBadge: (count) => `${count} rest.`,
    playLimitStoppedNotice: 'Lecture arrêtée après le nombre choisi',
    resetParamsBtn: 'Réinitialiser',
    backupSectionTitle: 'Sauvegarde et import',
    backupDescription:
      'Vos liens et images sont enregistrés localement. Exportez une sauvegarde JSON ou importez une sauvegarde existante.',
    exportBackupBtn: 'Exporter la sauvegarde (JSON)',
    importBackupBtn: 'Importer un fichier JSON',
    backupLocationLabel: 'Emplacement du fichier JSON',
    backupLocationAskEveryTime: 'Demander à chaque sauvegarde',
    backupChooseFolderBtn: 'Choisir le dossier',
    backupChangeFolderBtn: 'Changer le dossier',
    backupResetFolderBtn: 'Effacer',
    backupSaveAsBtn: 'Enregistrer ailleurs…',
    exportSuccessToLocation: (l, f, loc) => `Sauvegarde enregistrée (${l} liens, ${f} collections) dans : ${loc}`,
    exportSaveError: 'Impossible d’enregistrer la sauvegarde. Choisissez un autre dossier.',
    lastBackupLabel: (dateText, ageText) => `Dernière sauvegarde : ${dateText} (${ageText})`,
    lastBackupNever: 'Aucune sauvegarde créée',
    lastBackupToday: 'aujourd’hui',
    lastBackupDaysAgo: (d) => (d === 1 ? 'hier' : `il y a ${d} j`),
    backupReminderOverdue: 'Pensez à exporter une sauvegarde JSON de vos liens',
    backupNowBtn: 'Sauvegarder',
    remindLaterBtn: 'Plus tard',
    importingLabel: 'Importation...',
    invalidBackupError: 'Fichier de sauvegarde invalide',
    readJsonError: 'Impossible de lire le fichier JSON',
    exportSuccess: (l, f) => `${l} liens et ${f} collections exportés.`,
    importSuccess: (l, f) => `${l} liens et ${f} collections importés.`,

    collectionsAria: 'Collections',
    openAllSavedAria: 'Ouvrir tous les liens',
    folderOptionsAria: (name) => `Options de ${name}`,
    collectionOptionsTitle: 'Options de la collection',
    subCollectionOptionsTitle: 'Options de la sous-collection',
    openCollection: 'Ouvrir la collection',
    addSubCollection: 'Ajouter une sous-collection',
    editCollection: 'Modifier la collection',
    deleteCollection: 'Supprimer la collection',
    noCollectionsYet: 'Aucune collection pour le moment.',
    createFirstCollection: 'Créer la première collection',

    searchInCollectionAria: 'Rechercher dans la collection',
    searchInCollectionPlaceholder: (title) => `Rechercher dans ${title}...`,
    collectionPathAria: 'Chemin de la collection',
    emptySearchTitle: 'Aucun résultat',
    emptyCollectionTitle: 'Collection vide',
    emptySearchDesc: 'Essayez un autre mot-clé.',
    emptyCollectionDesc: 'Enregistrez un lien ou ajoutez une sous-collection.',
    subCollectionBtn: 'Sous-collection',
    sortLabel: 'Tri',
    sortAria: 'Trier les liens',
    sortNewest: 'Plus récents',
    sortOldest: 'Plus anciens',
    sortTitle: 'Titre',

    openLinkAria: (title) => `Ouvrir ${title}`,
    linkOptionsAria: (title) => `Options de ${title}`,
    linkOptionsTitle: 'Options du lien',
    chooseNewCollection: 'Choisir la nouvelle collection',
    openLink: 'Ouvrir le lien',
    copyLink: 'Copier le lien',
    shareItemBtn: 'Partager',
    pressBackAgainToExit: 'Appuyez encore sur retour pour quitter',
    qrCodeBtn: 'Partager en code QR',
    qrCodeTitle: 'Code QR du lien',
    qrCodeDesc: "Scannez avec la caméra d'un téléphone pour ouvrir le lien",
    qrDownloadBtn: "Enregistrer l'image QR",
    libraryStatsTitle: 'Statistiques de la bibliothèque',
    libraryStatsDesc: 'Résumé des liens par plateforme, suivi et collections principales',
    libraryStatsByPlatform: 'Par plateforme',
    libraryStatsTopCollections: 'Collections principales',
    libraryStatsWatchProgress: 'Progression',
    libraryStatsWatchedCount: (watched, total) => `${watched} vus sur ${total}`,
    libraryStatsEmpty: 'Aucun lien pour afficher les statistiques',
    multiFilesReady: (count) => `${count} fichiers prêts à enregistrer`,
    savingFilesProgress: (done, total) => `Enregistrement (${done}/${total})…`,
    storageManagerTitle: 'Stockage interne',
    storageManagerDesc: 'Gérez les vidéos et audios hors ligne pour libérer de l’espace.',
    storageTotalUsedLabel: (size, count) => `${size} · ${count} fichiers`,
    storageLargestFilesLabel: 'Fichiers les plus lourds',
    storageEmptyLabel: 'Aucun fichier média hors ligne.',
    storageCleanOrphansBtn: (count) => `Nettoyer les fichiers inutilisés (${count})`,
    storageCleanedToast: (count, size) => `${count} fichiers supprimés (${size} libérés)`,
    storageNoOrphansLabel: 'Tous les fichiers sont liés à vos cartes.',
    storageDeleteFileLabel: 'Supprimer le fichier',
    linkCopied: 'Lien copié',
    editLink: 'Modifier le lien',
    fetchingThumbnail: 'Récupération de l’image...',
    fetchThumbnail: 'Récupérer la miniature',
    moveToAnotherCollection: 'Déplacer vers une autre collection',
    deleteLink: 'Supprimer le lien',

    editLinkTitle: 'Modifier le lien',
    newLinkTitle: 'Nouveau lien',
    urlLabel: 'URL',
    titleLabel: 'Titre',
    titlePlaceholder: 'Titre court du lien',
    collectionLabel: 'Collection',
    noteLabel: 'Note (optionnel)',
    notePlaceholder: 'Ajoutez une note rapide...',
    thumbnailLabel: 'Miniature (enregistrée hors ligne)',
    changeImage: 'Changer l’image',
    imageFromDevice: 'Image de l’appareil',
    fetchBtn: 'Récupérer',
    fetchingPreviewMsg: 'Récupération de la miniature...',
    removeImageAria: 'Retirer l’image',
    saveChangesBtn: 'Enregistrer',
    saveLinkBtn: 'Enregistrer le lien',
    duplicateAlertTitle: 'Attention : ce lien est déjà enregistré',
    editExistingLink: 'Modifier le lien existant',
    urlMustStartHttps: 'L’URL doit commencer par https://',
    noThumbnailFound: 'Aucune miniature trouvée pour ce lien.',
    invalidUrlFormat: 'Format d’URL invalide.',
    imageProcessError: 'Impossible de traiter l’image',

    editFolderTitle: 'Modifier la collection',
    newSubFolderTitle: 'Nouvelle sous-collection',
    newFolderTitle: 'Nouvelle collection',
    folderNameLabel: 'Nom de la collection',
    folderNamePlaceholder: 'Ex. : Grammaire',
    parentFolderLabel: 'Collection parente (optionnel)',
    noParentOption: 'Aucune (principale)',
    iconLabel: 'Icône',
    colorLabel: 'Couleur de la collection',
    folderCoverLabel: 'Image de couverture',
    chooseFolderCoverBtn: 'Choisir une image',
    changeFolderCoverBtn: 'Changer l’image',
    removeFolderCoverBtn: 'Retirer la couverture',
    folderCoverError: 'Impossible de lire l’image. Choisissez un fichier valide.',
    selectColorAria: (s) => `Choisir la couleur ${s}`,
    saveEditBtn: 'Enregistrer',
    addCollectionBtn: 'Ajouter',

    savedTitle: 'Enregistrés',
    privateToYou: 'Privé',
    editLinkDataAria: 'Modifier les infos du lien',
    pasteFromClipboard: 'Coller du presse-papiers',
    hideDetails: 'Masquer les détails',
    rawPastePlaceholder: 'Collez un lien ou texte partagé de YouTube ou Facebook...',
    shareTextAria: 'Texte partagé',
    attachImage: 'Joindre une image',
    addToCollectionTitle: 'Ajouter à une collection',
    createBtn: 'Créer',
    suggestedLabel: 'Suggéré',
    clipboardEmpty: 'Le presse-papiers est vide.',
    clipboardError: 'Accès au presse-papiers impossible. Collez dans le champ ci-dessous.',
    enterValidUrlError: 'Veuillez saisir ou coller une URL valide.',
    invalidShareUrlError: 'URL invalide. Elle doit commencer par https://',
    duplicateShortTitle: 'Ce lien est déjà enregistré',
    sharedImageAlt: 'Image du lien partagé',
    imagePreviewAlt: 'Aperçu de l’image',

    installApp: 'Installer l’app',
    installOnIOS: 'Installer sur iOS',
    installForShare: 'Installer pour partager',
    pwaGuideTitleIOS: 'Installer sur iPhone / iPad',
    pwaGuideTitleAndroid: 'Activer le partage direct',
    iosStep1: 'Appuyez sur Partager dans Safari.',
    iosStep2: 'Sélectionnez Sur l’écran d’accueil.',
    iosStep3: 'Ouvrez shareLink depuis l’écran d’accueil pour un accès hors ligne.',
    androidIntro:
      'Une fois installée via Chrome, shareLink apparaîtra dans le menu Partager de Facebook, YouTube, TikTok et WhatsApp.',
    androidStep1: 'Ouvrez le menu (⋮) et appuyez sur Installer l’application.',
    androidStep2: 'Depuis une autre app, appuyez sur Partager puis shareLink.',
    androidStep3: 'Choisissez une collection et appuyez sur +.',
    gotIt: 'Compris',

    continueWatchingTitle: 'Reprendre la lecture',
    continueWatchingEmpty: 'Aucune vidéo ni aucun audio en cours.',

    tagsLabel: 'Étiquettes (optionnel)',
    tagsPlaceholder: 'Ajouter une étiquette puis Entrée…',
    addTagBtn: 'Ajouter',
    removeTagAria: (tag) => `Supprimer l’étiquette ${tag}`,
    filterByTagAll: 'Toutes',

    selectModeBtn: 'Sélectionner',
    exitSelectMode: 'Annuler',
    selectAllBtn: 'Tout cocher',
    selectedCount: (count) => `${count} sélectionnés`,
    bulkMoveBtn: 'Déplacer',
    bulkFavoriteBtn: 'Favoris',
    bulkWatchedBtn: 'Vu',
    bulkTagBtn: 'Tag',
    bulkDeleteBtn: 'Supprimer',
    bulkMoveTitle: 'Déplacer la sélection vers…',
    bulkTagTitle: 'Ajouter un tag à la sélection',
    bulkMovedToast: (count) => `${count} éléments déplacés`,
    bulkFavoritedToast: (count) => `Favoris mis à jour (${count})`,
    bulkWatchedToast: (count) => `${count} éléments marqués vus`,
    bulkTaggedToast: (count, tag) => `Tag « ${tag} » ajouté à ${count} éléments`,
    bulkDeletedToast: (count) => `${count} éléments déplacés dans la corbeille`,

    trashTitle: 'Corbeille',
    trashSubtitle: 'Conservés 30 jours avant suppression définitive',
    trashEmpty: 'La corbeille est vide.',
    trashRetentionHint: 'Restaurez vos liens ou collections dans les 30 jours.',
    trashDaysLeft: (days) => (days <= 1 ? '1 jour restant' : `${days} jours restants`),
    trashRestoreBtn: 'Restaurer',
    trashDeleteForeverBtn: 'Supprimer',
    trashEmptyAllBtn: 'Vider',
    trashMovedToast: 'Déplacé dans la corbeille',
    trashRestoredToast: 'Restauré avec succès',
    trashDeletedForeverToast: 'Supprimé définitivement',
    trashEmptiedToast: 'Corbeille vidée',
    trashFoldersTab: (count) => `Collections (${count})`,
    trashLinksTab: (count) => `Liens (${count})`,
    trashEmptyConfirmTitle: 'Vider la corbeille ?',
    trashEmptyConfirmMsg: 'Tous les éléments de la corbeille seront supprimés définitivement.',
    openTrashBtn: 'Corbeille',

    playerShuffleOn: 'Aléatoire activé',
    playerShuffleOff: 'Aléatoire',
    playerSleepTimerLabel: 'Minuterie de veille',
    playerSleepTimerOff: 'Désactiver',
    playerSleepTimerEndOfTrack: 'Fin du média actuel',
    playerSleepTimerMinutes: (min) => `${min} min`,
    playerSleepTimerActive: (remaining) => `Arrêt dans ${remaining}`,
    playerSleepTimerExpired: 'Lecture arrêtée par la minuterie',
    playerTimestampsTitle: 'Repères',
    playerAddTimestampBtn: 'Marquer ce moment',
    playerTimestampPlaceholder: 'Note courte (optionnel)…',
    playerTimestampSaved: 'Repère enregistré',
    playerTimestampsEmpty: 'Aucun repère. Enregistrez un moment clé pour y revenir.',
    playerDeleteTimestampAria: 'Supprimer le repère',
    playerJumpToTimestampAria: (label) => `Aller à ${label}`,

    checkLinksBtn: 'Vérifier les liens cassés',
    brokenLinksTitle: 'Vérificateur de liens',
    brokenLinksDesc: 'Vérifie vos liens pour détecter les pages supprimées ou inaccessibles. Les liens supprimés restent 30 jours dans la corbeille.',
    checkLinksStart: 'Lancer la vérification',
    checkLinksStop: 'Arrêter',
    checkLinksRecheck: 'Revérifier',
    checkLinksProgress: (done, total) => `Vérification : ${done} sur ${total}`,
    checkLinksAllGood: 'Tous les liens vérifiés fonctionnent',
    brokenCountLabel: 'Cassés',
    blockedCountLabel: 'Non vérifiés',
    okCountLabel: 'Actifs',
    skippedLocalNote: (count) => `${count} fichier(s) local(aux) ignoré(s)`,
    deleteBrokenToTrashBtn: (count) => `Mettre les cassés à la corbeille (${count})`,
    brokenTab: (count) => `Cassés (${count})`,
    blockedTab: (count) => `Non vérifiés (${count})`,
    openLinkVerify: 'Ouvrir pour vérifier',
    moveToTrashBtn: 'Corbeille',
    statusTimeout: 'Délai dépassé',
    statusUnreachable: 'Inaccessible',
    statusBlocked: 'Bloqué par le site',
    statusTooManyRedirects: 'Trop de redirections',
    statusHttp: (code) => `HTTP ${code}`,
    noExternalLinksToCheck: 'Aucun lien externe à vérifier',

    playQueueTitle: 'File d’attente',
    playQueueEmpty: 'Votre file d’attente est vide. Ajoutez des vidéos ou audios depuis n’importe quelle collection via le menu ou la sélection multiple.',
    addToQueueBtn: 'Ajouter à la file',
    removeFromQueueBtn: 'Retirer de la file',
    addedToQueueToast: 'Ajouté à la file d’attente',
    bulkAddedToQueueToast: (count) => `${count} élément(s) ajouté(s) à la file`,
    removedFromQueueToast: 'Retiré de la file',
    queueClearedToast: 'File d’attente vidée',
    playQueueNowBtn: 'Lire la file',
    clearQueueBtn: 'Tout effacer',
    bulkQueueBtn: 'File',
    moveUpAria: 'Monter',
    moveDownAria: 'Descendre',
    openQueueAria: (count) => `File d’attente (${count})`,
    noPlayableSelectedToast: 'Aucun média lisible dans la sélection',
  },

  es: {
    close: 'Cerrar',
    cancel: 'Cancelar',
    delete: 'Eliminar',
    deleting: 'Eliminando...',
    save: 'Guardar',
    saving: 'Guardando...',
    back: 'Atrás',
    prev: 'Anterior',
    next: 'Siguiente',
    of: 'de',
    search: 'Buscar',
    clearSearch: 'Limpiar búsqueda',
    retry: 'Reintentar',
    privateLabel: 'Privado',
    listLabel: 'Lista',
    subLabel: 'Sub',
    linksCount: (c) => `${c} ${c === 1 ? 'enlace' : 'enlaces'}`,
    subCount: (c) => `${c} sub`,
    folderCount: (c) => `${c} ${c === 1 ? 'carpeta' : 'carpetas'}`,
    allSaved: 'Todos los guardados',
    generalFallback: 'General',
    collectionFallback: 'Colección',
    paginationRange: (s, e, t) => `${s}–${e} de ${t}`,

    saveNewLink: 'Guardar nuevo enlace',
    saveLinkShort: 'Guardar enlace',
    createNewCollection: 'Crear nueva colección',
    newCollectionShort: 'Nueva colección',
    pasteShare: 'Pegar enlace',
    settingsTitle: 'Ajustes e idioma',
    searchPlaceholderHome: 'Buscar colecciones o enlaces...',
    searchLabelHome: 'Buscar en colecciones y enlaces',
    matchingLinksTitle: (c) => `Enlaces encontrados (${c})`,
    noMatchingLinks: 'No se encontraron enlaces.',
    loadDbError: 'No se pudo acceder a la base de datos local.',
    toastPreviewUpdated: 'Vista previa actualizada',
    toastPreviewUnavailable: 'No hay miniatura disponible',
    toastPreviewError: 'No se pudo obtener la miniatura ahora',
    toastLinkMoved: (name) => `Enlace movido a «${name}»`,
    toastLinkSaved: (name) => `Enlace guardado en «${name}»`,
    toastLinkDeleted: 'Enlace eliminado',
    toastFolderDeleted: 'Colección eliminada',
    toastDeleteFailed: 'No se pudo eliminar, inténtalo de nuevo',
    confirmDeleteFolderTitle: 'Eliminar colección',
    confirmDeleteLinkTitle: 'Eliminar enlace',
    confirmDeleteFolderMsg: (name) =>
      `Se eliminará «${name}» y sus enlaces y subcolecciones pasarán a la colección superior (o a «General»).`,
    confirmDeleteLinkMsg: (title) => `¿Eliminar «${title}» definitivamente?`,
    offlineBanner: 'Sin conexión — guardado localmente',

    settingsModalTitle: 'Ajustes',
    themeSectionTitle: 'Temas',
    themeSectionDesc: 'Elige colores auténticos de cada app.',
    themeNames: {
      whatsapp: 'WhatsApp',
      facebook: 'Facebook',
      youtube: 'YouTube',
      gold: 'Dorado',
      ice: 'Hielo azul',
      dark: 'Modo oscuro',
      glass: 'Cristal',
      lavender: 'Lavanda real',
      telegram: 'Telegram',
      instagram: 'Instagram',
      emerald: 'Esmeralda',
      mobiliscare: 'MobilisCare',
      frost: 'Hielo Agrietado',
    },
    languageSectionTitle: 'Idioma de los menús',
    languageSectionDesc: 'Elige el idioma de la interfaz y los menús.',
    otherParamsTitle: 'Otros parámetros',
    otherParamsDesc: 'Fuente y alineación de imágenes y texto.',
    fontDisplayTitle: 'Visualización de fuente',
    fontSizeLabel: 'Tamaño',
    fontSizeSm: 'Pequeño',
    fontSizeMd: 'Normal',
    fontSizeLg: 'Grande',
    fontSizeXl: 'Muy grande',
    fontWeightLabel: 'Grosor',
    fontWeightNormal: 'Normal',
    fontWeightBold: 'Negrita',
    fontPreviewText: 'Vista previa del texto en listas y enlaces',
    imageAlignLabel: 'Alineación de imágenes',
    textAlignLabel: 'Alineación del texto',
    alignLeft: 'Izquierda',
    alignRight: 'Derecha',
    pageSizeLabel: 'Elementos por página',
    defaultBadge: 'Predeterminado',
    thumbSizeLabel: 'Tamaño de miniaturas',
    thumbSizeSm: 'Pequeño',
    thumbSizeMd: 'Medio',
    thumbSizeLg: 'Grande',
    thumbSizeHidden: 'Ocultas',
    detailsVisibilityLabel: 'Detalles visibles',
    showDateLabel: 'Fecha',
    showDomainLabel: 'Nombre del sitio',
    defaultSortLabel: 'Orden predeterminado',
    pinLabel: 'Fijar arriba',
    unpinLabel: 'Desfijar',
    pinnedBadge: 'Fijado',
    toastPinned: 'Fijado arriba',
    toastUnpinned: 'Desfijado',
    undoBtn: 'Deshacer',
    toastRestored: 'Restaurado',
    viewModeLabel: 'Modo de vista',
    viewListLabel: 'Lista',
    viewGridLabel: 'Cuadrícula',
    sourceAll: 'Todo',
    sourceYoutube: 'YouTube',
    sourceFacebook: 'Facebook',
    sourceTiktok: 'TikTok',
    sourceInstagram: 'Instagram',
    sourceOther: 'Otros',
    storageSectionTitle: 'Almacenamiento y limpieza',
    storageSectionDesc: 'Obtén miniaturas faltantes y elimina enlaces duplicados.',
    statCollections: 'Colecciones',
    statLinks: 'Enlaces',
    statMissingThumbs: 'Sin imagen',
    statDuplicates: 'Duplicados',
    statSizeLabel: 'Tamaño aprox.',
    fetchMissingThumbsBtn: (c) => `Obtener miniaturas (${c})`,
    fetchingProgress: (d, total) => `Obteniendo (${d}/${total})...`,
    fetchMissingDone: (u) => `${u} miniaturas actualizadas.`,
    removeDuplicatesBtn: (c) => `Eliminar duplicados (${c})`,
    removedDuplicatesDone: (r) => `Se eliminaron ${r} duplicados.`,
    noCleanupNeeded: 'Todo limpio, sin duplicados.',
    videoChoiceTitle: 'Opciones de reproducción',
    videoChoiceDesc: '¿Cómo quieres abrir este vídeo?',
    playInInternalPlayer: 'Reproducir en el reproductor interno',
    playInInternalPlayerDesc: 'Ver aquí sin salir de la aplicación',
    openInOriginalApp: (source) => `Abrir en ${source}`,
    openInOriginalAppDesc: 'Ir a la aplicación o navegador original',
    openInOriginalAppFallbackDesc: 'App oficial o navegador automáticamente',
    openInExternalPlayerBtn: (player) => `Abrir en ${player}`,
    openInExternalPlayerDesc: 'Ideal para vídeos directos y locales',
    tryExternalPlayerSecondary: (player) => `Probar en ${player}`,
    socialPlayerHint: 'Página web — puede no abrirse en reproductores',
    videoBadgeLabel: 'Vídeo',
    videoQualityLabel: 'Calidad',
    videoQualityAuto: 'Auto',
    videoQualityEmbedNote: 'La plataforma puede ajustar la calidad automáticamente o desde su menú interno.',
    subtitlesLabel: 'Subtítulos (CC)',
    subtitlesOff: 'Desactivados',
    subtitlesFollowApp: 'Idioma de la app',
    subtitlesLangArabic: 'Árabe',
    subtitlesLangEnglish: 'Inglés',
    subtitlesLangFrench: 'Francés',
    subtitlesLangSpanish: 'Español',
    subtitlesLangGerman: 'Alemán',
    subtitlesYouTubeSectionTitle: 'Idioma predeterminado de subtítulos de YouTube',
    subtitlesYouTubeSectionDesc: 'Se aplica automáticamente al abrir enlaces de YouTube en el reproductor interno si existen subtítulos.',
    subtitlesYouTubeNote: 'Los subtítulos solo aparecen si YouTube los ofrece para ese video. También puedes usar el menú CC del propio video.',
    subtitlesLoadFile: 'Cargar archivo de subtítulos (SRT / VTT)',
    subtitlesExternalActive: (name: string, count: number) => `${name} (${count} líneas)`,
    subtitlesClearFile: 'Quitar archivo de subtítulos',
    subtitlesOffsetLabel: 'Ajuste de tiempo',
    subtitlesInvalidFile: 'No se pudo leer el archivo. Usa un archivo SRT o VTT válido.',
    subtitlesReloadingNote: 'Cambiar el idioma puede recargar el video integrado.',
    videoSpeedLabel: 'Velocidad',
    playerBrightnessLabel: 'Brillo',
    playerVolumeLabel: 'Volumen',
    videoPipLabel: 'Imagen en imagen',
    videoFullscreenLabel: 'Pantalla completa',
    videoMuteLabel: 'Silenciar',
    videoUnmuteLabel: 'Activar sonido',
    videoPlayLabel: 'Reproducir',
    videoPauseLabel: 'Pausar',
    videoBack10: 'Retroceder 10s',
    videoForward10: 'Avanzar 10s',
    videoLoading: 'Preparando vídeo...',
    videoPlaybackError: 'No se pudo reproducir este formato internamente o el sitio bloquea la inserción. Ábrelo en la app original.',
    videoTryExternal: 'Abrir en la app original',
    videoDirectHd: 'HD',
    videoDirectSd: 'SD',
    videoBgAudioLabel: 'Audio en segundo plano',
    videoBgAudioActive: 'Audio en segundo plano activo',
    videoBgAudioHint: 'Puedes minimizar el reproductor o bloquear la pantalla para escuchar solo el audio.',
    videoBgAudioEmbedNote: 'Los vídeos directos y HLS siguen sonando con la pantalla apagada. YouTube y plataformas incrustadas pueden pausar el audio al bloquear.',
    videoMinimizeLabel: 'Minimizar a barra de audio',
    videoPlayerSectionTitle: 'Reproducción de vídeo',
    videoPlayerSectionDesc: 'Elige el reproductor predeterminado al tocar enlaces de vídeo.',
    videoModeAsk: 'Preguntar siempre',
    videoModeInternal: 'Reproductor interno',
    videoModeExternal: 'Elegir reproductor',
    installedPlayersTitle: 'Reproductores instalados en el teléfono',
    refreshPlayersBtn: 'Actualizar',
    defaultPlayerBadge: 'Predeterminado',
    noPlayersFoundApk: 'No se encontraron otros reproductores en este dispositivo.',
    playersApkOnlyNote: 'La lista de reproductores del teléfono funciona dentro de la app Android (shareLink-apk). En la web se abre en el navegador o app predeterminada.',
    downloadDirTitle: 'Carpeta de descargas',
    downloadDirDesc: 'Elige dónde guardar los archivos de audio y video directos en el teléfono.',
    downloadDirDefaultLabel: 'Downloads/shareLink (predeterminado)',
    downloadDirChooseBtn: 'Elegir carpeta',
    downloadDirChangeBtn: 'Cambiar',
    downloadDirResetBtn: 'Predeterminado',
    downloadDirWebNote: 'La selección de carpeta personalizada funciona dentro de la app Android (shareLink-apk).',
    externalLinkAppTitle: 'App externa predeterminada',
    externalLinkAppDesc: 'Se usa en el botón de envío rápido para YouTube y enlaces integrados.',
    externalLinkAppAskLabel: 'Preguntar siempre (Compartir)',
    externalLinkAppEmpty: 'No se encontraron apps compatibles en este dispositivo.',
    externalLinkAppApkOnlyNote: 'Elegir una app externa funciona dentro de la app Android (shareLink-apk).',
    playerDownloadBtn: 'Descargar archivo',
    playerDownloadingLabel: (pct) => (pct >= 0 ? `Descargando ${pct}%` : 'Descargando...'),
    playerDownloadSavedToast: (loc) => `Guardado en: ${loc}`,
    playerDownloadFailedToast: 'No se pudo descargar este archivo',
    playerSendToAppBtn: 'Enviar a una app',
    playerSendToAppNamed: (app) => `Enviar a ${app}`,
    playerSendToAppFailed: 'No se pudo abrir el enlace en la app elegida',
    playerSkinSectionTitle: 'Diseño del reproductor interno',
    playerSkinSectionDesc: 'Elige entre 10 estilos creativos que siguen tu tema activo.',
    playerSkinModernName: 'Moderna',
    playerSkinModernHint: 'Controles equilibrados',
    playerSkinSpotifyName: 'Stream',
    playerSkinSpotifyHint: 'Inspirada en Spotify',
    playerSkinAppleName: 'Cristal',
    playerSkinAppleHint: 'Inspirada en Apple Music',
    playerSkinYoutubeName: 'Teatro',
    playerSkinYoutubeHint: 'Inspirada en YouTube',
    playerSkinVinylName: 'Vinilo',
    playerSkinVinylHint: 'Disco giratorio clásico',
    playerSkinCompactName: 'Compacta',
    playerSkinCompactHint: 'Inspirada en VLC',
    playerSkinCassetteName: 'Casete',
    playerSkinCassetteHint: 'Doble carrete retro giratorio',
    playerSkinCinemaName: 'Cine OLED',
    playerSkinCinemaHint: 'Negro puro con brillo cálido',
    playerSkinWaveName: 'Onda',
    playerSkinWaveHint: 'Barras rítmicas luminosas',
    playerSkinPolaroidName: 'Polaroid',
    playerSkinPolaroidHint: 'Tarjeta de estudio con marco',
    playerAbLoopLabel: 'Bucle A-B',
    playerAbLoopSetA: 'Marcar inicio A',
    playerAbLoopSetB: 'Marcar fin B',
    playerAbLoopActive: (a, b) => `Bucle ${a} – ${b}`,
    playerLockControlsLabel: 'Bloquear',
    playerUnlockControlsLabel: 'Desbloquear',
    playerControlsLockedBadge: 'Controles bloqueados',
    playerHold2xBadge: 'Velocidad 2x',
    playerAspectFitLabel: 'Relación',
    playerAspectContain: 'Ajustar',
    playerAspectCover: 'Llenar',
    playerAspectFill: 'Estirar',
    playerAudioBoostLabel: 'Refuerzo audio',
    playerAudioBoostBlocked: 'Esta fuente bloquea el refuerzo aquí',
    playerExternalOpenFailed: 'No se pudo abrir este archivo externamente',
    playerFiltersTitle: 'Filtros y limpieza de audio',
    playerFilterOff: 'Original',
    playerFilterOffDesc: 'Reproducción directa sin procesar',
    playerFilterDenoise: 'Reducir ruido',
    playerFilterDenoiseDesc: 'Atenúa zumbidos y siseo de fondo',
    playerFilterDereverb: 'Reducir eco',
    playerFilterDereverbDesc: 'Suaviza la reverberación de sala',
    playerFilterVoice: 'Claridad vocal',
    playerFilterVoiceDesc: 'Voz más nítida en charlas y lecturas',
    playerFilterBass: 'Refuerzo de graves',
    playerFilterBassDesc: 'Graves potentes sin distorsión',
    playerFilterNight: 'Modo noche',
    playerFilterNightDesc: 'Equilibra el volumen y suaviza agudos',
    playerFilterCustom: 'Ecualizador manual (5 bandas)',
    playerFilterCustomDesc: 'Ajusta frecuencias de 60Hz a 14kHz',
    playerEqResetBtn: 'Restablecer',
    playerSkipIntervalLabel: 'Intervalo de salto',
    playerSkipIntervalDesc: 'Segundos al avanzar, retroceder o doble toque',
    videoBackSeconds: (sec) => `Retroceder ${sec}s`,
    videoForwardSeconds: (sec) => `Avanzar ${sec}s`,
    appLockDelayLabel: 'Bloqueo automático',
    appLockDelayImmediate: 'Inmediato',
    appLockDelaySeconds: (sec) => `${sec}s`,
    appLockDelayMinutes: (min) => `${min}m`,
    homeLayoutSectionTitle: 'Diseño de la pantalla inicial',
    homeLayoutSectionDesc: 'Elige el estilo que mejor se adapte a tu uso diario.',
    homeLayoutModernName: 'Moderna',
    homeLayoutModernHint: 'Barra inferior + seguir viendo',
    homeLayoutEditorialName: 'Editorial',
    homeLayoutEditorialHint: 'Tarjetas amplias con portada',
    homeLayoutBentoName: 'Bento',
    homeLayoutBentoHint: 'Panel en cuadrícula destacada',
    homeLayoutClassicName: 'Anterior (Original)',
    homeLayoutClassicHint: 'Diseño previo al último cambio',
    homeLayoutMobilisName: 'MobilisCare',
    homeLayoutMobilisHint: 'Tarjeta verde y diseño redondeado',
    heroTotalSavedLabel: 'Total guardado',
    heroCollectionsLabel: 'Colecciones',
    heroWeekLabel: 'Esta semana',
    heroUnwatchedLabel: 'Sin ver',
    navHome: 'Inicio',
    navSearch: 'Buscar',
    navAdd: 'Añadir',
    navQueue: 'Cola',
    navSettings: 'Ajustes',
    yourCollectionsTitle: 'Tus colecciones',
    statsNewThisWeek: (count) => `${count} esta semana`,
    statsUnwatched: (count) => `${count} sin ver`,
    statsLocalSize: (size) => `${size} local`,
    randomLinkBtn: 'Aleatorio',
    randomLinkTitle: 'Redescubrir un enlace',
    randomLinkShuffleBtn: 'Otro',
    filterLocal: 'Local',
    filterImages: 'Imágenes',
    clipboardBannerTitle: 'Enlace copiado detectado',
    clipboardBannerSaveBtn: 'Guardar',
    moveFolderUp: 'Subir',
    moveFolderDown: 'Bajar',
    imagePreviewOpenOriginal: 'Abrir imagen original',
    compactThumbNote: 'Se guarda como miniatura ligera para ahorrar espacio',
    phoneImageLabel: 'Foto del teléfono',
    openInGalleryBtn: 'Abrir en Galería',
    offlineBadge: 'Sin conexión',
    localMediaPickHint: 'O añade un archivo del teléfono (sin conexión)',
    localMediaVideoBtn: 'Vídeo local',
    localMediaAudioBtn: 'Audio local',
    localMediaSelectedVideo: 'Vídeo local (sin conexión)',
    localMediaSelectedAudio: 'Audio local (sin conexión)',
    localMediaSwitchToUrl: 'Usar enlace web',
    localMediaChangeFile: 'Cambiar archivo',
    localMediaLoadingFile: 'Preparando archivo...',
    localMediaMissingError: 'No se pudo abrir el archivo local. Puede haber sido movido o eliminado.',
    localMediaSaveError: 'No se pudo guardar el archivo localmente.',
    localMediaWebNote: 'El archivo se guarda en el navegador para reproducirlo sin conexión.',
    localMediaAndroidNote: 'Vinculado directamente desde el teléfono sin copiarlo ni ocupar espacio extra.',
    playlistImportTitle: 'Importar lista de YouTube',
    playlistImportBtn: 'Importar lista',
    playlistDetectedHint: 'Enlace de lista de YouTube detectado',
    playlistUrlLabel: 'URL de la lista (Playlist)',
    playlistFetchBtn: 'Cargar vídeos',
    playlistFetching: 'Cargando vídeos de la lista...',
    playlistInvalidUrl: 'Introduce una URL válida de lista pública de YouTube (con list=).',
    playlistEmptyError: 'Esta lista está vacía o es privada.',
    playlistFetchError: 'No se pudo cargar la lista. Revisa tu conexión.',
    playlistNewFolderOption: 'Nueva colección',
    playlistExistingFolderOption: 'Colección existente',
    playlistFolderNameLabel: 'Nombre de la nueva colección',
    playlistSelectAll: 'Seleccionar todo',
    playlistDeselectAll: 'Quitar todo',
    playlistAlreadySaved: 'Ya guardado',
    playlistImportSelectedBtn: (count) => `Importar seleccionados (${count})`,
    playlistImportedToast: (count, folderName) => `Se importaron ${count} enlaces a «${folderName}»`,
    playlistCountLabel: (selected, total) => `${selected} / ${total}`,
    playAllBtn: 'Reproducir todo',
    prevTrackLabel: 'Anterior',
    nextTrackLabel: 'Siguiente',
    autoPlayQueueLabel: 'Auto-reproducir siguiente',
    queueTitle: (current, total) => `Cola (${current} / ${total})`,
    resumedFromLabel: (time) => `Reanudado en ${time}`,
    restartFromStartBtn: 'Desde el inicio',
    watchedBadge: 'Visto',
    markWatchedBtn: 'Marcar como visto',
    markUnwatchedBtn: 'Marcar no visto',
    filterAll: 'Todo',
    filterVideo: 'Vídeo',
    filterAudio: 'Audio',
    filterUnwatched: 'Sin ver',
    filterWatched: 'Vistos',
    syncPlaylistBtn: 'Sincronizar lista',
    playlistShareImportBtn: 'Importar lista completa',
    playlistShareDetectedDesc: 'Es una lista de YouTube. Importa todos sus vídeos a la vez.',
    playlistSyncNoNewToast: 'La lista está actualizada.',
    addMultipleFilesBtn: 'Añadir varios archivos',
    batchAddingFiles: 'Añadiendo archivos...',
    batchAddedFilesToast: (count) => `Se añadieron ${count} archivos`,
    securitySectionTitle: 'Privacidad y bloqueo',
    securitySectionDesc: 'Protege colecciones privadas con PIN de 4-6 dígitos o biometría.',
    securityPinEnabled: 'PIN activado',
    securityPinNotSet: 'Sin PIN configurado',
    securityBiometricAvailable: 'Bloqueo biométrico disponible en este teléfono',
    setPinBtn: 'Configurar PIN',
    changePinBtn: 'Cambiar PIN',
    removePinBtn: 'Quitar PIN',
    lockCollectionBtn: 'Bloquear colección',
    unlockCollectionBtn: 'Quitar bloqueo',
    relockCollectionBtn: 'Bloquear ahora',
    lockedBadge: 'Bloqueada',
    lockedSubtitle: 'Colección privada · Bloqueada',
    lockModalUnlockTitle: (name) => `Desbloquear «${name}»`,
    lockModalSetupTitle: 'Configurar PIN para colecciones privadas',
    lockModalChangeTitle: 'Cambiar PIN',
    lockModalRemoveTitle: 'Quitar PIN',
    lockPinCurrentLabel: 'PIN actual',
    lockPinNewLabel: 'Nuevo PIN (4-6 dígitos)',
    lockPinConfirmLabel: 'Confirmar PIN',
    lockPinPlaceholder: '••••',
    lockPinWrongError: 'PIN incorrecto',
    lockPinMismatchError: 'Los PIN no coinciden',
    lockPinLengthError: 'El PIN debe tener de 4 a 6 dígitos',
    lockUseBiometricBtn: 'Huella / bloqueo del teléfono',
    lockConfirmBtn: 'Confirmar',
    toastCollectionLocked: 'Colección bloqueada',
    toastCollectionUnlocked: 'Colección desbloqueada',
    appLockTitle: 'Bloqueo de la aplicación',
    appLockDesc: 'Protege la app con contraseña o patrón (3×3)',
    appLockOffLabel: 'Desactivado',
    appLockPasswordLabel: 'Contraseña',
    appLockPatternLabel: 'Patrón (3×3)',
    appLockNowBtn: 'Bloquear ahora',
    appLockScreenTitle: 'Aplicación bloqueada',
    appLockScreenSubtitle: 'Introduce la contraseña o dibuja el patrón',
    patternSetBtn: 'Establecer patrón',
    patternChangeBtn: 'Cambiar patrón',
    patternRemoveBtn: 'Eliminar patrón',
    patternDrawPrompt: 'Dibuja el nuevo patrón (mín. 4 puntos)',
    patternConfirmPrompt: 'Dibuja de nuevo para confirmar',
    patternCurrentPrompt: 'Dibuja tu patrón actual',
    patternTooShortError: 'Conecta al menos 4 puntos',
    patternMismatchError: 'Los patrones no coinciden',
    patternWrongError: 'Patrón incorrecto',
    patternSavedToast: 'Patrón guardado',
    patternRemovedToast: 'Patrón eliminado',
    folderPasswordSectionTitle: 'Contraseña por colección',
    folderPasswordSectionDesc: 'Asigna una contraseña propia a cualquier colección',
    folderPasswordSetBtn: 'Establecer',
    folderPasswordChangeBtn: 'Cambiar',
    folderPasswordRemoveBtn: 'Quitar',
    folderPasswordCustomBadge: 'Contraseña propia',
    folderPasswordSetupTitle: (name) => `Contraseña para «${name}»`,
    folderPasswordUnlockTitle: (name) => `Desbloquear «${name}»`,
    folderPasswordRemoveTitle: (name) => `Quitar bloqueo de «${name}»`,
    passwordMinLengthError: 'Al menos 4 caracteres',
    passwordPlaceholder: 'Mínimo 4 caracteres',
    toastPinSaved: 'PIN guardado',
    toastPinRemoved: 'PIN eliminado',
    favoritesTitle: 'Favoritos',
    favoriteAddLabel: 'Añadir a favoritos',
    favoriteRemoveLabel: 'Quitar de favoritos',
    favoriteSaveToggle: 'Añadir a favoritos',
    favoriteEmptyTitle: 'Sin favoritos aún',
    favoriteEmptyDesc: 'Toca el corazón rojo en cualquier enlace para verlo aquí sin quitarlo de su colección.',
    toastFavoriteAdded: 'Añadido a favoritos',
    toastFavoriteRemoved: 'Quitado de favoritos',
    repeatOneLabel: 'Repetir actual',
    repeatAllLabel: 'Repetir lista',
    repeatOffLabel: 'Sin repetición',
    continuousPlayLabel: 'Reproducción continua',
    continuousHoldHint: 'Mantén 2 segundos para definir un límite de reproducciones',
    playLimitModalTitle: 'Cantidad de reproducción continua',
    playLimitModalDesc: 'Elige cuántos videos o repeticiones reproducir antes de detenerse automáticamente.',
    playLimitCustomPlaceholder: 'Número personalizado (ej. 5)',
    playLimitApplyBtn: 'Aplicar',
    playLimitUnlimitedBtn: 'Ilimitado',
    playLimitRemainingBadge: (count) => `${count} rest.`,
    playLimitStoppedNotice: 'Reproducción detenida al alcanzar el límite',
    resetParamsBtn: 'Restablecer',
    backupSectionTitle: 'Copia de seguridad',
    backupDescription:
      'Tus enlaces e imágenes se guardan localmente. Exporta un archivo JSON o importa una copia anterior.',
    exportBackupBtn: 'Exportar copia (JSON)',
    importBackupBtn: 'Importar archivo JSON',
    backupLocationLabel: 'Ubicación de guardado JSON',
    backupLocationAskEveryTime: 'Preguntar dónde guardar cada vez',
    backupChooseFolderBtn: 'Elegir carpeta',
    backupChangeFolderBtn: 'Cambiar carpeta',
    backupResetFolderBtn: 'Quitar',
    backupSaveAsBtn: 'Guardar en otro lugar…',
    exportSuccessToLocation: (l, f, loc) => `Copia guardada (${l} enlaces, ${f} colecciones) en: ${loc}`,
    exportSaveError: 'No se pudo guardar la copia. Elige otra carpeta e inténtalo de nuevo.',
    lastBackupLabel: (dateText, ageText) => `Última copia: ${dateText} (${ageText})`,
    lastBackupNever: 'Aún no hay copia de seguridad',
    lastBackupToday: 'hoy',
    lastBackupDaysAgo: (d) => (d === 1 ? 'ayer' : `hace ${d} días`),
    backupReminderOverdue: 'Es buen momento para exportar una copia JSON de tus enlaces',
    backupNowBtn: 'Respaldar',
    remindLaterBtn: 'Luego',
    importingLabel: 'Importando...',
    invalidBackupError: 'Archivo de copia no válido',
    readJsonError: 'No se pudo leer el archivo JSON',
    exportSuccess: (l, f) => `Se exportaron ${l} enlaces y ${f} colecciones.`,
    importSuccess: (l, f) => `Se importaron ${l} enlaces y ${f} colecciones.`,

    collectionsAria: 'Colecciones',
    openAllSavedAria: 'Abrir todos los guardados',
    folderOptionsAria: (name) => `Opciones de ${name}`,
    collectionOptionsTitle: 'Opciones de la colección',
    subCollectionOptionsTitle: 'Opciones de subcolección',
    openCollection: 'Abrir colección',
    addSubCollection: 'Añadir subcolección',
    editCollection: 'Editar colección',
    deleteCollection: 'Eliminar colección',
    noCollectionsYet: 'Aún no hay colecciones.',
    createFirstCollection: 'Crear primera colección',

    searchInCollectionAria: 'Buscar en la colección',
    searchInCollectionPlaceholder: (title) => `Buscar en ${title}...`,
    collectionPathAria: 'Ruta de la colección',
    emptySearchTitle: 'Sin resultados',
    emptyCollectionTitle: 'Colección vacía',
    emptySearchDesc: 'Prueba con otra búsqueda.',
    emptyCollectionDesc: 'Guarda un enlace o añade una subcolección.',
    subCollectionBtn: 'Subcolección',
    sortLabel: 'Ordenar',
    sortAria: 'Ordenar enlaces',
    sortNewest: 'Más recientes',
    sortOldest: 'Más antiguos',
    sortTitle: 'Título',

    openLinkAria: (title) => `Abrir ${title}`,
    linkOptionsAria: (title) => `Opciones de ${title}`,
    linkOptionsTitle: 'Opciones del enlace',
    chooseNewCollection: 'Elige la nueva colección',
    openLink: 'Abrir enlace',
    copyLink: 'Copiar enlace',
    shareItemBtn: 'Compartir',
    pressBackAgainToExit: 'Pulsa atrás de nuevo para salir',
    qrCodeBtn: 'Compartir código QR',
    qrCodeTitle: 'Código QR del enlace',
    qrCodeDesc: 'Escanea con la cámara de cualquier teléfono para abrir el enlace',
    qrDownloadBtn: 'Guardar imagen QR',
    libraryStatsTitle: 'Estadísticas de la biblioteca',
    libraryStatsDesc: 'Resumen de enlaces por plataforma, progreso y colecciones principales',
    libraryStatsByPlatform: 'Por plataforma',
    libraryStatsTopCollections: 'Colecciones principales',
    libraryStatsWatchProgress: 'Progreso',
    libraryStatsWatchedCount: (watched, total) => `${watched} vistos de ${total}`,
    libraryStatsEmpty: 'Aún no hay enlaces para mostrar estadísticas',
    multiFilesReady: (count) => `${count} archivos listos para guardar`,
    savingFilesProgress: (done, total) => `Guardando (${done}/${total})…`,
    storageManagerTitle: 'Almacenamiento interno',
    storageManagerDesc: 'Administra los videos y audios sin conexión para liberar espacio.',
    storageTotalUsedLabel: (size, count) => `${size} · ${count} archivos`,
    storageLargestFilesLabel: 'Archivos más grandes',
    storageEmptyLabel: 'No hay archivos multimedia sin conexión.',
    storageCleanOrphansBtn: (count) => `Limpiar archivos sin usar (${count})`,
    storageCleanedToast: (count, size) => `Se eliminaron ${count} archivos (${size} liberados)`,
    storageNoOrphansLabel: 'Todos los archivos están vinculados a tus tarjetas.',
    storageDeleteFileLabel: 'Eliminar archivo',
    linkCopied: 'Enlace copiado',
    editLink: 'Editar enlace',
    fetchingThumbnail: 'Obteniendo miniatura...',
    fetchThumbnail: 'Obtener miniatura',
    moveToAnotherCollection: 'Mover a otra colección',
    deleteLink: 'Eliminar enlace',

    editLinkTitle: 'Editar enlace',
    newLinkTitle: 'Guardar nuevo enlace',
    urlLabel: 'URL',
    titleLabel: 'Título',
    titlePlaceholder: 'Título corto del enlace',
    collectionLabel: 'Colección',
    noteLabel: 'Nota (opcional)',
    notePlaceholder: 'Añade una nota rápida...',
    thumbnailLabel: 'Miniatura (guardada sin conexión)',
    changeImage: 'Cambiar imagen',
    imageFromDevice: 'Imagen del dispositivo',
    fetchBtn: 'Obtener',
    fetchingPreviewMsg: 'Obteniendo miniatura del enlace...',
    removeImageAria: 'Quitar imagen',
    saveChangesBtn: 'Guardar cambios',
    saveLinkBtn: 'Guardar enlace',
    duplicateAlertTitle: 'Aviso: este enlace ya está guardado',
    editExistingLink: 'Editar enlace existente',
    urlMustStartHttps: 'La URL debe empezar con https://',
    noThumbnailFound: 'No se encontró miniatura para este enlace.',
    invalidUrlFormat: 'Formato de URL no válido.',
    imageProcessError: 'No se pudo procesar la imagen',

    editFolderTitle: 'Editar colección',
    newSubFolderTitle: 'Nueva subcolección',
    newFolderTitle: 'Nueva colección',
    folderNameLabel: 'Nombre de la colección',
    folderNamePlaceholder: 'Ejemplo: Gramática',
    parentFolderLabel: 'Colección principal (opcional)',
    noParentOption: 'Ninguna (principal)',
    iconLabel: 'Icono',
    colorLabel: 'Color de la colección',
    folderCoverLabel: 'Imagen de portada',
    chooseFolderCoverBtn: 'Elegir imagen del dispositivo',
    changeFolderCoverBtn: 'Cambiar imagen',
    removeFolderCoverBtn: 'Quitar portada',
    folderCoverError: 'No se pudo leer la imagen. Elige un archivo válido.',
    selectColorAria: (s) => `Elegir color ${s}`,
    saveEditBtn: 'Guardar cambios',
    addCollectionBtn: 'Añadir colección',

    savedTitle: 'Guardados',
    privateToYou: 'Privado',
    editLinkDataAria: 'Editar datos del enlace',
    pasteFromClipboard: 'Pegar del portapapeles',
    hideDetails: 'Ocultar detalles',
    rawPastePlaceholder: 'Pega un enlace o texto de YouTube o Facebook...',
    shareTextAria: 'Texto compartido',
    attachImage: 'Adjuntar imagen',
    addToCollectionTitle: 'Añadir a una colección',
    createBtn: 'Crear',
    suggestedLabel: 'Sugerido',
    clipboardEmpty: 'El portapapeles está vacío.',
    clipboardError: 'No se pudo leer el portapapeles. Pégalo abajo.',
    enterValidUrlError: 'Introduce o pega una URL válida primero.',
    invalidShareUrlError: 'URL no válida. Debe empezar con https://',
    duplicateShortTitle: 'Este enlace ya está guardado',
    sharedImageAlt: 'Imagen del enlace compartido',
    imagePreviewAlt: 'Vista previa de imagen',

    installApp: 'Instalar app',
    installOnIOS: 'Instalar en iOS',
    installForShare: 'Instalar para compartir',
    pwaGuideTitleIOS: 'Instalar en iPhone / iPad',
    pwaGuideTitleAndroid: 'Activar el menú Compartir',
    iosStep1: 'Toca el botón Compartir en Safari.',
    iosStep2: 'Elige Añadir a pantalla de inicio.',
    iosStep3: 'Abre shareLink desde el inicio para usarlo sin conexión.',
    androidIntro:
      'Al instalar shareLink desde Chrome, aparecerá en Compartir dentro de Facebook, YouTube, TikTok y WhatsApp.',
    androidStep1: 'Abre el menú (⋮) y pulsa Instalar aplicación.',
    androidStep2: 'Desde cualquier app, pulsa Compartir y elige shareLink.',
    androidStep3: 'Elige una colección y pulsa + para guardar.',
    gotIt: 'Entendido',

    continueWatchingTitle: 'Seguir viendo',
    continueWatchingEmpty: 'No hay videos ni audios en curso ahora.',

    tagsLabel: 'Etiquetas (opcional)',
    tagsPlaceholder: 'Añade una etiqueta y pulsa Enter…',
    addTagBtn: 'Añadir',
    removeTagAria: (tag) => `Quitar etiqueta ${tag}`,
    filterByTagAll: 'Todas',

    selectModeBtn: 'Seleccionar',
    exitSelectMode: 'Cancelar',
    selectAllBtn: 'Todo',
    selectedCount: (count) => `${count} seleccionados`,
    bulkMoveBtn: 'Mover',
    bulkFavoriteBtn: 'Favorito',
    bulkWatchedBtn: 'Visto',
    bulkTagBtn: 'Etiqueta',
    bulkDeleteBtn: 'Eliminar',
    bulkMoveTitle: 'Mover seleccionados a…',
    bulkTagTitle: 'Añadir etiqueta a seleccionados',
    bulkMovedToast: (count) => `${count} elementos movidos`,
    bulkFavoritedToast: (count) => `Favoritos actualizados (${count})`,
    bulkWatchedToast: (count) => `${count} elementos marcados vistos`,
    bulkTaggedToast: (count, tag) => `Etiqueta "${tag}" añadida a ${count}`,
    bulkDeletedToast: (count) => `${count} elementos enviados a la papelera`,

    trashTitle: 'Papelera',
    trashSubtitle: 'Se guardan 30 días antes del borrado definitivo',
    trashEmpty: 'La papelera está vacía.',
    trashRetentionHint: 'Restaura enlaces o colecciones dentro de 30 días.',
    trashDaysLeft: (days) => (days <= 1 ? 'Queda 1 día' : `Quedan ${days} días`),
    trashRestoreBtn: 'Restaurar',
    trashDeleteForeverBtn: 'Borrar',
    trashEmptyAllBtn: 'Vaciar',
    trashMovedToast: 'Movido a la papelera',
    trashRestoredToast: 'Restaurado correctamente',
    trashDeletedForeverToast: 'Eliminado definitivamente',
    trashEmptiedToast: 'Papelera vaciada',
    trashFoldersTab: (count) => `Colecciones (${count})`,
    trashLinksTab: (count) => `Enlaces (${count})`,
    trashEmptyConfirmTitle: '¿Vaciar papelera?',
    trashEmptyConfirmMsg: 'Todos los elementos en la papelera se eliminarán definitivamente.',
    openTrashBtn: 'Papelera',

    playerShuffleOn: 'Aleatorio activado',
    playerShuffleOff: 'Aleatorio',
    playerSleepTimerLabel: 'Temporizador',
    playerSleepTimerOff: 'Desactivar',
    playerSleepTimerEndOfTrack: 'Al terminar el actual',
    playerSleepTimerMinutes: (min) => `${min} min`,
    playerSleepTimerActive: (remaining) => `Se detiene en ${remaining}`,
    playerSleepTimerExpired: 'Reproducción pausada por temporizador',
    playerTimestampsTitle: 'Marcadores',
    playerAddTimestampBtn: 'Guardar momento',
    playerTimestampPlaceholder: 'Nota breve (opcional)…',
    playerTimestampSaved: 'Marcador guardado',
    playerTimestampsEmpty: 'Sin marcadores todavía. Guarda un momento importante.',
    playerDeleteTimestampAria: 'Eliminar marcador',
    playerJumpToTimestampAria: (label) => `Ir a ${label}`,

    checkLinksBtn: 'Comprobar enlaces rotos',
    brokenLinksTitle: 'Comprobador de enlaces',
    brokenLinksDesc: 'Verifica tus enlaces para detectar páginas eliminadas o inactivas. Los enlaces movidos a la papelera se conservan 30 días.',
    checkLinksStart: 'Iniciar comprobación',
    checkLinksStop: 'Detener',
    checkLinksRecheck: 'Comprobar de nuevo',
    checkLinksProgress: (done, total) => `Comprobando: ${done} de ${total}`,
    checkLinksAllGood: 'Todos los enlaces comprobados funcionan',
    brokenCountLabel: 'Rotos',
    blockedCountLabel: 'Sin verificar',
    okCountLabel: 'Activos',
    skippedLocalNote: (count) => `Se omitieron ${count} archivo(s) local(es)`,
    deleteBrokenToTrashBtn: (count) => `Mover rotos a la papelera (${count})`,
    brokenTab: (count) => `Rotos (${count})`,
    blockedTab: (count) => `Sin verificar (${count})`,
    openLinkVerify: 'Abrir para verificar',
    moveToTrashBtn: 'Mover a papelera',
    statusTimeout: 'Tiempo agotado',
    statusUnreachable: 'Inaccesible',
    statusBlocked: 'Bloqueado por el sitio',
    statusTooManyRedirects: 'Demasiadas redirecciones',
    statusHttp: (code) => `HTTP ${code}`,
    noExternalLinksToCheck: 'No hay enlaces web externos para comprobar',

    playQueueTitle: 'Cola de reproducción',
    playQueueEmpty: 'La cola temporal está vacía. Añade videos o audios desde cualquier colección mediante el menú o la selección múltiple.',
    addToQueueBtn: 'Añadir a la cola',
    removeFromQueueBtn: 'Quitar de la cola',
    addedToQueueToast: 'Añadido a la cola',
    bulkAddedToQueueToast: (count) => `Se añadieron ${count} a la cola`,
    removedFromQueueToast: 'Quitado de la cola',
    queueClearedToast: 'Cola vaciada',
    playQueueNowBtn: 'Reproducir cola',
    clearQueueBtn: 'Borrar todo',
    bulkQueueBtn: 'Cola',
    moveUpAria: 'Subir',
    moveDownAria: 'Bajar',
    openQueueAria: (count) => `Cola de reproducción (${count})`,
    noPlayableSelectedToast: 'No hay medios reproducibles seleccionados',
  },
};

function readInitialLanguage(): AppLanguage {
  try {
    const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved === 'ar' || saved === 'en' || saved === 'fr' || saved === 'es') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'ar';
}

export function toWesternDigits(input: string): string {
  return input
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

export function WesternDigits({ text }: { text: string | number }) {
  const normalized = toWesternDigits(String(text));
  const parts = normalized.split(/(\d+)/);
  if (parts.length <= 1) return <>{normalized}</>;
  return (
    <>
      {parts.map((part, idx) =>
        /^\d+$/.test(part) ? (
          <bdi key={idx} lang="en" dir="ltr" className="num-latn">
            {part}
          </bdi>
        ) : (
          part
        )
      )}
    </>
  );
}

const DATE_LOCALES: Record<AppLanguage, string> = {
  ar: 'ar-EG-u-nu-latn',
  en: 'en-US',
  fr: 'fr-FR',
  es: 'es-ES',
};

interface I18nContextValue {
  lang: AppLanguage;
  setLang: (next: AppLanguage) => void;
  dir: 'rtl' | 'ltr';
  isRTL: boolean;
  t: Translations;
  formatDate: (ts: number) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<AppLanguage>(() => readInitialLanguage());

  const dir: 'rtl' | 'ltr' = lang === 'ar' ? 'rtl' : 'ltr';
  const isRTL = dir === 'rtl';

  useEffect(() => {
    document.documentElement.lang = lang === 'ar' ? 'ar-DZ' : lang;
    document.documentElement.dir = dir;
  }, [lang, dir]);

  const setLang = useCallback((next: AppLanguage) => {
    setLangState(next);
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const formatDate = useCallback(
    (ts: number) => {
      try {
        const formatted = new Intl.DateTimeFormat(DATE_LOCALES[lang], {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          numberingSystem: 'latn',
        }).format(new Date(ts));
        return toWesternDigits(formatted);
      } catch {
        return '';
      }
    },
    [lang]
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      setLang,
      dir,
      isRTL,
      t: TRANSLATIONS[lang],
      formatDate,
    }),
    [lang, setLang, dir, isRTL, formatDate]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used inside LanguageProvider');
  }
  return ctx;
}
