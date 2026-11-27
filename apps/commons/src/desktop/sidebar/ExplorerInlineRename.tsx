import { InputBase } from '@mui/material';
import { useEffect, useRef, useState } from 'react';

interface ExplorerInlineRenameProps {
  isDirectory: boolean;
  name: string;
  onCancel: () => void;
  /** Resolves true when the rename is over, false when it failed and the field should stay. */
  onCommit: (value: string) => Promise<boolean>;
}

/**
 * The name field that replaces a row's label while it is renamed in place, like Finder or VS Code.
 * It keeps what is typed in its own state: held by the explorer, every keystroke re-rendered the
 * whole file tree (thousands of rows after a large import), which made typing lag.
 */
export const ExplorerInlineRename = ({
  isDirectory,
  name,
  onCancel,
  onCommit,
}: ExplorerInlineRenameProps) => {
  const [value, setValue] = useState(name);
  const inputRef = useRef<HTMLInputElement>(null);
  // Leaving the field commits, but not before it has really had focus: closing the context menu
  // hands focus back to the tree a moment after the field appears.
  const armed = useRef(false);
  const busy = useRef(false);

  useEffect(() => {
    const select = () => {
      const input = inputRef.current;
      if (!input) return;
      input.focus();
      // Select the name without its extension, so typing does not clobber ".xml".
      const dot = name.lastIndexOf('.');
      input.setSelectionRange(0, !isDirectory && dot > 0 ? dot : name.length);
    };
    select();
    const timer = setTimeout(() => {
      if (document.activeElement !== inputRef.current) select();
      armed.current = true;
    }, 120);
    return () => clearTimeout(timer);
  }, [isDirectory, name]);

  const commit = async () => {
    if (busy.current) return;
    busy.current = true;
    const finished = await onCommit(value);
    busy.current = false;
    // A failed rename (name taken, invalid) leaves the field open so the name can be fixed.
    if (!finished) inputRef.current?.focus();
  };

  return (
    <InputBase
      inputRef={inputRef}
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => {
        if (armed.current) void commit();
      }}
      onKeyDown={(event) => {
        // Keep the tree's own shortcuts (Enter opens, arrows move, Delete deletes) out of the field.
        event.stopPropagation();
        if (event.key === 'Enter') {
          event.preventDefault();
          void commit();
        } else if (event.key === 'Escape') {
          event.preventDefault();
          armed.current = false;
          onCancel();
        }
      }}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.stopPropagation()}
      inputProps={{ 'aria-label': 'Rename', spellCheck: false }}
      sx={{
        flex: 1,
        minWidth: 0,
        fontSize: '0.8125rem',
        lineHeight: 1.2,
        px: 0.5,
        bgcolor: 'background.paper',
        outline: '1px solid',
        outlineColor: 'primary.main',
        borderRadius: 0.5,
        '& input': { p: 0 },
      }}
    />
  );
};
