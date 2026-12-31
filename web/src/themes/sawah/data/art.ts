import caseDay from '../assets/case-day.webp?url&no-inline'
import caseNight from '../assets/case-night.webp?url&no-inline'
import keyboardDay from '../assets/keyboard-day.webp?url&no-inline'
import keyboardNight from '../assets/keyboard-night.webp?url&no-inline'
import monitorDay from '../assets/monitor-day.webp?url&no-inline'
import monitorNight from '../assets/monitor-night.webp?url&no-inline'
import egret from '../assets/egret.webp?url&no-inline'
import rice from '../assets/rice.webp?url&no-inline'
import rifkiDay from '../assets/rifki-day.webp?url'
import rifkiNight from '../assets/rifki-night.webp?url'
import sceneDay from '../assets/scene-day.webp?url'
import sceneNight from '../assets/scene-night.webp?url'
import terraceDay from '../assets/terrace-day.webp?url&no-inline'
import terraceNight from '../assets/terrace-night.webp?url&no-inline'

/**
 * The art as custom properties on <body>, so the stylesheet picks a picture
 * per mode. A browser only fetches the ones it draws.
 */
export const artVariables = Object.entries({
  egret,
  rice,
  'monitor-day': monitorDay,
  'monitor-night': monitorNight,
  'case-day': caseDay,
  'case-night': caseNight,
  'keyboard-day': keyboardDay,
  'keyboard-night': keyboardNight,
  'scene-day': sceneDay,
  'scene-night': sceneNight,
  'terrace-day': terraceDay,
  'terrace-night': terraceNight,
  'rifki-day': rifkiDay,
  'rifki-night': rifkiNight,
})
  .map(([name, url]) => `--${name}: url("${url}")`)
  .join('; ')
