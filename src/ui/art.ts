// Tự sinh bởi tools/art.mjs (npm run art) — đừng sửa tay.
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
import hullBrig from "../art/hull-brig.png";
import hullGalleon from "../art/hull-galleon.png";
import hullSloop from "../art/hull-sloop.png";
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
import splash from "../art/splash.png";
import world from "../art/world.png";

export interface ArtInfo {
  src: string;
  /** Kích thước ảnh (pixel nghệ thuật, sau khi hạ lưới). */
  w: number;
  h: number;
}

export const ART = {
  "b-forge": { src: bForge, w: 69, h: 64 },
  "b-lighthouse": { src: bLighthouse, w: 58, h: 73 },
  "b-market": { src: bMarket, w: 66, h: 55 },
  "b-shipyard": { src: bShipyard, w: 74, h: 66 },
  "b-tavern": { src: bTavern, w: 72, h: 66 },
  "b-vault": { src: bVault, w: 67, h: 60 },
  "crew-carpenter": { src: crewCarpenter, w: 109, h: 105 },
  "crew-cook": { src: crewCook, w: 107, h: 105 },
  "crew-gunner": { src: crewGunner, w: 109, h: 105 },
  "crew-lookout": { src: crewLookout, w: 106, h: 108 },
  "crew-navigator": { src: crewNavigator, w: 102, h: 105 },
  "crew-parrot": { src: crewParrot, w: 102, h: 106 },
  "crew-quartermaster": { src: crewQuartermaster, w: 109, h: 105 },
  "crew-surgeon": { src: crewSurgeon, w: 92, h: 106 },
  "g-anchor": { src: gAnchor, w: 60, h: 66 },
  "g-bow-figure": { src: gBowFigure, w: 62, h: 64 },
  "g-bow-ram": { src: gBowRam, w: 64, h: 60 },
  "g-cannon-bronze": { src: gCannonBronze, w: 49, h: 46 },
  "g-cannon-double": { src: gCannonDouble, w: 61, h: 49 },
  "g-cannon-iron": { src: gCannonIron, w: 62, h: 51 },
  "g-cannon-storm": { src: gCannonStorm, w: 64, h: 64 },
  "g-hull-iron": { src: gHullIron, w: 62, h: 58 },
  "g-hull-wood": { src: gHullWood, w: 61, h: 58 },
  "g-sail-canvas": { src: gSailCanvas, w: 56, h: 65 },
  "g-sail-gold": { src: gSailGold, w: 60, h: 65 },
  "g-sail-red": { src: gSailRed, w: 57, h: 65 },
  "g-sail-skull": { src: gSailSkull, w: 56, h: 65 },
  "g-spyglass": { src: gSpyglass, w: 63, h: 50 },
  "g-wheel-brass": { src: gWheelBrass, w: 65, h: 65 },
  "g-wheel-wood": { src: gWheelWood, w: 66, h: 64 },
  "home": { src: home, w: 615, h: 283 },
  "hull-brig": { src: hullBrig, w: 216, h: 171 },
  "hull-galleon": { src: hullGalleon, w: 250, h: 202 },
  "hull-sloop": { src: hullSloop, w: 169, h: 143 },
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
  "region-1-2": { src: region12, w: 640, h: 273 },
  "region-1-3": { src: region13, w: 591, h: 295 },
  "splash": { src: splash, w: 615, h: 283 },
  "world": { src: world, w: 591, h: 295 },
} satisfies Record<string, ArtInfo>;

export type ArtName = keyof typeof ART;
