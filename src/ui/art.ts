// Tự sinh bởi tools/art-index.mjs (npm run art, npm run art3d) — đừng sửa tay.
// Ảnh pixel cho giao diện 2D; Vite gắn hash vào tên file khi build.
import bForge from "../art/b-forge.png";
import bLighthouse from "../art/b-lighthouse.png";
import bMarket from "../art/b-market.png";
import bShipyard from "../art/b-shipyard.png";
import bTavern from "../art/b-tavern.png";
import bVault from "../art/b-vault.png";
import crewCarpenter from "../art/crew-carpenter.png";
import crewCook from "../art/crew-cook.png";
import crewGunner from "../art/crew-gunner.png";
import crewLookout from "../art/crew-lookout.png";
import crewNavigator from "../art/crew-navigator.png";
import crewParrot from "../art/crew-parrot.png";
import crewQuartermaster from "../art/crew-quartermaster.png";
import crewSurgeon from "../art/crew-surgeon.png";
import gAnchor from "../art/g-anchor.png";
import gBowFigure from "../art/g-bow-figure.png";
import gBowRam from "../art/g-bow-ram.png";
import gCannonBronze from "../art/g-cannon-bronze.png";
import gCannonDouble from "../art/g-cannon-double.png";
import gCannonIron from "../art/g-cannon-iron.png";
import gCannonStorm from "../art/g-cannon-storm.png";
import gHullIron from "../art/g-hull-iron.png";
import gHullWood from "../art/g-hull-wood.png";
import gSailCanvas from "../art/g-sail-canvas.png";
import gSailGold from "../art/g-sail-gold.png";
import gSailRed from "../art/g-sail-red.png";
import gSailSkull from "../art/g-sail-skull.png";
import gSpyglass from "../art/g-spyglass.png";
import gWheelBrass from "../art/g-wheel-brass.png";
import gWheelWood from "../art/g-wheel-wood.png";
import home from "../art/home.png";
import iChestCursed from "../art/i-chest-cursed.png";
import iChestGold from "../art/i-chest-gold.png";
import iChestIron from "../art/i-chest-iron.png";
import iChestWood from "../art/i-chest-wood.png";
import iCoconut from "../art/i-coconut.png";
import iFur from "../art/i-fur.png";
import iGemBlue from "../art/i-gem-blue.png";
import iGemPurple from "../art/i-gem-purple.png";
import iIvory from "../art/i-ivory.png";
import iMap from "../art/i-map.png";
import iPearls from "../art/i-pearls.png";
import iRum from "../art/i-rum.png";
import iScrap from "../art/i-scrap.png";
import iSilk from "../art/i-silk.png";
import iSpice from "../art/i-spice.png";
import iTea from "../art/i-tea.png";
import region11 from "../art/region-1-1.png";
import region12 from "../art/region-1-2.png";
import region13 from "../art/region-1-3.png";
import region21 from "../art/region-2-1.png";
import shipBrig1 from "../art/ship-brig-1.png";
import shipBrig2 from "../art/ship-brig-2.png";
import shipBrig3 from "../art/ship-brig-3.png";
import shipBrig4 from "../art/ship-brig-4.png";
import shipBrigBone from "../art/ship-brig-bone.png";
import shipBrigCrimson from "../art/ship-brig-crimson.png";
import shipBrigEmerald from "../art/ship-brig-emerald.png";
import shipBrigGold from "../art/ship-brig-gold.png";
import shipBrigIce from "../art/ship-brig-ice.png";
import shipBrigNeon from "../art/ship-brig-neon.png";
import shipBrigNight from "../art/ship-brig-night.png";
import shipFrigate1 from "../art/ship-frigate-1.png";
import shipFrigate2 from "../art/ship-frigate-2.png";
import shipFrigate3 from "../art/ship-frigate-3.png";
import shipFrigate4 from "../art/ship-frigate-4.png";
import shipFrigateBone from "../art/ship-frigate-bone.png";
import shipFrigateCrimson from "../art/ship-frigate-crimson.png";
import shipFrigateEmerald from "../art/ship-frigate-emerald.png";
import shipFrigateGold from "../art/ship-frigate-gold.png";
import shipFrigateIce from "../art/ship-frigate-ice.png";
import shipFrigateNeon from "../art/ship-frigate-neon.png";
import shipFrigateNight from "../art/ship-frigate-night.png";
import shipJunk1 from "../art/ship-junk-1.png";
import shipJunk2 from "../art/ship-junk-2.png";
import shipJunk3 from "../art/ship-junk-3.png";
import shipJunk4 from "../art/ship-junk-4.png";
import shipJunkBone from "../art/ship-junk-bone.png";
import shipJunkCrimson from "../art/ship-junk-crimson.png";
import shipJunkEmerald from "../art/ship-junk-emerald.png";
import shipJunkGold from "../art/ship-junk-gold.png";
import shipJunkIce from "../art/ship-junk-ice.png";
import shipJunkNeon from "../art/ship-junk-neon.png";
import shipJunkNight from "../art/ship-junk-night.png";
import shipSloop1 from "../art/ship-sloop-1.png";
import shipSloop2 from "../art/ship-sloop-2.png";
import shipSloop3 from "../art/ship-sloop-3.png";
import shipSloop4 from "../art/ship-sloop-4.png";
import shipSloopBone from "../art/ship-sloop-bone.png";
import shipSloopCrimson from "../art/ship-sloop-crimson.png";
import shipSloopEmerald from "../art/ship-sloop-emerald.png";
import shipSloopGold from "../art/ship-sloop-gold.png";
import shipSloopIce from "../art/ship-sloop-ice.png";
import shipSloopNeon from "../art/ship-sloop-neon.png";
import shipSloopNight from "../art/ship-sloop-night.png";
import splash from "../art/splash.png";
import world from "../art/world.png";

export interface ArtInfo {
  src: string;
  /** Kích thước ảnh (pixel nghệ thuật). */
  w: number;
  h: number;
}

export const ART = {
  "b-forge": { src: bForge, w: 62, h: 73 },
  "b-lighthouse": { src: bLighthouse, w: 65, h: 63 },
  "b-market": { src: bMarket, w: 62, h: 74 },
  "b-shipyard": { src: bShipyard, w: 68, h: 68 },
  "b-tavern": { src: bTavern, w: 62, h: 66 },
  "b-vault": { src: bVault, w: 62, h: 66 },
  "crew-carpenter": { src: crewCarpenter, w: 109, h: 105 },
  "crew-cook": { src: crewCook, w: 107, h: 105 },
  "crew-gunner": { src: crewGunner, w: 109, h: 105 },
  "crew-lookout": { src: crewLookout, w: 106, h: 108 },
  "crew-navigator": { src: crewNavigator, w: 102, h: 105 },
  "crew-parrot": { src: crewParrot, w: 102, h: 106 },
  "crew-quartermaster": { src: crewQuartermaster, w: 109, h: 105 },
  "crew-surgeon": { src: crewSurgeon, w: 92, h: 106 },
  "g-anchor": { src: gAnchor, w: 47, h: 53 },
  "g-bow-figure": { src: gBowFigure, w: 38, h: 52 },
  "g-bow-ram": { src: gBowRam, w: 55, h: 36 },
  "g-cannon-bronze": { src: gCannonBronze, w: 39, h: 28 },
  "g-cannon-double": { src: gCannonDouble, w: 45, h: 28 },
  "g-cannon-iron": { src: gCannonIron, w: 45, h: 28 },
  "g-cannon-storm": { src: gCannonStorm, w: 45, h: 49 },
  "g-hull-iron": { src: gHullIron, w: 49, h: 51 },
  "g-hull-wood": { src: gHullWood, w: 49, h: 51 },
  "g-sail-canvas": { src: gSailCanvas, w: 46, h: 59 },
  "g-sail-gold": { src: gSailGold, w: 46, h: 59 },
  "g-sail-red": { src: gSailRed, w: 46, h: 59 },
  "g-sail-skull": { src: gSailSkull, w: 46, h: 59 },
  "g-spyglass": { src: gSpyglass, w: 46, h: 34 },
  "g-wheel-brass": { src: gWheelBrass, w: 42, h: 58 },
  "g-wheel-wood": { src: gWheelWood, w: 42, h: 58 },
  "home": { src: home, w: 615, h: 283 },
  "i-chest-cursed": { src: iChestCursed, w: 60, h: 49 },
  "i-chest-gold": { src: iChestGold, w: 54, h: 49 },
  "i-chest-iron": { src: iChestIron, w: 55, h: 47 },
  "i-chest-wood": { src: iChestWood, w: 57, h: 46 },
  "i-coconut": { src: iCoconut, w: 61, h: 42 },
  "i-fur": { src: iFur, w: 66, h: 45 },
  "i-gem-blue": { src: iGemBlue, w: 50, h: 50 },
  "i-gem-purple": { src: iGemPurple, w: 49, h: 45 },
  "i-ivory": { src: iIvory, w: 54, h: 44 },
  "i-map": { src: iMap, w: 66, h: 41 },
  "i-pearls": { src: iPearls, w: 52, h: 46 },
  "i-rum": { src: iRum, w: 43, h: 50 },
  "i-scrap": { src: iScrap, w: 60, h: 44 },
  "i-silk": { src: iSilk, w: 60, h: 49 },
  "i-spice": { src: iSpice, w: 49, h: 48 },
  "i-tea": { src: iTea, w: 51, h: 49 },
  "region-1-1": { src: region11, w: 591, h: 295 },
  "region-1-2": { src: region12, w: 591, h: 295 },
  "region-1-3": { src: region13, w: 591, h: 295 },
  "region-2-1": { src: region21, w: 591, h: 295 },
  "ship-brig-1": { src: shipBrig1, w: 176, h: 116 },
  "ship-brig-2": { src: shipBrig2, w: 176, h: 116 },
  "ship-brig-3": { src: shipBrig3, w: 176, h: 116 },
  "ship-brig-4": { src: shipBrig4, w: 176, h: 116 },
  "ship-brig-bone": { src: shipBrigBone, w: 176, h: 116 },
  "ship-brig-crimson": { src: shipBrigCrimson, w: 176, h: 116 },
  "ship-brig-emerald": { src: shipBrigEmerald, w: 176, h: 116 },
  "ship-brig-gold": { src: shipBrigGold, w: 176, h: 116 },
  "ship-brig-ice": { src: shipBrigIce, w: 176, h: 116 },
  "ship-brig-neon": { src: shipBrigNeon, w: 176, h: 116 },
  "ship-brig-night": { src: shipBrigNight, w: 176, h: 116 },
  "ship-frigate-1": { src: shipFrigate1, w: 176, h: 116 },
  "ship-frigate-2": { src: shipFrigate2, w: 176, h: 116 },
  "ship-frigate-3": { src: shipFrigate3, w: 176, h: 116 },
  "ship-frigate-4": { src: shipFrigate4, w: 176, h: 116 },
  "ship-frigate-bone": { src: shipFrigateBone, w: 176, h: 116 },
  "ship-frigate-crimson": { src: shipFrigateCrimson, w: 176, h: 116 },
  "ship-frigate-emerald": { src: shipFrigateEmerald, w: 176, h: 116 },
  "ship-frigate-gold": { src: shipFrigateGold, w: 176, h: 116 },
  "ship-frigate-ice": { src: shipFrigateIce, w: 176, h: 116 },
  "ship-frigate-neon": { src: shipFrigateNeon, w: 176, h: 116 },
  "ship-frigate-night": { src: shipFrigateNight, w: 176, h: 116 },
  "ship-junk-1": { src: shipJunk1, w: 176, h: 116 },
  "ship-junk-2": { src: shipJunk2, w: 176, h: 116 },
  "ship-junk-3": { src: shipJunk3, w: 176, h: 116 },
  "ship-junk-4": { src: shipJunk4, w: 176, h: 116 },
  "ship-junk-bone": { src: shipJunkBone, w: 176, h: 116 },
  "ship-junk-crimson": { src: shipJunkCrimson, w: 176, h: 116 },
  "ship-junk-emerald": { src: shipJunkEmerald, w: 176, h: 116 },
  "ship-junk-gold": { src: shipJunkGold, w: 176, h: 116 },
  "ship-junk-ice": { src: shipJunkIce, w: 176, h: 116 },
  "ship-junk-neon": { src: shipJunkNeon, w: 176, h: 116 },
  "ship-junk-night": { src: shipJunkNight, w: 176, h: 116 },
  "ship-sloop-1": { src: shipSloop1, w: 176, h: 116 },
  "ship-sloop-2": { src: shipSloop2, w: 176, h: 116 },
  "ship-sloop-3": { src: shipSloop3, w: 176, h: 116 },
  "ship-sloop-4": { src: shipSloop4, w: 176, h: 116 },
  "ship-sloop-bone": { src: shipSloopBone, w: 176, h: 116 },
  "ship-sloop-crimson": { src: shipSloopCrimson, w: 176, h: 116 },
  "ship-sloop-emerald": { src: shipSloopEmerald, w: 176, h: 116 },
  "ship-sloop-gold": { src: shipSloopGold, w: 176, h: 116 },
  "ship-sloop-ice": { src: shipSloopIce, w: 176, h: 116 },
  "ship-sloop-neon": { src: shipSloopNeon, w: 176, h: 116 },
  "ship-sloop-night": { src: shipSloopNight, w: 176, h: 116 },
  "splash": { src: splash, w: 615, h: 283 },
  "world": { src: world, w: 591, h: 295 },
} satisfies Record<string, ArtInfo>;

export type ArtName = keyof typeof ART;
