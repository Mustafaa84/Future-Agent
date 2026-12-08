'use client'

import Image from 'next/image'
import { useState } from 'react'
import { toolLogoSrc } from '@/lib/toolLogos'

interface ToolAvatarProps {
  slug?: string | null
  name: string
  logo?: string | null
  className?: string
  fallbackClassName?: string
  imgClassName?: string
}

/**
 * Tool avatar: the vendor's brand mark when one is bundled, otherwise the
 * record's emoji, otherwise the tool's initial.
 */
export default function ToolAvatar({
  slug,
  name,
  logo,
  className = '',
  fallbackClassName = '',
  imgClassName = 'object-contain',
}: ToolAvatarProps) {
  const [error, setError] = useState(false)
  const src = toolLogoSrc(slug, logo)
  const isImage = !!src && (src.startsWith('http') || src.startsWith('/'))
  const isEmoji = !!logo && !logo.startsWith('http') && !logo.startsWith('/')

  return (
    <div className={`relative overflow-hidden ${className}`}>
      {(!isImage || error) && (
        <div className={`flex h-full w-full items-center justify-center ${fallbackClassName}`}>
          {isEmoji ? logo : name.charAt(0).toUpperCase()}
        </div>
      )}
      {isImage && !error && (
        <Image
          src={src as string}
          alt={name}
          fill
          className={`absolute inset-0 ${imgClassName}`}
          onError={() => setError(true)}
        />
      )}
    </div>
  )
}
