import egret from '../assets/egret.webp?url&no-inline'
import rice from '../assets/rice.webp?url&no-inline'
import rifkiDay from '../assets/rifki-day.webp?url'
import rifkiNight from '../assets/rifki-night.webp?url'
import sceneDay from '../assets/scene-day.webp?url'
import sceneNight from '../assets/scene-night.webp?url'

/**
 * The art as custom properties on <body>, so the stylesheet picks a picture
 * per mode. A browser only fetches the ones it draws.
 */
export const artVariables = Object.entries({
  egret,
  rice,
  'scene-day': sceneDay,
  'scene-night': sceneNight,
  'rifki-day': rifkiDay,
  'rifki-night': rifkiNight,
})
  .map(([name, url]) => `--${name}: url("${url}")`)
  .join('; ')
