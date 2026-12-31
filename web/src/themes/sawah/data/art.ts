import day from '../assets/scene-day.webp?url'
import night from '../assets/scene-night.webp?url'

/** Both scenes as custom properties, so the stylesheet can pick one per mode. */
export const sceneVariables = `--scene-day: url("${day}"); --scene-night: url("${night}")`
