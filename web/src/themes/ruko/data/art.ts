import type { ImageMetadata } from 'astro'

const files = import.meta.glob<ImageMetadata>('../assets/**/*.webp', {
  eager: true,
  import: 'default',
})

export interface DayNight {
  day: ImageMetadata
  night: ImageMetadata
}

/** A picture and its night version, such as `shops/typefn`. */
export function art(name: string): DayNight {
  const day = files[`../assets/${name}.webp`]
  const night = files[`../assets/${name}-night.webp`]
  if (!day || !night) throw new Error(`Missing day or night artwork: ${name}`)
  return { day, night }
}

/** Both pictures as custom properties, for a background that follows the mode. */
export function artVariables(name: string, property = 'art') {
  const { day, night } = art(name)
  return `--${property}-day: url("${day.src}"); --${property}-night: url("${night.src}")`
}
