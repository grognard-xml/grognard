import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useActions } from '@src/overmind';
import { SidebarExplorerTab } from './SidebarExplorerTab';

/** Renaming happens in the tree row itself, not in a dialog. */

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { defaultValue?: string }) => options?.defaultValue ?? key,
  }),
}));

jest.mock('@src/overmind', () => {
  const m = jest.requireActual('../../../test/mocks/overmind');
  const state = m.appState({
    project: {
      rootPath: '/p',
      isProjectReady: true,
      config: null,
      tree: [
        { name: 'a.xml', path: '/p/a.xml', isDirectory: false },
        { name: 'b.xml', path: '/p/b.xml', isDirectory: false },
      ],
    },
  });
  const acts = m.actions({
    project: {
      openFile: jest.fn(),
      setExplorerFocusedPath: jest.fn(),
      renameExplorerItem: jest.fn(async () => ({ success: true })),
      loadDirectoryChildren: jest.fn(),
      reloadDirectoryInTree: jest.fn(),
      createExplorerFolder: jest.fn(),
      deleteExplorerItem: jest.fn(),
      moveExplorerItem: jest.fn(),
    },
  });
  return { useAppState: () => state, useActions: () => acts };
});

const startRename = (fileName: string) => {
  render(<SidebarExplorerTab />);
  fireEvent.contextMenu(screen.getByText(fileName));
  fireEvent.click(screen.getByText('LWC.desktop.explorer.rename'));
  return screen.getByLabelText('Rename') as HTMLInputElement;
};

describe('SidebarExplorerTab inline rename', () => {
  beforeEach(() => jest.clearAllMocks());

  it('turns the row into a text field showing the current name, with no dialog', () => {
    const input = startRename('a.xml');
    expect(input.value).toBe('a.xml');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('renames the file when Enter is pressed, and does not open it', async () => {
    const input = startRename('a.xml');
    fireEvent.change(input, { target: { value: 'c.xml' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    const { renameExplorerItem, setExplorerFocusedPath, openFile } = useActions().project as Record<
      string,
      jest.Mock
    >;
    await waitFor(() =>
      expect(renameExplorerItem).toHaveBeenCalledWith({ newName: 'c.xml', oldPath: '/p/a.xml' }),
    );
    await waitFor(() =>
      expect(setExplorerFocusedPath).toHaveBeenCalledWith({ isDirectory: false, path: '/p/c.xml' }),
    );
    expect(openFile).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByLabelText('Rename')).toBeNull());
  });

  it('does nothing when the name is unchanged or Escape is pressed', async () => {
    const { renameExplorerItem } = useActions().project as Record<string, jest.Mock>;
    const input = startRename('a.xml');
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(screen.queryByLabelText('Rename')).toBeNull());

    cleanup();
    const again = startRename('b.xml');
    fireEvent.change(again, { target: { value: 'zzz.xml' } });
    fireEvent.keyDown(again, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByLabelText('Rename')).toBeNull());
    expect(renameExplorerItem).not.toHaveBeenCalled();
  });
});
