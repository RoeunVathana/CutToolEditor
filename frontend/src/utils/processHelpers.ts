import type { CanvasLayer } from '../types/studio';

export type LayerStylePayload = Partial<
  Pick<
    CanvasLayer,
    | 'opacity'
    | 'shadow'
    | 'borderColor'
    | 'borderWidth'
    | 'cornerRadius'
    | 'fontFamily'
    | 'fontSize'
    | 'fontWeight'
    | 'fontStyle'
    | 'textAlign'
    | 'lineHeight'
    | 'letterSpacing'
    | 'textTransform'
    | 'color'
    | 'textEffect'
    | 'textGradient'
    | 'textBgColor'
    | 'textStrokeColor'
    | 'fill'
    | 'stroke'
    | 'strokeWidth'
    | 'filters'
  >
>;

export interface ReusableComponentItem {
  id: string;
  name: string;
  category: 'Button' | 'Badge' | 'Price' | 'Card' | 'Custom';
  layer: Omit<CanvasLayer, 'id' | 'x' | 'y'>;
}

export const STARTER_COMPONENTS: ReusableComponentItem[] = [
  {
    id: 'comp-cta-btn',
    name: 'Shop Now CTA Button',
    category: 'Button',
    layer: {
      name: 'Shop Now CTA',
      type: 'text',
      width: 210,
      height: 52,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      text: 'SHOP NOW →',
      fontFamily: 'Space Grotesk, sans-serif',
      fontSize: 18,
      fontWeight: 800,
      textAlign: 'center',
      lineHeight: 1.2,
      letterSpacing: 1.2,
      textTransform: 'uppercase',
      color: '#06110B',
      textEffect: 'pill',
      textBgColor: '#9AF2C1',
      isTemplateField: true,
      fieldKey: 'cta',
    },
  },
  {
    id: 'comp-sale-badge',
    name: '50% OFF Promo Badge',
    category: 'Badge',
    layer: {
      name: 'Sale Badge',
      type: 'text',
      width: 150,
      height: 44,
      rotation: -6,
      opacity: 1,
      visible: true,
      locked: false,
      text: '50% OFF',
      fontFamily: 'Bebas Neue, sans-serif',
      fontSize: 26,
      fontWeight: 700,
      textAlign: 'center',
      lineHeight: 1.1,
      letterSpacing: 2,
      color: '#FFFFFF',
      textEffect: 'pill',
      textBgColor: '#EF4444',
    },
  },
  {
    id: 'comp-price-tag',
    name: 'Studio Price Tag',
    category: 'Price',
    layer: {
      name: 'Price Tag',
      type: 'text',
      width: 180,
      height: 54,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      text: '$49.00',
      fontFamily: 'JetBrains Mono, monospace',
      fontSize: 34,
      fontWeight: 700,
      textAlign: 'left',
      lineHeight: 1.2,
      color: '#0F172A',
      textEffect: 'shadow',
      isTemplateField: true,
      fieldKey: 'price',
    },
  },
  {
    id: 'comp-glass-card',
    name: 'Frosted Accent Card',
    category: 'Card',
    layer: {
      name: 'Accent Card',
      type: 'shape',
      shapeKind: 'rect',
      width: 320,
      height: 180,
      rotation: 0,
      opacity: 0.94,
      visible: true,
      locked: false,
      fill: '#131925',
      stroke: '#9AF2C1',
      strokeWidth: 2,
      cornerRadius: 20,
      shadow: 'elevated',
    },
  },
];

export function groupSelectedLayers(
  layers: CanvasLayer[],
  selectedIds: string[],
  groupId = `grp-${Date.now()}`
): { layers: CanvasLayer[]; groupId: string | null } {
  if (selectedIds.length < 2) return { layers, groupId: null };
  const set = new Set(selectedIds);
  return {
    groupId,
    layers: layers.map((l) => (set.has(l.id) ? { ...l, groupId } : l)),
  };
}

export function ungroupSelectedLayers(
  layers: CanvasLayer[],
  selectedIds: string[]
): CanvasLayer[] {
  const targetGroups = new Set(
    layers.filter((l) => selectedIds.includes(l.id) && l.groupId).map((l) => l.groupId!)
  );
  if (targetGroups.size === 0) return layers;
  return layers.map((l) =>
    l.groupId && targetGroups.has(l.groupId) ? { ...l, groupId: undefined } : l
  );
}

export function getGroupMemberIds(layers: CanvasLayer[], layerId: string): string[] {
  const target = layers.find((l) => l.id === layerId);
  if (!target) return [];
  if (!target.groupId) return [layerId];
  return layers.filter((l) => l.groupId === target.groupId).map((l) => l.id);
}

export function extractLayerStyle(layer: CanvasLayer): LayerStylePayload {
  const base: LayerStylePayload = {
    opacity: layer.opacity,
    shadow: layer.shadow,
    borderColor: layer.borderColor,
    borderWidth: layer.borderWidth,
    cornerRadius: layer.cornerRadius,
  };
  if (layer.type === 'text') {
    return {
      ...base,
      fontFamily: layer.fontFamily,
      fontSize: layer.fontSize,
      fontWeight: layer.fontWeight,
      fontStyle: layer.fontStyle,
      textAlign: layer.textAlign,
      lineHeight: layer.lineHeight,
      letterSpacing: layer.letterSpacing,
      textTransform: layer.textTransform,
      color: layer.color,
      textEffect: layer.textEffect,
      textGradient: layer.textGradient,
      textBgColor: layer.textBgColor,
      textStrokeColor: layer.textStrokeColor,
    };
  }
  if (layer.type === 'shape') {
    return {
      ...base,
      fill: layer.fill,
      stroke: layer.stroke,
      strokeWidth: layer.strokeWidth,
    };
  }
  return {
    ...base,
    filters: layer.filters ? { ...layer.filters } : undefined,
  };
}

export function applyStyleToLayer(
  target: CanvasLayer,
  style: LayerStylePayload
): Partial<CanvasLayer> {
  const patch: Partial<CanvasLayer> = {
    opacity: style.opacity ?? target.opacity,
    shadow: style.shadow ?? target.shadow,
    cornerRadius: style.cornerRadius ?? target.cornerRadius,
  };
  if (target.type === 'text') {
    if (style.fontFamily !== undefined) patch.fontFamily = style.fontFamily;
    if (style.fontSize !== undefined) patch.fontSize = style.fontSize;
    if (style.fontWeight !== undefined) patch.fontWeight = style.fontWeight;
    if (style.fontStyle !== undefined) patch.fontStyle = style.fontStyle;
    if (style.textAlign !== undefined) patch.textAlign = style.textAlign;
    if (style.lineHeight !== undefined) patch.lineHeight = style.lineHeight;
    if (style.letterSpacing !== undefined) patch.letterSpacing = style.letterSpacing;
    if (style.textTransform !== undefined) patch.textTransform = style.textTransform;
    if (style.color !== undefined) patch.color = style.color;
    if (style.textEffect !== undefined) patch.textEffect = style.textEffect;
    if (style.textGradient !== undefined) patch.textGradient = style.textGradient;
    if (style.textBgColor !== undefined) patch.textBgColor = style.textBgColor;
    if (style.textStrokeColor !== undefined) patch.textStrokeColor = style.textStrokeColor;
  } else if (target.type === 'shape') {
    if (style.fill !== undefined) patch.fill = style.fill;
    if (style.stroke !== undefined) patch.stroke = style.stroke;
    if (style.strokeWidth !== undefined) patch.strokeWidth = style.strokeWidth;
  } else if (target.type === 'image') {
    if (style.borderColor !== undefined) patch.borderColor = style.borderColor;
    if (style.borderWidth !== undefined) patch.borderWidth = style.borderWidth;
    if (style.filters !== undefined) patch.filters = { ...style.filters };
  }
  return patch;
}

/**
 * Generates an automatic safe fix patch for a Preflight issue (overflow text, missing required text, or out-of-bounds).
 */
export function buildAutoFixPatch(
  layer: CanvasLayer,
  canvasWidth: number,
  canvasHeight: number,
  issueMessage: string
): Partial<CanvasLayer> {
  const msg = issueMessage.toLowerCase();
  if (msg.includes('required') && layer.type === 'text') {
    return { text: layer.name || 'Product Detail' };
  }
  if (msg.includes('overflow') && layer.type === 'text') {
    return {
      height: Math.min(canvasHeight - 24, Math.round(layer.height * 1.45) + 24),
      width: Math.min(canvasWidth - 48, Math.round(layer.width * 1.15)),
    };
  }
  // Safe margin / out-of-bounds auto-fix
  const clampedW = Math.min(layer.width, canvasWidth - 32);
  const clampedH = Math.min(layer.height, canvasHeight - 32);
  const nextX = Math.max(16, Math.min(canvasWidth - clampedW - 16, layer.x));
  const nextY = Math.max(16, Math.min(canvasHeight - clampedH - 16, layer.y));
  return { x: nextX, y: nextY, width: clampedW, height: clampedH };
}
