/**
 * Tests for asset-name.ts — asset name and description utilities.
 */

import { describe, it, expect } from 'vitest';
import { lineOf, goodTitle } from '../asset-name';

describe('lineOf', () => {
  it('returns null for empty string', () => {
    expect(lineOf('')).toBeNull();
  });

  it('returns null for whitespace only', () => {
    expect(lineOf('   ')).toBeNull();
  });

  it('returns null for Numinia Admin upload placeholder', () => {
    expect(lineOf('GLB asset uploaded via Numinia Admin')).toBeNull();
    expect(lineOf('PNG asset uploaded via Numinia Admin')).toBeNull();
    expect(lineOf('File uploaded via NUMINIA ADMIN')).toBeNull();
  });

  it('returns trimmed text for real descriptions', () => {
    expect(lineOf('A beautiful tree model')).toBe('A beautiful tree model');
    expect(lineOf('  Trimmed  ')).toBe('Trimmed');
  });
});

describe('goodTitle', () => {
  it('returns null for empty string', () => {
    expect(goodTitle('')).toBeNull();
  });

  it('returns null for whitespace only', () => {
    expect(goodTitle('   ')).toBeNull();
  });

  it('returns null for file extensions', () => {
    expect(goodTitle('model.glb')).toBeNull();
    expect(goodTitle('avatar.vrm')).toBeNull();
    expect(goodTitle('world.hyp')).toBeNull();
    expect(goodTitle('image.png')).toBeNull();
    expect(goodTitle('photo.jpg')).toBeNull();
    expect(goodTitle('audio.mp3')).toBeNull();
    expect(goodTitle('video.mp4')).toBeNull();
    expect(goodTitle('archive.zip')).toBeNull();
    expect(goodTitle('model.fbx')).toBeNull();
    expect(goodTitle('scene.gltf')).toBeNull();
    expect(goodTitle('texture.webp')).toBeNull();
    expect(goodTitle('photo.jpeg')).toBeNull();
  });

  it('returns null for copy markers', () => {
    expect(goodTitle('file(1)')).toBeNull();
    expect(goodTitle('model (2)')).toBeNull();
    expect(goodTitle('asset(10)')).toBeNull();
  });

  it('returns null for uncapitalised stubs', () => {
    expect(goodTitle('med 1')).toBeNull();
    expect(goodTitle('test')).toBeNull();
    expect(goodTitle('file-name')).toBeNull();
    expect(goodTitle('asset_123')).toBeNull();
  });

  it('returns capitalised titles', () => {
    expect(goodTitle('Beautiful Tree')).toBe('Beautiful Tree');
    expect(goodTitle('My Avatar')).toBe('My Avatar');
    expect(goodTitle('The World of Numinia')).toBe('The World of Numinia');
  });

  it('normalises whitespace', () => {
    expect(goodTitle('  Multiple   Spaces  ')).toBe('Multiple Spaces');
  });
});
