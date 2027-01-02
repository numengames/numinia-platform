// avatar-material: how an avatar's own material (whatever the file or the glTF loader made) is drawn in the plaza.
// Lambert, lit like the rest of the world, plus a small self-light so the player's body never drops to a black silhouette.
import * as THREE from "three/webgpu";

/** Share of its own colour an avatar gives back without any light (0 = none). The plaza's lights are physically scaled
 * (a surface shows about albedo × light / π), and a world may set its ambient light low or park the sun behind a wall:
 * in a world with ambient 0.35 and the player in the shade the avatar was drawn at 0/255 (median of its pixels), even with
 * a brightened texture. With 0.5 of its own texture added as emission the same pixels read 33/255 (90th percentile 85),
 * a dark robe with its trim visible; in full sun nothing washes out (checked by eye, see the pull request).
 * It costs no texture memory and no draw call: the emissive map IS the colour map (one more cached read per avatar
 * pixel; avatars are capped by device class, 12 on a phone). */
export const AUTOLUZ = 0.5;

/** A colour map the file declares with a plain LINEAR minification filter gets no mip levels (three generates them only for
 * a mipmap filter), so a 1024 px body drawn ~150 px tall is sampled from the full-size level only (bilinear on 4 texels out of the many it covers): the texture reads as coarse,
 * noisy pixels that crawl as the avatar moves, at any canvas resolution (measured: the house avatar's 1024² map arrived
 * with minFilter LinearFilter, generateMipmaps false, no levels). Give it trilinear mipmaps. Left alone: a filter that is
 * not plain Linear (Nearest is deliberate pixel art), compressed or raw-data textures (their levels come with the file, or
 * the data is not a picture), and a texture that already has levels. Cost: one mip chain per texture when it
 * uploads and +1/3 of its memory (1.4 MB for a 1024² RGBA map); no extra draw call or shader work. Returns whether it changed the texture. */
export function mipmapsDelAvatar(t: THREE.Texture | null | undefined): boolean {
  if (!t || t.minFilter !== THREE.LinearFilter || t.generateMipmaps || t.mipmaps.length) return false;
  if ((t as THREE.CompressedTexture).isCompressedTexture || (t as THREE.DataTexture).isDataTexture || (t as THREE.CubeTexture).isCubeTexture) return false;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
  return true;
}

/** The Lambert material that stands for `viejo` (anything with a colour and maybe a map): its colour, colour map,
 * transparency and side are kept, and `AUTOLUZ` of the same colour and map is its emission. */
export function materialAvatar(viejo: THREE.Material): THREE.MeshLambertMaterial {
  const b = viejo as THREE.MeshBasicMaterial;
  mipmapsDelAvatar(b.map);
  const color = b.color ? b.color.clone() : new THREE.Color(0xffffff);
  const m = new THREE.MeshLambertMaterial({
    map: b.map ?? null, color, emissive: color.clone().multiplyScalar(AUTOLUZ), emissiveMap: b.map ?? null,
    transparent: b.transparent, opacity: b.opacity, alphaTest: b.alphaTest, side: b.side, name: b.name,
  });
  if (viejo.userData?.flujo !== undefined) m.userData.flujo = viejo.userData.flujo; // flujo.ts dresses it next
  return m;
}
