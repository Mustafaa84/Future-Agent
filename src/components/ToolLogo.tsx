'use client'

import Image from 'next/image'
import { useState } from 'react'
import { toolLogoSrc } from '@/lib/toolLogos'

interface ToolLogoProps {
    name: string
    logo: string | null
    slug?: string | null
    className?: string
    iconClassName?: string
}

export default function ToolLogo({ name, logo, slug, className = '', iconClassName = '' }: ToolLogoProps) {
    const [error, setError] = useState(false)

    const local = toolLogoSrc(slug, null)
    const src = local ?? logo
    const isImage = src && (src.startsWith('http') || src.startsWith('/'))
    const showImage = isImage && !error

    return (
        <div className={`relative overflow-hidden ${className}`}>
            {/* Fallback Background (Emoji or Initials) */}
            <div className={`w-full h-full flex items-center justify-center font-black text-white bg-gradient-to-br from-sky-500 to-indigo-600 italic ${iconClassName}`}>
                {logo && !logo.startsWith('http') && !logo.startsWith('/') ? (
                    logo
                ) : (
                    name.charAt(0).toUpperCase()
                )}
            </div>

            {/* Actual Image Logo */}
            {showImage && (
                <Image
                    src={src!}
                    alt={name}
                    fill
                    className={
                        local
                            ? 'absolute inset-0 object-contain'
                            : 'absolute inset-0 object-cover p-3 bg-slate-950'
                    }
                    onError={() => setError(true)}
                />
            )}
        </div>
    )
}
