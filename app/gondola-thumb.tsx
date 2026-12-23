'use client';
import { useEffect, useRef, useState } from 'react';
import type { Mold, Offer } from '@/lib/encarte';

/** Uma miniatura por vez: desenhar a lista inteira junto pesa no celular. */
let queue: Promise<unknown> = Promise.resolve();
async function draw(mold: Mold, offers: Offer[], validity: string) {
  const { compose, release } = await import('@/lib/render');
  const scene = await compose(document.createElement('div'), mold, offers, validity);
  try {
    const c = scene.stage.toCanvas({ pixelRatio: 360 / scene.stage.width() });
    const url = c.toDataURL('image/jpeg', 0.85);
    release(c);
    return url;
  } finally {
    scene.stage.destroy();
  }
}
/** Primeira folha das gôndolas, com os produtos; até ficar pronta mostra o fundo do modelo. */
export default function GondolaThumb({
  mold,
  offers,
  validity,
  fallback,
}: {
  mold?: Mold;
  offers: Offer[];
  validity: string;
  fallback: string;
}) {
  const img = useRef<HTMLImageElement>(null);
  const [src, setSrc] = useState('');
  // A lista recria os objetos a cada tela; só redesenha quando o conteúdo muda.
  const key = mold ? JSON.stringify([mold, offers, validity]) : '';
  useEffect(() => {
    if (!key || !img.current) return;
    let off = false;
    const seen = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        seen.disconnect();
        const [m, o, v] = JSON.parse(key) as [Mold, Offer[], string];
        queue = queue.then(async () => {
          if (off) return;
          const url = await draw(m, o, v).catch(() => '');
          if (!off && url) setSrc(url);
        });
      },
      { rootMargin: '200px' },
    );
    seen.observe(img.current);
    return () => {
      off = true;
      seen.disconnect();
    };
  }, [key]);
  return <img ref={img} src={src || fallback} alt="" />;
}
