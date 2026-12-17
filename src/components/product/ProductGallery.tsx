'use client';

import Image from 'next/image';
import type { ProductImage } from '@/lib/types';

interface Props {
    name: string;
    images: ProductImage[];
    activeIndex: number;
    setActiveIndex: (i: number) => void;
}

export function ProductGallery({ name, images, activeIndex, setActiveIndex }: Props) {
    const active = images[activeIndex] || images[0];
    return (
        <div className="space-y-3">
            <div className="relative aspect-[3/4] bg-[var(--bg-elevated)] overflow-hidden">
                {active && (
                    <Image src={active.url} alt={name} fill priority sizes="(max-width: 1024px) 100vw, 50vw" className="object-cover" />
                )}
            </div>
            {images.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1 hide-scroll">
                    {images.map((img, idx) => (
                        <button key={img.url} onClick={() => setActiveIndex(idx)}
                            className={`relative w-16 h-20 md:w-20 md:h-24 flex-shrink-0 overflow-hidden border-2 transition-opacity ${activeIndex === idx ? 'border-[var(--text-primary)]' : 'border-transparent opacity-60 hover:opacity-100'}`}>
                            <Image src={img.url} alt={`${name} ${idx + 1}`} fill sizes="80px" className="object-cover" />
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
