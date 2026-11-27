import ClearIcon from '@mui/icons-material/Clear';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined';
import RefreshIcon from '@mui/icons-material/Refresh';
import {
  Box,
  Button,
  IconButton,
  InputAdornment,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  EXPLORER_OPEN_FOCUSED_EVENT,
  resolveExplorerShortcut,
} from '@src/desktop/explorer/explorerShortcuts';
import {
  getParentPath,
  getProjectSchemaDirPath,
  getRelativeFolderLabel,
  isPathUnder,
} from '@src/desktop/explorer/treeUtils';
import { useActions, useAppState } from '@src/overmind';
import { ExplorerInlineRename } from './ExplorerInlineRename';
import { ExplorerNameDialog } from './ExplorerNameDialog';
import type { FileTreeNode } from '@src/overmind/project/state';
import { isMacOS, modShortcut } from '@src/utils/platform';
import { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type ExplorerTarget,
  isExplorerItemProtected,
  useExplorerContextMenu,
} from './useExplorerContextMenu';
import { useExplorerDragDrop } from './useExplorerDragDrop';
import { useExplorerFileFilter } from './useExplorerFileFilter';
import { useExplorerTreeKeyboard } from './useExplorerTreeKeyboard';

interface TreeRowProps {
  depth: number;
  expanded: boolean;
  focusRow: (path: string) => void;
  focusedRowRef: React.RefObject<HTMLDivElement>;
  getDragProps: ReturnType<typeof useExplorerDragDrop>['getDragProps'];
  getDropProps: ReturnType<typeof useExplorerDragDrop>['getDropProps'];
  isActiveFile: boolean;
  isDropHighlighted: boolean;
  isFocused: boolean;
  isRenaming: boolean;
  loadDirectoryChildren: (dirPath: string) => Promise<void>;
  node: FileTreeNode;
  onActivatePane: () => void;
  onCancelRename: () => void;
  onCommitRename: (value: string) => Promise<boolean>;
  onContextMenu: (event: React.MouseEvent, item: ExplorerTarget) => void;
  onOpenFile: (filePath: string) => void;
  setExpanded: (path: string, expanded: boolean) => void;
}

/**
 * One visible row. Every prop is a primitive or a stable callback, so a row only re-renders when
 * its own state changes. Expanding a folder in a large tree used to re-render every visible row,
 * and each row is a fairly heavy MUI button.
 */
const TreeRow = memo(
  ({
    depth,
    expanded,
    focusRow,
    focusedRowRef,
    getDragProps,
    getDropProps,
    isActiveFile,
    isDropHighlighted,
    isFocused,
    isRenaming,
    loadDirectoryChildren,
    node,
    onActivatePane,
    onCancelRename,
    onCommitRename,
    onContextMenu,
    onOpenFile,
    setExpanded,
  }: TreeRowProps) => {
    const item: ExplorerTarget = {
      isDirectory: node.isDirectory,
      name: node.name,
      path: node.path,
    };
    // A row being renamed is not draggable, and a drag from inside the field would pick up the row.
    const dragProps = isRenaming ? {} : getDragProps(item);
    const dropProps = node.isDirectory ? getDropProps(item) : {};
    const interactionProps = { ...dragProps, ...dropProps } as React.HTMLAttributes<HTMLDivElement>;

    const toggleExpand = async () => {
      if (!node.isDirectory) return;
      if (!node.childrenLoaded) {
        await loadDirectoryChildren(node.path);
        setExpanded(node.path, true);
        return;
      }
      setExpanded(node.path, !expanded);
    };

    const handleClick = async () => {
      onActivatePane();
      focusRow(node.path);
      if (node.isDirectory) {
        await toggleExpand();
        return;
      }
      onOpenFile(node.path);
    };

    return (
      <ListItemButton
        component="div"
        ref={isFocused ? focusedRowRef : undefined}
        dense
        disableRipple
        data-explorer-row
        selected={isActiveFile || isFocused}
        onClick={isRenaming ? undefined : () => void handleClick()}
        onContextMenu={(event) => onContextMenu(event, item)}
        onDoubleClick={() => {
          if (!node.isDirectory) onOpenFile(node.path);
        }}
        {...interactionProps}
        sx={{
          pl: 1 + depth * 1.5,
          py: 0.125,
          minHeight: 26,
          // Let the browser skip layout and paint for rows that are scrolled out of view.
          contentVisibility: 'auto',
          containIntrinsicSize: 'auto 26px',
          ...(isActiveFile && { bgcolor: 'action.selected' }),
          ...(isFocused && !isActiveFile && { outline: '1px solid', outlineColor: 'primary.main' }),
          ...(isDropHighlighted && { bgcolor: 'action.hover' }),
        }}
      >
        <ListItemIcon sx={{ minWidth: 26 }}>
          {node.isDirectory ? (
            <FolderOpenIcon sx={{ fontSize: 16 }} />
          ) : (
            <InsertDriveFileOutlinedIcon sx={{ fontSize: 16 }} />
          )}
        </ListItemIcon>
        {isRenaming ? (
          <ExplorerInlineRename
            isDirectory={node.isDirectory}
            name={node.name}
            onCancel={onCancelRename}
            onCommit={onCommitRename}
          />
        ) : (
          <ListItemText
            primary={node.name}
            sx={{ my: 0 }}
            primaryTypographyProps={{ noWrap: true, fontSize: '0.8125rem', lineHeight: 1.2 }}
          />
        )}
      </ListItemButton>
    );
  },
);
TreeRow.displayName = 'TreeRow';

interface TreeNodeProps extends Omit<
  TreeRowProps,
  'expanded' | 'isActiveFile' | 'isDropHighlighted' | 'isFocused' | 'isRenaming'
> {
  activeTabPath: string | null;
  dropTargetPath: string | null;
  expandedPaths: Set<string>;
  focusedPath: string | null;
  renamingPath: string | null;
}

// Not memoized on purpose: it is cheap (it only builds elements) and has to follow
// `expandedPaths`; the expensive part, TreeRow, bails out on its own.
const TreeNode = ({
  activeTabPath,
  dropTargetPath,
  expandedPaths,
  focusedPath,
  renamingPath,
  ...rowProps
}: TreeNodeProps) => {
  const { node } = rowProps;
  const expanded = node.isDirectory && expandedPaths.has(node.path);

  return (
    <>
      <TreeRow
        {...rowProps}
        expanded={expanded}
        isActiveFile={!node.isDirectory && node.path === activeTabPath}
        isDropHighlighted={node.isDirectory && dropTargetPath === node.path}
        isFocused={focusedPath === node.path}
        isRenaming={renamingPath === node.path}
      />
      {expanded && node.children && (
        <List disablePadding>
          {node.children.map((child) => (
            <TreeNode
              key={child.path}
              {...rowProps}
              activeTabPath={activeTabPath}
              depth={rowProps.depth + 1}
              dropTargetPath={dropTargetPath}
              expandedPaths={expandedPaths}
              focusedPath={focusedPath}
              node={child}
              renamingPath={renamingPath}
            />
          ))}
        </List>
      )}
    </>
  );
};

export const SidebarExplorerTab = () => {
  const { activeTabPath, config, isProjectReady, rootPath, tree } = useAppState().project;
  const {
    loadDirectoryChildren,
    openFile,
    openProject,
    reloadDirectoryInTree,
    setExplorerFocusedPath,
  } = useActions().project;
  const { t } = useTranslation();
  const treePaneRef = useRef<HTMLDivElement>(null);
  const focusedRowRef = useRef<HTMLDivElement>(null);
  const { filterQuery, isFiltering, matches, setFilterQuery } = useExplorerFileFilter(
    rootPath,
    isProjectReady,
  );
  const { dropTargetPath, getDragProps, getDropProps } = useExplorerDragDrop(!isFiltering);
  const {
    anchorPos,
    closeMenu,
    deleteTargetItem,
    handleBackgroundContextMenu,
    handleContextMenu,
    handleDeleteClick,
    handleMoveClick,
    handleNewFolderClick,
    handleNewFolderConfirm,
    cancelRename,
    handleRenameClick,
    handleShowInFolderClick,
    handleRenameConfirm,
    openNewFolderIn,
    isProtected,
    menuOpen,
    newFolderOpen,
    newFolderValue,
    openRenameForItem,
    renamingPath,
    setNewFolderOpen,
    target,
  } = useExplorerContextMenu();

  const schemaDirPath = useMemo(
    () => (rootPath && config?.schema ? getProjectSchemaDirPath(rootPath, config.schema) : null),
    [config?.schema, rootPath],
  );

  const visibleFilterMatches = useMemo(
    () => matches.filter((match) => !schemaDirPath || !isPathUnder(match.path, schemaDirPath)),
    [matches, schemaDirPath],
  );

  const handleOpenFile = useCallback(
    (filePath: string) => {
      void openFile(filePath);
    },
    [openFile],
  );

  // `handleContextMenu` is rebuilt on every render; rows take a stable wrapper so they can be memoized.
  const contextMenuHandlerRef = useRef(handleContextMenu);
  contextMenuHandlerRef.current = handleContextMenu;
  const handleRowContextMenu = useCallback(
    (event: React.MouseEvent, item: ExplorerTarget) => contextMenuHandlerRef.current(event, item),
    [],
  );

  const treeKeyboard = useExplorerTreeKeyboard(
    tree,
    isProjectReady && !isFiltering,
    handleOpenFile,
    async (dirPath) => {
      await loadDirectoryChildren(dirPath);
    },
  );

  useEffect(() => {
    focusedRowRef.current?.scrollIntoView({ block: 'nearest' });
  }, [treeKeyboard.focusedPath]);

  useEffect(() => {
    const item = treeKeyboard.getFocusedItem();
    if (!item || !rootPath) return;
    setExplorerFocusedPath({ path: item.path, isDirectory: item.isDirectory });
    // Depends on `treeKeyboard.focusedPath` rather than the whole `treeKeyboard`
    // the rule asks for: the hook rebuilds that object every render, so naming it
    // would run this on every render instead of when the focused row moves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rootPath, setExplorerFocusedPath, treeKeyboard.focusedPath]);

  const refreshExplorer = useCallback(() => {
    if (!rootPath) return;
    void reloadDirectoryInTree(rootPath);
  }, [reloadDirectoryInTree, rootPath]);

  useEffect(() => {
    // Fired by the Electron menu bridge when the user presses F5.
    window.addEventListener('desktop:refresh', refreshExplorer);
    return () => window.removeEventListener('desktop:refresh', refreshExplorer);
  }, [refreshExplorer]);

  const handleTreeKeyDown = async (event: React.KeyboardEvent) => {
    const shortcut = resolveExplorerShortcut(event, isMacOS());
    if (shortcut) {
      const item = treeKeyboard.getFocusedItem();
      if (!item) return;
      event.preventDefault();
      switch (shortcut) {
        case 'rename':
          if (!isExplorerItemProtected(item, rootPath, schemaDirPath)) openRenameForItem(item);
          return;
        case 'delete':
          if (!isExplorerItemProtected(item, rootPath, schemaDirPath)) await deleteTargetItem(item);
          return;
        case 'open':
          await treeKeyboard.openFocused();
          return;
        case 'parent':
          treeKeyboard.focusParent();
          return;
        case 'newFolder':
          openNewFolderIn(
            item.isDirectory
              ? item
              : { isDirectory: true, name: '', path: getParentPath(item.path) },
          );
          return;
      }
    }
    await treeKeyboard.handleTreeKeyDown(event);
  };

  // Cmd+O is the app's Open Project accelerator, so it reaches us through the menu bridge rather
  // than as a key press. With the file tree focused on macOS it opens the focused item, as in Finder.
  useEffect(() => {
    if (!isMacOS()) return;
    const onOpenFocused = (event: Event) => {
      const pane = treePaneRef.current;
      if (!pane || !pane.contains(document.activeElement) || !treeKeyboard.getFocusedItem()) return;
      (event as CustomEvent<{ handled: boolean }>).detail.handled = true;
      void treeKeyboard.openFocused();
    };
    window.addEventListener(EXPLORER_OPEN_FOCUSED_EVENT, onOpenFocused);
    return () => window.removeEventListener(EXPLORER_OPEN_FOCUSED_EVENT, onOpenFocused);
  });

  const handleTreePaneContextMenu = (event: React.MouseEvent) => {
    if ((event.target as HTMLElement).closest('[data-explorer-row]')) return;
    handleBackgroundContextMenu(event);
  };

  const showRootOnlyMenu = Boolean(target && rootPath && target.path === rootPath);

  const activatePane = useCallback(() => {
    treePaneRef.current?.focus();
  }, []);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {rootPath ? (
        <Box sx={{ p: 1, borderBottom: 1, borderColor: 'divider', display: 'flex', gap: 0.5 }}>
          <TextField
            fullWidth
            size="small"
            placeholder={t('LWC.desktop.explorer.filter_placeholder')}
            value={filterQuery}
            onChange={(event) => setFilterQuery(event.target.value)}
            InputProps={{
              endAdornment: filterQuery ? (
                <InputAdornment position="end">
                  <IconButton
                    aria-label={t('LWC.commons.cancel')}
                    edge="end"
                    size="small"
                    onClick={() => setFilterQuery('')}
                  >
                    <ClearIcon fontSize="small" />
                  </IconButton>
                </InputAdornment>
              ) : undefined,
            }}
          />
          <Tooltip title={t('LWC.desktop.explorer.refresh')}>
            <span>
              <IconButton onClick={refreshExplorer} size="small">
                <RefreshIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
        </Box>
      ) : null}

      <Box
        ref={treePaneRef}
        tabIndex={isProjectReady && !isFiltering && tree.length > 0 ? 0 : -1}
        onContextMenu={handleTreePaneContextMenu}
        onKeyDown={(event) => void handleTreeKeyDown(event)}
        sx={{
          flex: 1,
          overflow: 'auto',
          outline: 'none',
          minHeight: 0,
        }}
      >
        {!rootPath ? (
          <Button
            fullWidth
            onClick={() => void openProject()}
            startIcon={<FolderOpenIcon sx={{ fontSize: 16 }} />}
            sx={{
              p: 2,
              justifyContent: 'flex-start',
              textAlign: 'left',
              textTransform: 'none',
              color: 'text.secondary',
              fontWeight: 400,
            }}
          >
            {t('LWC.desktop.explorer.open_project_hint', { shortcut: modShortcut('O') })}
          </Button>
        ) : isFiltering ? (
          visibleFilterMatches.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>
              {t('LWC.desktop.explorer.filter_no_results', { query: filterQuery.trim() })}
            </Typography>
          ) : (
            <List dense disablePadding>
              {visibleFilterMatches.map((match) => {
                const folderLabel = rootPath ? getRelativeFolderLabel(match.path, rootPath) : '';
                const isSelected = match.path === activeTabPath;

                return (
                  <ListItemButton
                    key={match.path}
                    dense
                    selected={isSelected}
                    onClick={() => handleOpenFile(match.path)}
                    onContextMenu={(event) =>
                      handleContextMenu(event, {
                        isDirectory: false,
                        name: match.name,
                        path: match.path,
                      })
                    }
                    onDoubleClick={() => handleOpenFile(match.path)}
                    sx={{
                      py: 0.125,
                      minHeight: 26,
                      ...(isSelected && { bgcolor: 'action.selected' }),
                    }}
                  >
                    <ListItemIcon sx={{ minWidth: 26 }}>
                      <InsertDriveFileOutlinedIcon sx={{ fontSize: 16 }} />
                    </ListItemIcon>
                    <ListItemText
                      primary={match.name}
                      secondary={folderLabel || undefined}
                      sx={{ my: 0 }}
                      primaryTypographyProps={{
                        noWrap: true,
                        fontSize: '0.8125rem',
                        lineHeight: 1.2,
                      }}
                      secondaryTypographyProps={{ noWrap: true, fontSize: '0.6875rem' }}
                    />
                  </ListItemButton>
                );
              })}
            </List>
          )
        ) : tree.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ p: 2, minHeight: '100%' }}>
            {t('LWC.desktop.explorer.open_project_hint', { shortcut: modShortcut('O') })}
          </Typography>
        ) : (
          <List dense disablePadding sx={{ minHeight: '100%' }}>
            {tree.map((node) => (
              <TreeNode
                key={node.path}
                activeTabPath={activeTabPath}
                depth={0}
                focusRow={treeKeyboard.focusRow}
                focusedPath={treeKeyboard.focusedPath}
                renamingPath={renamingPath}
                focusedRowRef={focusedRowRef}
                getDragProps={getDragProps}
                getDropProps={getDropProps}
                dropTargetPath={dropTargetPath}
                expandedPaths={treeKeyboard.expandedPaths}
                loadDirectoryChildren={loadDirectoryChildren}
                node={node}
                onActivatePane={activatePane}
                onCancelRename={cancelRename}
                onCommitRename={handleRenameConfirm}
                onContextMenu={handleRowContextMenu}
                onOpenFile={handleOpenFile}
                setExpanded={treeKeyboard.setExpanded}
              />
            ))}
          </List>
        )}
      </Box>

      <Menu
        anchorReference="anchorPosition"
        anchorPosition={anchorPos ?? undefined}
        onClose={closeMenu}
        open={menuOpen}
      >
        {target?.isDirectory ? (
          <MenuItem onClick={() => void handleNewFolderClick()}>
            {t('LWC.desktop.explorer.new_folder')}
          </MenuItem>
        ) : null}
        {target ? (
          <MenuItem onClick={() => void handleShowInFolderClick()}>
            {t('LWC.desktop.explorer.show_in_folder')}
          </MenuItem>
        ) : null}
        {!showRootOnlyMenu ? (
          <>
            <MenuItem disabled={isProtected} onClick={() => void handleRenameClick()}>
              {t('LWC.desktop.explorer.rename')}
            </MenuItem>
            <MenuItem disabled={isProtected} onClick={() => void handleMoveClick()}>
              {t('LWC.desktop.explorer.move')}
            </MenuItem>
            <MenuItem disabled={isProtected} onClick={() => void handleDeleteClick()}>
              {t('LWC.desktop.explorer.delete')}
            </MenuItem>
          </>
        ) : null}
      </Menu>

      <ExplorerNameDialog
        cancelLabel={t('LWC.commons.cancel')}
        confirmLabel={t('LWC.desktop.explorer.new_folder')}
        initialValue={newFolderValue}
        onCancel={() => setNewFolderOpen(false)}
        onConfirm={(value) => void handleNewFolderConfirm(value)}
        open={newFolderOpen}
        placeholder={t('LWC.desktop.explorer.new_folder_placeholder')}
        title={t('LWC.desktop.explorer.new_folder_title')}
      />
    </Box>
  );
};
