import caseDay from '../assets/case-day.webp?url&no-inline'
import caseNight from '../assets/case-night.webp?url&no-inline'
import keyboardDay from '../assets/keyboard-day.webp?url&no-inline'
import keyboardNight from '../assets/keyboard-night.webp?url&no-inline'
import monitorDay from '../assets/monitor-day.webp?url&no-inline'
import monitorNight from '../assets/monitor-night.webp?url&no-inline'
import cloudsDay from '../assets/clouds-day.webp?url&no-inline'
import cloudsNight from '../assets/clouds-night.webp?url&no-inline'
import cloudsFarDay from '../assets/clouds-far-day.webp?url&no-inline'
import cloudsFarNight from '../assets/clouds-far-night.webp?url&no-inline'
import landDay from '../assets/land-day.webp?url&no-inline'
import landNight from '../assets/land-night.webp?url&no-inline'
import mist from '../assets/mist.webp?url&no-inline'
import palmDay from '../assets/palm-day.webp?url&no-inline'
import palmNight from '../assets/palm-night.webp?url&no-inline'
import palmNearDay from '../assets/palm-near-day.webp?url&no-inline'
import palmNearNight from '../assets/palm-near-night.webp?url&no-inline'
import egret from '../assets/egret.webp?url&no-inline'
import rice from '../assets/rice.webp?url&no-inline'
import rifkiDay from '../assets/rifki-day.webp?url'
import rifkiNight from '../assets/rifki-night.webp?url'
import skyDay from '../assets/sky-day.webp?url&no-inline'
import skyNight from '../assets/sky-night.webp?url&no-inline'
import terraceDay from '../assets/terrace-day.webp?url&no-inline'
import terraceNight from '../assets/terrace-night.webp?url&no-inline'
import volcanoDay from '../assets/volcano-day.webp?url&no-inline'
import volcanoNight from '../assets/volcano-night.webp?url&no-inline'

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
  'sky-day': skyDay,
  'sky-night': skyNight,
  'volcano-day': volcanoDay,
  'volcano-night': volcanoNight,
  'clouds-day': cloudsDay,
  'clouds-night': cloudsNight,
  'clouds-far-day': cloudsFarDay,
  'clouds-far-night': cloudsFarNight,
  'land-day': landDay,
  'land-night': landNight,
  'palm-day': palmDay,
  'palm-night': palmNight,
  'palm-near-day': palmNearDay,
  'palm-near-night': palmNearNight,
  'mist-tile': mist,
  'terrace-day': terraceDay,
  'terrace-night': terraceNight,
  'rifki-day': rifkiDay,
  'rifki-night': rifkiNight,
})
  .map(([name, url]) => `--${name}: url("${url}")`)
  .join('; ')
