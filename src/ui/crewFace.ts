import { officer } from "../data/crew";
import { HD } from "../render/gfx";
import { faceHd } from "./faces";
import { portrait } from "./icons";

/** Chân dung sĩ quan: bản nét cao vẽ véc-tơ (faces.ts), bản pixel từ bitmap. */
export const officerFace = (id: string): string => (HD && faceHd(id)) || portrait(officer(id)?.portrait ?? []);
