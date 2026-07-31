export type WatermarkStrategy = 'rotation' | 'color' | 'repeat';
export type WatermarkDensity = 'tile' | 'single';

export interface WatermarkAddConfig {
  enabled: boolean;
  text: string;
  opacity: number;
  angle: number;
  fontSize: number;
  color: string; // hex, e.g. #999999
  density: WatermarkDensity;
}

export interface Pdf2MdConfig {
  ignoreWatermark: boolean;
  watermarkStrategies: WatermarkStrategy[];
  colorThreshold: number;
  rotationThresholdDeg: number;
  repeatMinPagesRatio: number;
}

export interface Md2PdfConfig {
  pageSize: string;
  margin: string;
  theme: string;
  watermark: WatermarkAddConfig;
}

export interface AppConfig {
  pdf2md: Pdf2MdConfig;
  md2pdf: Md2PdfConfig;
}

export const defaultConfig: AppConfig = {
  pdf2md: {
    ignoreWatermark: true,
    watermarkStrategies: ['rotation', 'color', 'repeat'],
    colorThreshold: 0.85,
    rotationThresholdDeg: 5,
    repeatMinPagesRatio: 0.8,
  },
  md2pdf: {
    pageSize: 'A4',
    margin: '20mm',
    theme: 'github',
    watermark: {
      enabled: true,
      text: 'CONFIDENTIAL',
      opacity: 0.15,
      angle: 45,
      fontSize: 48,
      color: '#999999',
      density: 'tile',
    },
  },
};

function deepMerge<T>(base: T, patch: Partial<T>): T {
  if (typeof base !== 'object' || base === null) return (patch as T) ?? base;
  const out: any = Array.isArray(base) ? [...(base as any)] : { ...base };
  for (const k of Object.keys(patch ?? {})) {
    const key = k as keyof T;
    const bv = (base as any)[key];
    const pv = (patch as any)[key];
    if (pv && typeof pv === 'object' && !Array.isArray(pv) && typeof bv === 'object' && !Array.isArray(bv)) {
      out[key] = deepMerge(bv, pv);
    } else if (pv !== undefined) {
      out[key] = pv;
    }
  }
  return out;
}

export async function loadConfig(pathArg?: string): Promise<AppConfig> {
  let cfg: AppConfig = JSON.parse(JSON.stringify(defaultConfig));
  if (pathArg) {
    const { readFile } = await import('fs/promises');
    const raw = await readFile(pathArg, 'utf8');
    const user = JSON.parse(raw);
    cfg = deepMerge(cfg, user);
  }
  return cfg;
}
