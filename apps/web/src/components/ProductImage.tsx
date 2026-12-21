'use client';

import { useState } from 'react';
import { cx } from '@/lib/format';
import { Icon } from './icons';

interface ProductImageProps {
  uri?: string | null;
  size?: number;
  height?: number;
  width?: number | string;
  rounded?: number;
  iconSize?: number;
  className?: string;
}

/**
 * Product image with a calm placeholder. Many catalogue items have no photo yet,
 * so the fallback is the default look, not an error state.
 */
export function ProductImage({
  uri,
  size = 64,
  height,
  width,
  rounded = 8,
  iconSize,
  className,
}: ProductImageProps) {
  const [failed, setFailed] = useState(false);
  const w = width ?? size;
  const h = height ?? size;
  const showImage = !!uri && !failed;

  return (
    <div
      className={cx('flex shrink-0 items-center justify-center overflow-hidden bg-navy-50', className)}
      style={{ width: w, height: h, borderRadius: rounded }}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={uri as string}
          alt=""
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <Icon
          name="cube"
          style={{ width: iconSize ?? Math.max(20, Math.round(Math.min(h, 180) * 0.36)) }}
          className="text-navy"
        />
      )}
    </div>
  );
}
