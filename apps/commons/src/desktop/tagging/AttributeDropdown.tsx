import { Autocomplete, TextField, type SxProps, type Theme } from '@mui/material';
import { type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { isImeKeyboardEvent } from './ime';

interface AttributeDropdownProps {
  disabled?: boolean;
  label: string;
  onChange: (value: string) => void;
  /** Enter pressed while the list is closed. */
  onSubmit?: () => void;
  options: string[];
  sx?: SxProps<Theme>;
  value: string;
}

/** A dropdown that can be typed into as soon as it has focus, without opening it first. */
export const AttributeDropdown = ({
  disabled,
  label,
  onChange,
  onSubmit,
  options,
  sx,
  value,
}: AttributeDropdownProps) => {
  const handleKeyDown = (event: KeyboardEvent) => {
    if (isImeKeyboardEvent(event)) return;
    const input = event.target as HTMLElement;
    const open = input.getAttribute('aria-expanded') === 'true';
    if (event.key === 'Enter' && !open && onSubmit) {
      event.preventDefault();
      onSubmit();
      return;
    }
    // Tab takes the highlighted option. Render at once: the field to the right is disabled
    // until there is a value, and the browser moves focus as soon as this handler returns.
    // MUI names the highlighted option only here: it reports no event for the automatic one.
    if (event.key === 'Tab' && open) {
      const id = input.getAttribute('aria-activedescendant');
      const picked = id ? document.getElementById(id)?.textContent : null;
      if (picked && picked !== value) flushSync(() => onChange(picked));
    }
  };

  return (
    <Autocomplete
      autoHighlight
      disabled={disabled}
      onChange={(_, next) => onChange(next ?? '')}
      onKeyDown={handleKeyDown}
      options={options}
      renderInput={(params) => <TextField {...params} label={label} />}
      size="small"
      slotProps={{
        clearIndicator: { sx: { display: 'none' } },
        popper: { placement: 'bottom-start', style: { width: 'max-content' } },
      }}
      sx={sx}
      value={value || null}
    />
  );
};
