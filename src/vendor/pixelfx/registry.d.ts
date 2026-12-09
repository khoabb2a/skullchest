import type { FxModule } from "./core/index.js";
export type EffectName = "explosion" | "bigExplosion" | "splash" | "muzzle";
export const EFFECTS: Record<EffectName, FxModule>;
