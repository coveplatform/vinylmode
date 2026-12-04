import { useEffect, useState } from 'react';
import { mulberry32 } from '../audio/synth/voices';
import type { Track } from '../types';
import { getBlob } from './db';

const PALETTES = [
  ['#e8e0cf', '#1e1d1b', '#c8452d'],
  ['#20344a', '#e6c65a', '#efe9da'],
  ['#c2d3c6', '#233d33', '#e07b39'],
  ['#2a2230', '#d97fa4', '#efe2d0'],
  ['#d7472f', '#f1e6d3', '#1a1a1a'],
  ['#efe5c8', '#2b58a3', '#d0352c'],
  ['#15303a', '#7fc4b8', '#f0d9a8'],
  ['#3a3226', '#d9a441', '#ece4d2'],
  ['#ced0d2', '#131313', '#3f6fd8'],
];

const cache = new Map<string, string>();

function setFitted(c: CanvasRenderingContext2D, weight: number, size: number, text: string, width: number): void {
  let px = size;
  do {
    c.font = `${weight} ${px}px "Familjen Grotesk Variable", sans-serif`;
    px -= 2;
  } while (c.measureText(text).width > width && px >= 12);
}

/** Draws a typographic sleeve, used wherever no authorised artwork exists. */
export function generateSleeve(seed: number, title: string, artist: string): string {
  const key = `${seed}|${title}|${artist}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const size = 360;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  if (!c) return '';
  const rng = mulberry32(seed);
  const [paper, ink, accent] = PALETTES[Math.floor(rng() * PALETTES.length)];
  c.fillStyle = paper;
  c.fillRect(0, 0, size, size);

  const form = Math.floor(rng() * 6);
  c.fillStyle = ink;
  c.strokeStyle = ink;
  const cx = size * (0.3 + rng() * 0.4);
  const cy = size * (0.3 + rng() * 0.3);
  if (form === 0) {
    for (let r = 150; r > 10; r -= 14 + rng() * 6) {
      c.beginPath();
      c.arc(cx, cy, r, 0, Math.PI * 2);
      c.lineWidth = 2 + rng() * 5;
      c.stroke();
    }
  } else if (form === 1) {
    const n = 7 + Math.floor(rng() * 8);
    for (let i = 0; i < n; i++) {
      const h = 14 + rng() * 34;
      c.fillRect(0, (i / n) * size * 0.72, size * (0.25 + rng() * 0.75), h * 0.5);
    }
  } else if (form === 2) {
    c.beginPath();
    c.arc(cx, cy, 96 + rng() * 40, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = accent;
    c.beginPath();
    c.arc(cx + 56, cy + 40, 52, 0, Math.PI * 2);
    c.fill();
  } else if (form === 3) {
    c.save();
    c.translate(size / 2, size * 0.36);
    c.rotate(rng() * Math.PI);
    for (let i = -14; i < 14; i++) c.fillRect(i * 22, -340, 9, 680);
    c.restore();
    c.fillStyle = paper;
    c.fillRect(0, size * 0.72, size, size * 0.28);
  } else if (form === 4) {
    const cols = 6;
    for (let x = 0; x < cols; x++) {
      for (let y = 0; y < 5; y++) {
        const on = rng() > 0.45;
        c.fillStyle = on ? ink : accent;
        if (rng() > 0.3) c.fillRect(x * 60 + 8, y * 50 + 8, 44, 34);
      }
    }
  } else {
    c.fillStyle = accent;
    c.fillRect(0, 0, size * (0.3 + rng() * 0.4), size * 0.72);
    c.fillStyle = ink;
    c.beginPath();
    c.moveTo(0, size * 0.72);
    c.lineTo(size, size * (0.1 + rng() * 0.3));
    c.lineTo(size, size * 0.72);
    c.fill();
  }

  c.fillStyle = ink;
  c.textBaseline = 'alphabetic';
  setFitted(c, 600, 44, title, size - 32);
  c.fillText(title, 16, size - 48);
  setFitted(c, 500, 22, artist, size - 32);
  c.fillText(artist, 16, size - 20);

  const url = canvas.toDataURL('image/jpeg', 0.86);
  cache.set(key, url);
  return url;
}

export function useArtwork(track: Track | null | undefined): string | null {
  const key = track?.artworkStorageKey;
  const [stored, setStored] = useState<{ key: string; url: string } | null>(null);

  useEffect(() => {
    if (!key) return;
    let url: string | null = null;
    let cancelled = false;
    void getBlob(key).then((blob) => {
      if (blob && !cancelled) {
        url = URL.createObjectURL(blob);
        setStored({ key, url });
      }
    });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [key]);

  if (!track) return null;
  if (key && stored?.key === key) return stored.url;
  if (track.artworkUrl) return track.artworkUrl;
  return generateSleeve(track.artworkSeed ?? 1, track.title, track.artist);
}
