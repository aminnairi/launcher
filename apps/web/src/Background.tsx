import { useState } from 'react';
import { Box } from '@mui/material';

/** Random Unsplash mountain photos (images.unsplash.com photo IDs). */
const MOUNTAIN_PHOTOS: ReadonlyArray<string> = [
  'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?auto=format&fit=crop&w=1920&q=80',
  'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1920&q=80',
  'https://images.unsplash.com/photo-1458668383970-8ddd3927deed?auto=format&fit=crop&w=1920&q=80',
  'https://images.unsplash.com/photo-1483728642387-6c3bdd6c93e5?auto=format&fit=crop&w=1920&q=80',
  'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1920&q=80',
  'https://images.unsplash.com/photo-1454496522488-7a8e488e8606?auto=format&fit=crop&w=1920&q=80',
  'https://images.unsplash.com/photo-1465056836041-7f43ac27dcb5?auto=format&fit=crop&w=1920&q=80',
  'https://images.unsplash.com/photo-1486870591958-9b9d0d1dda99?auto=format&fit=crop&w=1920&q=80',
];

export interface BackgroundSettings {
  /** Custom background image URL; a random mountain photo is used when omitted. */
  image?: string;
  /** Blur the background image when true. */
  blur: boolean;
}

/** Full-screen background image (random Unsplash mountains by default), optionally blurred. */
const Background = ({ image, blur }: BackgroundSettings) => {
  const [randomIndex] = useState(() =>
    Math.floor(Math.random() * MOUNTAIN_PHOTOS.length),
  );
  const source =
    image !== undefined && image !== ''
      ? image
      : (MOUNTAIN_PHOTOS[randomIndex] ?? MOUNTAIN_PHOTOS[0]);

  return (
    <>
      <Box
        aria-hidden="true"
        sx={{
          position: 'fixed',
          inset: 0,
          backgroundImage: `url(${source})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          zIndex: 0,
        }}
      />
      {blur && (
        <Box
          aria-hidden="true"
          sx={{
            position: 'fixed',
            inset: 0,
            zIndex: 0,
            backdropFilter: 'blur(12px) brightness(0.85)',
            WebkitBackdropFilter: 'blur(12px) brightness(0.85)',
          }}
        />
      )}
    </>
  );
};

export default Background;
