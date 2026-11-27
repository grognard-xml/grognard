import { deleteExplorerTarget } from '@src/desktop/explorer/explorerDeleteTarget';
import {
  getParentPath,
  getPathBasename,
  joinPath,
  getProjectSchemaDirPath,
  isPathUnder,
} from '@src/desktop/explorer/treeUtils';
import { useActions, useAppState } from '@src/overmind';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LEGACY_PROJECT_FILE_NAME, PROJECT_FILE_NAME } from '@src/desktop/projectFile';

export interface ExplorerTarget {
  isDirectory: boolean;
  name: string;
  path: string;
}

export const isExplorerItemProtected = (
  target: ExplorerTarget,
  rootPath: string | null,
  schemaDirPath?: string | null,
): boolean => {
  if (!rootPath) return true;
  if (target.path === rootPath) return true;
  if (target.name === PROJECT_FILE_NAME || target.name === LEGACY_PROJECT_FILE_NAME) return true;
  if (schemaDirPath && isPathUnder(target.path, schemaDirPath)) return true;
  return false;
};

export const useExplorerContextMenu = () => {
  const { activeTabPath, openTabs, rootPath, config } = useAppState().project;
  const { contentHasChanged } = useAppState().editor;
  const { skipExplorerDeleteConfirm } = useAppState().ui;
  const {
    createExplorerFolder,
    deleteExplorerItem,
    moveExplorerItem,
    renameExplorerItem,
    setExplorerFocusedPath,
  } = useActions().project;
  const { notifyViaSnackbar } = useActions().ui;
  const { t } = useTranslation();

  const [anchorPos, setAnchorPos] = useState<{ left: number; top: number } | null>(null);
  const [target, setTarget] = useState<ExplorerTarget | null>(null);
  // The row being renamed in place. Only its path travels down to the rows; what is typed stays
  // in the field itself, so typing never re-renders the tree.
  const [renamingItem, setRenamingItem] = useState<ExplorerTarget | null>(null);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderValue, setNewFolderValue] = useState('');

  const schemaDirPath =
    rootPath && config?.schema ? getProjectSchemaDirPath(rootPath, config.schema) : null;

  const isProtected = target ? isExplorerItemProtected(target, rootPath, schemaDirPath) : true;

  const closeMenu = () => setAnchorPos(null);

  const showError = useCallback(
    (error?: string) => {
      if (error === 'exists') {
        notifyViaSnackbar({
          message: t('LWC.desktop.explorer.error_exists'),
          options: { variant: 'error' },
        });
        return;
      }
      if (error === 'invalid_name') {
        notifyViaSnackbar({
          message: t('LWC.desktop.explorer.error_invalid_name'),
          options: { variant: 'error' },
        });
        return;
      }
      if (error === 'into_self') {
        notifyViaSnackbar({
          message: t('LWC.desktop.explorer.error_into_self'),
          options: { variant: 'error' },
        });
        return;
      }
      if (error && error !== 'Unavailable') {
        notifyViaSnackbar({
          message: t('LWC.desktop.explorer.error_failed', { detail: error }),
          options: { variant: 'error' },
        });
      }
    },
    [notifyViaSnackbar, t],
  );

  const deleteTargetItem = useCallback(
    async (item: ExplorerTarget) => {
      if (isExplorerItemProtected(item, rootPath, schemaDirPath)) return false;

      const result = await deleteExplorerTarget({
        activeTabPath,
        contentHasChanged,
        deleteExplorerItem,
        openTabs,
        skipDeleteConfirm: skipExplorerDeleteConfirm,
        t,
        target: item,
      });

      if (result.cancelled) return false;
      if (result.error) {
        showError(result.error);
        return false;
      }
      return true;
    },
    [
      activeTabPath,
      contentHasChanged,
      deleteExplorerItem,
      openTabs,
      rootPath,
      schemaDirPath,
      showError,
      skipExplorerDeleteConfirm,
      t,
    ],
  );

  const handleBackgroundContextMenu = (event: React.MouseEvent) => {
    if (!rootPath) return;
    event.preventDefault();
    event.stopPropagation();
    setTarget({
      isDirectory: true,
      name: getPathBasename(rootPath),
      path: rootPath,
    });
    setAnchorPos({ top: event.clientY, left: event.clientX });
  };

  const handleContextMenu = (event: React.MouseEvent, item: ExplorerTarget) => {
    event.preventDefault();
    event.stopPropagation();
    setTarget(item);
    setAnchorPos({ top: event.clientY, left: event.clientX });
  };

  const handleRenameClick = () => {
    if (!target) return;
    closeMenu();
    setRenamingItem(target);
  };

  const openRenameForItem = (item: ExplorerTarget) => {
    if (isExplorerItemProtected(item, rootPath, schemaDirPath)) return;
    setRenamingItem(item);
  };

  const cancelRename = useCallback(() => setRenamingItem(null), []);

  const openNewFolderIn = (folder: ExplorerTarget) => {
    if (!folder.isDirectory) return;
    setTarget(folder);
    setNewFolderValue('');
    setNewFolderOpen(true);
  };

  const handleNewFolderClick = () => {
    if (!target?.isDirectory) return;
    closeMenu();
    setNewFolderValue('');
    setNewFolderOpen(true);
  };

  const handleNewFolderConfirm = async (folderName: string) => {
    if (!target?.isDirectory) return;
    const result = await createExplorerFolder({
      folderName,
      parentPath: target.path,
    });
    if (result.success) {
      setNewFolderOpen(false);
      setTarget(null);
      return;
    }
    showError(result.error);
  };

  /** Resolves true when the rename is over (done, or nothing to do) and false when it failed and
   * the field should stay open for another try. */
  const handleRenameConfirm = async (newName: string): Promise<boolean> => {
    const item = renamingItem;
    if (!item) return true;
    const trimmed = newName.trim();
    if (!trimmed || trimmed === item.name) {
      setRenamingItem(null);
      return true;
    }
    const result = await renameExplorerItem({ newName: trimmed, oldPath: item.path });
    if (result.success) {
      setRenamingItem(null);
      setTarget(null);
      setExplorerFocusedPath({
        isDirectory: item.isDirectory,
        path: joinPath(getParentPath(item.path), trimmed),
      });
      return true;
    }
    showError(result.error);
    return false;
  };

  const handleMoveClick = async () => {
    if (!target || !window.electronAPI?.pickMoveDestination) return;
    closeMenu();
    const defaultDir = target.isDirectory ? target.path : getParentPath(target.path);
    const destDir = await window.electronAPI.pickMoveDestination(defaultDir);
    if (!destDir) return;
    const result = await moveExplorerItem({ destDir, sourcePath: target.path });
    if (!result.success) showError(result.error);
    setTarget(null);
  };

  const handleShowInFolderClick = async () => {
    if (!target || !window.electronAPI?.showItemInFolder) return;
    closeMenu();
    try {
      await window.electronAPI.showItemInFolder(target.path);
    } catch (error) {
      showError(error instanceof Error ? error.message : 'failed');
    }
  };

  const handleDeleteClick = async () => {
    if (!target) return;
    closeMenu();
    const deleted = await deleteTargetItem(target);
    if (deleted) setTarget(null);
  };

  return {
    anchorPos,
    closeMenu,
    deleteTargetItem,
    handleBackgroundContextMenu,
    handleContextMenu,
    handleDeleteClick,
    handleMoveClick,
    handleNewFolderClick,
    handleNewFolderConfirm,
    handleRenameClick,
    cancelRename,
    handleRenameConfirm,
    handleShowInFolderClick,
    isProtected,
    menuOpen: Boolean(anchorPos),
    newFolderOpen,
    newFolderValue,
    openNewFolderIn,
    openRenameForItem,
    renamingPath: renamingItem?.path ?? null,
    setNewFolderOpen,
    setNewFolderValue,
    target,
  };
};
