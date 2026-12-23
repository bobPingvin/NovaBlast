import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Pencil, Eraser, PaintBucket, Pipette, Blend, Minus, Square, Circle, Ruler, FlipHorizontal } from 'lucide-react';
import { ToolType, LineShapeType } from '../types';
import { Language, getTranslation } from '../src/l10n';

interface TooltipState {
  label: string;
  shortcut?: string;
  hint?: string;
  x: number;
  y: number;
}

export const useFloatingTooltip = () => {
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  const showTooltip = useCallback((el: HTMLElement | null, label: string, shortcut?: string, hint?: string) => {
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const clampedY = Math.min(Math.max(28, rect.top + rect.height / 2), window.innerHeight - 28);
    const x = Math.min(rect.right + 12, window.innerWidth - 16);
    setTooltip({ label, shortcut, hint, x, y: clampedY });
  }, []);

  const hideTooltip = useCallback(() => {
    setTooltip(null);
  }, []);

  useEffect(() => {
    if (!tooltip) return;
    const dismiss = () => setTooltip(null);
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    window.addEventListener('blur', dismiss);
    return () => {
      window.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('resize', dismiss);
      window.removeEventListener('blur', dismiss);
    };
  }, [tooltip]);

  const tooltipNode =
    tooltip && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="tooltip"
            className="fixed -translate-y-1/2 z-[9999] pointer-events-none px-2.5 py-1.5 bg-slate-950/95 backdrop-blur-md text-xs text-white rounded-lg whitespace-nowrap shadow-2xl border border-white/15 flex flex-col gap-0.5"
            style={{ left: `${tooltip.x}px`, top: `${tooltip.y}px` }}
          >
            <div className="flex items-center gap-1.5">
              <span className="font-medium tracking-wide">{tooltip.label}</span>
              {tooltip.shortcut && (
                <span className="text-indigo-300 font-mono font-bold text-[11px] bg-indigo-500/15 px-1.5 py-0.5 rounded border border-indigo-400/25">
                  {tooltip.shortcut}
                </span>
              )}
            </div>
            {tooltip.hint && (
              <span className="text-[10px] text-slate-400 font-normal">{tooltip.hint}</span>
            )}
          </div>,
          document.body
        )
      : null;

  return { showTooltip, hideTooltip, tooltipNode };
};

interface ToolsProps {
  activeTool: ToolType;
  setTool: (t: ToolType) => void;
  lineShape: LineShapeType;
  setLineShape: (shape: LineShapeType) => void;
  brushSize: number;
  setBrushSize: (size: number) => void;
  language?: Language;
}

const SHAPE_HOLD_DELAY_MS = 220;

export const Tools: React.FC<ToolsProps> = ({
  activeTool,
  setTool,
  lineShape,
  setLineShape,
  brushSize,
  setBrushSize,
  language = 'ru',
}) => {
  const { showTooltip, hideTooltip, tooltipNode } = useFloatingTooltip();

  // Hold-to-open shape picker state for Line / Square / Circle
  const [shapeMenuPos, setShapeMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [hoveredShape, setHoveredShape] = useState<LineShapeType | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const openedByHoldRef = useRef(false);
  const lineButtonRef = useRef<HTMLButtonElement | null>(null);
  const shapeMenuRef = useRef<HTMLDivElement | null>(null);

  const shapeOptions: { id: LineShapeType; icon: React.ReactNode; label: string }[] = [
    { id: 'line', icon: <Minus size={18} className="-rotate-45" />, label: getTranslation(language, 'shapeLine') },
    { id: 'square', icon: <Square size={17} />, label: getTranslation(language, 'shapeSquare') },
    { id: 'circle', icon: <Circle size={17} />, label: getTranslation(language, 'shapeCircle') },
  ];

  const activeShapeOption = shapeOptions.find((s) => s.id === lineShape) || shapeOptions[0];

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const openShapeMenu = useCallback(() => {
    const el = lineButtonRef.current;
    if (!el) return;
    hideTooltip();
    const rect = el.getBoundingClientRect();
    const estimatedHeight = 148;
    const clampedY = Math.min(
      Math.max(12, rect.top + rect.height / 2 - estimatedHeight / 2),
      window.innerHeight - estimatedHeight - 12
    );
    const x = Math.min(rect.right + 12, window.innerWidth - 190);
    setHoveredShape(null);
    setShapeMenuPos({ x, y: clampedY });
  }, [hideTooltip]);

  const closeShapeMenu = useCallback(() => {
    setShapeMenuPos(null);
    setHoveredShape(null);
    openedByHoldRef.current = false;
  }, []);

  const selectShape = useCallback(
    (shape: LineShapeType) => {
      setLineShape(shape);
      setTool(ToolType.LINE);
      closeShapeMenu();
    },
    [setLineShape, setTool, closeShapeMenu]
  );

  useEffect(() => {
    return () => clearHoldTimer();
  }, [clearHoldTimer]);

  // Dismiss shape menu on outside pointerdown, Escape, scroll, or resize
  useEffect(() => {
    if (!shapeMenuPos) return;

    const handlePointerDownOutside = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        (shapeMenuRef.current?.contains(target) || lineButtonRef.current?.contains(target))
      ) {
        return;
      }
      closeShapeMenu();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeShapeMenu();
      }
    };

    const handlePointerUpGlobal = () => {
      clearHoldTimer();
      // If the user dragged onto a shape option while holding, pick it immediately on release!
      if (openedByHoldRef.current && hoveredShape) {
        selectShape(hoveredShape);
      } else {
        openedByHoldRef.current = false;
      }
    };

    const handleDismiss = () => closeShapeMenu();

    window.addEventListener('pointerdown', handlePointerDownOutside);
    window.addEventListener('pointerup', handlePointerUpGlobal);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleDismiss, true);
    window.addEventListener('resize', handleDismiss);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDownOutside);
      window.removeEventListener('pointerup', handlePointerUpGlobal);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleDismiss, true);
      window.removeEventListener('resize', handleDismiss);
    };
  }, [shapeMenuPos, hoveredShape, clearHoldTimer, closeShapeMenu, selectShape]);

  const tools = [
    { type: ToolType.PEN, icon: <Pencil size={20} />, labelKey: 'pen' as const, key: 'B' },
    { type: ToolType.ERASER, icon: <Eraser size={20} />, labelKey: 'eraser' as const, key: 'E' },
    { type: ToolType.MIRROR, icon: <FlipHorizontal size={20} />, labelKey: 'mirror' as const, key: 'X' },
    {
      type: ToolType.LINE,
      icon:
        lineShape === 'square' ? (
          <Square size={19} />
        ) : lineShape === 'circle' ? (
          <Circle size={19} />
        ) : (
          <Minus size={20} className="-rotate-45" />
        ),
      labelKey: 'line' as const,
      key: 'L',
    },
    { type: ToolType.FILL, icon: <PaintBucket size={20} />, labelKey: 'fill' as const, key: 'F' },
    { type: ToolType.PICKER, icon: <Pipette size={20} />, labelKey: 'picker' as const, key: 'P' },
    { type: ToolType.GRADIENT, icon: <Blend size={20} />, labelKey: 'gradient' as const, key: 'G' },
    { type: ToolType.RULER, icon: <Ruler size={20} />, labelKey: 'ruler' as const, key: 'M' },
  ];

  const preventFocus = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
  };

  const brushSizeLabel = `${getTranslation(language, 'brushSizeLabel')} ${brushSize}px`;
  const decreaseLabel = language === 'en' ? 'Decrease brush size' : 'Уменьшить кисть';
  const increaseLabel = language === 'en' ? 'Increase brush size' : 'Увеличить кисть';
  const shapePickerHint = getTranslation(language, 'shapePickerTip');

  const shapeMenuNode =
    shapeMenuPos && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={shapeMenuRef}
            role="menu"
            aria-label={language === 'en' ? 'Choose shape' : 'Выберите фигуру'}
            className="fixed z-[9999] p-1.5 bg-slate-950/95 backdrop-blur-md border border-indigo-400/35 rounded-2xl shadow-2xl ring-1 ring-white/10 flex flex-col gap-1 min-w-[164px]"
            style={{ left: `${shapeMenuPos.x}px`, top: `${shapeMenuPos.y}px` }}
          >
            <div className="px-2 pt-0.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-white/10">
              {language === 'en' ? 'Shapes' : 'Фигуры'}
            </div>
            {shapeOptions.map((opt) => {
              const isSelected = lineShape === opt.id;
              const isHovered = hoveredShape === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="menuitem"
                  onPointerEnter={() => setHoveredShape(opt.id)}
                  onPointerLeave={() => setHoveredShape((prev) => (prev === opt.id ? null : prev))}
                  onClick={() => selectShape(opt.id)}
                  className={`
                    flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer text-left
                    ${
                      isSelected
                        ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                        : isHovered
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }
                  `}
                >
                  <span className="shrink-0 flex items-center justify-center w-5 h-5">
                    {opt.icon}
                  </span>
                  <span className="flex-1 whitespace-nowrap">{opt.label}</span>
                  {isSelected && (
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-200 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>,
          document.body
        )
      : null;

  return (
    <div className="flex flex-col gap-1.5 p-[6px] bg-slate-900/90 border border-white/10 rounded-2xl shadow-xl ring-1 ring-white/5 items-center w-full">
      {/* Strictly vertical stack so tools grow downward with zero horizontal scrolling */}
      <div className="flex flex-col gap-1.5 w-full items-center">
        {tools.map((tool) => {
          const isLineTool = tool.type === ToolType.LINE;
          const label = isLineTool ? activeShapeOption.label : getTranslation(language, tool.labelKey);
          const isActive = activeTool === tool.type;
          return (
            <button
              key={tool.type}
              ref={isLineTool ? lineButtonRef : undefined}
              type="button"
              onClick={() => {
                if (isLineTool && openedByHoldRef.current) {
                  // Hold already opened the menu; don't overwrite immediately
                  openedByHoldRef.current = false;
                  return;
                }
                setTool(tool.type);
              }}
              onPointerDown={(e) => {
                hideTooltip();
                if (isLineTool && e.button === 0) {
                  clearHoldTimer();
                  openedByHoldRef.current = false;
                  holdTimerRef.current = window.setTimeout(() => {
                    openedByHoldRef.current = true;
                    setTool(ToolType.LINE);
                    openShapeMenu();
                  }, SHAPE_HOLD_DELAY_MS);
                }
              }}
              onPointerUp={() => {
                if (isLineTool) {
                  clearHoldTimer();
                }
              }}
              onPointerCancel={() => {
                if (isLineTool) {
                  clearHoldTimer();
                }
              }}
              onContextMenu={(e) => {
                if (isLineTool) {
                  e.preventDefault();
                  clearHoldTimer();
                  openedByHoldRef.current = false;
                  setTool(ToolType.LINE);
                  openShapeMenu();
                }
              }}
              onMouseDown={(e) => {
                preventFocus(e);
                hideTooltip();
              }}
              onMouseEnter={(e) => {
                if (isLineTool && shapeMenuPos) return;
                showTooltip(
                  e.currentTarget,
                  label,
                  tool.key,
                  isLineTool ? shapePickerHint : undefined
                );
              }}
              onMouseLeave={() => {
                hideTooltip();
                if (isLineTool && !shapeMenuPos) {
                  clearHoldTimer();
                }
              }}
              onFocus={(e) => {
                if (isLineTool && shapeMenuPos) return;
                showTooltip(
                  e.currentTarget,
                  label,
                  tool.key,
                  isLineTool ? shapePickerHint : undefined
                );
              }}
              onBlur={hideTooltip}
              aria-label={`${label} (${tool.key})`}
              aria-haspopup={isLineTool ? 'menu' : undefined}
              aria-expanded={isLineTool ? Boolean(shapeMenuPos) : undefined}
              className={`
                relative w-[48px] h-[48px] shrink-0 rounded-xl transition-all duration-150 focus:outline-none cursor-pointer flex items-center justify-center select-none
                ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/30 ring-2 ring-indigo-400'
                    : 'bg-slate-800/80 text-slate-400 hover:bg-slate-700 hover:text-white border border-white/5'
                }
              `}
            >
              {tool.icon}
              {isLineTool && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-[5px] bottom-[5px] w-0 h-0 border-l-[5px] border-l-transparent border-b-[5px] border-b-current opacity-75"
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="w-full h-[1px] bg-white/10 my-0.5" />

      {/* Brush Size Controller */}
      <div
        className="flex flex-col items-center gap-1.5 py-0.5 w-full"
        onMouseEnter={(e) => showTooltip(e.currentTarget, brushSizeLabel)}
        onMouseLeave={hideTooltip}
      >
        <div className="flex items-center justify-center w-[48px] h-[30px] rounded-lg bg-slate-800 text-slate-200 font-pixel text-[11px] font-bold border border-white/10 shadow-inner">
          {brushSize}
        </div>
        <div className="flex items-center justify-between gap-1 w-[48px]">
          <button
            type="button"
            onClick={() => setBrushSize(Math.max(1, brushSize - 1))}
            onMouseDown={preventFocus}
            onMouseEnter={(e) => {
              e.stopPropagation();
              showTooltip(e.currentTarget, decreaseLabel);
            }}
            onMouseLeave={(e) => {
              e.stopPropagation();
              hideTooltip();
            }}
            aria-label={decreaseLabel}
            className="w-[22px] h-[24px] flex items-center justify-center bg-slate-800 hover:bg-slate-700 active:bg-slate-600 text-slate-300 hover:text-white rounded-md text-xs transition-colors cursor-pointer border border-white/5 font-bold"
          >
            -
          </button>
          <button
            type="button"
            onClick={() => setBrushSize(Math.min(10, brushSize + 1))}
            onMouseDown={preventFocus}
            onMouseEnter={(e) => {
              e.stopPropagation();
              showTooltip(e.currentTarget, increaseLabel);
            }}
            onMouseLeave={(e) => {
              e.stopPropagation();
              hideTooltip();
            }}
            aria-label={increaseLabel}
            className="w-[22px] h-[24px] flex items-center justify-center bg-slate-800 hover:bg-slate-700 active:bg-slate-600 text-slate-300 hover:text-white rounded-md text-xs transition-colors cursor-pointer border border-white/5 font-bold"
          >
            +
          </button>
        </div>
      </div>

      {tooltipNode}
      {shapeMenuNode}
    </div>
  );
};
