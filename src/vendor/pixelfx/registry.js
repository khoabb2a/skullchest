// Các hiệu ứng pixelfx mà game dùng. Thêm hiệu ứng mới: import ở đây và thêm vào EFFECTS.
import * as smallExplosion from "./fx/explosions/small-explosion.js";
import * as barrelExplosion from "./fx/explosions/barrel-explosion.js";
import * as splash from "./fx/water/splash.js";
import * as muzzleShotgun from "./fx/projectiles/muzzle-shotgun.js";

export const EFFECTS = {
  explosion: smallExplosion,
  bigExplosion: barrelExplosion,
  splash,
  muzzle: muzzleShotgun,
};
