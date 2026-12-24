import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  List,
  ListItemButton,
  ListItemText,
  TextField,
  Typography,
} from '@mui/material';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { boxesEqual, type KageBox } from '../../utilities/kageCompose';
import type { LayoutLevel } from '../../utilities/projectGlyphStore';

const CANVAS = 200;
const MIN_SIZE = 12;
const LIMIT_LOW = -20;
const LIMIT_HIGH = 220;
const HANDLE = 6;
const SNAP_RADIUS = 4;
const MARGIN = 14;

type EdgeMask = number;
const EDGE = { left: 1, top: 2, right: 4, bottom: 8, move: 16 } as const;

const clampBox = (box: KageBox): KageBox => {
  let { left, top, right, bottom } = box;
  left = Math.max(LIMIT_LOW, Math.min(LIMIT_HIGH, Math.round(left)));
  top = Math.max(LIMIT_LOW, Math.min(LIMIT_HIGH, Math.round(top)));
  right = Math.max(LIMIT_LOW, Math.min(LIMIT_HIGH, Math.round(right)));
  bottom = Math.max(LIMIT_LOW, Math.min(LIMIT_HIGH, Math.round(bottom)));
  if (right - left < MIN_SIZE) right = left + MIN_SIZE;
  if (bottom - top < MIN_SIZE) bottom = top + MIN_SIZE;
  return { left, top, right, bottom };
};

const boxWidth = (box: KageBox) => box.right - box.left;
const boxHeight = (box: KageBox) => box.bottom - box.top;

export interface LayoutAdjustDialogProps {
  open: boolean;
  /** The outer layout and every nested one, with the boxes currently applied. */
  levels: LayoutLevel[];
  /** Short labels for each level's parts (Left, Right, …). */
  partLabels: (level: LayoutLevel) => string[];
  /** Live SVG for the draft boxes, one array per level. */
  renderPreview: (boxes: KageBox[][]) => string;
  onCancel: () => void;
  onApply: (boxes: KageBox[][]) => void;
}

/** One adjustable box: part `part` of level `level`. */
interface Item {
  level: number;
  part: number;
  path: number[];
  label: string;
}

const WHOLE: KageBox = { left: 0, top: 0, right: CANVAS, bottom: CANVAS };

/** A box given in `frame`'s own 0–200 square, placed in the square `frame` is measured in. */
const placeIn = (frame: KageBox, box: KageBox): KageBox => {
  const kx = boxWidth(frame) / CANVAS;
  const ky = boxHeight(frame) / CANVAS;
  return {
    left: frame.left + box.left * kx,
    top: frame.top + box.top * ky,
    right: frame.left + box.right * kx,
    bottom: frame.top + box.bottom * ky,
  };
};

const startsWith = (path: number[], prefix: number[]) =>
  prefix.every((step, i) => path[i] === step);

const copy = (levels: KageBox[][]) => levels.map((boxes) => boxes.map((b) => ({ ...b })));

/**
 * Drag / resize component boxes (KAGE 0–200), matching marinaMoji’s Adjust layout dialog
 * at a practical depth: move, edge handles, snap, nudge fields, centre, reset. Every level
 * of a nested composition can be adjusted; a nested box is edited within the box that
 * encloses it, so it moves and scales with that box.
 */
export const LayoutAdjustDialog = ({
  open,
  levels,
  partLabels,
  renderPreview,
  onCancel,
  onApply,
}: LayoutAdjustDialogProps) => {
  const defaults = useMemo(() => levels.map((level) => level.defaults), [levels]);
  const [draft, setDraft] = useState<KageBox[][]>(() => copy(levels.map((l) => l.boxes)));
  const [selected, setSelected] = useState(0);
  const [snapping, setSnapping] = useState(true);

  /** Parts in reading order, a nested layout's parts right after the part that holds them. */
  const items = useMemo(() => {
    const list = (path: number[], prefix: string): Item[] => {
      const level = levels.findIndex((l) => l.path.join() === path.join());
      if (level < 0) return [];
      const names = partLabels(levels[level]!);
      return levels[level]!.boxes.flatMap((_, part) => {
        const label = `${prefix}${names[part] ?? `Part ${part + 1}`}`;
        const partPath = [...path, part];
        return [{ level, part, path: partPath, label }, ...list(partPath, `${label} · `)];
      });
    };
    return list([], '');
  }, [levels, partLabels]);

  /** The square a level's boxes are measured in, in root coordinates. */
  const frameOf = useCallback(
    (boxes: KageBox[][], level: number): KageBox => {
      const path = levels[level]?.path ?? [];
      let frame = WHOLE;
      for (let depth = 0; depth < path.length; depth += 1) {
        const parent = levels.findIndex((l) => l.path.join() === path.slice(0, depth).join());
        frame = placeIn(frame, boxes[parent]![path[depth]!]!);
      }
      return frame;
    },
    [levels],
  );

  const svgHostRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    index: number;
    frame: KageBox;
    mask: EdgeMask;
    origin: KageBox;
    startRoot: { x: number; y: number };
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraft(copy(levels.map((l) => l.boxes)));
    setSelected(0);
  }, [open, levels]);

  // The levels can change a render before the draft catches up.
  const fits =
    draft.length === levels.length && draft.every((b, i) => b.length === levels[i]!.boxes.length);
  const current = fits ? draft : levels.map((l) => l.boxes);
  const svg = useMemo(() => renderPreview(current), [current, renderPreview]);

  const localBox = (index: number): KageBox => current[items[index]!.level]![items[index]!.part]!;
  const defaultBox = (index: number): KageBox =>
    defaults[items[index]!.level]![items[index]!.part]!;
  const rootBox = (index: number): KageBox =>
    placeIn(frameOf(current, items[index]!.level), localBox(index));
  const setBox = (index: number, next: KageBox) => {
    const { level, part } = items[index]!;
    setDraft((prev) =>
      prev.map((boxes, i) =>
        i === level ? boxes.map((b, j) => (j === part ? { ...next } : b)) : boxes,
      ),
    );
  };

  const squareMetrics = useCallback(() => {
    const el = svgHostRef.current;
    if (!el) return { left: 0, top: 0, side: 1 };
    const w = el.clientWidth;
    const h = el.clientHeight;
    const side = Math.max(1, Math.min(w, h) - 2 * MARGIN);
    return { left: (w - side) / 2, top: (h - side) / 2, side };
  }, []);

  const rootToPixels = useCallback(
    (box: KageBox) => {
      const { left, top, side } = squareMetrics();
      const k = side / CANVAS;
      return {
        x: left + box.left * k,
        y: top + box.top * k,
        w: boxWidth(box) * k,
        h: boxHeight(box) * k,
      };
    },
    [squareMetrics],
  );

  const pixelsToRoot = useCallback(
    (px: number, py: number) => {
      const { left, top, side } = squareMetrics();
      const k = CANVAS / side;
      return { x: (px - left) * k, y: (py - top) * k };
    },
    [squareMetrics],
  );

  const updateSelected = (next: KageBox) => setBox(selected, clampBox(next));

  const snapBox = (rect: KageBox, mask: EdgeMask, forIndex: number): KageBox => {
    if (!snapping) return rect;
    const { level, part } = items[forIndex]!;
    const siblings = current[level]!.filter((_, i) => i !== part);
    const guidesX = [0, 100, 200, ...siblings.flatMap((b) => [b.left, b.right])];
    const guidesY = [0, 100, 200, ...siblings.flatMap((b) => [b.top, b.bottom])];
    const near = (value: number, guides: number[]) => {
      let best = value;
      let bestDist = SNAP_RADIUS + 1;
      for (const g of guides) {
        const d = Math.abs(value - g);
        if (d < bestDist) {
          bestDist = d;
          best = g;
        }
      }
      return bestDist <= SNAP_RADIUS ? best : value;
    };
    let { left, top, right, bottom } = rect;
    if (mask & EDGE.left || mask & EDGE.move) left = near(left, guidesX);
    if (mask & EDGE.right || mask & EDGE.move) right = near(right, guidesX);
    if (mask & EDGE.top || mask & EDGE.move) top = near(top, guidesY);
    if (mask & EDGE.bottom || mask & EDGE.move) bottom = near(bottom, guidesY);
    if (mask & EDGE.move) {
      const w = boxWidth(rect);
      const h = boxHeight(rect);
      right = left + w;
      bottom = top + h;
    }
    return { left, top, right, bottom };
  };

  const handleAt = (px: number, py: number): EdgeMask => {
    if (selected < 0 || selected >= items.length) return 0;
    const r = rootToPixels(rootBox(selected));
    const slack = HANDLE + 2;
    const nearLeft = Math.abs(px - r.x) <= slack;
    const nearRight = Math.abs(px - (r.x + r.w)) <= slack;
    const nearTop = Math.abs(py - r.y) <= slack;
    const nearBottom = Math.abs(py - (r.y + r.h)) <= slack;
    const inX = px >= r.x - slack && px <= r.x + r.w + slack;
    const inY = py >= r.y - slack && py <= r.y + r.h + slack;
    let mask = 0;
    if (nearLeft && inY) mask |= EDGE.left;
    if (nearRight && inY) mask |= EDGE.right;
    if (nearTop && inX) mask |= EDGE.top;
    if (nearBottom && inX) mask |= EDGE.bottom;
    return mask;
  };

  const boxAt = (px: number, py: number): number => {
    let best = -1;
    let bestArea = Infinity;
    const contains = (i: number) => {
      const r = rootToPixels(rootBox(i));
      return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
    };
    items.forEach((_, i) => {
      const r = rootToPixels(rootBox(i));
      if (!contains(i)) return;
      const area = r.w * r.h;
      if (area < bestArea) {
        bestArea = area;
        best = i;
      }
    });
    // A selected box that holds others stays selected, so it can be dragged by its middle.
    const holds =
      best >= 0 &&
      selected < items.length &&
      contains(selected) &&
      startsWith(items[best]!.path, items[selected]!.path);
    return holds ? selected : best;
  };

  const onPointerDown = (event: ReactPointerEvent) => {
    const host = svgHostRef.current;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    let mask = handleAt(px, py);
    let index = selected;
    if (!mask) {
      index = boxAt(px, py);
      if (index < 0) return;
      setSelected(index);
      mask = EDGE.move;
    }
    const origin = { ...localBox(index) };
    const frame = frameOf(current, items[index]!.level);
    const startRoot = pixelsToRoot(px, py);
    dragRef.current = { index, frame, mask, origin, startRoot };
    host.setPointerCapture(event.pointerId);
    event.preventDefault();
  };

  const onPointerMove = (event: ReactPointerEvent) => {
    const drag = dragRef.current;
    const host = svgHostRef.current;
    if (!drag || !host) return;
    const rect = host.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    const cur = pixelsToRoot(px, py);
    // The pointer moves in root coordinates; the box is edited in its level's own square.
    const dx = ((cur.x - drag.startRoot.x) * CANVAS) / boxWidth(drag.frame);
    const dy = ((cur.y - drag.startRoot.y) * CANVAS) / boxHeight(drag.frame);
    let next = { ...drag.origin };
    const { mask, origin, index } = drag;
    if (mask & EDGE.move) {
      const w = boxWidth(origin);
      const h = boxHeight(origin);
      next.left = origin.left + dx;
      next.top = origin.top + dy;
      next.right = next.left + w;
      next.bottom = next.top + h;
    } else {
      if (mask & EDGE.left) next.left = origin.left + dx;
      if (mask & EDGE.right) next.right = origin.right + dx;
      if (mask & EDGE.top) next.top = origin.top + dy;
      if (mask & EDGE.bottom) next.bottom = origin.bottom + dy;
    }
    next = snapBox(clampBox(next), mask, index);
    setBox(index, next);
  };

  const onPointerUp = (event: ReactPointerEvent) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    svgHostRef.current?.releasePointerCapture(event.pointerId);
  };

  const selectedIndex = selected < items.length ? selected : 0;
  const selectedBox = localBox(selectedIndex);
  const isAdjusted = (i: number) => !boxesEqual([localBox(i)], [defaultBox(i)]);
  const resetSelected = () => setBox(selectedIndex, defaultBox(selectedIndex));

  const applyNumeric = (field: 'left' | 'top' | 'width' | 'height', value: number) => {
    const next = { ...selectedBox };
    if (field === 'left') {
      const w = boxWidth(next);
      next.left = value;
      next.right = value + w;
    } else if (field === 'top') {
      const h = boxHeight(next);
      next.top = value;
      next.bottom = value + h;
    } else if (field === 'width') {
      next.right = next.left + Math.max(MIN_SIZE, value);
    } else {
      next.bottom = next.top + Math.max(MIN_SIZE, value);
    }
    updateSelected(next);
  };

  const handleApply = () => {
    onApply(copy(current));
  };

  return (
    <Dialog open={open} onClose={onCancel} maxWidth="md" fullWidth>
      <DialogTitle>Adjust layout</DialogTitle>
      <DialogContent>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: '1fr 260px' },
            gap: 2,
            pt: 1,
            minHeight: 360,
          }}
        >
          <Box
            ref={svgHostRef}
            tabIndex={0}
            aria-label="Layout drawing"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onKeyDown={(event) => {
              const step = event.shiftKey ? 10 : 1;
              if (event.key === 'ArrowLeft') {
                event.preventDefault();
                updateSelected({
                  ...selectedBox,
                  left: selectedBox.left - step,
                  right: selectedBox.right - step,
                });
              } else if (event.key === 'ArrowRight') {
                event.preventDefault();
                updateSelected({
                  ...selectedBox,
                  left: selectedBox.left + step,
                  right: selectedBox.right + step,
                });
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                updateSelected({
                  ...selectedBox,
                  top: selectedBox.top - step,
                  bottom: selectedBox.bottom - step,
                });
              } else if (event.key === 'ArrowDown') {
                event.preventDefault();
                updateSelected({
                  ...selectedBox,
                  top: selectedBox.top + step,
                  bottom: selectedBox.bottom + step,
                });
              } else if (event.key === 'Tab') {
                event.preventDefault();
                setSelected((s) => (s + 1) % items.length);
              } else if (event.key === 'Delete' || event.key === 'Backspace') {
                event.preventDefault();
                resetSelected();
              }
            }}
            sx={{
              position: 'relative',
              bgcolor: 'grey.50',
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: 1,
              minHeight: 320,
              outline: 'none',
              '&:focus-visible': { boxShadow: (t) => `0 0 0 2px ${t.palette.primary.main}` },
              userSelect: 'none',
              touchAction: 'none',
            }}
          >
            <Box
              sx={{
                position: 'absolute',
                inset: MARGIN,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                '& svg': { width: '100%', height: '100%', display: 'block' },
                pointerEvents: 'none',
              }}
              dangerouslySetInnerHTML={{ __html: svg }}
            />
            {items.map((item, i) => {
              const r = rootToPixels(rootBox(i));
              const active = i === selected;
              return (
                <Box
                  key={item.path.join()}
                  sx={{
                    position: 'absolute',
                    left: r.x,
                    top: r.y,
                    width: r.w,
                    height: r.h,
                    border: '1.5px solid',
                    borderColor: active ? 'primary.main' : 'text.disabled',
                    borderStyle: active ? 'solid' : 'dashed',
                    bgcolor: active ? 'primary.main' : 'transparent',
                    opacity: active ? 0.15 : 1,
                    pointerEvents: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              );
            })}
            {items[selected] && (
              <>
                {(() => {
                  const r = rootToPixels(rootBox(selected));
                  const points = [
                    [r.x, r.y],
                    [r.x + r.w / 2, r.y],
                    [r.x + r.w, r.y],
                    [r.x + r.w, r.y + r.h / 2],
                    [r.x + r.w, r.y + r.h],
                    [r.x + r.w / 2, r.y + r.h],
                    [r.x, r.y + r.h],
                    [r.x, r.y + r.h / 2],
                  ];
                  return points.map(([x, y], hi) => (
                    <Box
                      key={hi}
                      sx={{
                        position: 'absolute',
                        left: x! - HANDLE,
                        top: y! - HANDLE,
                        width: HANDLE * 2,
                        height: HANDLE * 2,
                        bgcolor: 'background.paper',
                        border: '1px solid',
                        borderColor: 'primary.main',
                        pointerEvents: 'none',
                      }}
                    />
                  ));
                })()}
              </>
            )}
          </Box>

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
            <Typography variant="subtitle2">Components</Typography>
            <List
              dense
              disablePadding
              sx={{
                maxHeight: 180,
                overflow: 'auto',
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: 1,
              }}
            >
              {items.map((item, i) => {
                const b = localBox(i);
                return (
                  <ListItemButton
                    key={item.path.join()}
                    selected={i === selected}
                    onClick={() => setSelected(i)}
                    sx={{ pl: 2 * item.path.length }}
                  >
                    <ListItemText
                      primary={`${item.label}${isAdjusted(i) ? '  *' : ''}`}
                      secondary={`${b.left},${b.top} → ${b.right},${b.bottom}`}
                      primaryTypographyProps={{ fontFamily: 'serif' }}
                    />
                  </ListItemButton>
                );
              })}
            </List>

            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1 }}>
              <TextField
                size="small"
                label="Left"
                type="number"
                value={selectedBox.left}
                onChange={(e) => applyNumeric('left', Number(e.target.value))}
                inputProps={{ 'aria-label': 'Left' }}
              />
              <TextField
                size="small"
                label="Top"
                type="number"
                value={selectedBox.top}
                onChange={(e) => applyNumeric('top', Number(e.target.value))}
                inputProps={{ 'aria-label': 'Top' }}
              />
              <TextField
                size="small"
                label="Width"
                type="number"
                value={boxWidth(selectedBox)}
                onChange={(e) => applyNumeric('width', Number(e.target.value))}
                inputProps={{ 'aria-label': 'Width' }}
              />
              <TextField
                size="small"
                label="Height"
                type="number"
                value={boxHeight(selectedBox)}
                onChange={(e) => applyNumeric('height', Number(e.target.value))}
                inputProps={{ 'aria-label': 'Height' }}
              />
            </Box>

            <FormControlLabel
              control={
                <Checkbox
                  checked={snapping}
                  onChange={(e) => setSnapping(e.target.checked)}
                  size="small"
                />
              }
              label="Snap to guides"
            />
            <Button
              size="small"
              onClick={() => {
                const w = boxWidth(selectedBox);
                updateSelected({
                  ...selectedBox,
                  left: Math.round(100 - w / 2),
                  right: Math.round(100 - w / 2) + w,
                });
              }}
            >
              Centre across
            </Button>
            <Button
              size="small"
              onClick={() => {
                const h = boxHeight(selectedBox);
                updateSelected({
                  ...selectedBox,
                  top: Math.round(100 - h / 2),
                  bottom: Math.round(100 - h / 2) + h,
                });
              }}
            >
              Centre down
            </Button>
            <Button size="small" onClick={resetSelected}>
              Reset component
            </Button>
            <Button size="small" onClick={() => setDraft(copy(defaults))}>
              Reset all
            </Button>
            <Typography variant="caption" color="text.secondary">
              Drag a box to move it; drag handles to resize. Arrow keys nudge by 1 (Shift by 10).
              Tab picks the next component; Delete resets it. Values of a nested component are
              relative to the box that holds it. Adjusted layouts skip the Unicode Insert shortcut —
              use Save and insert.
            </Typography>
          </Box>
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel}>Cancel</Button>
        <Button variant="contained" onClick={handleApply}>
          Apply
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default LayoutAdjustDialog;
