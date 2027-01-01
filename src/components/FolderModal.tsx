import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ImagePlus, Loader2, Trash2, X } from 'lucide-react';
import {
  COLOR_PALETTE,
  EMOJI_PRESETS,
  compressImageFile,
  getDescendantFolderIds,
  getFolderPathLabel,
} from '../lib/db';
import { useI18n, WesternDigits } from '../lib/i18n';
import { estimateDataUrlBytes, formatCompactKB } from '../lib/imageThumb';
import type { Folder } from '../types';

interface FolderModalProps {
  isOpen: boolean;
  editingFolder: Folder | null;
  folders: Folder[];
  defaultParentId?: string | null;
  onClose: () => void;
  onSave: (data: {
    id?: string;
    name: string;
    icon: string;
    color: string;
    parentId: string | null;
    coverImg?: string | null;
  }) => Promise<void>;
}

export function FolderModal({
  isOpen,
  editingFolder,
  folders,
  defaultParentId = null,
  onClose,
  onSave,
}: FolderModalProps) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('📁');
  const [color, setColor] = useState(COLOR_PALETTE[0]);
  const [parentId, setParentId] = useState<string>('');
  const [coverImg, setCoverImg] = useState<string | null>(null);
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverError, setCoverError] = useState('');
  const [saving, setSaving] = useState(false);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setCoverError('');
    setCoverBusy(false);
    if (editingFolder) {
      setName(editingFolder.name);
      setIcon(editingFolder.icon || '📁');
      setColor(editingFolder.color || COLOR_PALETTE[0]);
      setParentId(editingFolder.parentId || '');
      setCoverImg(editingFolder.coverImg || null);
    } else {
      setName('');
      setIcon('📁');
      setColor(COLOR_PALETTE[0]);
      setCoverImg(null);
      const validDefault =
        defaultParentId &&
        defaultParentId !== 'all' &&
        folders.some((f) => f.id === defaultParentId)
          ? defaultParentId
          : '';
      setParentId(validDefault);
    }
  }, [isOpen, editingFolder, defaultParentId, folders]);

  const eligibleParents = useMemo(() => {
    if (!editingFolder) return folders;
    const descendants = getDescendantFolderIds(folders, editingFolder.id);
    return folders.filter((f) => f.id !== editingFolder.id && !descendants.has(f.id));
  }, [folders, editingFolder]);

  if (!isOpen) return null;

  const handlePickCover = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setCoverError(t.folderCoverError);
      return;
    }
    setCoverBusy(true);
    setCoverError('');
    try {
      const compressed = await compressImageFile(file);
      if (!compressed) {
        setCoverError(t.folderCoverError);
        return;
      }
      setCoverImg(compressed);
    } catch {
      setCoverError(t.folderCoverError);
    } finally {
      setCoverBusy(false);
    }
  };

  const coverSizeBytes = coverImg ? estimateDataUrlBytes(coverImg) : 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || saving || coverBusy) return;
    setSaving(true);
    try {
      await onSave({
        id: editingFolder?.id,
        name: name.trim(),
        icon: icon.trim() || '📁',
        color,
        parentId: parentId || null,
        coverImg,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] th-overlay flex items-end justify-center px-3 pb-16 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="folder-modal-title"
    >
      <div className="w-full sm:max-w-md th-sheet rounded-3xl sm:rounded-2xl p-5 max-h-[86vh] overflow-y-auto shadow-2xl">
        <div className="w-10 h-1 bg-neutral-300/80 rounded-full mx-auto mb-3 sm:hidden" />

        <div className="flex items-center justify-between mb-4">
          <h2 id="folder-modal-title" className="text-[18px] font-bold th-text">
            {editingFolder
              ? t.editFolderTitle
              : parentId
                ? t.newSubFolderTitle
                : t.newFolderTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="w-8 h-8 rounded-full th-pill flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="folder-name" className="block text-[13px] font-semibold th-muted mb-1.5">
              {t.folderNameLabel}
            </label>
            <input
              id="folder-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.folderNamePlaceholder}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl th-input border border-transparent text-[15px] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="folder-parent" className="block text-[13px] font-semibold th-muted mb-1.5">
              {t.parentFolderLabel}
            </label>
            <select
              id="folder-parent"
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl th-input border border-transparent text-[15px] focus:outline-none"
            >
              <option value="">{t.noParentOption}</option>
              {eligibleParents.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.icon || '📁'} {getFolderPathLabel(folders, f.id)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="folder-icon" className="block text-[13px] font-semibold th-muted mb-1.5">
              {t.iconLabel}
            </label>
            <div className="flex items-center gap-2 mb-2">
              <input
                id="folder-icon"
                type="text"
                maxLength={4}
                value={icon}
                onChange={(e) => setIcon(e.target.value)}
                className="w-14 min-h-[42px] text-center text-lg rounded-xl th-input border border-transparent focus:outline-none"
              />
              <div className="flex flex-wrap gap-1.5">
                {EMOJI_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setIcon(preset)}
                    className={`w-9 h-9 rounded-lg text-base flex items-center justify-center transition-colors cursor-pointer ${
                      icon === preset
                        ? 'th-accent-soft border border-[var(--th-accent)]'
                        : 'th-pill border border-transparent'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <span className="block text-[13px] font-semibold th-muted mb-2">
              {t.colorLabel}
            </span>
            <div className="flex flex-wrap gap-2.5">
              {COLOR_PALETTE.map((swatch) => {
                const selected = swatch === color;
                return (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setColor(swatch)}
                    aria-label={t.selectColorAria(swatch)}
                    className={`w-8 h-8 rounded-full transition-transform cursor-pointer border-2 ${
                      selected ? 'border-[var(--th-text)] scale-110' : 'border-transparent hover:scale-105'
                    }`}
                    style={{ backgroundColor: swatch }}
                  />
                );
              })}
            </div>
          </div>

          <div>
            <span className="block text-[13px] font-semibold th-muted mb-2">
              {t.folderCoverLabel}
            </span>
            <input
              ref={coverInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handlePickCover(e)}
              className="hidden"
            />
            <div className="flex items-center gap-3">
              <div className="relative w-24 aspect-video rounded-xl overflow-hidden border th-border shrink-0 bg-neutral-100">
                {coverImg ? (
                  <img
                    src={coverImg}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div
                    className="w-full h-full flex items-center justify-center text-xl"
                    style={{
                      background: `linear-gradient(135deg, ${color}38, ${color}18)`,
                      color,
                    }}
                  >
                    {icon || '📁'}
                  </div>
                )}
                {coverBusy && (
                  <div className="absolute inset-0 bg-black/45 flex items-center justify-center text-white">
                    <Loader2 className="w-4 h-4 animate-spin" />
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={coverBusy}
                    onClick={() => coverInputRef.current?.click()}
                    className="min-h-[36px] px-3 rounded-full th-pill text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <ImagePlus className="w-3.5 h-3.5 th-accent-text shrink-0" />
                    <span className="truncate">
                      {coverImg ? t.changeFolderCoverBtn : t.chooseFolderCoverBtn}
                    </span>
                  </button>
                  {coverImg && (
                    <button
                      type="button"
                      disabled={coverBusy}
                      onClick={() => {
                        setCoverImg(null);
                        setCoverError('');
                      }}
                      className="min-h-[36px] px-3 rounded-full th-pill text-[12.5px] font-semibold text-rose-600 inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.removeFolderCoverBtn}</span>
                    </button>
                  )}
                </div>
                {coverImg && coverSizeBytes > 0 && (
                  <span className="text-[11px] th-muted tabular-nums">
                    <WesternDigits text={formatCompactKB(coverSizeBytes)} />
                  </span>
                )}
                {coverError && (
                  <span className="text-[11.5px] text-rose-600">{coverError}</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 min-h-[44px] px-4 py-2 rounded-full th-cta disabled:opacity-60 text-[15px] font-semibold transition-colors cursor-pointer"
            >
              {saving ? t.saving : editingFolder ? t.saveEditBtn : t.addCollectionBtn}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 py-2 rounded-full th-pill text-[15px] font-medium transition-colors cursor-pointer"
            >
              {t.cancel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
