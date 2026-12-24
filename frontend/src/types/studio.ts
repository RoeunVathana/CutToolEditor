import type { EditorState, ExportSnapshot } from './editor';

export type Unit = 'px' | 'in' | 'mm';

export type ProjectMode = 'design' | 'video' | 'audio' | 'template' | 'drama';

export type UserRole = 'owner' | 'editor' | 'reviewer' | 'viewer';

export type ProjectStatus =
  | 'draft'
  | 'editing'
  | 'in_review'
  | 'changes_requested'
  | 'approved'
  | 'exporting'
  | 'completed'
  | 'archived'
  | 'deleted';

export type ToolId =
  | 'select'
  | 'hand'
  | 'zoom'
  | 'text'
  | 'image'
  | 'shape'
  | 'pen'
  | 'object-edit'
  | 'adjust'
  | 'comment';

export type LayerType = 'text' | 'image' | 'shape';

export type ShapeKind = 'rect' | 'circle' | 'pill' | 'badge' | 'triangle' | 'star' | 'line' | 'path';

export type TemplateFieldKey =
  | 'none'
  | 'productName'
  | 'price'
  | 'description'
  | 'photo'
  | 'logo'
  | 'cta';

export interface ImageFilters {
  preset: 'none' | 'warm' | 'cool' | 'vivid' | 'studio' | 'bw';
  intensity: number; // 0-100
  exposure: number; // -50 to 50
  contrast: number; // -50 to 50
  temperature: number; // -50 to 50
  saturation: number; // -50 to 50
  sharpness: number; // 0 to 100
  preserveProductColors: boolean;
}

export interface ObjectEditRecord {
  id: string;
  target: 'person' | 'product' | 'background' | 'logo';
  subTarget?: 'face' | 'hair' | 'body' | 'background-replace';
  mode: string;
  instruction: string;
  strength: number;
  appliedFilterCss?: string;
  backgroundOverride?: string;
  aiNote?: string;
  enabled: boolean;
}

export type ImageMaskShape =
  | 'none'
  | 'circle'
  | 'arch'
  | 'hexagon'
  | 'star'
  | 'heart'
  | 'diamond'
  | 'pill';

export type LayerBlendMode = 'normal' | 'multiply' | 'screen' | 'overlay' | 'soft-light';

export interface CanvasLayer {
  id: string;
  name: string;
  type: LayerType;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  flipX?: boolean;
  flipY?: boolean;
  shadow?: 'none' | 'soft' | 'elevated' | 'glow';
  blendMode?: LayerBlendMode;
  blurPx?: number;
  borderColor?: string;
  borderWidth?: number;
  opacity: number; // 0-1
  visible: boolean;
  locked: boolean;
  groupId?: string;
  // Template metadata
  isTemplateField?: boolean;
  fieldKey?: TemplateFieldKey;
  requiredField?: boolean;
  maxChars?: number;
  // Text props
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  fontStyle?: 'normal' | 'italic';
  textAlign?: 'left' | 'center' | 'right';
  lineHeight?: number;
  letterSpacing?: number;
  textTransform?: 'none' | 'uppercase' | 'capitalize';
  color?: string;
  textShadow?: boolean;
  textEffect?: 'none' | 'shadow' | 'neon' | 'outline' | 'gradient' | 'pill' | 'retro';
  textGradient?: string;
  textBgColor?: string;
  textStrokeColor?: string;
  // Image props
  src?: string;
  originalSrc?: string;
  fit?: 'cover' | 'contain';
  maskShape?: ImageMaskShape;
  cornerRadius?: number;
  filters?: ImageFilters;
  objectEdits?: ObjectEditRecord[];
  // Shape props
  shapeKind?: ShapeKind;
  fill?: string;
  fillGradient?: string;
  stroke?: string;
  strokeWidth?: number;
  // Pen path (optional SVG path data inside bounding box)
  pathData?: string;
}

export type SlideTransitionType = 'none' | 'fade' | 'slide' | 'dissolve' | 'zoom' | 'flip' | 'wipe';

export interface DesignPage {
  id: string;
  name: string;
  background: string;
  layers: CanvasLayer[];
  /** Optional presentation speaker notes for Canva-style slide decks */
  notes?: string;
  /** Optional slide-to-slide transition in Present slideshow mode */
  transition?: SlideTransitionType;
  /** Optional auto-advance duration (seconds) in Present mode */
  durationSec?: number;
}

export type ClipTransition =
  | 'none'
  | 'fade'
  | 'dissolve'
  | 'flash'
  | 'black-flash'
  | 'light-leak'
  | 'zoom'
  | 'zoom-out'
  | 'zoom-blur'
  | 'whip-pan-l'
  | 'whip-pan-r'
  | 'camera-shake'
  | 'slide'
  | 'slide-right'
  | 'slide-up'
  | 'slide-down'
  | 'wipe'
  | 'wipe-up'
  | 'split-open'
  | 'iris-open'
  | 'diamond-wipe'
  | 'spin'
  | 'swirl-in'
  | 'flip-x'
  | 'flip-y'
  | 'tilt-drop'
  | 'blur'
  | 'glitch'
  | 'bounce-pop'
  | 'film-burn'
  | 'rgb-split';

export type TransitionEasing = 'smooth' | 'bounce' | 'snappy' | 'linear';
export type OverlayAnimation = 'none' | 'fade' | 'pop' | 'slide-up' | 'slide-left' | 'credits-roll';
export type VideoAspectRatio = '9:16' | '16:9' | '1:1' | '4:5';
export type ClipMotion = 'none' | 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right';

export type OverlayPlacement =
  | 'top'
  | 'center'
  | 'bottom'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right';

export interface ClipKeyframe {
  id: string;
  /** Time offset in seconds from clip.startSec (0 .. clip.durationSec) */
  timeSec: number;
  /** Scale multiplier (1 = 100%, 0.3..3.0) */
  scale: number;
  /** Horizontal shift in percent of stage width (-60..60) */
  xPercent: number;
  /** Vertical shift in percent of stage height (-60..60) */
  yPercent: number;
  /** Rotation in degrees (-180..180) */
  rotationDeg: number;
  /** Opacity 0..1 */
  opacity: number;
  easing?: TransitionEasing;
}

export interface ClipColorAdjust {
  brightness: number; // -50 .. 50
  contrast: number; // -50 .. 50
  saturation: number; // -60 .. 60
  warmth: number; // -40 .. 40
  vignette: number; // 0 .. 80
}

export interface TimelineMarker {
  id: string;
  timeSec: number;
  label: string;
  color: string;
}

export type VideoCanvasBgMode = 'default' | 'blur' | 'solid' | 'gradient';

export interface VideoClip {
  id: string;
  name: string;
  track: 'video' | 'overlay' | 'text' | 'caption' | 'audio' | 'sfx';
  startSec: number;
  durationSec: number;
  sourceStartSec?: number;
  sourceDurationSec?: number;
  transition?: ClipTransition;
  outTransition?: ClipTransition;
  transitionDurationSec?: number;
  transitionEasing?: TransitionEasing;
  motion?: ClipMotion;
  isFrozen?: boolean;
  isReversed?: boolean;
  color: string;
  label: string;
  speed?: number;
  volume?: number;
  fadeInSec?: number;
  fadeOutSec?: number;
  muted?: boolean;
  solo?: boolean;
  thumbnailSrc?: string;
  mediaUrl?: string;
  videoFit?: 'contain' | 'cover';
  videoScale?: number;
  videoOffsetXPercent?: number;
  videoOffsetYPercent?: number;
  flipX?: boolean;
  flipY?: boolean;
  rotateDeg?: number;
  colorAdjust?: ClipColorAdjust;
  /** CapCut-style timeline keyframes for Scale, Position, Rotation & Opacity */
  keyframes?: ClipKeyframe[];
  /** Image/Sticker/QR Picture-in-Picture overlay source on the text/overlay track */
  overlaySrc?: string;
  overlayPlacement?: OverlayPlacement;
  /** Free center-anchored horizontal position on the Video Monitor (5..95%) */
  overlayXPercent?: number;
  /** Free center-anchored vertical position on the Video Monitor (5..95%) */
  overlayYPercent?: number;
  overlayScale?: number;
  overlayFontFamily?: string;
  overlayColor?: string;
  /** Animation style for Text, Sticker, QR, or Scrolling Cinema Credits overlays */
  overlayAnimation?: OverlayAnimation;
  /** Multi-line Credits roll content when overlayAnimation === 'credits-roll' */
  creditsLines?: string[];
}

export interface MediaAsset {
  id: string;
  kind: 'image' | 'video' | 'audio';
  name: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  uploadedAt: string;
}

export interface BrandKit {
  name: string;
  colors: string[];
  primaryFont: string;
  secondaryFont: string;
  logoText: string;
}

export interface HistoryCheckpoint {
  id: string;
  label: string;
  timestamp: string;
  pages: DesignPage[];
}

export interface CommentPin {
  id: string;
  x: number;
  y: number;
  author: string;
  text: string;
  resolved: boolean;
  createdAt: string;
}

export interface StudioProject {
  id: string;
  name: string;
  mode: ProjectMode;
  status?: ProjectStatus;
  deletedAt?: string;
  folder?: string;
  width: number;
  height: number;
  unit: Unit;
  category: string;
  formatLabel: string;
  fps?: number;
  /** Custom user-defined video/audio length in seconds (e.g. 60 = 1 min, 300 = 5 min). */
  targetDurationSec?: number;
  isFavorite?: boolean;
  isTemplate?: boolean;
  templateId?: string;
  pages: DesignPage[];
  videoClips: VideoClip[];
  mediaAssets?: MediaAsset[];
  editorState?: EditorState;
  exportHistory?: ExportSnapshot[];
  brandKit: BrandKit;
  checkpoints: HistoryCheckpoint[];
  comments: CommentPin[];
  updatedAt: string;
  createdAt: string;
}

export interface FormatPreset {
  id: string;
  name: string;
  category: string;
  width: number;
  height: number;
  unit: Unit;
  mode: ProjectMode;
  description: string;
}

export interface TemplateItem {
  id: string;
  name: string;
  category: 'Product Card' | 'Catalog' | 'Social Post' | 'Flyer' | 'Ad Banner' | 'Video Ad';
  style: 'Minimal' | 'Bold' | 'Editorial' | 'Studio';
  popularity: number;
  formatLabel: string;
  width: number;
  height: number;
  mode: ProjectMode;
  accentColor: string;
  description: string;
  pages: DesignPage[];
  videoClips?: VideoClip[];
}

export interface PreflightIssue {
  id: string;
  severity: 'error' | 'warning';
  message: string;
  pageId: string;
  layerId?: string;
  fixHint: string;
}
